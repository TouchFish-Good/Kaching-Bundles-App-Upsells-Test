import type { AuthContext } from '../auth/session';
import { shoplineAdminHeaders } from './shopline-admin-request-headers';

export const CAMPAIGN_PRODUCT_FIELDS = 'id,title,status,image,options,variants';
const BASE_VERSION = 'v20260901';
const PRODUCT_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export type CampaignProduct = {
  id: string;
  title: string;
  status?: string;
  imageUrl: string | null;
  optionNames?: string[];
  variants: Array<{
    id: string;
    title: string;
    price: number | null;
    compareAtPrice: number | null;
    options: Array<{ name: string; value: string }>;
    imageUrl: string | null;
    inventory: number;
    inventoryPolicy: 'deny' | 'continue';
    inventoryTracker?: boolean;
    available: boolean;
  }>;
};

export class CampaignProductLookupError extends Error {}

function imageUrl(value: unknown): string | null {
  return value && typeof value === 'object' && typeof (value as { src?: unknown }).src === 'string'
    ? (value as { src: string }).src
    : null;
}

function nonBlank(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function productOptionNames(options: unknown): string[] {
  if (!Array.isArray(options)) return [];
  return options.map((option, index) => {
    const name = option && typeof option === 'object' ? option.name : option;
    return nonBlank(name)?.trim() ?? `Option ${index + 1}`;
  });
}

export function variantOptions(variant: Record<string, unknown>, names: string[]): Array<{ name: string; value: string }> {
  const nested = Array.isArray(variant.options) ? variant.options : [];
  const numbered = [variant.option1, variant.option2, variant.option3, variant.option4, variant.option5];
  const result = [];
  // Both formats may be partial. Match by position before dropping absent values.
  for (let index = 0; index < Math.max(nested.length, numbered.length); index++) {
    const entry = nested[index];
    const value = nonBlank(entry && typeof entry === 'object' ? entry.value : entry) ?? nonBlank(numbered[index]);
    if (value) result.push({ name: names[index] ?? `Option ${index + 1}`, value });
  }
  return result;
}

// No limit means explicitly untracked or overselling. Missing inventory
// metadata must keep the existing API-specific fallback.
export function previewStock(variant: Record<string, unknown>) {
  const tracker = variant.inventory_tracker ?? variant.inventoryTracker;
  const policy = variant.inventory_policy ?? variant.inventoryPolicy;
  if (tracker === false || policy === 'continue') return { stockAvailable: true };
  const quantity = variant.inventory_quantity ?? variant.inventory;
  if (tracker !== true || policy !== 'deny' || quantity == null || quantity === '') return {};
  const units = Number(quantity);
  if (!Number.isSafeInteger(units)) return {};
  return { stockAvailable: units > 0, inventoryLimit: Math.max(0, units) };
}

// Preserve a genuine zero. Number(null) and Number('') would otherwise turn
// a missing catalog quote into a free product on the translation preview.
function catalogPrice(raw: unknown): number | null {
  const value = typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function normalizeCampaignProduct(raw: unknown): CampaignProduct {
  if (!raw || typeof raw !== 'object') throw new CampaignProductLookupError('SHOPLINE product response is invalid.');
  const source = raw as Record<string, unknown>;
  const id = String(source.id ?? '');
  if (!PRODUCT_ID_PATTERN.test(id)) throw new CampaignProductLookupError('SHOPLINE product response has an invalid ID.');
  const status = nonBlank(source.status) ?? nonBlank(source.product_status) ?? nonBlank(source.publication_status)
    ?? (source.published === false ? 'unpublished' : undefined);
  const optionNames = productOptionNames(source.options);
  const variants = Array.isArray(source.variants) ? source.variants.flatMap((rawVariant, index) => {
    if (!rawVariant || typeof rawVariant !== 'object') return [];
    const variant = rawVariant as Record<string, unknown>;
    const variantId = String(variant.id ?? `${id}-${index + 1}`);
    if (!PRODUCT_ID_PATTERN.test(variantId)) return [];
    const options = variantOptions(variant, optionNames);
    const inventory = Math.max(0, Number(variant.inventory_quantity ?? variant.inventory ?? 0));
    const inventoryTracker = typeof (variant.inventory_tracker ?? variant.inventoryTracker) === 'boolean' ? Boolean(variant.inventory_tracker ?? variant.inventoryTracker) : undefined;
    const inventoryPolicy: 'deny' | 'continue' = (variant.inventory_policy ?? variant.inventoryPolicy) === 'continue' ? 'continue' : 'deny';
    const available = previewStock(variant).stockAvailable ?? (variant.available !== false && inventory > 0);
    return [{
      id: variantId,
      title: typeof variant.title === 'string' ? variant.title : options.map(option => option.value).join(' / ') || variantId,
      price: catalogPrice(variant.price),
      compareAtPrice: catalogPrice(variant.compare_at_price ?? variant.compareAtPrice),
      options,
      imageUrl: imageUrl(variant.image), inventory, inventoryPolicy, ...(inventoryTracker === undefined ? {} : { inventoryTracker }), available,
    }];
  }) : [];
  return { id, title: typeof source.title === 'string' ? source.title : id, ...(status ? { status } : {}), imageUrl: imageUrl(source.image), variants, ...(optionNames.length ? { optionNames } : {}) };
}

function validatedUniqueProductIds(ids: string[]): string[] {
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || ids.some((id) => !PRODUCT_ID_PATTERN.test(id))) {
    throw new CampaignProductLookupError('Product IDs must contain between 1 and 500 valid IDs.');
  }
  if (new Set(ids).size !== ids.length) throw new CampaignProductLookupError('Product IDs must be unique.');
  return ids;
}

export async function getCampaignProducts(
  session: AuthContext,
  ids: string[],
  fetcher: typeof fetch = session.shoplineFetch ?? fetch,
): Promise<{ products: CampaignProduct[]; missingIds: string[] }> {
  const requested = validatedUniqueProductIds(ids);
  const productsById = new Map<string, CampaignProduct>();
  for (let start = 0; start < requested.length; start += 50) {
    const batch = requested.slice(start, start + 50);
    const query = new URLSearchParams({ ids: batch.join(','), limit: String(batch.length), fields: CAMPAIGN_PRODUCT_FIELDS });
    const response = await fetcher(`https://${session.handle}.myshopline.com/admin/openapi/${BASE_VERSION}/products/products.json?${query}`, {
      headers: shoplineAdminHeaders(session.accessToken),
    });
    if (!response.ok) throw new CampaignProductLookupError(`SHOPLINE product lookup returned ${response.status}.`);
    const payload = await response.json() as { products?: unknown[] };
    if (!Array.isArray(payload.products) || payload.products.length > batch.length) throw new CampaignProductLookupError('SHOPLINE product response is invalid.');
    for (const raw of payload.products) {
      const product = normalizeCampaignProduct(raw);
      if (batch.includes(product.id)) productsById.set(product.id, product);
    }
  }
  return {
    products: requested.flatMap((id) => productsById.has(id) ? [productsById.get(id)!] : []),
    missingIds: requested.filter((id) => !productsById.has(id)),
  };
}

export class ShoplineAdminClient {
  constructor(private readonly session: AuthContext, private readonly fetcher: typeof fetch = session.shoplineFetch ?? fetch) {}

  private request(path: string, init: RequestInit = {}): Promise<Response> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return this.fetcher(`https://${this.session.handle}.myshopline.com/admin/api/${BASE_VERSION}${normalizedPath}`, {
      ...init,
      headers: shoplineAdminHeaders(this.session.accessToken, init.headers),
    });
  }

  get(path: string): Promise<Response> { return this.request(path); }
  post(path: string, body: unknown): Promise<Response> { return this.request(path, { method: 'POST', body: JSON.stringify(body) }); }
  put(path: string, body: unknown): Promise<Response> { return this.request(path, { method: 'PUT', body: JSON.stringify(body) }); }
  delete(path: string): Promise<Response> { return this.request(path, { method: 'DELETE' }); }
}
