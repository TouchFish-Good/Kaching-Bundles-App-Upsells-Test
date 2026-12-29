import { afterEach, expect, it, vi } from 'vitest';
import { resolveOfferPreview } from '../src/services/offer-preview';

const session = { handle: 'demo', accessToken: 'test-admin', scope: 'read_products' };
const variantId = '900719925474099312345';
const selection = [{ productId: 'gift-product', variantIds: [variantId] }];
const context = { marketId: 'primary', currencyCode: 'USD', countryCode: 'US' };
const metadata = { id: variantId, title: 'Large', options: [{ name: 'Size', value: 'Large' }], imageUrl: 'https://example.com/large.png' };

function upstream(mode = 'valid') {
  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const target = String(url);
    const rate = () => new Response('', { status: 429, headers: { 'Retry-After': '7' } });
    if (target.includes('/products/products.json')) {
      if (mode === 'product-rate') return rate();
      return Response.json({ products: [{ id: 'gift-product', handle: 'gift', title: 'Actual gift', image: { src: 'https://example.com/gift.png' }, options: [{ name: 'Size' }], variants: [{ id: variantId, product_id: 'gift-product', title: 'Large', option1: 'Large', compare_at_price: '18.99', image: { src: 'https://example.com/large.png' } }] }] });
    }
    if (target.includes('/currency/')) {
      if (mode === 'currency-rate') return rate();
      if (mode === 'currency-failure') throw new Error('upstream unavailable');
      return Response.json({ currencies: [{ currency: mode === 'jpy' ? 'JPY' : 'USD', enabled: true }] });
    }
    if (target.includes('/markets.json')) {
      if (mode === 'market-rate') return rate();
      if (mode === 'market-failure') return new Response('', { status: 503 });
      return Response.json({ markets: [{ id: 'primary', primary: true, enabled: true, regions: [{ code: 'US' }] }] });
    }
    if (!target.includes('/admin/graph/')) throw new Error('Unexpected upstream path');
    // Match the live Admin contract: bare REST IDs return HTTP 200 plus GraphQL errors.
    if (JSON.parse(String(init?.body)).variables.id !== 'gid://shopline/ProductVariant/900719925474099312345') {
      return Response.json({ data: { productVariant: null }, errors: [{ message: 'GID domain not as expected' }] });
    }
    if (mode === 'rate') return rate();
    if (mode === 'failure') throw new Error('upstream unavailable');
    if (mode === 'graphql-errors') return Response.json({ errors: [{ message: 'Unavailable' }] });
    if (mode === 'http-failure') return new Response('', { status: 503 });
    return Response.json({ data: { productVariant: {
      id: mode === 'identity' ? 'gid://shopline/ProductVariant/other' : mode === 'wrong-domain' ? 'gid://shopify/ProductVariant/900719925474099312345' : mode === 'wrong-type' ? 'gid://shopline/Product/900719925474099312345' : 'gid://shopline/ProductVariant/900719925474099312345',
      productId: mode === 'ownership' ? 'gid://shopline/Product/other-product' : 'gid://shopline/Product/gift-product',
      title: 'Graph title', availableForSale: mode === 'unavailable' ? false : mode === 'unknown' ? undefined : true,
      price: mode === 'no-price' ? null : mode === 'invalid-price' ? '12.345' : mode === 'jpy' ? '1200' : '12.34',
      selectedOptions: [{ name: 'Size', value: 'Graph option' }],
    } } });
  });
}

afterEach(() => vi.unstubAllGlobals());

