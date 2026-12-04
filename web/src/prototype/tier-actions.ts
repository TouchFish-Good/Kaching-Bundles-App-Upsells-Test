import type { OfferModuleConfig } from '../../../shared/offer-core.mjs';
import type { Tier } from './model';

type IdentifiedTier = Tier & { tierId: string };

export function copyTierAfter<T extends IdentifiedTier>(tiers: T[], sourceId: string, newId: string): T[] {
  const index = tiers.findIndex((tier) => tier.tierId === sourceId);
  if (index < 0 || !newId || tiers.some((tier) => tier.tierId === newId)) return tiers;
  const usedQuantities = new Set(tiers.map((tier) => tier.quantity));
  let quantity = Math.max(1, tiers[index].quantity + 1);
  while (usedQuantities.has(quantity)) quantity++;
  const copy = { ...structuredClone(tiers[index]), tierId: newId, quantity, recommended: false } as T;
  return [...tiers.slice(0, index + 1), copy, ...tiers.slice(index + 1)];
}

export function removeTierById<T extends IdentifiedTier>(tiers: T[], id: string): T[] {
  if (tiers.length <= 1 || !tiers.some((tier) => tier.tierId === id)) return tiers;
  return tiers.filter((tier) => tier.tierId !== id);
}

/** Preserve the editor's existing suffix-preset semantics when the tier list changes.
 * The published protocol remains explicit tier IDs; single/sparse selections stay exact.
 */
export function reconcileOfferTierPresets(module: OfferModuleConfig, previous: Tier[], next: Tier[]): OfferModuleConfig {
  const before = previous.filter((tier): tier is IdentifiedTier => !!tier.tierId);
  const after = next.filter((tier): tier is IdentifiedTier => !!tier.tierId);
  if (before.length === after.length && before.every((tier, i) => tier.tierId === after[i].tierId)) return module;
  let changed = false;
  const items = module.items.map(rule => {
    if (rule.trigger.type !== 'tiers' || rule.trigger.tierIds.length < 2) return rule;
    const ids = rule.trigger.tierIds;
    const start = before.findIndex(tier => ids.includes(tier.tierId));
    const suffix = before.slice(start);
    if (start < 0 || suffix.length !== ids.length || !suffix.every(tier => ids.includes(tier.tierId))) return rule;
    const anchor = after.findIndex(tier => tier.tierId === before[start].tierId);
    // Deleting the anchor needs an explicit merchant choice, not an inferred replacement.
    if (anchor < 0) return rule;
    const tierIds = after.slice(anchor).map(tier => tier.tierId);
    if (tierIds.length === ids.length && tierIds.every((id, i) => id === ids[i])) return rule;
    changed = true;
    return {...rule, trigger: {type: 'tiers' as const, tierIds}};
  });
  return changed ? {...module, items} : module;
}
