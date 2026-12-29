import { parsePageCursor } from './market-pages';
import { requestWithSession } from './shopline-egress';
import { requestMarketPrice } from './market-price-request';
import type { AuthContext } from '../auth/session';
import { fetchShopCurrency, ShoplineAdminApiError } from './collection-publication';
import { trustedCurrencyDecimals, type OfferSelection } from './offer-config';
import { verifiedOfferReferences, OfferIndexError } from './offer-index';
import { shoplineAdminHeaders, shoplineAdminRetryAfter } from './shopline-admin-request-headers';
// Admin v20260901 ProductVariant: availableForSale is independent of Money, a default-shop-currency scalar.
const OPERATION = 'query OfferPreviewVariant($id: ID!) { productVariant(id: $id) { id productId availableForSale price } }';
type Context = { marketId?: string; currencyCode?: string; countryCode?: string };
type Price = { amountMinor: number; currencyCode: string; currencyDecimals: number };
export type OfferAvailability = 'available' | 'sold_out' | 'unknown';
export type OfferUnavailableReason = 'unsupported_market' | 'unsupported_currency' | 'unsupported_country' | 'price_unavailable' | 'price_context_unavailable' | 'availability_unknown' | 'sold_out' | 'rate_limited' | 'identity_unverified';
type Variant = { inventoryLimit?: number; id: string; catalogPosition: number; title: string; available: boolean; availability: OfferAvailability; unavailableReason?: OfferUnavailableReason; price: Price | null; compareAtPrice?: Price | null; imageUrl: string | null; options: Array<{ name: string; value: string }> };
export type OfferPreviewProduct = { status?: string; id: string; title: string; handle: string; imageUrl: string | null; optionNames: string[]; identityVerified: boolean; available: boolean; availability: OfferAvailability; unavailableReason?: OfferUnavailableReason; variants: Variant[] };
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
function money(raw: unknown, currencyCode: string): Price | null {
  if (typeof raw !== 'string' || !/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const currencyDecimals = trustedCurrencyDecimals(currencyCode), [whole, fraction = ''] = raw.split('.');
  if (fraction.length > currencyDecimals && /[1-9]/.test(fraction.slice(currencyDecimals))) return null;
  const amount = BigInt(whole) * 10n ** BigInt(currencyDecimals) + BigInt(fraction.slice(0, currencyDecimals).padEnd(currencyDecimals, '0') || '0');
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? { amountMinor: Number(amount), currencyCode, currencyDecimals } : null;
}

type PriceContext = { countryCode?: string; currency?: string; reason?: OfferUnavailableReason; retryAfter?: number };
async function resolvePriceContext(session: AuthContext, context: Context, signal?: AbortSignal): Promise<PriceContext> {
  if (!context.marketId) return { reason: 'unsupported_market' };
  try {
    signal?.throwIfAborted();
    const currency = await fetchShopCurrency(session, signal); trustedCurrencyDecimals(currency);
    signal?.throwIfAborted();
    const seen = new Set<string>();
    let cursor: string | null = null;
    let market: Record<string, unknown> | undefined;
    do {
      const suffix: string = cursor ? '&page_info=' + encodeURIComponent(cursor) : '';
      const response = await requestWithSession(session, `https://${session.handle}.myshopline.com/admin/openapi/v20260901/markets.json?limit=100${suffix}`, {
        headers: shoplineAdminHeaders(session.accessToken),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
      });
      if (response.status === 429) {
        await response.body?.cancel();
        return { reason: 'rate_limited', retryAfter: shoplineAdminRetryAfter(response.headers.get('Retry-After')) ?? 1 };
      }
      if (!response.ok) { await response.body?.cancel(); return { reason: 'price_context_unavailable' }; }
      const payload: unknown = await response.json();
      if (!object(payload) || !Array.isArray(payload.markets)) return { reason: 'price_context_unavailable' };
      const matches = payload.markets.filter(object).filter(item =>
        String(item.market_id ?? item.id ?? '') === context.marketId && item.enabled === true);
      if (matches.length > 1) return { reason: 'unsupported_market' };
      if (matches.length) { market = matches[0]; break; }
      const page = parsePageCursor(response.headers.get('Link'));
      cursor = page.cursor;
      if (page.nextSegmentFound && (!cursor || seen.has(cursor))) return { reason: 'price_context_unavailable' };
      if (cursor) seen.add(cursor);
    } while (cursor);
    if (!market) return { reason: 'unsupported_market' };
    const regions = Array.isArray(market.regions) ? market.regions.filter(object) : [];
    const region = regions.find(item => item.code === context.countryCode);
    if (context.countryCode && !region) return { reason: 'unsupported_country' };
    const settings = object(market.currency_settings) ? market.currency_settings : undefined;
    const base = settings && object(settings.base_currency) ? settings.base_currency : undefined;
    const local = region && object(region.currency) ? region.currency.currency_code : undefined;
    const code = local ?? (market.primary === true ? currency : base?.currency_code ?? market.currency_code);
    if (typeof code !== 'string' || (context.currencyCode && context.currencyCode !== code)) return { reason: 'unsupported_currency' };
    trustedCurrencyDecimals(code);
    if (market.primary === true && code === currency) return { currency };
    if (!context.countryCode) return { reason: 'unsupported_country' };
    return { currency: code, countryCode: context.countryCode };
  } catch (failure) {
    return failure instanceof ShoplineAdminApiError && failure.status === 429
      ? { reason: 'rate_limited', retryAfter: failure.retryAfter ?? 1 }
      : { reason: 'price_context_unavailable' };
  }
}

// Both module endpoints share a per-authenticated-store queue; this contains no prices.
const sessionPreviewQueues = new Map<string, { tail: Promise<unknown>; retryUntil: number }>();
export async function resolveQueuedOfferPreview(session: AuthContext, selections: OfferSelection[], context: Context, signal?: AbortSignal): Promise<{ products: OfferPreviewProduct[]; retryAfter?: number }> {
  const key = `${session.handle}:${session.accessToken}`;
  let queue = sessionPreviewQueues.get(key);
  if (!queue) sessionPreviewQueues.set(key, queue = { tail: Promise.resolve(), retryUntil: 0 });
  const current = queue;
  const run = current.tail.catch(() => {}).then(async () => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (current.retryUntil > Date.now()) return { products: [], retryAfter: Math.max(1, Math.ceil((current.retryUntil - Date.now()) / 1000)) };
    const result = await resolveOfferPreview(session, selections, context, signal);
    if (result.retryAfter) current.retryUntil = Date.now() + result.retryAfter * 1000;
    return result;
  });
  const tail = run.catch(() => {});
  current.tail = tail;
  void tail.finally(() => {
    if (current.tail !== tail) return;
    const cleanup = () => { if (current.tail === tail) sessionPreviewQueues.delete(key); };
    if (current.retryUntil > Date.now()) setTimeout(cleanup, current.retryUntil - Date.now()); else cleanup();
  });
  return run;
}

