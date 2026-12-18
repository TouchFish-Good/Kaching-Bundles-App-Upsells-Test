import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product } from './CampaignProductPicker';

type PreviewSource = {
  fetcher: typeof fetch;
  scope: string;
  productIds: string[];
  collectionIds: string[];
};
type Result = { key: string; state: 'loading' | 'ready' | 'empty' | 'error'; product?: Product; emptyReason?: 'no-collection' | 'empty-collection' };

// Scope selection owns the automatic preview. The key also hides stale content
// during the render before effect cleanup, including fetchers that ignore abort.
export function useCampaignPreviewProduct({ fetcher, scope, productIds, collectionIds }: PreviewSource) {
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
        const id = scope === 'Specific products' ? productIds[0] : undefined;
        const page = await read(id ? `/api/quantity-breaks/products?ids=${encodeURIComponent(id)}` : '/api/quantity-breaks/products?limit=1');
        if (!Array.isArray(page.products)) throw Error('Invalid preview products');
        return id ? page.products.find((product: Product) => product.id === id) : page.products[0];
      }

      const productsById = new Map<string, Product>();
      let firstProduct: Product | undefined;
      for (const collectionId of collectionIds) {
        let cursor: string | null = null;
        const seenCursors = new Set<string>();
        do {
          const query = cursor ? `?page_info=${encodeURIComponent(cursor)}` : '';
          const page = await read(`/api/quantity-breaks/collections/${encodeURIComponent(collectionId)}/products${query}`);
          if (!Array.isArray(page.products)) throw Error('Invalid collection products');
          const ids: string[] = page.products.map((product: { id: string }) => product.id);
          const missingIds = [...new Set(ids.filter(id => !productsById.has(id)))];
          if (missingIds.length) {
            const details = await read(`/api/quantity-breaks/products?ids=${encodeURIComponent(missingIds.join(','))}`);
            if (!Array.isArray(details.products)) throw Error('Invalid preview products');
            for (const product of details.products as Product[]) productsById.set(product.id, product);
          }
          for (const id of ids) {
            const product = productsById.get(id);
            if (!product) continue;
            firstProduct ??= product;
            if (product.variants?.some(variant => variant.available === true)) return product;
          }
          const next = page.nextPageInfo;
          if (next != null && (typeof next !== 'string' || !next || seenCursors.has(next))) {
            throw Error('Invalid collection pagination');
          }
          cursor = next ?? null;
          if (cursor) seenCursors.add(cursor);
        } while (cursor);
      }
      return firstProduct;
    })().then(product => {
      if (!controller.signal.aborted) setResult({ key, product, state: product ? 'ready' : 'empty', ...(!product && scope === 'Product collections' ? { emptyReason: collectionIds.length ? 'empty-collection' as const : 'no-collection' as const } : {}) });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, state: 'error' });
    });
    return () => controller.abort();
  }, [fetcher, key, revision]);
  const chooseProduct = useCallback((product: Product) => {
    request.current?.abort();
    setResult({ key, product, state: 'ready' });
  }, [key]);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  return { ...(result.key === key ? result : { state: 'loading' as const, product: undefined, emptyReason: undefined }), chooseProduct, retry };
}
