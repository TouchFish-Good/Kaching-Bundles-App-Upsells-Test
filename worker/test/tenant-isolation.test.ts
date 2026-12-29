import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import worker from '../src';
import { applyMigrations } from '../src/db/migrate';
import { D1CampaignRepository } from '../src/db/campaigns';
import { D1SessionStore } from '../src/db/sessions';
import { D1SubscriptionRepository } from '../src/db/subscriptions';

import { offerDraft } from './helpers/offers';
import { hmacHex } from '../src/crypto';
import type { Env } from '../src/env';
const bindings = {
  ...(env as Env),
  SHOPLINE_MAIN_LINE_ELIGIBILITY_ENABLED: 'true',
  SHOPLINE_APP_KEY: 'offers-app',
  SHOPLINE_APP_SECRET: 'offers-test',
  TOKEN_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY',
};
import { resolveStorefrontCollections } from '../src/services/storefront-collections';

const shops = ['alpha', 'beta'];
const sign = async (handle: string) => {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  const head = encode({ alg: 'HS256', typ: 'JWT' }),
    payload = encode({ handle, aud: bindings.SHOPLINE_APP_KEY, exp: Math.floor(Date.now() / 1000) + 3600 });
  const signature = await hmacHex(btoa(bindings.SHOPLINE_APP_SECRET), head + '.' + payload);
  const signed = btoa(String.fromCharCode(...signature.match(/.{2}/g)!.map((part) => parseInt(part, 16))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return 'Bearer ' + head + '.' + payload + '.' + signed;
};
const call = (path: string, params: RequestInit = {}) =>
  worker.fetch(new Request('https://example.test' + path, params), bindings, createExecutionContext());
const setup = async (shop: string, index: number) => {
  await new D1SessionStore(bindings.DB, bindings.TOKEN_ENCRYPTION_KEY).upsert({
    handle: shop,
    storeId: String(100 + index),
    installed: true,
    accessToken: 'fake-' + shop,
    refreshToken: 'fake',
    scope: 'read_products',
    expiresAt: '2099-01-01T00:00:00Z',
  });
  await new D1SubscriptionRepository(bindings.DB).writeEntitlement({
    appKey: bindings.SHOPLINE_APP_KEY,
    handle: shop,
    state: 'active',
    featureKeys: ['quantity_breaks_access'],
    activeSubscriptionId: 'sub-' + shop,
    activeSpuKey: 'ultra',
    validFrom: null,
    validUntil: null,
    graceUntil: null,
    autoRecurring: true,
    absenceConfirmations: 0,
  });
  const repo = new D1CampaignRepository(bindings.DB);
  const c = offerDraft();
  c.status = 'draft';
  c.name = 'name-' + shop;
  await repo.save(shop, c, 0);
  const lease = await repo.beginPublication(shop, c.id, 1, 'publish');
  await repo.finishPublication(shop, c.id, 1, 'publish', 'discount-' + shop, lease.owner);
};
beforeEach(async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 500 })),
  );
  await applyMigrations(bindings.DB);
});
afterEach(() => vi.unstubAllGlobals());
const path = '/public/quantity-breaks/campaign';
const previewPath = '/api/quantity-breaks/offer-preview';
it('same IDs and locale, JWT-bound PUT and GET; parallel market, widget and badges by handle and by store id', async () => {
  await Promise.all(shops.map(setup));
  const mock = vi.fn(async (input: string) => {
    const shop = new URL(input).hostname.split('.')[0];
    return Response.json({ markets: [{ market_id: 'market-' + shop, enabled: true, regions: [{ code: 'US' }] }] });
  });
  vi.stubGlobal('fetch', mock);
  await Promise.all(
    shops.map(async (shop, i) => {
      const headers = { Authorization: await sign(shop), 'Content-Type': 'application/json' };
      const route = '/api/quantity-breaks/translations/fr?shop=' + shops[1 - i];
      const translations = { 'widget.title': 'title-' + shop };
      expect((await call(route, { method: 'PUT', headers, body: JSON.stringify(translations) })).status).toBe(200);
      expect(await (await call(route, { headers })).json()).toMatchObject({ translations });
    }),
  );
  for (const mode of ['handle', 'id'])
    await Promise.all(
      shops.map(async (shop, i) => {
        const query =
          (mode === 'handle' ? 'shop=' + shop : 'themeVersion=2.1&shopId=' + (100 + i)) +
          '&clientFeatures=gift-bundles-v1&productId=main&locale=fr&countryCode=US';
        const res = await call(path + '?' + query);
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({
          campaign: {
            name: 'name-' + shop,
            marketId: 'market-' + shop,
            shopHandle: shop,
            widgetTitle: 'title-' + shop,
          },
        });
        expect(await (await call('/public/quantity-breaks/cart-badges?' + query)).json()).toMatchObject({
          discountIds: ['discount-' + shop],
        });
      }),
    );
  expect(mock).toHaveBeenCalledTimes(2);
});
it('one shop cannot take all pending collection lookups', async () => {
  await Promise.all(shops.map(setup));
  const repo = new D1CampaignRepository(bindings.DB);
  const c = offerDraft();
  c.id = 'category';
  c.status = 'draft';
  c.gifts = undefined;
  c.scope = {
    kind: 'collections',
    collectionIds: ['cat'],
    resolvedProductIds: ['old-product'],
    excludedProductIds: [],
  };
  await repo.save('beta', c, 0);
  const lease = await repo.beginPublication('beta', c.id, 1, 'publish', ['old-product']);
  await repo.finishPublication('beta', c.id, 1, 'publish', 'cat-discount', lease.owner);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.hostname.startsWith('alpha.')) await new Promise((r) => setTimeout(r, 500));
      return Response.json({ collects: [{ collection_id: 'cat', product_id: url.searchParams.get('product_id') }] });
    }),
  );
  const beta = () => call(path + '?shopId=101&themeVersion=2.1&productId=id0&clientFeatures=gift-bundles-v1');
  const pending = Array.from({ length: 16 }, (_, i) =>
    resolveStorefrontCollections('alpha', 'id' + i, bindings, true).catch(() => []),
  );
  const result = await beta();
  await Promise.all(pending);
  expect(result.status).toBe(200);
  expect((await beta()).status).toBe(200);
}, 18000);
it('shared IP + route: alpha uses final slot and beta retains its quota for campaign and authenticated preview routes', async () => {
  await Promise.all(shops.map(setup));
  for (const route of [path, previewPath]) {
    const headers = { 'CF-Connecting-IP': '192.0.2.10' };

    const params = () => (route === path ? {} : { method: 'POST', body: '{}' });
    const hit = async (shop: string) =>
      call(route + '?shop=' + shop + '&productId=main', {
        ...params(),
        headers: { ...headers, Authorization: await sign(shop) },
      });
    expect((await hit('alpha')).status).toBe(route === path ? 200 : 400);
    await bindings.DB.prepare('UPDATE public_rate_limits SET request_count=600').run();
    expect((await hit('alpha')).status).toBe(429);
    expect((await hit('beta')).status).toBe(route === path ? 200 : 400);
  }
});
it('concurrent authenticated creation/edit of same id and identical product IDs', async () => {
  await Promise.all(shops.map(setup));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const shop = new URL(input).hostname.split('.')[0];
      return Response.json({ products: [{ id: 'p', handle: 'product-' + shop }] });
    }),
  );
  for (const revision of [0, 1])
    await Promise.all(
      shops.map(async (shop, i) => {
        const route = '/api/quantity-breaks/campaigns' + (revision ? '/same' : '') + '?shop=' + shops[1 - i];
        const campaign = {
          ...offerDraft(),
          id: 'same',
          gifts: undefined,
          name: shop + '-' + revision,
          status: 'draft',
          scope: { kind: 'products', productIds: ['p'], excludedProductIds: [] },
        };
        const res = await call(route, {
          headers: { Authorization: await sign(shop), 'Content-Type': 'application/json' },
          method: revision ? 'PUT' : 'POST',
          body: JSON.stringify({ campaign, expectedRevision: revision }),
        });
        const data = (await res.json()) as { campaign: { name: string } };
        expect(res.status, JSON.stringify(data)).toBe(revision ? 200 : 201);
        expect(data.campaign.name).toBe(campaign.name);
      }),
    );
  for (const shop of shops)
    expect(await new D1CampaignRepository(bindings.DB).get(shop, 'same')).toMatchObject({
      name: shop + '-1',
      revision: 2,
      scope: { productHandles: { p: 'product-' + shop } },
    });
});
it('authenticated offer previews same product + variant IDs, one store throttled, other healthy', async () => {
  await Promise.all(shops.map(setup));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const shop = new URL(input).hostname.split('.')[0];
      if (shop === 'alpha') return new Response(null, { status: 429, headers: { 'Retry-After': '3' } });
      if (input.includes('products/products.json'))
        return Response.json({
          products: [
            { id: 'p', handle: shop + '-p', title: shop + ' product', variants: [{ id: 'v', product_id: 'p' }] },
          ],
        });
      if (input.includes('/currency/')) return Response.json({ currencies: [{ currency: 'USD', enabled: true }] });
      if (input.includes('markets.json'))
        return Response.json({ markets: [{ id: 'primary', primary: true, enabled: true }] });
      return Response.json({
        data: {
          productVariant: {
            id: 'gid://shopline/ProductVariant/v',
            productId: 'gid://shopline/Product/p',
            availableForSale: true,
            price: '1.00',
          },
        },
      });
    }),
  );
  await Promise.all(
    shops.map(async (shop, i) => {
      const res = await call(previewPath + '?shop=' + shops[1 - i], {
        method: 'POST',
        headers: { Authorization: await sign(shop), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selection: [{ productId: 'p', variantIds: ['v'] }],
          marketId: 'primary',
          currencyCode: 'USD',
          revision: 'draft',
        }),
      });
      expect(res.status).toBe(i ? 200 : 429);
      if (i)
        expect(await res.json()).toMatchObject({
          products: [{ title: 'beta product', variants: [{ available: true }] }],
        });
    }),
  );
});
it('does not serve legacy campaign display after uninstall even with an active entitlement', async () => {
  await setup('alpha', 0);
  const url = path + '?shop=alpha&productId=main';
  expect((await call(url)).status).toBe(200);
  await new D1SessionStore(bindings.DB, bindings.TOKEN_ENCRYPTION_KEY).markUninstalled('alpha');
  expect((await call(url)).status).toBe(404);
});

