import { D1GdprDeletionTasks } from '../db/gdpr-deletion-tasks';
import type { Env } from '../env';
import { deleteDeveloperAdminAudit } from '../internal/admin-cleanup-client';

// A delayed redaction may outlive the original installation. Validate both
// directions before external cleanup, and again in the D1 transaction.
const conflictingIdentity = `EXISTS (
  SELECT 1 FROM admin_stores WHERE (handle = ? AND store_id <> ?) OR (store_id = ? AND (handle <> ? OR installed_at >= ?
    OR (status = 'installed' AND EXISTS (
      SELECT 1 FROM admin_installations old
      WHERE old.store_id = admin_stores.store_id AND old.uninstalled_at IS NOT NULL
    ))))
  UNION ALL
  SELECT 1 FROM shopline_sessions WHERE (handle = ? AND (store_id IS NOT ? OR created_at >= ?)) OR (store_id = ? AND handle <> ?)
)`;

function identityValues(handle: string, storeId: string, receivedAt: number) {
  const cutoff = new Date(receivedAt).toISOString();
  return [handle, storeId, storeId, handle, cutoff, handle, storeId, cutoff, storeId, handle];
}

function merchantScopedDeleteStatements(database: D1Database, storeId: string, handle: string, webhookId: string, appKey: string, attempt: number, receivedAt: number, now: number): D1PreparedStatement[] {
  // If the identity changed while waiting on the admin service, the whole
  // batch must be a no-op, including comments, votes and audit records.
  const guardedDelete = (table: string, condition: string, ...values: string[]) =>
    database.prepare(`DELETE FROM ${table} WHERE (${condition}) AND EXISTS (
      SELECT 1 FROM gdpr_deletion_tasks WHERE webhook_id = ? AND state = 'running' AND attempts = ? AND shop_domain IS NULL
    )`).bind(...values, webhookId, attempt);
  return [
    database.prepare(`UPDATE gdpr_deletion_tasks SET shop_domain = NULL
      WHERE webhook_id = ? AND store_id = ? AND attempts = ? AND state = 'running' AND shop_domain IS NOT NULL AND NOT ${conflictingIdentity}`)
      .bind(webhookId, storeId, attempt, ...identityValues(handle, storeId, receivedAt)),
    guardedDelete('feedback_comment_attachments', `comment_id IN (
      SELECT id FROM feedback_comments WHERE author_store_id = ? OR request_id IN (
        SELECT id FROM feedback_requests WHERE submitter_store_id = ?
      )
    )`, storeId, storeId),
    guardedDelete('feedback_comments', `author_store_id = ? OR request_id IN (
      SELECT id FROM feedback_requests WHERE submitter_store_id = ?
    )`, storeId, storeId),
    guardedDelete('feedback_votes', `store_id = ? OR request_id IN (
      SELECT id FROM feedback_requests WHERE submitter_store_id = ?
    )`, storeId, storeId),
    guardedDelete('feedback_submission_keys', `store_id = ? OR request_id IN (
      SELECT id FROM feedback_requests WHERE submitter_store_id = ?
    )`, storeId, storeId),
    guardedDelete('feedback_status_history', `request_id IN (
      SELECT id FROM feedback_requests WHERE submitter_store_id = ?
    )`, storeId),
    guardedDelete('feedback_replies', `request_id IN (
      SELECT id FROM feedback_requests WHERE submitter_store_id = ?
    )`, storeId),
    guardedDelete('feedback_admin_audit_logs', `request_id IN (
      SELECT id FROM feedback_requests WHERE submitter_store_id = ?
    )`, storeId),
    guardedDelete('feedback_requests', 'submitter_store_id = ?', storeId),
    guardedDelete('application_request_events', '(store_id = ? OR shop_handle = ?)', storeId, handle),
    guardedDelete('admin_error_events', 'store_id = ?', storeId),
    guardedDelete('campaign_diagnostic_events', '(store_id = ? OR shop_handle = ?)', storeId, handle),
    guardedDelete('webhook_events', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_campaign_operations', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_campaign_operation_batches', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_staged_updates', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_publications', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_campaigns', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_collection_conflicts', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_shop_locks', 'shop_handle IN (?, ?)', handle, `subscription:${appKey}:${handle}`),
    guardedDelete('quantity_breaks_translations', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_entitlements', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_subscription_snapshots', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_trial_ledger', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_subscription_operations', 'shop_handle = ?', handle),
    guardedDelete('quantity_breaks_subscription_orders', 'shop_handle = ?', handle),
    guardedDelete('admin_installations', 'store_id = ?', storeId),
    guardedDelete('shopline_sessions', 'handle = ?', handle),
    guardedDelete('admin_stores', 'store_id = ?', storeId),
    database.prepare(`UPDATE gdpr_deletion_tasks SET state = 'completed', completed_at = ?, next_attempt_at = ?
      WHERE webhook_id = ? AND state = 'running' AND attempts = ? AND shop_domain IS NULL`)
      .bind(now, now, webhookId, attempt),
  ];
}

export async function processGdprDeletionTasks(env: Env, now = env.now?.() ?? Date.now()): Promise<{ processed: number; failed: number }> {
  const tasks = new D1GdprDeletionTasks(env.DB, () => now);
  const claimed = await tasks.claimDue(now);
  let failed = 0;
  for (const task of claimed) {
    try {
      if (task.deadlineAt - now <= 24 * 60 * 60_000) {
        console.warn(JSON.stringify({ event: 'gdpr_cleanup_deadline', kind: task.kind, attempts: task.attempts }));
      }
      if (task.kind === 'merchant_redact') {
        // Use the verified event identity. Never substitute the shop's current handle.
        const handle = task.handleSnapshot ?? task.shopDomain?.replace(/\.myshopline\.com$/i, '');
        if (!handle) throw new Error('GDPR_IDENTITY_CONFLICT');
        const valid = await env.DB.prepare(`SELECT 1 FROM gdpr_deletion_tasks
          WHERE webhook_id = ? AND attempts = ? AND state = 'running' AND shop_domain IS NOT NULL AND NOT ${conflictingIdentity}`)
          .bind(task.webhookId, task.attempts, ...identityValues(handle, task.storeId, task.receivedAt)).first();
        if (!valid) throw new Error('GDPR_IDENTITY_CONFLICT');
        await deleteDeveloperAdminAudit(env, { storeId: task.storeId, shopHandle: handle });
        const [claim] = await env.DB.batch(merchantScopedDeleteStatements(env.DB, task.storeId, handle,
          task.webhookId, env.SHOPLINE_APP_KEY, task.attempts, task.receivedAt, now));
        if (!claim.meta.changes) throw new Error('GDPR_IDENTITY_CONFLICT');
      } else {
        await tasks.complete(task.webhookId, now, task.attempts);
      }
    } catch (error) {
      failed += 1;
      await tasks.retry(task.webhookId, error instanceof Error && ['ADMIN_AUDIT_CLEANUP_FAILED', 'GDPR_IDENTITY_CONFLICT'].includes(error.message) ? error.message : 'GDPR_DELETE_FAILED', now + Math.min(3600000, 5000 * 2 ** Math.min(task.attempts - 1, 10)), task.attempts);
    }
  }
  await tasks.purgeExpired(now);
  return { processed: claimed.length, failed };
}
