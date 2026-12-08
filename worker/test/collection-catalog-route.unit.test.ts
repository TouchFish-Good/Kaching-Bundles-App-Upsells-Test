import { beforeEach, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { Env } from '../src/env';
import type { AuthContext } from '../src/auth/session';

const context = vi.hoisted(() => ({ handle: 'catalog-route', accessToken: 'test-access', shoplineFetch: vi.fn() }));
vi.mock('../src/auth/session', () => ({
  requireShoplineSession: vi.fn(async () => context),
  withFreshAccessToken: vi.fn(),
  ShoplineTokenRefreshError: class extends Error {},
}));
import { registerCatalogRoutes } from '../src/routes/catalog';

const app = new Hono<{ Bindings: Env; Variables: { auth: AuthContext } }>();
registerCatalogRoutes(app);
const node = { id: 'gid://shopline/Collection/12345678901234567890', title: 'Empty smart collection', productsCount: 0, ruleSet: { appliedDisjunctively: true }, image: null };
beforeEach(() => context.shoplineFetch.mockReset());

it('returns a unified normalized page without requiring a manual/smart query parameter', async () => {
  context.shoplineFetch.mockResolvedValue(Response.json({data:{collections:{nodes:[node],pageInfo:{hasNextPage:false,endCursor:null}}}}));
  const response = await app.request('/api/quantity-breaks/collections?limit=50');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({collections:[{id:'12345678901234567890',title:'Empty smart collection',kind:'smart',productsCount:0,imageUrl:null}],nextPageInfo:null});
});

it('accepts an encoded Collection GID on detail and product routes without leaking it into REST paths', async () => {
  context.shoplineFetch.mockResolvedValueOnce(Response.json({data:{collection:node}}));
  const path=encodeURIComponent(node.id);
  const detail=await app.request(`/api/quantity-breaks/collections/${path}`);
  expect(detail.status).toBe(200);expect(await detail.json()).toMatchObject({collection:{id:'12345678901234567890',productsCount:0}});
  context.shoplineFetch.mockResolvedValueOnce(Response.json({products:[]}));
  const products=await app.request(`/api/quantity-breaks/collections/${path}/products`);
  expect(products.status).toBe(200);expect(context.shoplineFetch.mock.calls[1][0]).toContain('/products/collections/12345678901234567890/products.json');
});

it('does not disguise failed GraphQL queries as empty catalogs and rejects foreign resource IDs', async () => {
  context.shoplineFetch.mockResolvedValue(Response.json({errors:[{message:'denied'}]}));
  expect((await app.request('/api/quantity-breaks/collections')).status).toBe(502);
  expect((await app.request('/api/quantity-breaks/collections/'+encodeURIComponent('gid://shopline/Product/2'))).status).toBe(400);
});
