import type { SlotSelection } from "./model";

type StockVariant = { options?: SlotSelection; color?: string; size?: string; inventory: number; inventoryPolicy?: "deny" | "continue"; inventoryTracker?: boolean; available: boolean };
const variantOptions = (variant: StockVariant): SlotSelection => variant.options ?? { ...(variant.color ? { color: variant.color } : {}), ...(variant.size ? { size: variant.size } : {}) };

const sameOptions = (left: SlotSelection, right: SlotSelection) => Object.keys(left).length === Object.keys(right).length && Object.entries(left).every(([name, value]) => right[name] === value);

export function isVariantSoldOut(variant: StockVariant): boolean {
  if (variant.inventoryTracker === false || variant.inventoryPolicy === "continue") return false;
  if (variant.inventoryTracker === true && variant.inventoryPolicy === "deny") return !(variant.inventory > 0);
  return !variant.available || variant.inventory <= 0;
}

export function hasPurchasableOption(
  variants: StockVariant[],
  option: string,
  value: string,
  current: SlotSelection | null,
  earlier = Object.keys(current ?? {}).filter(name => name !== option),
): boolean {
  return variants.some((variant) => {
    const options = variantOptions(variant);
    if (options[option] !== value) return false;
    if (current && earlier.some(name => current[name] && options[name] !== current[name])) return false;
    return !isVariantSoldOut(variant);
  });
}

export function extendSlotsWithInventory(current: (SlotSelection | null)[], quantity: number, variants: StockVariant[]): (SlotSelection | null)[] {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new RangeError("Quantity must be a positive integer.");
  const result = current.slice();
  // Consume each SKU's remaining stock in catalog order without rescanning every new slot.
  for (const variant of variants) {
    if (result.length >= quantity) break;
    if (isVariantSoldOut(variant)) continue;
    const options = variantOptions(variant);
    const remaining = variant.inventoryTracker === false || variant.inventoryPolicy === 'continue'
      ? quantity
      : variant.inventory - current.filter(slot => slot && sameOptions(slot, options)).length;
    for (let i = 0; i < remaining && result.length < quantity; i++) result.push({ ...options });
  }
  while (result.length < quantity) result.push(null);
  return result;
}

// Preserve explicit choices only. Changing an earlier option can invalidate later values.
export function chooseManualOptions(current: SlotSelection | null, patch: Partial<SlotSelection>, variants: StockVariant[], names: string[]): SlotSelection {
  const entry = Object.entries(patch)[0];
  if (!entry || !entry[1]) return current ?? {};
  const [name, value] = entry;
  const desired = { ...current, [name]: value };
  const exists = (values: SlotSelection) => variants.some(v => Object.entries(values).every(([key, val]) => variantOptions(v)[key] === val));
  if (exists(desired)) return desired;
  const earlier = names.slice(0, names.indexOf(name));
  const prefix = Object.fromEntries(Object.entries(current ?? {}).filter(([key]) => earlier.includes(key)));
  const reduced = { ...prefix, [name]: value };
  return reduced;
}

export function chooseAvailableVariant(current: SlotSelection | null, patch: Partial<SlotSelection>, variants: StockVariant[], names = Object.keys(current ?? {})): SlotSelection | null {
  const desired: SlotSelection = Object.fromEntries(Object.entries({ ...current, ...patch }).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const firstChange = names.findIndex(name => patch[name] !== undefined);
  const prefix = firstChange > 0 ? names.slice(0, firstChange) : [];
  const matchesPatch = (variant: StockVariant) => prefix.every(name => !current?.[name] || variantOptions(variant)[name] === current[name]) && Object.entries(patch).every(([name, value]) => variantOptions(variant)[name] === value);
  const matching = variants.find((variant) => sameOptions(variantOptions(variant), desired));
  const fallback = matching ?? variants.find((variant) => !isVariantSoldOut(variant) && matchesPatch(variant)) ?? variants.find(matchesPatch);
  return fallback ? { ...variantOptions(fallback) } : desired;
}

export function extendSlots(current: SlotSelection[], quantity: number, seed: SlotSelection): SlotSelection[] {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new RangeError("Quantity must be a positive integer.");
  return Array.from({ length: quantity }, (_, index) => current[index] ?? { ...seed });
}

export function retainSlotsForTier(current: SlotSelection[], quantity: number, seed: SlotSelection): SlotSelection[] {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new RangeError("Quantity must be a positive integer.");
  return current.length >= quantity ? current : extendSlots(current, quantity, seed);
}