it('does not reuse cached market or category data after a completed purge and a new installation', async () => {
  const db = bindings.DB;
  await setup('returning', 1);
  let activeId = '101';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) =>
      input.includes('/markets.json')
        ? Response.json({ markets: [{ market_id: activeId, enabled: true, regions: [{ code: 'US' }] }] })
        : Response.json({ collects: [{ collection_id: activeId, product_id: 'same-product' }] }),
    ),
  );
  const read = async () => {
    const response = await call(path + '?shop=returning&productId=main&countryCode=US&clientFeatures=gift-bundles-v1');
    const body = (await response.json()) as { campaign: { marketId: string } };
    const groups = await resolveStorefrontCollections('returning', 'same-product', bindings, true);
    return [body.campaign.marketId, ...groups];
  };
  expect(await read()).toEqual(['101', '101']);
  // Replace the installation between two reads inside the original cache TTL.
  await db.batch([
    db.prepare("DELETE FROM quantity_breaks_publications WHERE shop_handle = 'returning'"),
    db.prepare("DELETE FROM quantity_breaks_campaigns WHERE shop_handle = 'returning'"),
    db.prepare("DELETE FROM quantity_breaks_entitlements WHERE shop_handle = 'returning'"),
    db.prepare("DELETE FROM shopline_sessions WHERE handle = 'returning'"),
  ]);
  activeId = '102';
  await setup('returning', 2);
  expect(await read()).toEqual(['102', '102']);
});

