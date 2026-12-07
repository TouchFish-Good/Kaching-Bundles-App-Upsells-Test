// Config-time validation only; cart-time eligibility and allocation are unchanged.
export function findOfferMoneyConflicts(campaign) {
  const rules = [
    ...(campaign.tiers ?? []).filter(t => t.discountType !== 'none').map(t => ({
      value: t, ref: { kind: 'tier', id: t.tierId, index: campaign.tiers.indexOf(t), ...(t.label ? { label: t.label } : {}) },
    })),
    ...[['gift', campaign.gifts], ['bundle', campaign.bundles]].flatMap(([kind, module]) =>
      module?.enabled ? module.items.map((value, index) => ({ value, ref: { kind, id: value.ruleId, index, productId: value.productId } })) : []),
  ];
  const markets = new Set(rules.flatMap(({ value }) => Object.keys(value.marketOverrides ?? {})));
  return [...markets].flatMap(marketId => {
    const entries = rules.flatMap(({ value, ref }) => {
      const override = value.marketOverrides?.[marketId];
      const amount = override?.mode === 'specified_amount' ? override.amountMinor : value.discountValue;
      if (value.discountType === 'percentage' || amount === 0) return [];
      return [{ ...ref, mode: override?.mode === 'specified_amount' ? 'specified_amount' : 'auto_convert',
        ...(override?.mode === 'specified_amount' ? { currencyCode: override.currencyCode } : {}),
      }];
    });
    const modes = new Set(entries.map(rule => rule.mode === 'auto_convert' ? 'auto' : rule.currencyCode));
    return modes.size > 1 ? [{ marketId, rules: entries }] : [];
  });
}