it('resolves Admin GIDs while preserving exact REST identities and trusted default-currency money', async () => {
  const fetcher = upstream(); vi.stubGlobal('fetch', fetcher);
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.products[0]).toMatchObject({ id: 'gift-product', title: 'Actual gift', imageUrl: 'https://example.com/gift.png', optionNames: ['Size'], identityVerified: true, available: true, availability: 'available', variants: [{ ...metadata, available: true, availability: 'available', price: { amountMinor: 1234, currencyCode: 'USD', currencyDecimals: 2 } }] });
  expect(result.products[0].variants[0].unavailableReason).toBeUndefined();
  for (const [url, init] of fetcher.mock.calls) {
    expect(String(url)).not.toContain('/storefront/');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer test-admin');
    expect(headers.get('Accept')).toBe('application/json');
    expect(headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(headers.get('User-Agent')).toBe('SHOPLINE-Quantity-Breaks-App/1.0');
    expect(headers.has('X-Shopline-Access-Token')).toBe(false);
  }
});

it.each(['no-price', 'invalid-price'])('preserves known sellability for %s without inventing a price', async mode => {
  vi.stubGlobal('fetch', upstream(mode));
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.products[0]).toMatchObject({ available: false, availability: 'available', unavailableReason: 'price_unavailable', variants: [{ ...metadata, available: false, availability: 'available', price: null, unavailableReason: 'price_unavailable' }] });
});

it('labels sold out only after an exact Admin response explicitly says unavailable', async () => {
  vi.stubGlobal('fetch', upstream('unavailable'));
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.products[0]).toMatchObject({ availability: 'sold_out', unavailableReason: 'sold_out', variants: [{ ...metadata, availability: 'sold_out', available: false, unavailableReason: 'sold_out' }] });
});

it.each(['identity', 'ownership', 'wrong-domain', 'wrong-type', 'unknown', 'failure', 'http-failure', 'graphql-errors'])('keeps %s unknown and preserves verified REST metadata', async mode => {
  vi.stubGlobal('fetch', upstream(mode));
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.products[0]).toMatchObject({ availability: 'unknown', available: false, variants: [{ ...metadata, availability: 'unknown', available: false }] });
  expect(result.products[0].variants[0].unavailableReason).toBe(['identity', 'ownership', 'wrong-domain', 'wrong-type'].includes(mode) ? 'identity_unverified' : 'availability_unknown');
  if (mode !== 'unknown') expect(result.products[0].variants[0].price).toBeNull();
});

it.each([
  [{ marketId: 'other-usd-market', currencyCode: 'USD' }, 'unsupported_market'],
  [{ currencyCode: 'USD' }, 'unsupported_market'],
  [{ marketId: 'primary', currencyCode: 'EUR' }, 'unsupported_currency'],
  [{ marketId: 'primary', currencyCode: 'USD', countryCode: 'GB' }, 'unsupported_country'],
])('checks availability for unsupported context %j without leaking default-context prices', async (requested, reason) => {
  const fetcher = upstream(); vi.stubGlobal('fetch', fetcher);
  const result = await resolveOfferPreview(session, selection, requested);
  expect(result.products[0]).toMatchObject({ available: false, availability: 'available', unavailableReason: reason, variants: [{ ...metadata, available: false, availability: 'available', price: null, unavailableReason: reason }] });
  expect(fetcher.mock.calls.filter(([url]) => String(url).includes('/admin/graph/'))).toHaveLength(1);
});

it.each(['currency-failure', 'market-failure'])('checks sellability even when %s prevents price validation', async mode => {
  vi.stubGlobal('fetch', upstream(mode));
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.products[0].variants[0]).toMatchObject({ ...metadata, availability: 'available', available: false, price: null, unavailableReason: 'price_context_unavailable' });
});

it('uses trusted zero-decimal currency precision', async () => {
  vi.stubGlobal('fetch', upstream('jpy'));
  const result = await resolveOfferPreview(session, selection, { marketId: 'primary', currencyCode: 'JPY' });
  expect(result.products[0].variants[0].price).toEqual({ amountMinor: 1200, currencyCode: 'JPY', currencyDecimals: 0 });
});

