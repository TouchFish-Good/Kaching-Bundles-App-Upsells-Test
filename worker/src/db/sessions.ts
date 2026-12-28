import { decryptToken, encryptToken } from '../crypto';

export type ShoplineSession = {
  handle: string;
  storeId?: string;
  installedAt?: string;
  accessToken: string;
  refreshToken: string;
  scope: string;
  expiresAt: string;
  installed: boolean;
};

type SessionRow = {
  handle: string;
  store_id: string | null;
  created_at: string;
  access_token_ciphertext: string;
  refresh_token_ciphertext: string;
  scope: string;
  expires_at: string;
  installed: number;
  updated_at: string;
};

// Legacy installations may lack one identity record. If both are present they
// must agree. Never resolve a historical handle to a different merchant.
const consistentSession = `NOT EXISTS (
  SELECT 1 FROM admin_stores a WHERE
    (a.handle = s.handle AND (a.store_id <> s.store_id OR (s.installed = 1 AND a.status <> 'installed')))
    OR (a.store_id = s.store_id AND a.handle <> s.handle)
)`;

export class D1SessionStore {
  constructor(
    private readonly database: D1Database,
    private readonly encryptionKey: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async get(handle: string): Promise<ShoplineSession | null> {
    const row = await this.database
      .prepare(`SELECT handle, store_id, created_at, access_token_ciphertext, refresh_token_ciphertext, scope, expires_at, installed, updated_at
        FROM shopline_sessions s WHERE handle = ? AND ${consistentSession}`)
      .bind(handle)
      .first<SessionRow>();
    if (!row) return null;

    const [accessToken, refreshToken] = await Promise.all([
      decryptToken(this.encryptionKey, handle, row.access_token_ciphertext),
      decryptToken(this.encryptionKey, handle, row.refresh_token_ciphertext),
    ]);

    return {
      handle: row.handle,
      storeId: row.store_id ?? undefined,
      installedAt: row.created_at,
      accessToken,
      refreshToken,
      scope: row.scope,
      expiresAt: row.expires_at,
      installed: row.installed === 1,
    };
  }

  async listInstalled(input: { limit: number; offset: number }): Promise<{ total: number; sessions: ShoplineSession[] }> {
    const limit = Math.max(1, Math.min(input.limit, 100));
    const offset = Math.max(0, input.offset);
    const [count, rows] = await Promise.all([
      this.database.prepare(`SELECT count(*) AS total FROM shopline_sessions s WHERE installed = 1 AND ${consistentSession}`).first<{ total: number }>(),
      this.database.prepare(`SELECT handle, store_id, created_at, access_token_ciphertext, refresh_token_ciphertext, scope, expires_at, installed, updated_at
        FROM shopline_sessions s WHERE installed = 1 AND ${consistentSession} ORDER BY handle ASC LIMIT ? OFFSET ?`).bind(limit, offset).all<SessionRow>(),
    ]);
    const sessions = await Promise.all(rows.results.map(async (row) => {
      const [accessToken, refreshToken] = await Promise.all([
        decryptToken(this.encryptionKey, row.handle, row.access_token_ciphertext),
        decryptToken(this.encryptionKey, row.handle, row.refresh_token_ciphertext),
      ]);
      return { handle: row.handle, storeId: row.store_id ?? undefined, installedAt: row.created_at, accessToken, refreshToken, scope: row.scope, expiresAt: row.expires_at, installed: true };
    }));
    return { total: Number(count?.total ?? 0), sessions };
  }

  async getActiveStoreIdentity(handle: string): Promise<{ storeId: string; handle: string } | null> {
    const row = await this.database.prepare(`SELECT a.store_id, s.handle FROM shopline_sessions s
      JOIN admin_stores a ON a.handle = s.handle AND a.status = 'installed'
      WHERE s.handle = ? AND s.installed = 1 AND ${consistentSession}`).bind(handle).first<{ store_id: string; handle: string }>();
    return row ? { storeId: row.store_id, handle: row.handle } : null;
  }

  async getInstalledHandleByStoreId(storeId: string): Promise<string | null> {
    const rows = await this.database.prepare(`SELECT DISTINCT s.handle FROM shopline_sessions s
      LEFT JOIN admin_stores a ON a.handle = s.handle AND a.status = 'installed'
      WHERE s.installed = 1 AND ${consistentSession} AND COALESCE(s.store_id, a.store_id) = ? LIMIT 2`)
      .bind(storeId).all<{ handle: string }>();
    return rows.results.length === 1 ? rows.results[0].handle : null;
  }

  async installationScope(handle: string): Promise<{ storeId: string | null; cacheKey: string } | null> {
    const row = await this.database.prepare(`SELECT s.created_at, COALESCE(s.store_id,
      (SELECT store_id FROM admin_stores WHERE handle = s.handle AND status = 'installed')) AS store_id
      FROM shopline_sessions s WHERE s.handle = ? AND s.installed = 1 AND ${consistentSession}`)
      .bind(handle).first<{ store_id: string | null; created_at: string }>();
    if (!row) return null;
    const storeId = row.store_id && /^\d+$/.test(row.store_id) ? row.store_id : null;
    return { storeId, cacheKey: JSON.stringify([handle, storeId, row.created_at]) };
  }

  async getInstalledStoreId(handle: string): Promise<string | null> {
    return (await this.installationScope(handle))?.storeId ?? null;
  }

  private async sessionStatement(session: ShoplineSession, timestamp: string) {
    const [accessTokenCiphertext, refreshTokenCiphertext] = await Promise.all([
      encryptToken(this.encryptionKey, session.handle, session.accessToken),
      encryptToken(this.encryptionKey, session.handle, session.refreshToken),
    ]);
    return this.database
      .prepare(`INSERT INTO shopline_sessions (
          handle, store_id, access_token_ciphertext, refresh_token_ciphertext, scope, expires_at, installed, created_at, updated_at
        ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM admin_stores WHERE (handle = ? AND store_id <> ?) OR (store_id = ? AND handle <> ?))
          AND NOT EXISTS (SELECT 1 FROM shopline_sessions WHERE handle = ? AND store_id IS NOT NULL AND store_id IS NOT ?)
        ON CONFLICT(handle) DO UPDATE SET
          store_id = excluded.store_id,
          access_token_ciphertext = excluded.access_token_ciphertext,
          refresh_token_ciphertext = excluded.refresh_token_ciphertext,
          scope = excluded.scope,
          expires_at = excluded.expires_at,
          installed = excluded.installed,
          created_at = CASE WHEN shopline_sessions.installed = 0 THEN excluded.created_at ELSE shopline_sessions.created_at END,
          updated_at = excluded.updated_at`)
      .bind(
        session.handle,
        session.storeId ?? null,
        accessTokenCiphertext,
        refreshTokenCiphertext,
        session.scope,
        session.expiresAt,
        session.installed ? 1 : 0,
        timestamp,
        timestamp,
        session.handle, session.storeId ?? null, session.storeId ?? null, session.handle,
        session.handle, session.storeId ?? null,
      );
  }

  async upsert(session: ShoplineSession): Promise<void> {
    const result = await (await this.sessionStatement(session, this.now().toISOString())).run();
    if (!result.meta.changes) throw new Error('Conflicting SHOPLINE store identity');
  }

  async install(session: ShoplineSession & { storeId: string }, at: string): Promise<void> {
    if (!session.installed) throw new Error('Inactive installation');
    const [result] = await this.database.batch([
      await this.sessionStatement(session, at),
      ...this.installationStatements({ ...session, at }, true),
    ]);
    if (!result.meta.changes) throw new Error('Conflicting SHOPLINE store identity');
  }

  async markUninstalled(handle: string): Promise<void> {
    await this.database
      .prepare('UPDATE shopline_sessions SET installed = 0, updated_at = ? WHERE handle = ?')
      .bind(this.now().toISOString(), handle)
      .run();
  }

  async recordInstallation(input: { storeId: string; handle: string; scope: string; at: string }): Promise<void> {
    await this.database.batch(this.installationStatements(input, false));
  }

  private installationStatements(input: { storeId: string; handle: string; scope: string; at: string }, requireSession: boolean) {
    if (!/^\d+$/.test(input.storeId) || !input.handle || !input.scope || Number.isNaN(Date.parse(input.at))) throw new Error('Invalid installation identity');
    // Both statements must be no-ops when the guarded session write was refused.
    const condition = requireSession
      ? 'EXISTS (SELECT 1 FROM shopline_sessions WHERE handle = ? AND store_id = ? AND installed = 1 AND updated_at = ?)'
      : '1';
    const check = requireSession ? [input.handle, input.storeId, input.at] : [];
    return [
      this.database.prepare(`INSERT INTO admin_installations (store_id, installed_at)
        SELECT ?, ? WHERE ${condition} AND NOT EXISTS (SELECT 1 FROM admin_stores WHERE store_id = ? AND status = 'installed')`)
        .bind(input.storeId, input.at, ...check, input.storeId),
      this.database.prepare(`INSERT INTO admin_stores (store_id, handle, scope, status, installed_at, updated_at)
        SELECT ?, ?, ?, 'installed', ?, ? WHERE ${condition}
        ON CONFLICT(store_id) DO UPDATE SET handle = excluded.handle, scope = excluded.scope, status = 'installed',
          installed_at = CASE WHEN admin_stores.status = 'installed' THEN admin_stores.installed_at ELSE excluded.installed_at END,
          updated_at = excluded.updated_at`)
        .bind(input.storeId, input.handle, input.scope, input.at, input.at, ...check),
    ];
  }

  async recordUninstalled(input: { handle: string; storeId: string; webhookId: string; topic: string; occurredAt: string }): Promise<void> {
    if (!input.handle || !/^\d+$/.test(input.storeId) || !input.webhookId || !input.topic || Number.isNaN(Date.parse(input.occurredAt))) throw new Error('Invalid uninstall event');
    await this.database.batch([
      this.database.prepare(`INSERT INTO webhook_events (webhook_id, shop_handle, topic, received_at)
        VALUES (?, ?, ?, ?) ON CONFLICT(webhook_id) DO NOTHING`)
        .bind(input.webhookId, input.handle, input.topic, input.occurredAt),
      this.database.prepare(`UPDATE shopline_sessions SET installed = 0, updated_at = ?
        WHERE handle = ? AND store_id = ? AND installed = 1 AND created_at <= ?`)
        .bind(input.occurredAt, input.handle, input.storeId, input.occurredAt),
      this.database.prepare(`UPDATE admin_stores SET status = 'uninstalled', updated_at = ?
        WHERE store_id = ? AND handle = ? AND status = 'installed' AND installed_at <= ?`)
        .bind(input.occurredAt, input.storeId, input.handle, input.occurredAt),
      this.database.prepare(`UPDATE admin_installations SET uninstalled_at = ?
        WHERE store_id = ? AND uninstalled_at IS NULL AND EXISTS (
          SELECT 1 FROM admin_stores WHERE store_id = ? AND status = 'uninstalled' AND updated_at = ?
        )`)
        .bind(input.occurredAt, input.storeId, input.storeId, input.occurredAt),
    ]);
  }

  async updateRefreshed(previous: ShoplineSession, refreshed: ShoplineSession): Promise<boolean> {
    if (previous.handle !== refreshed.handle || previous.storeId !== refreshed.storeId || previous.installedAt !== refreshed.installedAt) return false;
    const [accessTokenCiphertext, refreshTokenCiphertext] = await Promise.all([
      encryptToken(this.encryptionKey, refreshed.handle, refreshed.accessToken),
      encryptToken(this.encryptionKey, refreshed.handle, refreshed.refreshToken),
    ]);
    const result = await this.database.prepare(`UPDATE shopline_sessions SET
      access_token_ciphertext = ?, refresh_token_ciphertext = ?, scope = ?, expires_at = ?, updated_at = ?
      WHERE handle = ? AND installed = 1 AND expires_at = ? AND store_id IS ? AND created_at = ?`)
      .bind(accessTokenCiphertext, refreshTokenCiphertext, refreshed.scope, refreshed.expiresAt, this.now().toISOString(), previous.handle, previous.expiresAt, previous.storeId ?? null, previous.installedAt ?? null)
      .run();
    return (result.meta.changes ?? 0) === 1;
  }
}
