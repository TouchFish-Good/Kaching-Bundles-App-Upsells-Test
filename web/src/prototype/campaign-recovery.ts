import type { Campaign, Tier } from './model';
import type { PrototypeScope } from './coverage';

export type Fields = {
  name: string; discountName: string; scope: PrototypeScope;
  selectedProductIds: string[]; selectedCollectionIds: string[]; excludedProductIds?: string[];
  tiers: (Tier & { tierId: string })[];
  timeZone: string; startsAt: string; endsAt: string; neverExpires: boolean;
  combineProduct: boolean; combineOrder: boolean; combineShipping: boolean;
  widget: NonNullable<Campaign['widget']>;
  gifts: NonNullable<Campaign['gifts']>; bundles: NonNullable<Campaign['bundles']>;
  amountDrafts: Record<string, string>; amountErrors: Record<string, string>;
  marketAmountDrafts: Record<string, string>; marketAmountErrors: Record<string, string>;
};
// Keep the inactive picker drafts for switching back, but never prompt to
// save selections the active scope will not submit.
export function editorSnapshot(fields: Fields & { giftDraftError: string; bundleDraftError: string }) {
  return JSON.stringify({
    ...fields,
    selectedProductIds: fields.scope === 'Specific products' ? fields.selectedProductIds : [],
    selectedCollectionIds: fields.scope === 'Product collections' ? fields.selectedCollectionIds : [],
    excludedProductIds: fields.scope === 'Exclude specific products' ? fields.excludedProductIds ?? [] : [],
  });
}

type Snapshot = { values: Fields; initial: string; creationId?: string };

// Never copy a server revision from storage into a write. A newer detail read
// must not silently rebase an old local edit onto someone else's changes.
export function campaignRecovery(storage: Pick<Storage,'getItem'|'setItem'|'removeItem'>,
  storeId?: string, campaignId?: string, revision?: number) {
  const key = 'quantity-breaks:editor:v1:' + JSON.stringify([storeId, campaignId ?? null]);
  function read(conflict = false): Snapshot | undefined {
    if (!storeId) return;
    try {
      const raw = storage.getItem(key);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const v = saved?.values;
      if ((saved?.revision !== revision) !== conflict || typeof saved.initial !== 'string' ||
        !v?.widget?.variants || !Array.isArray(v.gifts?.items) || !Array.isArray(v.bundles?.items) ||
        (v.excludedProductIds !== undefined && (!Array.isArray(v.excludedProductIds) || v.excludedProductIds.some((id: unknown) => typeof id !== 'string' || !id.trim()))) ||
        !Array.isArray(v.tiers) || !Array.isArray(v.selectedProductIds) || !Array.isArray(v.selectedCollectionIds) ||
        typeof v.name !== 'string' || typeof v.timeZone !== 'string') return;
      if (saved.creationId && (typeof saved.creationId !== 'string' || !/^local-[a-f0-9-]+$/i.test(saved.creationId))) return;
      return saved;
    } catch { return; }
  }
  return {
    read: () => read(),
    conflict: () => campaignId ? read(true) : undefined,
    write(values: Fields, initial: string, creationId?: string) {
      if (!storeId) return;
      try { storage.setItem(key,JSON.stringify({ revision, values, initial, creationId })); }
      catch { /* The navigation guard also works without session storage. */ }
    },
    clear() {
      if (!storeId) return;
      try { storage.removeItem(key); } catch { /* Restricted embedded browser. */ }
    },
  };
}