it.each(['rate', 'currency-rate', 'market-rate', 'product-rate'])('retains bounded retry-after for %s without claiming sold out', async mode => {
  const fetcher = upstream(mode); vi.stubGlobal('fetch', fetcher);
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.retryAfter).toBe(7);
  if (mode === 'product-rate') expect(result.products).toEqual([]);
  else expect(result.products[0]).toMatchObject({ availability: 'unknown', available: false, unavailableReason: 'rate_limited', variants: [{ ...metadata, availability: 'unknown', available: false, price: null, unavailableReason: 'rate_limited' }] });
  if (mode !== 'rate') expect(fetcher.mock.calls.filter(([url]) => String(url).includes('/admin/graph/'))).toHaveLength(0);
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

function concurrentUpstream(rateLimitFirst = false, rateLimitSecond = false) {
  const ids = Array.from({ length: 9 }, (_, index) => `variant-${index + 1}`);
  const first = deferred(), others = deferred(), cancellation = deferred();
  const started: string[] = [], completed: string[] = [];
  let active = 0, maximumActive = 0;
  const base = upstream();
  const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const target = String(url);
    if (target.includes('/products/products.json')) return Response.json({ products: [{ id: 'gift-product', handle: 'gift', title: 'Actual gift', variants: ids.map(id => ({ id, product_id: 'gift-product', title: id })) }] });
    if (!target.includes('/admin/graph/')) return base(url, init);
    const id = JSON.parse(String(init?.body)).variables.id as string;
    started.push(id); active++; maximumActive = Math.max(maximumActive, active);
    try {
      if (rateLimitFirst && (id === 'gid://shopline/ProductVariant/variant-1' || (rateLimitSecond && id === 'gid://shopline/ProductVariant/variant-2'))) return new Response(new ReadableStream({ cancel: () => cancellation.promise }), { status: 429, headers: { 'Retry-After': rateLimitSecond && id === 'gid://shopline/ProductVariant/variant-1' ? '11' : '7' } });
      await (id === 'gid://shopline/ProductVariant/variant-1' ? first.promise : others.promise);
      completed.push(id);
      return Response.json({ data: { productVariant: { id, productId: 'gid://shopline/Product/gift-product', availableForSale: true, price: '12.34' } } });
    } finally { active--; }
  });
  return { ids, first, others, cancellation, started, completed, fetcher, maximumActive: () => maximumActive };
}

it('resolves later variants while the first is pending with at most four requests in flight', async () => {
  const source = concurrentUpstream(); vi.stubGlobal('fetch', source.fetcher);
  const pending = resolveOfferPreview(session, [{ productId: 'gift-product', variantIds: source.ids }], context);
  try {
    await vi.waitFor(() => expect(source.started).toHaveLength(4), { timeout: 200, interval: 5 });
    source.others.resolve();
    await vi.waitFor(() => expect(source.completed).toHaveLength(8), { timeout: 200, interval: 5 });
    expect(source.maximumActive()).toBeLessThanOrEqual(4);
  } finally { source.first.resolve(); source.others.resolve(); }
  const result = await pending;
  expect(result.products[0].variants.map(variant => [variant.id, variant.availability, variant.price?.amountMinor])).toEqual(source.ids.map(id => [id, 'available', 1234]));
});

it('stops scheduling queued variants after a rate limit while retaining in-flight results', async () => {
  const source = concurrentUpstream(true); vi.stubGlobal('fetch', source.fetcher);
  const pending = resolveOfferPreview(session, [{ productId: 'gift-product', variantIds: source.ids }], context);
  try {
    await vi.waitFor(() => expect(source.started).toHaveLength(4), { timeout: 200, interval: 5 });
    source.others.resolve();
    await vi.waitFor(() => expect(source.completed).toHaveLength(3), { timeout: 200, interval: 5 });
    expect(source.started).toHaveLength(4);
  } finally { source.first.resolve(); source.others.resolve(); source.cancellation.resolve(); }
  const result = await pending;
  expect(source.started).toHaveLength(4);
  expect(result.retryAfter).toBe(7);
  expect(result.products[0].variants.slice(4)).toEqual(source.ids.slice(4).map(id => expect.objectContaining({ id, availability: 'unknown', price: null, unavailableReason: 'rate_limited' })));
  expect(result.products[0].variants.slice(1, 4).every(variant => variant.available)).toBe(true);
});

