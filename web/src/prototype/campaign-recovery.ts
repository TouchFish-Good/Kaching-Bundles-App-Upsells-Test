import type { Campaign, Tier } from './model';
import type { PrototypeScope } from './coverage';

type Fields = {
  name: string; discountName: string; scope: PrototypeScope;
  selectedProductIds: string[]; selectedCollectionIds: string[];
  tiers: (Tier & { tierId: string })[];
  timeZone: string; startsAt: string; endsAt: string; neverExpires: boolean;
  combineProduct: boolean; combineOrder: boolean; combineShipping: boolean;
  widget: NonNullable<Campaign['widget']>;
  gifts: NonNullable<Campaign['gifts']>; bundles: NonNullable<Campaign['bundles']>;
  amountDrafts: Record<string, string>; amountErrors: Record<string, string>;
  marketAmountDrafts: Record<string, string>; marketAmountErrors: Record<string, string>;
};
type Snapshot = { values: Fields; initial: string };

// Never copy a server revision from storage into a write. A newer detail read
// must not silently rebase an old local edit onto someone else's changes.
export function campaignRecovery(storage: Pick<Storage,'getItem'|'setItem'|'removeItem'>,
  storeId?: string, campaignId?: string, revision?: number) {
  const key = 'quantity-breaks:editor:v1:' + JSON.stringify([storeId, campaignId ?? null]);
  return {
    read(): Snapshot | undefined {
      if (!storeId) return;
      try {
        const raw = storage.getItem(key);
        if (!raw) return;
        const saved = JSON.parse(raw);
        const v = saved?.values;
        if (saved?.revision !== revision || typeof saved.initial !== 'string' ||
          !v?.widget?.variants || !Array.isArray(v.gifts?.items) || !Array.isArray(v.bundles?.items) ||
          !Array.isArray(v.tiers) || !Array.isArray(v.selectedProductIds) || !Array.isArray(v.selectedCollectionIds) ||
          typeof v.name !== 'string' || typeof v.timeZone !== 'string') return;
        return saved;
      } catch { return; }
    },
    write(values: Fields, initial: string) {
      if (!storeId) return;
      try { storage.setItem(key,JSON.stringify({ revision, values, initial })); }
      catch { /* The navigation guard also works without session storage. */ }
    },
    clear() {
      if (!storeId) return;
      try { storage.removeItem(key); } catch { /* Restricted embedded browser. */ }
    },
  };
}
