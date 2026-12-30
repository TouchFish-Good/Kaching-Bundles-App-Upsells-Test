import { withShoplineTransport } from '../services/shopline-egress';
import { campaignRepository } from '../services/offer-index';
import { D1CampaignOperationRepository, type CampaignOperation } from '../db/campaign-operations';
import { CampaignConflictError } from '../db/campaigns';
import type { CampaignDraft } from '../domain/campaign';
import type { Env } from '../env';
import { D1SessionStore } from '../db/sessions';
import { fetchShopCurrency } from '../services/collection-publication';
import { createAutomaticDiscount, deletePausedDiscount, DiscountRejectedError, DiscountUncertainError } from '../services/discounts';
import { refreshScopeHandleSnapshots } from '../services/scope-handle-snapshots';

const MAX_OPERATIONS = 35;
const PROCESSING_BUDGET_MS = 20_000;

function retryDelay(error: unknown, attempts: number): number {
  const retryAfter = error instanceof DiscountUncertainError ? error.metadata.retryAfterMs ?? 0 : 0;
  return Math.max(retryAfter, Math.min(60 * 60 * 1000, 5_000 * (2 ** Math.max(0, attempts - 1))));
}

function candidateFromOperation(operation: CampaignOperation, current: CampaignDraft): CampaignDraft {
  const candidate = operation.candidate;
  if (!candidate) return { ...current, status: 'paused', endsAt: undefined, neverExpires: true };
  return candidate as unknown as CampaignDraft;
}

function expiredDiscountCleanup(operation: CampaignOperation): { discountId: string; nodeId: string | null } | null {
  const candidate = operation.candidate;
  const discountId = candidate?.expiredDiscountId;
  if (typeof discountId !== 'string' || !discountId.trim()) return null;
  const nodeId = typeof candidate?.expiredNodeId === 'string' && candidate.expiredNodeId.trim()
    ? candidate.expiredNodeId
    : null;
  return { discountId, nodeId };
}

async function deleteOperation(operation: CampaignOperation, env: Env, session: NonNullable<Awaited<ReturnType<D1SessionStore['get']>>>, assertCurrent: () => Promise<void>): Promise<'requires_pause' | 'succeeded'> {
  const expired = expiredDiscountCleanup(operation);
  if (expired) {
    return await deletePausedDiscount(session, expired.discountId, env, expired.nodeId, assertCurrent)
      ? 'succeeded' : 'requires_pause';
  }
  const campaigns = campaignRepository(env);
  const current = await campaigns.get(operation.handle, operation.campaignId);
  if (!current) return 'succeeded';
  if (current.revision !== operation.expectedRevision) throw new CampaignConflictError('Campaign revision has changed.');
  const publication = await campaigns.getPublication(operation.handle, operation.campaignId);
  // A failed DELETE can leave an already disabled campaign unverified. Only a
  // retry of that queued operation may take the lease, then read SHOPLINE again.
  const retryPausedDelete = operation.attempts > 1 && publication.state === 'needs_reconciliation' && !publication.owner;
  if (publication.discountId && (current.status !== 'paused' || (publication.state !== 'paused' && !retryPausedDelete))) return 'requires_pause';
  let revision = current.revision;
  if (publication.discountId) {
    const lease = await campaigns.beginPlatformDeletion(operation.handle, operation.campaignId, revision, retryPausedDelete);
    try {
      if (!await deletePausedDiscount(session, publication.discountId, env, publication.nodeId, assertCurrent)) {
        await campaigns.markPlatformDeletionFailure(operation.handle, operation.campaignId, true, lease.owner);
        return 'requires_pause';
      }
      await assertCurrent();
      const paused = await campaigns.finishPlatformDeletion(operation.handle, operation.campaignId, revision, lease.owner);
      revision = paused.revision;
    } catch (error) {
      await campaigns.markPlatformDeletionFailure(operation.handle, operation.campaignId, !(error instanceof DiscountRejectedError), lease.owner);
      throw error;
    }
  }
  await assertCurrent();
  await campaigns.delete(operation.handle, operation.campaignId, revision);
  return 'succeeded';
}