it('preserves the longest retry-after across concurrent rate limits', async () => {
  const source = concurrentUpstream(true, true); vi.stubGlobal('fetch', source.fetcher);
  const pending = resolveOfferPreview(session, [{ productId: 'gift-product', variantIds: source.ids }], context);
  try {
    await vi.waitFor(() => expect(source.started).toHaveLength(4), { timeout: 200, interval: 5 });
    source.others.resolve();
    await vi.waitFor(() => expect(source.completed).toHaveLength(2), { timeout: 200, interval: 5 });
    expect(source.started).toHaveLength(4);
  } finally { source.first.resolve(); source.others.resolve(); source.cancellation.resolve(); }
  expect((await pending).retryAfter).toBe(11);
});

it.each([['EUR','1234',2],['JPY','1200',0]] as const)('reads verified secondary market %s prices in minor units', async (currency, amount, decimals) => {
 const base=upstream();
 vi.stubGlobal('fetch',async(url:RequestInfo|URL,init?:RequestInit)=>{
  if(String(url).includes('/markets.json')) return Response.json({markets:[{id:'secondary',enabled:true,currency_code:currency,regions:[{code:'DE'}]}]});
  if(String(url).includes('/price.json?')) return Response.json({market_prices:[{country_code:'DE',market_price:{amount,currency_code:currency}}]});
  return base(url,init);
 });
 const result=await resolveOfferPreview(session,selection,{marketId:'secondary',currencyCode:currency,countryCode:'DE'});
 expect(result.products[0].variants[0]).toMatchObject({available:true,availability:'available',price:{amountMinor:Number(amount),currencyCode:currency,currencyDecimals:decimals}});
 expect(result.products[0].variants[0].compareAtPrice).toBeUndefined();
});
it('rejects mismatching market currency without using shop prices',async()=>{
 const base=upstream();
 vi.stubGlobal('fetch',async(url:RequestInfo|URL,init?:RequestInit)=>{
  if(String(url).includes('/markets.json')) return Response.json({markets:[{id:'secondary',enabled:true,currency_code:'EUR',regions:[{code:'DE'}]}]});
  if(String(url).includes('/price.json?')) return Response.json({market_prices:[{country_code:'DE',market_price:{amount:'1234',currency_code:'USD'}}]});
  return base(url,init);
 });
 const result=await resolveOfferPreview(session,selection,{marketId:'secondary',currencyCode:'EUR',countryCode:'DE'});
 expect(result.products[0].variants[0]).toMatchObject({availability:'available',available:false,price:null,unavailableReason:'price_unavailable'});
});

it('adds default-market compare-at money from the existing product lookup without extra requests',async()=>{
 const source=upstream();vi.stubGlobal('fetch',source);
 const result=await resolveOfferPreview(session,selection,context);
 expect(result.products[0].variants[0].compareAtPrice).toEqual({amountMinor:1899,currencyCode:'USD',currencyDecimals:2});
 expect(source).toHaveBeenCalledTimes(4);
});

it('records the native catalog position even when the requested subset is sorted by ID', async () => {
  const fallback = upstream();
  vi.stubGlobal('fetch', async (url: RequestInfo | URL, init?: RequestInit) =>
    String(url).includes('/products/products.json')
      ? Response.json({products:[{id:'gift-product',handle:'gift',variants:[{id:'another'}, {id:variantId}]}]})
      : fallback(url, init));
  const result = await resolveOfferPreview(session, selection, context);
  expect(result.products[0].variants[0]).toMatchObject({id:variantId, catalogPosition:1});
});

