import { offerDraft } from './helpers/offers';
import { waitOnExecutionContext, env, createExecutionContext } from 'cloudflare:test';
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hmacHex } from '../src/crypto';
import { applyMigrations } from '../src/db/migrate';
import { D1CampaignRepository } from '../src/db/campaigns';
import { D1SessionStore } from '../src/db/sessions';
import { D1SubscriptionRepository } from '../src/db/subscriptions';
import type { AuthContext } from '../src/auth/session';
import type { Env } from '../src/env';
import { registerCampaignRoutes } from '../src/routes/campaigns';

const key = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY';
const secret = 'replacement-route-secret';
const testEnv = {
  ...(env as Env),
  SHOPLINE_APP_KEY: 'replacement-route-key',
  SHOPLINE_APP_SECRET: secret,
  TOKEN_ENCRYPTION_KEY: key,
  now: () => Date.parse('2026-10-27T00:00:00.000Z'),
} as Env;

function base64Url(value: string): string {
  return btoa(value).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function jwt(): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({ aud: 'replacement-route-key', handle: 'replacement-shop', exp: 1_900_000_000 }),
  );
  const signature = base64Url(
    await hmacHex(btoa(secret), `${header}.${payload}`).then((hex) =>
      String.fromCharCode(...(hex.match(/.{2}/g) ?? []).map((part) => Number.parseInt(part, 16))),
    ),
  );
  return `${header}.${payload}.${signature}`;
}

function campaignApp() {
  const app = new Hono<{ Bindings: Env; Variables: { auth: AuthContext } }>();
  registerCampaignRoutes(app);
  return app;
}