export async function resolveOfferPreview(session: AuthContext, selections: OfferSelection[], context: Context, signal?: AbortSignal): Promise<{ products: OfferPreviewProduct[]; retryAfter?: number }> {
  signal?.throwIfAborted();
  let refs: Awaited<ReturnType<typeof verifiedOfferReferences>>;
  try { refs = await verifiedOfferReferences(session, selections, signal, 'preview'); }
  catch (failure) {
    if (failure instanceof OfferIndexError && failure.retryAfter) return { products: [], retryAfter: failure.retryAfter };
    throw failure;
  }
  const comparePrices = new Map(refs.flatMap(ref => ref.variants.map(variant => [variant.id, variant.catalogCompareAtPrice] as const)));
  const stock = new Map(refs.flatMap(ref => ref.variants.map(v => [v.id, v.stockAvailable] as const)));
  const products: OfferPreviewProduct[] = refs.map(ref => ({ id: ref.id, status: ref.status, title: ref.title, handle: ref.handle, imageUrl: ref.imageUrl, optionNames: ref.optionNames, identityVerified: true, available: false, availability: 'unknown', variants: ref.variants.map(({catalogCompareAtPrice: _catalogCompareAtPrice, stockAvailable: _stockAvailable, ...variant}) => ({ ...variant, available: false, availability: 'unknown', price: null, unavailableReason: 'availability_unknown' })) }));
  signal?.throwIfAborted();
  const pricing = await resolvePriceContext(session, context, signal);
  signal?.throwIfAborted();
  let retry = pricing.retryAfter;
  const variantDeadline = signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000);
  // Unsupported pricing never prevents an exact availability query. A rate limit does stop further requests.
  const queue = products.flatMap(product => product.variants.map(variant => ({ product, variant })));
  let next = 0;
  async function resolveQueuedVariants(): Promise<void> {
    while (next < queue.length) {
      const { product, variant } = queue[next++];
      if (retry) { variant.unavailableReason = 'rate_limited'; continue; }
      if (variantDeadline.aborted) continue;
      try {
        // REST catalog identities stay unchanged in the app; Admin GraphQL requires typed SHOPLINE GIDs.
        const variantGid = `gid://shopline/ProductVariant/${variant.id}`;
        const productGid = `gid://shopline/Product/${product.id}`;
        const response = await requestWithSession(session, `https://${session.handle}.myshopline.com/admin/graph/v20260901/graphql.json`, { method: 'POST', headers: shoplineAdminHeaders(session.accessToken), body: JSON.stringify({ query: OPERATION, variables: { id: variantGid } }), signal: variantDeadline });
        if (response.status === 429) { retry = Math.max(retry ?? 0, shoplineAdminRetryAfter(response.headers.get('Retry-After'))); variant.unavailableReason = 'rate_limited'; await response.body?.cancel(); continue; }
        if (!response.ok) { await response.body?.cancel(); continue; }
        const payload: unknown = await response.json();
        if (!object(payload) || (Array.isArray(payload.errors) && payload.errors.length) || !object(payload.data) || !object(payload.data.productVariant)) continue;
        const resolved = payload.data.productVariant;
        if (resolved.id !== variantGid || resolved.productId !== productGid) { variant.unavailableReason = 'identity_unverified'; continue; }
        const available = stock.get(variant.id) ?? resolved.availableForSale;
        variant.availability = available === true ? 'available' : available === false ? 'sold_out' : 'unknown';
        variant.price = pricing.currency && !pricing.countryCode ? money(resolved.price, pricing.currency) : null;
        // REST metadata compare-at amounts belong only to the shop currency.
        // The market-price endpoint has no compare-at field; never reuse shop money there.
        if (variant.price && pricing.currency && !pricing.countryCode) {
          const raw = comparePrices.get(variant.id);
          variant.compareAtPrice = money(typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : raw, pricing.currency);
        }
        if (pricing.currency && pricing.countryCode && !retry && !variantDeadline.aborted) {
          const marketResponse = await requestMarketPrice(session, `/markets/${encodeURIComponent(variant.id)}/price.json?country_codes=${encodeURIComponent(pricing.countryCode)}`, variantDeadline);
          if (marketResponse.status === 429) {
            retry = Math.max(retry ?? 0, shoplineAdminRetryAfter(marketResponse.headers.get('Retry-After')));
            variant.unavailableReason = 'rate_limited';
            await marketResponse.body?.cancel();
          } else if (marketResponse.ok) {
            const body: unknown = await marketResponse.json();
            const rows = object(body) && Array.isArray(body.market_prices) ? body.market_prices.filter(row => object(row) && row.country_code === pricing.countryCode) : [];
            if (rows.length === 1 && object(rows[0]) && object(rows[0].market_price)) {
              const price = rows[0].market_price;
              if (price.currency_code === pricing.currency && typeof price.amount === 'string' && /^\d+$/.test(price.amount) && Number.isSafeInteger(Number(price.amount)))
                variant.price = { amountMinor: Number(price.amount), currencyCode: pricing.currency, currencyDecimals: trustedCurrencyDecimals(pricing.currency) };
            }
          } else await marketResponse.body?.cancel();
        }
        // Keep legacy available as the priced/usable flag for existing API consumers.
        variant.available = variant.availability === 'available' && variant.price !== null;
        variant.unavailableReason = (variant.unavailableReason === 'rate_limited' ? 'rate_limited' : undefined) ?? pricing.reason ?? (variant.availability === 'sold_out' ? 'sold_out' : variant.availability === 'unknown' ? 'availability_unknown' : variant.price === null ? 'price_unavailable' : undefined);
      } catch { /* Failed availability remains unknown; verified REST metadata is retained. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, () => resolveQueuedVariants()));
  signal?.throwIfAborted();
  for (const product of products) {
    product.available = product.variants.some(variant => variant.available);
    product.availability = product.variants.some(variant => variant.availability === 'available') ? 'available'
      : product.variants.length > 0 && product.variants.every(variant => variant.availability === 'sold_out') ? 'sold_out' : 'unknown';
    if (!product.available) product.unavailableReason = product.variants.find(variant => variant.availability === product.availability)?.unavailableReason ?? pricing.reason ?? 'availability_unknown';
  }
  return { products, ...(retry ? { retryAfter: retry } : {}) };
}
