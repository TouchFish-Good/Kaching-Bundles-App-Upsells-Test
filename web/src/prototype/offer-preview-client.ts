import { useEffect, useMemo, useRef, useState } from "react";
import type { OfferModuleConfig } from "../../../shared/offer-core.mjs";
import { normalizeStorefrontLocale } from "./storefront-locales";
export type OfferPrice = {
  amountMinor: number;
  currencyCode: string;
  currencyDecimals: number;
};
export type OfferPreviewVariant = {
  inventoryLimit?: number;
  id: string;
  catalogPosition?: number;
  title?: string;
  available: boolean;
  availability?: "available" | "sold_out" | "unknown";
  unavailableReason?: string;
  options?: Array<{ name: string; value: string }>;
  price: OfferPrice | null;
  compareAtPrice?: OfferPrice | null;
  imageUrl?: string | null;
};
export type OfferPreviewProduct = {
  /** Metadata retained during refresh; prices are removed and cannot authorize savings. */
  stale?: boolean;
  status?: string;
  id: string;
  title: string;
  identityVerified: boolean;
  available: boolean;
  imageUrl?: string | null;
  availability?: "available" | "sold_out" | "unknown";
  variants: OfferPreviewVariant[];
  unavailableReason?: string;
  reason?: string;
};
export type OfferPreviewState = {
  state: "loading" | "ready" | "unavailable";
  products: OfferPreviewProduct[];
  retryAt?: number;
  retry?: () => void;
  error?: string;
};
export type OfferModulePreviewState = { gifts: OfferPreviewState; bundles: OfferPreviewState };
export type OfferPreviewContext = {
  onOfferExpiry?: () => void;
  primary?: boolean;
  sessionKey?: string;
  marketId?: string;
  currencyCode?: string;
  countryCode?: string;
  locale?: string;
};
export class OfferPreviewError extends Error {
  constructor(
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}
// Only scheduling metadata is shared; authenticated prices remain hook-local.
const previewQueues = new WeakMap<typeof fetch, Map<string, { tail: Promise<unknown>; retryUntil: number }>>();
function previewQueue(fetcher: typeof fetch, sessionKey = "") {
  let sessions = previewQueues.get(fetcher);
  if (!sessions) previewQueues.set(fetcher, sessions = new Map());
  let queue = sessions.get(sessionKey);
  if (!queue) sessions.set(sessionKey, queue = { tail: Promise.resolve(), retryUntil: 0 });
  return queue;
}
function abortableDelay(delay: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, delay);
    if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
  });
}
export async function loadOfferPreview(
  selection: Array<{ productId: string; variantIds: string[] }>, revision: string,
  context: OfferPreviewContext, fetcher: typeof fetch, signal?: AbortSignal,
  kind?: "gifts" | "bundles",
): Promise<OfferPreviewProduct[]> {
  if (!kind) return requestOfferPreview(selection, revision, context, fetcher, signal);
  const queue = previewQueue(fetcher, context.sessionKey);
  const run = queue.tail.catch(() => {}).then(async () => {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    while (queue.retryUntil > Date.now()) await abortableDelay(queue.retryUntil - Date.now(), signal);
    try { return await requestOfferPreview(selection, revision, context, fetcher, signal, kind); }
    catch (error) {
      if (error instanceof OfferPreviewError && error.retryAfter)
        queue.retryUntil = Math.max(queue.retryUntil, Date.now() + error.retryAfter * 1000);
      throw error;
    }
  });
  queue.tail = run.catch(() => {});
  return run;
}
async function requestOfferPreview(
  selection: Array<{ productId: string; variantIds: string[] }>,
  revision: string,
  context: OfferPreviewContext,
  fetcher: typeof fetch,
  signal?: AbortSignal,
  kind?: "gifts" | "bundles",
): Promise<OfferPreviewProduct[]> {
  const { primary: _primary, ...requestContext } = context;
  const response = await fetcher(kind ? `/api/quantity-breaks/${kind}/preview` : "/api/quantity-breaks/offer-preview", {
    method: "POST",
    credentials: "same-origin",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ selection, revision, ...requestContext }),
  });
  const body = await response.json().catch(() => null);
  if (response.status === 429) {
    const raw = response.headers.get("Retry-After");
    const header =
      raw && /^\d+$/.test(raw)
        ? Number(raw)
        : raw
          ? Math.ceil((Date.parse(raw) - Date.now()) / 1000)
          : 0;
    throw new OfferPreviewError(
      "Preview temporarily unavailable",
      Math.min(3600, Math.max(1, header || Number(body?.retryAfter) || 1)),
    );
  }
  if (!response.ok)
    throw new OfferPreviewError(body?.error || "Preview unavailable");
  const locale = normalizeStorefrontLocale(context.locale) ?? "en";
  if (
    body?.version !== 2 ||
    body.revision !== revision ||
    body.locale !== locale ||
    (context.marketId && body.marketId !== context.marketId) ||
    (context.currencyCode && body.currencyCode !== context.currencyCode) ||
    !Array.isArray(body.products)
  )
    throw new OfferPreviewError("Stale preview context");
  const allowed = new Map(
    selection.map((item) => [item.productId, new Set(item.variantIds)]),
  );
  return body.products
    .filter(
      (p: OfferPreviewProduct) =>
        typeof p.id === "string" &&
        allowed.has(p.id) &&
        p.identityVerified === true &&
        Array.isArray(p.variants),
    )
    .map((p: OfferPreviewProduct) => ({
      ...p,
      variants: p.variants.filter(
        (v) => typeof v.id === "string" && allowed.get(p.id)!.has(v.id),
      ),
    }));
}
function temporarilyMissing(v: OfferPreviewVariant) {
  return v.availability !== "sold_out" && (
    v.unavailableReason === "availability_unknown" ||
    v.unavailableReason === "price_context_unavailable" ||
    v.unavailableReason === "price_unavailable"
  );
}

