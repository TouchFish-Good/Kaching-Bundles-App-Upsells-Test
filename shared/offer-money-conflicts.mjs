const maxQuantity = Number.MAX_SAFE_INTEGER;
const allQuantities = [[1, maxQuantity]];

function tierRanges(tiers, tier) {
  if (!Number.isSafeInteger(tier.quantity) || tier.quantity < 1) return allQuantities;
  const next = tiers.reduce((min, candidate) => candidate.quantity > tier.quantity ? Math.min(min, candidate.quantity - 1) : min, maxQuantity);
  return [[tier.quantity, next]];
}

function triggerRanges(tiers, trigger) {
  // Incomplete drafts retain conservative checks; field validation reports them.
  if (!trigger) return allQuantities;
  if (trigger.type === 'tiers') return tiers.filter(t => trigger.tierIds.includes(t.tierId)).flatMap(t => tierRanges(tiers, t));
  if (trigger.type !== 'quantity' || !Number.isSafeInteger(trigger.quantity)) return allQuantities;
  const q = trigger.quantity;
  if (trigger.operator === 'eq') return [[q, q]];
  if (trigger.operator === 'gte') return [[q, maxQuantity]];
  if (trigger.operator === 'gt') return q < maxQuantity ? [[q + 1, maxQuantity]] : [];
  return allQuantities;
}

function simultaneous(a, b) {
  if (!a.ranges.length || !b.ranges.length || a.sources?.length === 0 || b.sources?.length === 0) return null;
  const sameSource = a.sources === null || b.sources === null || a.sources.some(id => b.sources.includes(id));
  const overlapping = a.ranges.some(([min, max]) => b.ranges.some(([otherMin, otherMax]) => min <= otherMax && otherMin <= max));
  if (sameSource && overlapping) return 'same_main_product';
  if (a.sources === null || b.sources === null || a.sources.some(id => b.sources.some(other => other !== id))) return 'different_main_products';
  return null;
}

// Main tiers remain independent. Require supplemental bundle market amounts
// only where a reachable fixed tier uses a specified market amount.
export function findOfferMoneyConflicts(campaign) {
  const tiers = campaign.tiers ?? [];
  const scope = campaign.scope;
  const productIds = scope?.kind === 'products' ? [...new Set(scope.productIds)].filter(id => !scope.excludedProductIds?.includes(id)) : null;
  const rules = [
    ...tiers.filter(t => t.discountType !== 'none').map(t => ({
      value: t, ranges: tierRanges(tiers, t), sources: productIds,
      ref: { kind: 'tier', id: t.tierId, index: tiers.indexOf(t), ...(t.label ? { label: t.label } : {}) },
    })),
    ...[['gift', campaign.gifts], ['bundle', campaign.bundles]].flatMap(([kind, module]) =>
      module?.enabled ? module.items.map((value, index) => ({ value, ranges: triggerRanges(tiers, value.trigger), sources: productIds?.filter(id => id !== value.productId) ?? null,
        ref: { kind, id: value.ruleId, index, productId: value.productId } })) : []),
  ];
  const markets = new Set(rules.flatMap(({ value }) => Object.keys(value.marketOverrides ?? {})));
  return [...markets].flatMap(marketId => {
    const entries = rules.flatMap(rule => {
      const { value, ref } = rule;
      const override = value.marketOverrides?.[marketId];
      const amount = override?.mode === 'specified_amount' ? override.amountMinor : value.discountValue;
      if (value.discountType === 'percentage' || amount === 0 && ref.kind !== 'tier') return [];
      return [{ ...rule, ref: { ...ref, mode: override?.mode === 'specified_amount' ? 'specified_amount' : 'auto_convert',
        ...(override?.mode === 'specified_amount' ? { currencyCode: override.currencyCode } : {}) } }];
    });
    const conflicts = [];
    for (const bundle of entries.filter(rule => rule.ref.kind === 'bundle')) {
      if (bundle.value.discountValue === 0 && bundle.value.marketOverrides?.[marketId]?.mode !== 'specified_amount') continue;
      const required = entries.filter(rule => rule.ref.kind === 'tier' && rule.ref.mode === 'specified_amount' && simultaneous(bundle, rule) === 'same_main_product');
      const missing = required.filter(rule => bundle.ref.mode !== 'specified_amount' || bundle.ref.currencyCode !== rule.ref.currencyCode);
      if (missing.length) conflicts.push({ marketId, rules: [bundle.ref, ...missing.map(rule => rule.ref)], reason: 'bundle_market_amount_required' });
    }
    return conflicts;
  });
}