it.each([
  [true, 'continue', -1, true, undefined],
  [false, 'deny', 0, true, undefined],
  [true, 'deny', 2, true, 2],
  [true, 'deny', 0, false, 0],
  [true, 'deny', -1, false, 0],
] as const)('main and offer preview use tracker=%s policy=%s quantity=%s over conflicting availability', async (inventory_tracker, inventory_policy, inventory_quantity, expected, limit) => {
  const { normalizeCampaignProduct } = await import('../src/services/shopline-admin');
  const stock = { inventory_tracker, inventory_policy, inventory_quantity, available: !expected };
  const product = normalizeCampaignProduct({id:'123',title:'Test',variants:[{id:'345', ...stock}]});
  expect(product.variants[0].available).toBe(expected);
  const fetcher = upstream(expected ? 'unavailable' : 'valid');
  vi.stubGlobal('fetch',async (url:RequestInfo|URL,init?:RequestInit)=>{
    const response=await fetcher(url,init);
    if(!String(url).includes('/products/products.json')) return response;
    const data=await response.json() as {products:{variants:Record<string,unknown>[]}[]};
    Object.assign(data.products[0].variants[0], stock);
    return Response.json(data);
  });
  const result=await resolveOfferPreview(session,selection,context);
  const variant = result.products[0].variants[0];
  expect(variant.inventoryLimit).toBe(limit);
  expect(variant.availability).toBe(expected ? 'available' : 'sold_out');
});

it('previews only verified remaining variants without weakening publication checks', async () => {
  const { verifiedOfferReferences } = await import('../src/services/offer-index');
  const fetcher = upstream();
  vi.stubGlobal('fetch', fetcher);
  const stale = [{ productId: 'gift-product', variantIds: [variantId, 'removed'] }];
  await expect(verifiedOfferReferences(session, stale)).rejects.toThrow(/ownership/);
  const result = await resolveOfferPreview(session, stale, context);
  expect(result.products[0].variants.map(v => v.id)).toEqual([variantId]);
  expect(result.products[0].variants[0].available).toBe(true);
  const gone = await resolveOfferPreview(session, [{productId:'gift-product',variantIds:['removed']}], context);
  expect(gone.products[0].variants).toEqual([]);
  expect(fetcher.mock.calls.filter(([url]) => String(url).includes('/admin/graph/'))).toHaveLength(1);
});

it('paginates market metadata and prices in the selected country currency, even with numeric IDs', async () => {
  const fallback = upstream();
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url:RequestInfo|URL,init?:RequestInit)=>{
    const u = new URL(String(url));
    if (u.pathname.endsWith('/markets.json')) {
      calls.push(u.searchParams.get('page_info') ?? 'first');
      if (!u.searchParams.has('page_info')) return Response.json({markets:[]},{headers:{Link:'<https://demo.myshopline.com/admin/openapi/v20260901/markets.json?page_info=second>; rel="next"'}});
      return Response.json({markets:[{id:12,enabled:true,currency_code:'EUR',regions:[{code:'JP',currency:{currency_code:'JPY'}}]}]});
    }
    if (u.pathname.endsWith('/price.json')) return Response.json({market_prices:[{country_code:'JP',market_price:{amount:'1850',currency_code:'JPY'}}]});
    return fallback(url,init);
  });
  const result = await resolveOfferPreview(session,selection,{marketId:'12',countryCode:'JP',currencyCode:'JPY'});
  expect(calls).toEqual(['first','second']);
  expect(result.products[0].variants[0].price).toEqual({amountMinor:1850,currencyCode:'JPY',currencyDecimals:0});
});

it('keeps absent or malformed catalog prices distinct from a real zero', async () => {
  const { normalizeCampaignProduct } = await import('../src/services/shopline-admin');
  const values = [undefined, null, '', '  ', 'abc', -10, false, 0, '0.00', '12.50'];
  const product = normalizeCampaignProduct({id:'123',title:'Test',variants:values.map((price,i) => ({id:String(i), price, compare_at_price:''}))});
  expect(product.variants.map(v => v.price)).toEqual([null,null,null,null,null,null,null,0,0,12.5]);
  expect(product.variants.every(v => v.compareAtPrice === null)).toBe(true);
});
