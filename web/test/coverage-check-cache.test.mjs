import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('coverage keys normalize IDs and isolate context, scope and effective schedule', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { coverageContextKey: context, coverageRequestKey: key } = await vite.ssrLoadModule('/src/prototype/coverage-check-cache.ts');
    const largeId = '16077565423338447209343770';
    const campaign = { id: 'c1', revision: 1, status: 'Active', name: 'One', scope: { kind: 'products', productIds: ['b', largeId, 'a'] } };
    const candidate = { id: 'edit', scope: campaign.scope, startsAt: '2027-01-01', endsAt: 'ignored', neverExpires: true };
    const ctx = context('store-1', 'edit', [campaign, { id: 'c2' }]);
    assert.equal(ctx, context('store-1', 'edit', [{ id: 'c2' }, { ...campaign, scope: { ...campaign.scope, productIds: ['a', 'b', largeId, 'a'] } }]));
    assert.match(key(ctx, candidate), new RegExp(largeId));
    assert.equal(key(ctx, candidate), key(ctx, { ...candidate, scope: { ...campaign.scope, productIds: ['a', largeId, 'b', 'a'] }, endsAt: 'also ignored' }));
    for (const changed of [
      { ...candidate, scope: { kind: 'collections', collectionIds: ['a'] } },
      { ...candidate, scope: { ...campaign.scope, excludedProductIds: ['a'] } },
      { ...candidate, startsAt: '2027-01-02' },
      { ...candidate, neverExpires: false, endsAt: '2027-02-01' },
    ]) assert.notEqual(key(ctx, candidate), key(ctx, changed));
    assert.notEqual(ctx, context('store-2', 'edit', [campaign, { id: 'c2' }]));
    assert.notEqual(ctx, context('store-1', 'edit-2', [campaign, { id: 'c2' }]));
    for (const update of [{ status: 'Expired' }, { revision: 2 }, { name: 'Renamed' }, { scope: { kind: 'products', productIds: ['z'] } }]) {
      assert.notEqual(ctx, context('store-1', 'edit', [{ ...campaign, ...update }, { id: 'c2' }]));
    }
  } finally { await vite.close(); }
});

test('coverage cache expires without sliding, excludes unverified and bounds editor memory', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { createCoverageCheckCache } = await vite.ssrLoadModule('/src/prototype/coverage-check-cache.ts');
    let now = 0;
    const cache = createCoverageCheckCache(() => now);
    const snapshot = { state: 'clear', conflicts: [], priorityNotices: [] };
    cache.set('one', snapshot);
    now = 29_999;
    assert.deepEqual(cache.get('one'), snapshot);
    now = 30_000;
    assert.equal(cache.get('one'), undefined);
    cache.set('bad', { ...snapshot, state: 'unverified' });
    assert.equal(cache.get('bad'), undefined);
    for (let i = 0; i < 21; i++) cache.set(String(i), snapshot);
    assert.equal(cache.get('0'), undefined);
    assert.deepEqual(cache.get('1'), snapshot);
    cache.delete('1');
    assert.equal(cache.get('1'), undefined);
    cache.clear();
    assert.equal(cache.get('20'), undefined);
    assert.equal(createCoverageCheckCache().get('20'), undefined, 'new editor has no inherited cache');
  } finally { await vite.close(); }
});