type ProductQuote = { product: OfferPreviewProduct; expiresAt: number };
type QuoteCache = Map<string, ProductQuote>;
const MAX_PREVIEW_CONTEXTS = 4;

export function useOfferPreview(
  gifts: OfferModuleConfig | undefined,
  bundles: OfferModuleConfig | undefined,
  context: OfferPreviewContext,
  fetcher: typeof fetch,
  kind?: "gifts" | "bundles",
): OfferPreviewState {
  const demand = [gifts, bundles]
    .filter((m) => m?.enabled)
    .flatMap((m) => m!.items);
  const requested = new Map<string, Set<string>>();
  for (const rule of demand) {
    const ids = requested.get(rule.productId) ?? new Set<string>();
    rule.allowedVariantIds.forEach(id => ids.add(id));
    requested.set(rule.productId, ids);
  }
  const selectionsKey = [...requested].sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, ids]) => [productId, [...ids].sort()] as const);
  const key = demand.length ? JSON.stringify([selectionsKey, context.marketId ?? "", context.currencyCode ?? "", context.countryCode ?? "", context.sessionKey ?? "", normalizeStorefrontLocale(context.locale) ?? "en"]) : "";
  const contextKey = JSON.stringify([context.marketId ?? "", context.currencyCode ?? "", context.countryCode ?? "", context.sessionKey ?? "", normalizeStorefrontLocale(context.locale) ?? "en"]);
  // A mounted editor owns its caches. Never carry a quote, metadata or
  // cooldown across an authenticated fetcher or store change.
  const session = useMemo(() => ({
    quotes: new Map<string, QuoteCache>(),
    metadata: new Map<string, OfferPreviewProduct>(),
    retryUntil: 0,
  }), [fetcher, context.sessionKey]);
  const activeCache = useMemo(() => ({
    products: session.quotes.get(contextKey) ?? new Map<string, ProductQuote>(),
    pending: new Map<string, Set<string>>(),
    metadata: context.sessionKey ? session.metadata : new Map<string, OfferPreviewProduct>(),
  }), [session, contextKey, context.sessionKey]);
  const lastContext = useRef<string>();
  const visibleProducts = () => selectionsKey.flatMap(([id]) => {
    const cached = activeCache.products.get(id);
    const fresh = cached && cached.expiresAt > Date.now();
    const metadata = activeCache.metadata.get(id);
    const product = fresh ? cached.product : metadata;
    if (!product) return [];
    const wanted = requested.get(id)!;
    const pending = activeCache.pending.get(id);
    // Preserve the selected SKU when a faster batch returns a different one.
    // Placeholders cannot authorize a price, a stock deduction or an add.
    const placeholders = fresh && pending?.size
      ? metadata?.variants.filter(v => wanted.has(v.id) && pending.has(v.id)) ?? [] : [];
    if (!placeholders.length && product.variants.every(v => wanted.has(v.id))) return [product];
    const variants = product.variants.filter(v => wanted.has(v.id) && (!fresh || !pending?.has(v.id)));
    if (placeholders.length) {
      variants.push(...placeholders);
      variants.sort((a,b) => (a.catalogPosition ?? Infinity) - (b.catalogPosition ?? Infinity));
    }
    return [{ ...product, variants }];
  });
  const [attempt, setAttempt] = useState(0);
  const sequence = useRef(0);
  const [result, setResult] = useState<{
    key: string;
    fetcher?: typeof fetch;
    value: OfferPreviewState;
  }>({ key: "", value: { state: "unavailable", products: [] } });
  useEffect(() => {
    if (!key) return;
    const switching = lastContext.current !== undefined && lastContext.current !== contextKey;
    lastContext.current = contextKey;
    session.quotes.delete(contextKey);
    session.quotes.set(contextKey, activeCache.products);
    if (session.quotes.size > MAX_PREVIEW_CONTEXTS)
      session.quotes.delete(session.quotes.keys().next().value!);
    for (const id of activeCache.metadata.keys()) if (!requested.has(id)) activeCache.metadata.delete(id);
    const controller = new AbortController();
    const revision = `draft-${++sequence.current}`;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    const run = async () => {
      if (controller.signal.aborted) return;
      clearTimeout(timer);
      if (Date.now() < session.retryUntil) {
        setResult({
          key,
          fetcher,
          value: {
            state: "unavailable",
            products: visibleProducts(),
            retryAt: session.retryUntil,
          },
        });
        timer = setTimeout(run, session.retryUntil - Date.now());
        return;
      }
      let expired = false;
      for (const [id, entry] of activeCache.products) {
        if (entry.expiresAt > Date.now()) continue;
        activeCache.products.delete(id);
        if (requested.has(id)) expired = true;
      }
      if (expired) context.onOfferExpiry?.();
      const cachedAtStart = new Map(activeCache.products);
      // Non-primary prices are serialized upstream. Leave room for network
      // latency in the worker deadline, and publish each batch as it finishes.
      const limit = context.primary === false ? 6 : 16;
      const items = new Map<string, string[]>();
      activeCache.pending.clear();
      for (const [productId, ids] of requested) {
        const cached = activeCache.products.get(productId);
        const known = cached && cached.expiresAt > Date.now() ? new Set(cached.product.variants.filter(v => !temporarilyMissing(v)).map(v => v.id)) : new Set<string>();
        const missing = [...ids].filter(id => !known.has(id));
        if (missing.length) {
          items.set(productId, missing);
          activeCache.pending.set(productId, new Set(missing));
        }
      }
      // Market prices are serialized. Give each card a usable first SKU
      // before waiting for the rest of a large product's options.
      const orderedItems = [...items].sort(([, a], [, b]) => a.length - b.length);
      const batches: Array<Array<{productId: string; variantIds: string[]}>> = [];
      if (context.primary === false && orderedItems.reduce((sum, [, ids]) => sum + ids.length, 0) > limit) {
        for (let start = 0; start < orderedItems.length; start += limit) {
          batches.push(orderedItems.slice(start, start + limit).map(([productId, ids]) => ({
            productId, variantIds: ids.splice(0, 1),
          })));
        }
      }
      const selections = orderedItems.flatMap(([productId, ids]) =>
        Array.from({ length: Math.ceil(ids.length / limit) }, (_, i) => ({
          productId,
          variantIds: ids.slice(i * limit, (i + 1) * limit),
        })),
      );
      for (const selection of selections) {
        const last = batches.at(-1);
        if (
          !last ||
          last.length >= 20 ||
          last.some((s) => s.productId === selection.productId) ||
          last.reduce((n, s) => n + s.variantIds.length, 0) +
            selection.variantIds.length >
            limit
        )
          batches.push([selection]);
        else last.push(selection);
      }
      setResult({ key, fetcher, value: { state: batches.length ? "loading" : "ready", products: visibleProducts() } });
      try {
        for (const batch of batches) {
          const products = await loadOfferPreview(batch, revision, context, fetcher, controller.signal, kind);
          if (controller.signal.aborted) return;
          for (const product of products) {
            const previous = activeCache.products.get(product.id);
            const old = previous && previous.expiresAt > Date.now() ? previous.product : undefined;
            const variants = new Map(old?.variants.map(v => [v.id, v]));
            product.variants.forEach(v => variants.set(v.id, v));
            const ordered = [...variants.values()].sort((a, b) =>
              (a.catalogPosition ?? Infinity) - (b.catalogPosition ?? Infinity));
            const available = ordered.some(v => v.available);
            const availability = ordered.some(v => v.availability === "available") ? "available"
              : ordered.length && ordered.every(v => v.availability === "sold_out") ? "sold_out" : "unknown";
            activeCache.products.set(product.id, {
              product: { ...product, available, availability, unavailableReason: available ? undefined : product.unavailableReason, variants: ordered },
              // Extending a product must not extend the life of its old prices.
              expiresAt: Math.min(old ? previous!.expiresAt : Infinity, Date.now() + 5 * 60_000),
            });
          }
          for (const {productId, variantIds} of batch) {
            const pending = activeCache.pending.get(productId);
            for (const id of variantIds) pending?.delete(id);
            if (pending?.size) continue;
            const refreshed = activeCache.products.get(productId)?.product;
            if (refreshed) activeCache.metadata.set(productId, {
              ...refreshed, stale: true, available: false, availability: 'unknown', unavailableReason: undefined,
              variants: refreshed.variants.map(v => ({
                ...v, available: false, availability: 'unknown', inventoryLimit: undefined,
                unavailableReason: undefined, price: null, compareAtPrice: null,
              })),
            });
          }
          setResult({ key, fetcher, value: { state: "loading", products: visibleProducts() } });
        }
        if (!controller.signal.aborted) {
          // Only recover variants known before this request. A genuinely omitted
          // API variant must not create an unbounded immediate retry loop.
          const lostCachedVariant = selectionsKey.some(([id, ids]) => {
            const before = cachedAtStart.get(id);
            const after = activeCache.products.get(id);
            const known = new Set(after?.product.variants.map(v => v.id));
            return before?.product.variants.some(v => ids.includes(v.id) && !known.has(v.id));
          });
          const products = visibleProducts();
          if (products.some(p => p.variants.some(temporarilyMissing))) {
            const retry = retries < 2;
            setResult({ key, fetcher, value: { state: retry ? "loading" : "unavailable", products } });
            if (retry) timer = setTimeout(run, 1000 * 2 ** retries++);
            return;
          }
          retries = 0;
          setResult({ key, fetcher, value: { state: lostCachedVariant ? "loading" : "ready", products } });
          const expiration = Math.min(...selectionsKey.flatMap(([id]) => {
            const entry = activeCache.products.get(id);
            return entry ? [entry.expiresAt] : [];
          }));
          if (lostCachedVariant) timer = setTimeout(run, 1);
          else if (Number.isFinite(expiration))
            timer = setTimeout(run, Math.max(1, expiration - Date.now()));
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const seconds =
          error instanceof OfferPreviewError ? error.retryAfter : undefined;
        setResult({
          key,
          fetcher,
          value: {
            state: "unavailable",
            products: visibleProducts(),
            error: String(error),
            retryAt: seconds ? Date.now() + seconds * 1000 : undefined,
          },
        });
        if (seconds) {
          session.retryUntil = Date.now() + seconds * 1000;
          timer = setTimeout(run, seconds * 1000);
        }
      }
    };
    if (kind && !switching) timer = setTimeout(run, 300);
    else void run();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, fetcher, kind, attempt, context.primary, context.onOfferExpiry, session, activeCache]);
  return result.key === key && result.fetcher === fetcher
    ? {
        ...result.value,
        products: key ? visibleProducts() : [],
        retry: key && result.value.state === "unavailable" && !result.value.retryAt
          ? () => setAttempt(n => n + 1) : undefined,
      }
    : { state: key ? "loading" : "unavailable", products: key ? visibleProducts() : [] };
}

export function useOfferModulePreview(kind: "gifts" | "bundles", module: OfferModuleConfig | undefined, context: OfferPreviewContext, fetcher: typeof fetch): OfferPreviewState {
  return useOfferPreview(kind === "gifts" ? module : undefined, kind === "bundles" ? module : undefined, context, fetcher, kind);
}
