import type { Tier } from './model';
import { offerMarketOverrideForTier, type OfferRule } from '../../../shared/offer-core.mjs';

export type CombinationType = 'product' | 'order' | 'shipping';
export type CombinationSettings = {
  combineOrder?: boolean;
  combineProduct?: boolean;
  combineShipping?: boolean;
};
export type CombinationSource = { kind: 'tier' } | { kind: 'bundle'; productId: string; ruleId: string; index: number };
export type SpecifiedMarketCombinationRow = {
  tierId: string;
  label: string;
  marketNames: string[];
  sources?: CombinationSource[];
  marketSources?: Array<{ marketName: string; sources: CombinationSource[] }>;
  allMarkets?: boolean;
};
type BundleMoney = Pick<OfferRule, 'ruleId' | 'productId' | 'discountType' | 'discountValue' | 'marketOverrides' | 'trigger'>;
type BundleModule = { enabled: boolean; items: BundleMoney[] };

function reachable(rule: BundleMoney, tiers: Tier[], tier: Tier): boolean {
  if (rule.trigger.type === 'tiers') return rule.trigger.tierIds.includes(tier.tierId ?? '');
  const min = tier.quantity;
  const max = Math.min(Number.MAX_SAFE_INTEGER, ...tiers.filter(t => t.quantity > min).map(t => t.quantity - 1));
  const { operator, quantity } = rule.trigger;
  return operator === 'eq' ? min <= quantity && quantity <= max : operator === 'gt' ? max > quantity : max >= quantity;
}

function zeroDiscount(rule: BundleMoney, tier: Tier, marketId?: string): boolean {
  if (rule.discountType === 'percentage') return rule.discountValue === 0;
  if (rule.discountType !== 'fixed_amount') return false;
  const override = offerMarketOverrideForTier(rule, tier, marketId);
  return override !== null && (override?.mode === 'specified_amount' ? override.amountMinor : rule.discountValue) === 0;
}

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
  bundles?: BundleModule,
  activeMarketIds?: string[],
): SpecifiedMarketCombinationRow[] {
  return tiers.flatMap((tier) => {
    const items = bundles?.enabled ? bundles.items.filter(item => reachable(item, tiers, tier)) : [];
    const marketIds = new Set([...Object.keys(tier.marketOverrides ?? {}), ...items.flatMap(item => Object.keys(item.marketOverrides ?? {}))]);
    const marketRows = [...marketIds].filter(id => !activeMarketIds || activeMarketIds.includes(id)).flatMap(marketId => {
      const own = tier.marketOverrides?.[marketId];
      const sources: NonNullable<SpecifiedMarketCombinationRow['sources']> = [];
      if (fixedDiscountTypes.has(tier.discountType) && own?.mode === 'specified_amount' && (own.amountMinor ?? 0) > 0) sources.push({ kind: 'tier' });
      for (const item of items) {
        if (item.discountType === 'percentage') continue;
        const override = offerMarketOverrideForTier(item, tier, marketId);
        if (override?.mode === 'specified_amount' && override.amountMinor > 0) sources.push({ kind: 'bundle', productId: item.productId, ruleId: item.ruleId, index: bundles!.items.indexOf(item) });
      }
      if (!sources.length) return [];
      return [{ tierId: tier.tierId ?? '', label: tier.label || tier.tierId || '', marketNames: [marketsById[marketId] ?? marketId], sources }];
    });
    if (!marketRows.length) return [];
    const sourceKey = (source: CombinationSource) => source.kind === 'tier' ? 'tier' : `bundle:${source.ruleId}`;
    const sources = [...new Map(marketRows.flatMap(row => row.sources).map(source => [sourceKey(source), source])).values()]
      .sort((a, b) => (a.kind === 'tier' ? -1 : a.index) - (b.kind === 'tier' ? -1 : b.index));
    const differingSources = marketRows.some(row => row.sources.length !== sources.length || row.sources.some((source, i) => sourceKey(source) !== sourceKey(sources[i])));
    return [{ tierId: tier.tierId ?? '', label: tier.label || tier.tierId || '', marketNames: marketRows.flatMap(row => row.marketNames), sources,
      ...(differingSources ? { marketSources: marketRows.map(row => ({ marketName: row.marketNames[0], sources: row.sources })) } : {}),
    }];
  });
}

export function getZeroDiscountBundleMarketRows(module: BundleModule, tiers: Tier[], products: Record<string, { title: string }>, marketsById: Record<string, string>, locale = 'en', activeMarketIds?: string[]): SpecifiedMarketCombinationRow[] {
  if (!module.enabled || activeMarketIds?.length === 0) return [];
  return module.items.flatMap(item => {
    const eligibleTiers = tiers.filter(tier => reachable(item, tiers, tier));
    if (!eligibleTiers.length) return [];
    const marketIds = activeMarketIds ?? [...new Set([...Object.keys(marketsById), ...Object.keys(item.marketOverrides ?? {}), ...eligibleTiers.flatMap(t => Object.keys(t.marketOverrides ?? {}))])];
    const allMarkets = [undefined, ...marketIds].every(market => eligibleTiers.every(tier => zeroDiscount(item, tier, market)));
    const marketNames = allMarkets ? [] : marketIds.flatMap(market => {
      const zeroTiers = eligibleTiers.filter(tier => zeroDiscount(item, tier, market));
      if (!zeroTiers.length) return [];
      const name = marketsById[market] ?? market;
      const labels = zeroTiers.map(t => t.label || t.tierId).join(/^(zh|ja)/i.test(locale) ? '、' : ', ');
      return [zeroTiers.length === eligibleTiers.length ? name : /^(zh|ja)/i.test(locale) ? `${name}（${labels}）` : `${name} (${labels})`];
    });
    return allMarkets || marketNames.length ? [{ tierId: item.ruleId, label: products[item.productId]?.title ?? item.productId, marketNames, allMarkets }] : [];
  });
}
