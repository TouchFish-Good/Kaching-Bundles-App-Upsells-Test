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
      const response = await fetcher(url, { credentials: 'same-origin', signal: controller.signal });
      if (!response.ok) throw Error('Preview product unavailable');
      return response.json();
    };
    setResult({ key, state: 'loading' });
    void (async () => {
      if (scope === 'Product collections' && !collectionIds.length) return undefined;
      let id = scope === 'Specific products' ? productIds[0] : undefined;
      if (scope === 'Product collections' && collectionIds[0]) {
        const page = await read(`/api/quantity-breaks/collections/${encodeURIComponent(collectionIds[0])}/products`);
        if (!Array.isArray(page.products)) throw Error('Invalid collection products');
        id = page.products[0]?.id;
        if (!id) return undefined;
      }
      const page = await read(id ? `/api/quantity-breaks/products?ids=${encodeURIComponent(id)}` : '/api/quantity-breaks/products?limit=1');
      if (!Array.isArray(page.products)) throw Error('Invalid preview products');
      return id ? page.products.find((product: Product) => product.id === id) : page.products[0];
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