it.each([
  ['campaign', 'reassign'], ['cart-badges', 'reassign'],
  ['campaign', 'uninstall'], ['cart-badges', 'uninstall'],
  ['campaign', 'reinstall'], ['cart-badges', 'reinstall'],
])('drops a pending %s response during %s', async (endpoint, event) => {
  await setup('pending', 0);
  const original = D1CampaignRepository.prototype.listPublished;
  const list = vi.spyOn(D1CampaignRepository.prototype, 'listPublished').mockImplementationOnce(async function (this: D1CampaignRepository, handle, now) {
    const records = await original.call(this, handle, now);
    if (event === 'reassign') {
      await bindings.DB.prepare('UPDATE shopline_sessions SET store_id = ? WHERE handle = ?').bind('202', handle).run();
    } else {
      const store = new D1SessionStore(bindings.DB, bindings.TOKEN_ENCRYPTION_KEY, () => new Date('2030-01-01T00:00:00Z'));
      const prior = (await store.get(handle))!;
      await store.markUninstalled(handle);
      if (event === 'reinstall') await store.upsert(prior);
    }
    return records;
  });
  try {
    const result = await call('/public/quantity-breaks/' + endpoint + '?shop=pending&productId=main');
    expect(list).toHaveBeenCalledOnce();
    if (endpoint === 'campaign') expect(result.status).toBe(404);
    else expect(await result.json()).toEqual({ version: 1, discountIds: [], sources: [] });
  } finally {
    list.mockRestore();
  }
});

it('scheduled maintenance removes expired counters and stale token locks only', async () => {
  const now = Date.now();
  const tables = ['public_rate_limits', 'feedback_rate_limits', 'token_refresh_locks'];
  for (const table of tables) {
    const fields = table === 'token_refresh_locks' ? "'owner'" : '1, 1';
    await bindings.DB.prepare(`INSERT INTO ${table} VALUES ('expired', ${fields}, ?), ('active', ${fields}, ?)`)
      .bind(now - 1, now + 60000).run();
  }
  await worker.scheduled({ cron: '*/5 * * * *' } as ScheduledController, { ...bindings, now: () => now });
  for (const table of tables) {
    expect((await bindings.DB.prepare(`SELECT expires_at FROM ${table}`).all()).results).toEqual([{ expires_at: now + 60000 }]);
  }
});

it('attributes translation request diagnostics to each authenticated shop even with opposite query handles', async () => {
  await Promise.all(shops.map(setup));
  await Promise.all(shops.map(async (shop, i) => {
    for (const method of ['GET', 'PUT']) {
      const ctx = createExecutionContext();
      const response = await worker.fetch(new Request('https://example.test/api/quantity-breaks/translations/fr?shop=' + shops[1 - i], {
        method, headers: { Authorization: await sign(shop), 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify({ 'widget.title': shop }) : undefined,
      }), bindings, ctx);
      await waitOnExecutionContext(ctx);
      expect(response.status).toBe(200);
    }
  }));
  const rows = await bindings.DB.prepare("SELECT shop_handle, store_id, method FROM application_request_events WHERE route = '/api/quantity-breaks/translations/fr' ORDER BY shop_handle, method").all();
  expect(rows.results).toEqual(shops.flatMap((shop, i) => ['GET','PUT'].map(method => ({ shop_handle: shop, store_id: String(100+i), method }))));
});
