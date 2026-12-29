// Only simultaneous reads in this editor share a page. A save always checks afresh.
type Page = { products: { id: string; title: string }[]; nextPageInfo?: string | null };
type ActivePage = { request: Promise<Page>; controller: AbortController; readers: number };

export function collectionPages(fetcher: typeof fetch) {
  const pending = new Map<string, ActivePage>();
  return async (url: string, signal: AbortSignal): Promise<Page> => {
    signal.throwIfAborted();
    let page = pending.get(url);
    if (!page) {
      const controller = new AbortController();
      const request = fetcher(url, { credentials: 'same-origin', signal: controller.signal }).then(async response => {
        if (!response.ok) throw Error('Collection products are unavailable.');
        const value: Page = await response.json();
        if (!Array.isArray(value.products) || (value.nextPageInfo != null &&
          (typeof value.nextPageInfo !== 'string' || !value.nextPageInfo || value.nextPageInfo.length > 2048))) {
          throw Error('Invalid collection page.');
        }
        return value;
      }).finally(() => {
        if (pending.get(url)?.controller === controller) pending.delete(url);
      });
      page = { controller, request, readers: 0 };
      pending.set(url, page);
    }
    const current = page;
    current.readers++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--current.readers === 0 && pending.get(url) === current) {
        pending.delete(url);
        current.controller.abort();
      }
    };
    signal.addEventListener('abort', release, { once: true });
    try {
      const result = await current.request;
      signal.throwIfAborted();
      return result;
    } finally {
      signal.removeEventListener('abort', release);
      release();
    }
  };
}
