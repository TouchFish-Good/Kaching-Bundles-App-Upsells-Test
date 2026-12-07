import type { Tier } from './model';

export type CombinationType = 'product' | 'order' | 'shipping';
export type CombinationSettings = {
  combineOrder?: boolean;
  combineProduct?: boolean;
  combineShipping?: boolean;
};
export type SpecifiedMarketCombinationRow = {
  tierId: string;
  label: string;
  marketNames: string[];
};

const fixedDiscountTypes = new Set<Tier['discountType']>([
  'fixed_amount',
  'fixed_price',
  'bundle_fixed_amount',
  'bundle_fixed_price',
]);

export function getEnabledCombinationTypes(settings: CombinationSettings): CombinationType[] {
  return [
    ...(settings.combineProduct ? ['product' as const] : []),
    ...(settings.combineOrder ? ['order' as const] : []),
    ...(settings.combineShipping ? ['shipping' as const] : []),
  ];
}

export function getSpecifiedMarketCombinationRows(
  tiers: Tier[],
  marketsById: Record<string, string>,
): SpecifiedMarketCombinationRow[] {
  return tiers.flatMap((tier) => {
    if (!fixedDiscountTypes.has(tier.discountType)) return [];
    const marketNames = Object.entries(tier.marketOverrides ?? {})
      .filter(([, override]) => override.mode === 'specified_amount')
      .map(([marketId]) => marketsById[marketId] ?? marketId);
    return marketNames.length
      ? [{ tierId: tier.tierId ?? '', label: tier.label || tier.tierId || '', marketNames }]
      : [];
  });
}

export function getSpecifiedBundleMarketRows(
  module: { enabled: boolean; items: { ruleId: string; productId: string; discountType: string; marketOverrides?: Record<string, { mode: string }> }[] },
  products: Record<string, { title: string }>,
  marketsById: Record<string, string>,
): SpecifiedMarketCombinationRow[] {
  if (!module.enabled) return [];
  return module.items.flatMap((item) => {
    if (item.discountType !== 'fixed_amount' && item.discountType !== 'fixed_price') return [];
    const marketNames = Object.entries(item.marketOverrides ?? {})
      .filter(([, override]) => override.mode === 'specified_amount')
      .map(([id]) => marketsById[id] ?? id);
    return marketNames.length ? [{ tierId: item.ruleId, label: products[item.productId]?.title ?? item.productId, marketNames }] : [];
  });
}
