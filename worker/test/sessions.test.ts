import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { D1SessionStore } from '../src/db/sessions';
import { applyMigrations } from '../src/db/migrate';
import type { Env } from '../src/env';

const testKey = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY';

describe('D1 session store', () => {
  it('encrypts both SHOPLINE tokens before persisting them', async () => {
    const database = (env as Env).DB;
    await applyMigrations(database);
    const store = new D1SessionStore(database, testKey);

    await store.upsert({
      handle: 'alpha',
      accessToken: 'access-secret',
      refreshToken: 'refresh-secret',
      scope: 'read_products',
      expiresAt: '2030-01-01T00:00:00.000Z',
      installed: true,
    });

    const row = await database
      .prepare('SELECT access_token_ciphertext, refresh_token_ciphertext FROM shopline_sessions WHERE handle = ?')
      .bind('alpha')
      .first<{ access_token_ciphertext: string; refresh_token_ciphertext: string }>();

    expect(row?.access_token_ciphertext).not.toContain('access-secret');
    expect(row?.refresh_token_ciphertext).not.toContain('refresh-secret');
    await expect(store.get('alpha')).resolves.toMatchObject({
      handle: 'alpha',
      accessToken: 'access-secret',
      refreshToken: 'refresh-secret',
      installed: true,
    });
  });

  it('marks an installed store as uninstalled without deleting its audit row', async () => {
    const database = (env as Env).DB;
    await applyMigrations(database);
    const store = new D1SessionStore(database, testKey);
    await store.upsert({
      handle: 'beta',
      accessToken: 'access',
      refreshToken: 'refresh',
      scope: 'read_products',
      expiresAt: '2030-01-01T00:00:00.000Z',
      installed: true,
    });

    await store.markUninstalled('beta');

    await expect(store.get('beta')).resolves.toMatchObject({ installed: false });
  });

  it('returns only installed sessions in stable pages for subscription webhook backfill', async () => {
    const database = (env as Env).DB;
    await applyMigrations(database);
    await database.prepare('DELETE FROM shopline_sessions').run();
    const store = new D1SessionStore(database, testKey);
    await Promise.all([
      store.upsert({ handle: 'alpha', accessToken: 'access-a', refreshToken: 'refresh-a', scope: 'read_products', expiresAt: '2030-01-01T00:00:00.000Z', installed: true }),
      store.upsert({ handle: 'beta', accessToken: 'access-b', refreshToken: 'refresh-b', scope: 'read_products', expiresAt: '2030-01-01T00:00:00.000Z', installed: true }),
      store.upsert({ handle: 'gamma', accessToken: 'access-c', refreshToken: 'refresh-c', scope: 'read_products', expiresAt: '2030-01-01T00:00:00.000Z', installed: false }),
    ]);

    await expect(store.listInstalled({ limit: 1, offset: 1 })).resolves.toEqual({
      total: 2,
      sessions: [expect.objectContaining({ handle: 'beta', accessToken: 'access-b', installed: true })],
    });
  });
});

describe('stable tenant identity', () => {
  const database = (env as Env).DB;
  const store = new D1SessionStore(database, testKey);
  const session = { handle: 'tenant-a', storeId: '103', accessToken: 'a', refreshToken: 'r', scope: 'read_products', expiresAt: '2030-01-01T00:00:00.000Z', installed: true };
  it('cannot rebind an uninstalled handle or refresh a different session', async () => {
    await applyMigrations(database);
    await store.upsert(session);
    await store.markUninstalled(session.handle);
    await expect(store.upsert({ ...session, storeId: '104', accessToken: 'b' })).rejects.toThrow();
    expect(await store.getInstalledStoreId(session.handle)).toBeNull();
    await store.upsert(session);
    await expect(store.updateRefreshed(session, { ...session, handle: 'tenant-b' })).resolves.toBe(false);
    expect(await store.get(session.handle)).toMatchObject({ accessToken: 'a' });
  });

  it('rejects an old token refresh after a different installation takes the handle', async () => {
    await applyMigrations(database);
    await store.upsert(session);
    const old = (await store.get(session.handle))!;
    await database.prepare('DELETE FROM shopline_sessions WHERE handle = ?').bind(session.handle).run();
    await store.upsert({ ...session, storeId: '104', accessToken: 'new' });
    expect(await store.updateRefreshed(old, { ...old, accessToken: 'old-refresh' })).toBe(false);
    expect(await store.get(session.handle)).toMatchObject({ accessToken: 'new' });
  });

  it('allows the same store to reinstall but refuses a different store on its handle', async () => {
    await applyMigrations(database);
    await store.install(session, '2026-11-01T00:00:00Z');
    await store.recordUninstalled({ handle: session.handle, storeId: '103', webhookId: 'remove-103',
      topic: 'apps/installed_uninstalled', occurredAt: '2026-11-02T00:00:00Z' });
    await expect(store.install({ ...session, storeId: '104' }, '2026-11-03T00:00:00Z')).rejects.toThrow();
    expect(await store.getInstalledStoreId(session.handle)).toBeNull();
    await store.install(session, '2026-11-04T00:00:00Z');
    expect(await store.getActiveStoreIdentity(session.handle)).toMatchObject({storeId: '103'});
  });

  it('rolls back the session when recording the installation fails', async () => {
    await applyMigrations(database);
    await database.prepare("CREATE TRIGGER fail_install BEFORE INSERT ON admin_stores BEGIN SELECT RAISE(ABORT, 'install failed'); END").run();
    try {
      await expect(store.install(session, '2026-12-01T00:00:00.000Z')).rejects.toThrow('install failed');
      expect(await store.get(session.handle)).toBeNull();
    } finally { await database.prepare('DROP TRIGGER fail_install').run(); }
  });

  it('fails closed on conflicting historical store identities in both lookup directions', async () => {
    await applyMigrations(database);
    await store.upsert(session);
    await store.recordInstallation({ ...session, at: '2026-12-01T00:00:00.000Z' });
    await database.prepare("UPDATE shopline_sessions SET store_id = '104' WHERE handle = 'tenant-a'").run();
    expect(await store.getInstalledStoreId(session.handle)).toBeNull();
    expect(await store.getInstalledHandleByStoreId('104')).toBeNull();
    expect(await store.getActiveStoreIdentity(session.handle)).toBeNull();
    expect(await store.get(session.handle)).toBeNull();
    expect((await store.listInstalled({limit: 100, offset: 0})).sessions).not.toContainEqual(expect.objectContaining({handle: session.handle}));
  });
});