describe('offer campaign list actions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  beforeEach(async () => {
    await applyMigrations(testEnv.DB);
    await testEnv.DB.batch([
      testEnv.DB.prepare('DELETE FROM quantity_breaks_campaign_operations'),
      testEnv.DB.prepare('DELETE FROM quantity_breaks_campaign_operation_batches'),
      testEnv.DB.prepare('DELETE FROM quantity_breaks_staged_updates'),
      testEnv.DB.prepare('DELETE FROM quantity_breaks_publications'),
      testEnv.DB.prepare('DELETE FROM quantity_breaks_campaigns'),
      testEnv.DB.prepare('DELETE FROM quantity_breaks_shop_locks'),
    ]);
    await new D1SessionStore(testEnv.DB, key).upsert({
      handle: 'replacement-shop',
      accessToken: 'access',
      refreshToken: 'refresh',
      scope: 'write_discounts',
      expiresAt: '2030-01-01T00:00:00.000Z',
      installed: true,
    });
    await new D1SubscriptionRepository(testEnv.DB).writeEntitlement({
      appKey: testEnv.SHOPLINE_APP_KEY,
      handle: 'replacement-shop',
      state: 'active',
      featureKeys: ['quantity_breaks_access'],
      activeSubscriptionId: 'active-subscription',
      activeSpuKey: 'ultra',
      validFrom: null,
      validUntil: null,
      graceUntil: null,
      autoRecurring: true,
      absenceConfirmations: 0,
    });
  });

  const shop = 'replacement-shop';
  const bindings = {
    ...testEnv,
    SHOPLINE_PRODUCT_DISCOUNT_FUNCTION_ID: 'test-function',
    SHOPLINE_OFFER_FUNCTION_CAPABILITIES: JSON.stringify({
      [shop]: {
        functionId: 'test-function',
        protocol: 'gift-bundles-v1',
        skuIsVariantId: true,
        lineTotalTargets: true,
      },
    }),
  };
  let repo: D1CampaignRepository;
  beforeEach(() => {
    repo = new D1CampaignRepository(testEnv.DB);
  });
  let indexed: string[];
  async function setup(bad = 'C', switchLate = false, failRollback = false) {
    indexed = [];
    const ops: string[] = [];
    let catalog = 0,
      meta: any = null;
    for (const id of ['A', 'B', 'C']) {
      const draft = offerDraft();
      draft.id = id;
      draft.name = id;
      draft.status = 'draft';
      draft.scope.productIds = ['main-' + id];
      draft.gifts!.items[0].productId = 'gift-' + id;
      draft.gifts!.items[0].allowedVariantIds = ['variant-' + id];
      if (id === 'B') delete draft.gifts;
      if (bad === 'future' && id === 'A') draft.startsAt = '2027-02-12T00:00:00.000Z';
      await repo.save(shop, draft, 0);
      const pub = await repo.beginPublication(shop, id, 1, 'publish');
      await repo.finishPublication(shop, id, 1, 'publish', id + '-discount', pub.owner);
      if (id === 'C') {
        const p = await repo.beginPublication(shop, id, 2, 'pause');
        await repo.finishPublication(shop, id, 2, 'pause', id + '-discount', p.owner);
      }
    }
    let reads = 0;
    const active = new Set(['A', 'B']);
    let deleted = false,
      created = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init: any = {}) => {
        const url = new URL(String(input)),
          path = url.pathname;
        if (path.endsWith('/products/products.json')) {
          const ids = url.searchParams.get('ids')!.split(',');
          if (ids.some((i) => i.startsWith('gift-'))) {
            catalog++;
            ops.push('catalog:' + ids.join(','));
          }
          return Response.json({
            products: ids.map((id) => ({
              id,
              handle: id,
              variants: [
                {
                  id:
                    id === 'gift-' + bad && (!switchLate || catalog > 1) ? 'changed' : id.replace('gift-', 'variant-'),
                  product_id: id,
                },
              ],
            })),
          });
        }
        if (path.endsWith('/sales/discount_app.json') && ++reads > 1 && bad === 'reactivated') active.add('C');
        if (path.endsWith('/sales/discount_app.json'))
          return Response.json({
            discount_apps: ['A', 'B', ...(deleted ? [] : ['C']), ...(created ? ['D'] : [])].map((id) => ({
              app_discount_id: id + '-discount',
              status: active.has(id) || id === 'D' ? 'active' : 'expired',
              node_id: 'gid://shopline/DiscountAutomaticNode/' + id + '-discount',
            })),
          });
        if (path.endsWith('/currency/currencies.json'))
          return Response.json({ currencies: [{ currency: 'USD', enabled: true }] });
        if (path.includes('/metafields')) {
          if (init.method === 'POST' || init.method === 'PUT') {
            if (failRollback && meta) {
              failRollback = false;
              return new Response(null, { status: 503 });
            }
            ops.push('index-write');
            meta = {
              id: '101',
              namespace: 'qb_test_offers',
              key: 'catalog_v1',
              owner_resource: 'shop',
              type: 'json',
              ...JSON.parse(init.body).metafield,
            };
            indexed = meta.value.entries.map((entry: {campaignId:string}) => entry.campaignId);
            return Response.json({ metafield: meta });
          }
          return Response.json({ metafields: meta ? [meta] : [] });
        }
        if (init.method === 'DELETE') {
          deleted = true;
          ops.push('DELETE');
          return new Response(null, { status: 204 });
        }
        if (init.method === 'POST') {
          ops.push('POST');
          if (bad === 'rejected') return new Response(null, {status: 422});
          created = true;
          return Response.json({ app_discount_id: 'D-discount' });
        }
        if (init.method === 'PUT') {
          ops.push('PUT');
          const id = path.split('/').at(-1)![0];
          active.delete(id);
          return Response.json({ app_discount_id: id + '-discount' });
        }
        throw new Error(path);
      }),
    );
    return ops;
  }
  async function batch(ids: string[], status = 'active') {
    const ctx = createExecutionContext();
    const campaigns = await Promise.all(
      ids.map(async (id) => ({ id, expectedRevision: (await repo.get(shop, id))?.revision ?? 3 })),
    );
    const r = await campaignApp().fetch(
      new Request(
        'https://example.com/api/quantity-breaks/campaigns/batch-' + (status === 'delete' ? 'delete' : 'status'),
        {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + (await jwt()), 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, campaigns }),
        },
      ),
      bindings,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    const body: any = await r.json();
    expect(r.status).toBeLessThan(300);
    return body.results;
  }
  async function refresh() {
    const r = await campaignApp().fetch(
      new Request('https://example.com/api/quantity-breaks/campaigns', {
        headers: { Authorization: 'Bearer ' + (await jwt()) },
      }),
      bindings,
      createExecutionContext(),
    );
    return ((await r.json()) as any).campaigns;
  }

  it('activates C even when A has a missing variant, without republishing A or B', async () => {
    const ops = await setup('A');
    expect(await batch(['A', 'B', 'C'])).toMatchObject([
      { outcome: 'already_active' },
      { outcome: 'already_active' },
      { outcome: 'activated' },
    ]);
    expect(ops.filter((op) => op === 'POST')).toHaveLength(1);
  });
  it.each([false, true])('keeps the old record when the candidate SKU is missing, late=%s', async (late) => {
    const ops = await setup('C', late);
    expect(await batch(['C'])).toMatchObject([
      { id: 'C', outcome: 'failed', offerIssue: { productId: 'gift-C', variantIds: ['variant-C'], kind: 'gifts' } },
    ]);
    expect(ops).not.toContain('DELETE');
    expect(ops).not.toContain('POST');
    expect(await repo.getPublication(shop, 'C')).toMatchObject({ state: 'paused', discountId: 'C-discount' });
    expect(await repo.list(shop)).toHaveLength(3);
    if (late) expect(indexed).toEqual(['A']);
  });
  it('retries failed catalog rollback on a later list read without repeating discount writes', async () => {
    const ops = await setup('C', true, true);
    expect(await batch(['C'])).toMatchObject([{ outcome: 'failed' }]);
    expect(indexed).toHaveLength(2);
    await refresh();
    expect(indexed).toEqual(['A']);
    expect(ops).not.toContain('POST');
    expect(ops).not.toContain('DELETE');
  });
  it('repairs a failed rollback even if the old platform ID was already removed', async () => {
    const ops = await setup('rejected', false, true);
    expect(await batch(['C'])).toMatchObject([{ outcome: 'failed' }]);
    expect(await repo.getPublication(shop, 'C')).toMatchObject({ state: 'removed', discountId: null });
    await refresh();
    expect(indexed).toEqual(['A']);
    expect(ops.filter(op => op === 'DELETE')).toHaveLength(1);
    expect(ops.filter(op => op === 'POST')).toHaveLength(1);
  });
  it('disables a stale offer and keeps it disabled on later reads', async () => {
    await setup('A');
    expect(await batch(['A', 'B', 'C'], 'paused')).toMatchObject([
      { outcome: 'paused' },
      { outcome: 'paused' },
      { outcome: 'already_paused' },
    ]);
    expect((await refresh()).find((c: any) => c.id === 'A')).toMatchObject({ platformStatus: 'paused' });
    expect(await batch(['C'])).toMatchObject([{ outcome: 'activated' }]);
  });
  it.each(['delete', 'active'])('does not delete a reactivated discount during %s', async (action) => {
    const ops = await setup('reactivated');
    await batch(['C'], action);
    expect(ops).not.toContain('DELETE');
    expect(ops).not.toContain('POST');
    expect(await repo.get(shop, 'C')).not.toBeNull();
    expect((await refresh()).find((c: any) => c.id === 'C')).toMatchObject({ platformStatus: 'active' });
    expect(indexed).toEqual(['A', 'C']);
  });
  it('deletes only the expired item even when its SKU is missing', async () => {
    const ops = await setup('C');
    expect(await batch(['A', 'B', 'C'], 'delete')).toMatchObject([
      { outcome: 'requires_pause' },
      { outcome: 'requires_pause' },
      { outcome: 'queued' },
    ]);
    expect(ops).toEqual(['DELETE']);
    expect(await repo.get(shop, 'C')).toBeNull();
    expect(await repo.list(shop)).toHaveLength(2);
  });
  it('cancels a future campaign and confirms its status', async () => {
    await setup('future');
    expect(await batch(['A'], 'paused')).toMatchObject([{ outcome: 'pausing' }]);
    expect((await refresh()).find((c: any) => c.id === 'A')).toMatchObject({ platformStatus: 'paused' });
  });
});
