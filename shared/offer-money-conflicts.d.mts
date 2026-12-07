export type OfferMoneyRuleReference = {
  kind: 'tier' | 'gift' | 'bundle'; id: string; index: number;
  label?: string; productId?: string;
  mode: 'auto_convert' | 'specified_amount'; currencyCode?: string;
};
export type OfferMoneyConflict = { marketId: string; rules: OfferMoneyRuleReference[] };
export function findOfferMoneyConflicts(campaign: {
  tiers: { tierId?: string; label?: string; discountType?: string; discountValue?: number; marketOverrides?: Record<string, unknown> }[];
  gifts?: { enabled: boolean; items: unknown[] };
  bundles?: { enabled: boolean; items: unknown[] };
}): OfferMoneyConflict[];
