import type { CampaignCoverage, CampaignCoverageCandidate } from './campaign-api';
import type { CollectionPriorityNotice } from './coverage';
import type { Campaign } from './model';

export type CoverageCheckSnapshot = {
  state: CampaignCoverage['state'] | 'empty';
  conflicts: CampaignCoverage['conflicts'];
  priorityNotices: CollectionPriorityNotice[];
};

const sortedIds = (ids?: string[]) => [...new Set(ids ?? [])].sort();
const normalizedScope = (scope: Campaign['scope']) => scope && [scope.kind, sortedIds(scope.productIds), sortedIds(scope.collectionIds), sortedIds(scope.excludedProductIds)];

export function coverageContextKey(storeId: string | undefined, editingId: string | undefined, campaigns: Campaign[]): string {
  return JSON.stringify([storeId ?? '', editingId ?? '', campaigns.map(item => [
    item.id, item.revision, item.updated, item.status, item.listStatus, item.name, item.discountName,
    item.startsAt, item.endsAt, item.neverExpires, normalizedScope(item.scope), item.collectionConflict,
  ]).sort((left, right) => String(left[0]).localeCompare(String(right[0])))]);
}

export function coverageRequestKey(context: string, candidate: CampaignCoverageCandidate): string {
  return JSON.stringify([context, candidate.id ?? '', normalizedScope(candidate.scope),
    candidate.startsAt, candidate.neverExpires ? undefined : candidate.endsAt, candidate.neverExpires === true]);
}

// Per-editor memory only. Reads do not extend the original expiry.
export function createCoverageCheckCache(now: () => number = Date.now) {
  const entries = new Map<string, { expiresAt: number; snapshot: CoverageCheckSnapshot }>();
  return {
    get(key: string) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) { entries.delete(key); return undefined; }
      return entry.snapshot;
    },
    set(key: string, snapshot: CoverageCheckSnapshot) {
      if (snapshot.state === 'unverified') return;
      const time = now();
      for (const [id, entry] of entries) if (entry.expiresAt <= time) entries.delete(id);
      entries.delete(key);
      entries.set(key, { expiresAt: time + 30_000, snapshot });
      if (entries.size > 20) entries.delete(entries.keys().next().value!);
    },
    delete(key: string) { entries.delete(key); },
    clear() { entries.clear(); },
  };
}
