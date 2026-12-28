import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product } from './CampaignProductPicker';

type PreviewSource = {
  fetcher: typeof fetch;
  scope: string;
  productIds: string[];
  collectionIds: string[];
};
const noCandidates: Product[] = [];
type PreviewLookup = { product?: Product; products?: Product[] };
type Result = { key: string; state: 'loading' | 'ready' | 'empty' | 'error'; product?: Product; products?: Product[]; emptyReason?: 'no-collection' | 'empty-collection' };

// Scope selection owns the automatic preview. The key also hides stale content
// during the render before effect cleanup, including fetchers that ignore abort.
export function useCampaignPreviewProduct({ fetcher, scope, productIds, collectionIds }: PreviewSource) {
  const scoped = scope === 'Product collections' || (scope === 'Specific products' && productIds.length > 0);
  const key = JSON.stringify([scope, scope === 'Product collections' ? collectionIds : productIds]);
  const [result, setResult] = useState<Result>({ key, state: 'loading' });
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController>();
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const read = async (url: string) => {
      controller.signal.throwIfAborted();
      const response = await fetcher(url, { credentials: 'same-origin', signal: controller.signal });
      if (!response.ok) throw Error('Preview product unavailable');
      return response.json();
    };
    setResult({ key, state: 'loading' });
    void (async () => {
      if (scope !== 'Product collections') {
        const ids = scope === 'Specific products' ? productIds : [];
        const fetchedProducts: Product[] = [];
        if (ids.length) {
          for (let index = 0; index < ids.length; index += 500) {
            const page = await read(`/api/quantity-breaks/products?ids=${encodeURIComponent(ids.slice(index, index + 500).join(','))}`);
            if (!Array.isArray(page.products)) throw Error('Invalid preview products');
            fetchedProducts.push(...page.products as Product[]);
          }
        } else {
          const page = await read('/api/quantity-breaks/products?limit=1');
          if (!Array.isArray(page.products)) throw Error('Invalid preview products');
          fetchedProducts.push(...page.products as Product[]);
        }
        const productsById = new Map(fetchedProducts.map((product) => [product.id, product]));
        const products = ids.length ? ids.map((id) => productsById.get(id)).filter((product): product is Product => Boolean(product)) : fetchedProducts;
        return { product: products[0], products: ids.length ? products : undefined };
      }

      const productsById = new Map<string, Product>();
      let firstProduct: Product | undefined;
      let firstAvailableProduct: Product | undefined;
      let shown: Product | undefined;
      const visited = new Set<string>();
      for (const collectionId of collectionIds) {
        let cursor: string | null = null;
        const seenCursors = new Set<string>();
        do {
          const query = cursor ? `?page_info=${encodeURIComponent(cursor)}` : '';
          const page = await read(`/api/quantity-breaks/collections/${encodeURIComponent(collectionId)}/products${query}`);
          if (!Array.isArray(page.products)) throw Error('Invalid collection products');
          const ids: string[] = page.products.map((product: { id: string }) => product.id);
          const missingIds = [...new Set(ids.filter(id => !visited.has(id)))];
          if (missingIds.length) {
            const details = await read(`/api/quantity-breaks/products?ids=${encodeURIComponent(missingIds.join(','))}`);
            if (!Array.isArray(details.products)) throw Error('Invalid preview products');
            const byId = new Map((details.products as Product[]).map(product => [product.id, product]));
            for (const id of missingIds) {
              visited.add(id);
              const product = byId.get(id);
              if (product) productsById.set(id, product);
            }
          }
          for (const id of ids) {
            const product = productsById.get(id);
            if (!product) continue;
            firstProduct ??= product;
            if (!firstAvailableProduct && product.variants?.some(variant => variant.available === true)) firstAvailableProduct = product;
          }
          // Show a verified product early, but keep the picker closed until all pages are checked.
          const candidate = firstAvailableProduct ?? firstProduct;
          if (candidate && candidate !== shown && !controller.signal.aborted) {
            shown = candidate;
            setResult({ key, state: 'loading', product: candidate });
          }
          const next = page.nextPageInfo;
          if (next != null && (typeof next !== 'string' || !next || seenCursors.has(next))) {
            throw Error('Invalid collection pagination');
          }
          cursor = next ?? null;
          if (cursor) seenCursors.add(cursor);
        } while (cursor);
      }
      return { product: firstAvailableProduct ?? firstProduct, products: [...productsById.values()] };
    })().then((value: PreviewLookup) => {
      const { product, products } = value;
      if (!controller.signal.aborted) setResult({ key, product, products, state: product ? 'ready' : 'empty', ...(!product && scope === 'Product collections' ? { emptyReason: collectionIds.length ? 'empty-collection' as const : 'no-collection' as const } : {}) });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, state: 'error' });
    });
    return () => controller.abort();
  }, [fetcher, key, revision]);
  const visible = result.key === key ? result : { key, state: 'loading' as const, product: undefined, products: undefined, emptyReason: undefined };
  // Only an unrestricted picker may use undefined to request the entire catalog.
  const products = scoped ? visible.products ?? noCandidates : undefined;
  const chooseProduct = useCallback((product: Product) => {
    const candidate = scoped ? products?.find(item => item.id === product.id) : product;
    if (!candidate) return;
    request.current?.abort();
    setResult({ key, product: candidate, products, state: 'ready' });
  }, [key, scoped, products]);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  return { ...visible, products, chooseProduct, retry };
}
