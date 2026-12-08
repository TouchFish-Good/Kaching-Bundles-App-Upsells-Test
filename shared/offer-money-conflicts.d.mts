export type OfferMoneyRuleReference = {
  kind: 'tier' | 'gift' | 'bundle'; id: string; index: number;
  label?: string; productId?: string;
  mode: 'auto_convert' | 'specified_amount'; currencyCode?: string;
};
export type OfferMoneyConflict = { marketId: string; rules: OfferMoneyRuleReference[]; reason?: 'bundle_market_amount_required' | 'bundle_trigger' | 'same_main_product' | 'different_main_products' };
export function findOfferMoneyConflicts(campaign: {
  scope?: { kind: string; productIds?: string[]; excludedProductIds?: string[] };
  tiers: { tierId?: string; label?: string; quantity?: number; discountType?: string; discountValue?: number; marketOverrides?: Record<string, unknown> }[];
  gifts?: { enabled: boolean; items: unknown[] };
  bundles?: { enabled: boolean; items: unknown[] };
}): OfferMoneyConflict[];
