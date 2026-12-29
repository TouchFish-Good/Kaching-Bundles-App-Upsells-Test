import { useEffect, useMemo, useState } from 'react';
import { defaultOfferModule, type OfferModuleConfig, type OfferModuleKind } from '../../../shared/offer-core.mjs';
import type { Product } from './CampaignProductPicker';
import { useOfferModulePreview } from './offer-preview-client';
import { previewCurrency, selectPreviewMarket } from './market-preview';
import type { MarketsResponse } from './market-config';

export function sampleTranslationOffers(products: Product[], random = Math.random, excludedId?: string, limit = 4): Product[] {
  const pool = [...new Map(products.filter(p => p.id !== excludedId && p.variants?.some(v => v.available === true)).map(p => [p.id, p])).values()];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, limit);
}
export function translationOfferModule(kind: OfferModuleKind, products: Product[]): OfferModuleConfig {
  return { ...defaultOfferModule(kind), enabled: true, ...(kind === 'bundles' ? { selectionMode: 'multiple' as const } : {}), items: products.map((p, i) => ({
    ruleId: `translation-${kind}-${p.id}`, displayOrder: i, productId: p.id,
    allowedVariantIds: p.variants!.filter(v => v.available === true).map(v => v.id), quantity: 1, label: kind === 'gifts' ? '{discount_text} {original_price}' : '{discount_text} {discount_value}', labelPosition: 'corner', showImage: true,
    discountType: kind === 'gifts' ? 'fixed_price' : 'percentage', discountValue: kind === 'gifts' ? 0 : 2000,
    trigger: { type: 'quantity', operator: 'gte', quantity: i + 1 },
  })) };
}
export async function readTranslationPreviewData(path: string, fetcher: typeof fetch, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetcher(path, { credentials: 'same-origin', signal });
    if (response.status !== 429 || attempt >= 2) {
      if (!response.ok) throw new Error('Preview unavailable');
      return response.json();
    }
    const retry = response.headers.get('Retry-After');
    const seconds = Number(retry);
    const delay = retry && Number.isFinite(seconds) ? Math.max(1000, seconds * 1000) : Math.max(1000, Date.parse(retry ?? '') - Date.now() || 1000);
    await response.body?.cancel();
    await new Promise<void>((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
      const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, delay);
      if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
    });
  }
}
// Main product prices on the translation page come from the shop catalog.
// Use the same currency for every sample, regardless of translation language.
export function translationMarketContext(data?: MarketsResponse) {
  const market = data && selectPreviewMarket(data.markets);
  const currencyCode = data?.shopCurrencyCode;
  const countryCode = market?.regionCodes.find(code => previewCurrency(market, code, currencyCode) === currencyCode);
  return { primary: market?.primary, marketId: market?.id, currencyCode, countryCode, locale: market?.defaultLocale ?? 'en' };
}

export function splitTranslationOffers(products: Product[], mainProductId?: string) {
  const samples = products.filter(p => p.id !== mainProductId).slice(0, 4);
  const giftCount = Math.ceil(samples.length / 2);
  return { gifts: samples.slice(0, giftCount), bundles: samples.slice(giftCount) };
}

export function useTranslationOffersPreview(shopId: string | null, fetcher: typeof fetch, catalog: Product[], mainProductId?: string) {
  const [data, setData] = useState<{ shopId: string; products: Product[]; markets: MarketsResponse }>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!shopId || !catalog.length) return;
    const controller = new AbortController();
    setError(false);
    void (async () => {
      const markets = await readTranslationPreviewData('/api/quantity-breaks/markets', fetcher, controller.signal) as MarketsResponse;
      if (!Array.isArray(markets.markets)) throw new Error('Invalid preview data');
      // One spare keeps four examples available when the shopper changes the main product.
      if (!controller.signal.aborted) setData({ shopId, markets, products: sampleTranslationOffers(catalog, Math.random, undefined, 5) });
    })().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [shopId, fetcher, retry, catalog]);
  const current = data?.shopId === shopId ? data : undefined;
  const samples = useMemo(() => splitTranslationOffers(current?.products ?? [], mainProductId), [current, mainProductId]);
  const gifts = useMemo(() => translationOfferModule('gifts', samples.gifts), [samples]);
  const bundles = useMemo(() => translationOfferModule('bundles', samples.bundles), [samples]);
  const context = { ...translationMarketContext(current?.markets), sessionKey: shopId ?? undefined };
  const giftPreview = useOfferModulePreview('gifts', gifts, context, fetcher);
  const bundlePreview = useOfferModulePreview('bundles', bundles, context, fetcher);
  return { gifts, bundles, preview: { gifts: giftPreview, bundles: bundlePreview }, currencyCode: context.currencyCode, marketId: context.marketId, error, retry: () => setRetry(n => n + 1) };
}
