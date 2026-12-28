import { currentTime, type Env } from '../env';

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 600;
const MAX_FEEDBACK_REQUESTS = 60;

// One conditional write prevents concurrent callers reading the same last slot.
function consume(database: D1Database, table: 'public_rate_limits' | 'feedback_rate_limits', key: string, now: number, limit: number, afterAccepted = false) {
  return database.prepare(`INSERT INTO ${table} (rate_limit_key, window_started_at, request_count, expires_at)
    SELECT ?, ?, 1, ? WHERE ${afterAccepted ? 'changes() = 1' : '1'}
    ON CONFLICT(rate_limit_key) DO UPDATE SET
      window_started_at = CASE WHEN expires_at <= ? THEN excluded.window_started_at ELSE window_started_at END,
      request_count = CASE WHEN expires_at <= ? THEN 1 ELSE request_count + 1 END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    WHERE expires_at <= ? OR request_count < ?`).bind(key, now, now + WINDOW_MS, now, now, now, now, limit);
}

function tooManyRequests(): Response {
  return Response.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '60' } });
}

export async function requirePublicRateLimit(request: Request, env: Env, handle: string): Promise<Response | null> {
  const ip = request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For') ?? 'unknown';
  const key = `${ip}:${new URL(request.url).pathname}`;
  const now = currentTime(env);
  // Keep a bounded IP-wide backstop, but don't charge a rejected shop request
  // to another merchant sharing this address.
  const [shop, total] = await env.DB.batch([
    consume(env.DB, 'public_rate_limits', `${key}:${handle}`, now, MAX_REQUESTS),
    consume(env.DB, 'public_rate_limits', key, now, MAX_REQUESTS * 2, true),
  ]);
  return shop.meta.changes && total.meta.changes ? null : tooManyRequests();
}

export async function requireFeedbackRateLimit(database: D1Database, storeId: string, route: string, now: number): Promise<Response | null> {
  const result = await consume(database, 'feedback_rate_limits', `${storeId}:${route}`, now, MAX_FEEDBACK_REQUESTS).run();
  return result.meta.changes ? null : tooManyRequests();
}

// Each table has an expires_at index. Limit the work per tick even on a large backlog.
export async function purgeExpiredRequestState(database: D1Database, now: number): Promise<void> {
  const tables = ['public_rate_limits', 'feedback_rate_limits', 'token_refresh_locks'];
  await database.batch(tables.map(table => database.prepare(
    `DELETE FROM ${table} WHERE rowid IN (
      SELECT rowid FROM ${table} WHERE expires_at <= ? ORDER BY expires_at LIMIT 2000
    )`,
  ).bind(now)));
}