async function replaceOperation(operation: CampaignOperation, env: Env, session: NonNullable<Awaited<ReturnType<D1SessionStore['get']>>>, assertCurrent: () => Promise<void>): Promise<void> {
  const campaigns = campaignRepository(env);
  const current = await campaigns.get(operation.handle, operation.campaignId);
  if (!current) throw new CampaignConflictError('Campaign not found.');
  if (current.revision !== operation.expectedRevision) throw new CampaignConflictError('Campaign revision has changed.');
  const candidate = candidateFromOperation(operation, current);
  const scope = await refreshScopeHandleSnapshots(session, candidate.scope);
  const publication = await campaigns.getPublication(operation.handle, operation.campaignId);
  let revision = current.revision;
  if (publication.discountId) {
    const lease = await campaigns.beginPlatformDeletion(operation.handle, operation.campaignId, revision);
    try {
      if (!await deletePausedDiscount(session, publication.discountId, env, publication.nodeId, assertCurrent)) {
        throw new CampaignConflictError('Campaign is already active. Refresh and retry.');
      }
      await assertCurrent();
      const removed = await campaigns.finishPlatformDeletion(operation.handle, operation.campaignId, revision, lease.owner);
      revision = removed.revision;
    } catch (error) {
      await campaigns.markPlatformDeletionFailure(operation.handle, operation.campaignId, !(error instanceof DiscountRejectedError), lease.owner);
      throw error;
    }
  }
  await assertCurrent();
  const saved = await campaigns.save(operation.handle, { ...candidate, id: current.id, status: 'paused', scope }, revision);
  const currency = await fetchShopCurrency(session);
  const lease = await campaigns.beginPublication(operation.handle, current.id, saved.revision, 'publish');
  try {
    await assertCurrent();
    const published = await createAutomaticDiscount(session, { ...lease.campaign, status: 'active', startsAt: new Date(env.now?.() ?? Date.now()).toISOString(), endsAt: undefined, neverExpires: true }, env, currency);
    await campaigns.finishPublication(operation.handle, current.id, saved.revision, 'publish', published.discountId, lease.owner, published.nodeId);
  } catch (error) {
    await campaigns.markPublicationFailure(operation.handle, current.id, !(error instanceof DiscountRejectedError), 'publish', lease.owner);
    throw error;
  }
}

export async function processCampaignOperations(env: Env, now = env.now?.() ?? Date.now()): Promise<{ processed: number; failed: number }> {
  const operations = new D1CampaignOperationRepository(env.DB, () => env.now?.() ?? Date.now());
  const deadline = Date.now() + PROCESSING_BUDGET_MS;
  const served = new Set<string>();
  let processed = 0;
  let failed = 0;
  // Claim only immediately before execution. Subsequent iterations can serve
  // the next item in this shop without waiting for another cron tick.
  while (processed < MAX_OPERATIONS && Date.now() < deadline) {
    const [operation] = await operations.claimDue(now, 1, [...served]);
    if (!operation) break;
    if (served.has(operation.handle)) served.clear();
    served.add(operation.handle);
    processed++;
    const assertCurrent = async () => {
      const [identity, current] = await Promise.all([
        operations.installation(operation.handle), operations.readOperation(operation.id),
      ]);
      if (!operation.installation || identity !== operation.installation) {
        throw new CampaignConflictError('Installation changed. Refresh and resubmit the operation.');
      }
      if (current?.state !== 'running' || current.attempts !== operation.attempts
        || (current.leaseExpiresAt ?? 0) <= (env.now?.() ?? Date.now())) {
        throw new CampaignConflictError('Operation lease lost.');
      }
    };
    try {
      const storedSession = await new D1SessionStore(env.DB, env.TOKEN_ENCRYPTION_KEY).get(operation.handle);
      const session = storedSession ? withShoplineTransport(storedSession, env) : null;
      await assertCurrent();
      if (!session || !storedSession?.installed) throw new CampaignConflictError('SHOPLINE installation is unavailable.');
      if (!(Date.parse(storedSession.expiresAt) > now)) throw new Error('SHOPLINE session expired.');
      if (operation.type === 'delete') {
        const outcome = await deleteOperation(operation, env, session, assertCurrent);
        if (outcome === 'requires_pause') {
          await operations.requirePause(operation);
          continue;
        }
      } else {
        await replaceOperation(operation, env, session, assertCurrent);
      }
      await operations.finish(operation);
    } catch (error) {
      failed += 1;
      const deterministic = error instanceof DiscountRejectedError || error instanceof CampaignConflictError;
      await operations.retry(operation, now + retryDelay(error, operation.attempts), error instanceof Error ? error.message : 'Campaign operation failed.', deterministic);
    }
  }
  return { processed, failed };
}
