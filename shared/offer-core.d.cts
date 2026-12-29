export type OfferModuleKind = 'gifts' | 'bundles';
export type OfferMarketOverride = { mode: 'auto_convert' } | { mode: 'specified_amount'; currencyCode: string; amountMinor: number };
export type OfferTrigger = { type: 'tiers'; tierIds: string[] } | { type: 'quantity'; operator: 'gt' | 'gte' | 'eq'; quantity: number };
export type OfferRule = {
  ruleId: string; displayOrder: number; productId: string; allowedVariantIds: string[]; quantity: number;
  label: string; labelPosition: 'corner' | 'below_title'; showImage: boolean; showSavings?: boolean;
  discountType: 'fixed_amount' | 'fixed_price' | 'percentage'; discountValue: number;
  marketOverrides?: Record<string, OfferMarketOverride>; trigger: OfferTrigger;
};
export type OfferLayout = { mode: 'grid' | 'carousel'; columns: 1 | 2 | 3; columnGapPx: number; rowGapPx: number; cardLayout?: 'stacked' | 'horizontal' | 'grid' | 'list' | 'tiered' };
export type OfferDeviceStyle = {
  layout: OfferLayout; lock?: { blurPx: number }; card?: { radiusPx: number }; badge?: { radiusPx: number }; image: { sizePx: number; radiusPx: number };
  colors?: Record<string, string>; typography?: Record<string, { sizePx: number; weight: number }>;
};
export type OfferModuleConfig = {
  version: 1; enabled: boolean; displayOrder?: 0 | 1; selectionMode: 'all_eligible' | 'single' | 'multiple';
  display?: { showImage: boolean; labelPosition: 'corner' | 'below_title'; showSavings?: boolean; hideUntilUnlocked?: boolean; showLockedProductInfo?: boolean };
  quantityMode: 'fixed'; quotaScope: 'main_product'; items: OfferRule[];
  style: { desktop: OfferDeviceStyle; mobile: OfferDeviceStyle };
};
export type OfferTier = { tierId: string; quantity: number; displayOrder?: number };
export type OfferMainProduct = { productId: string; quantity: number };
export type OfferFunctionRule = Omit<OfferRule, 'label' | 'labelPosition' | 'showImage' | 'showSavings' | 'marketOverrides'> & { marketOverrides?: Record<string, { mode: 'auto_convert' } | { mode: 'specified_amount'; currencyCode: string; currencyDecimals: number; amountMinor: number }> };
export type OfferFunctionModule = Omit<OfferModuleConfig, 'style' | 'items' | 'display' | 'displayOrder'> & { items: OfferFunctionRule[] };
export function defaultOfferModule(kind: OfferModuleKind): OfferModuleConfig;
export function normalizeOfferModules<T extends { gifts?: OfferModuleConfig; bundles?: OfferModuleConfig }>(campaign: T): T;
export function normalizeOfferModule(raw: unknown, kind: OfferModuleKind): OfferModuleConfig;
export function validateOfferModule(raw: unknown, kind: OfferModuleKind, tiers?: readonly OfferTier[]): string[];
export function offerEligible(rule: Pick<OfferRule, 'trigger'>, tiers: readonly OfferTier[], mainQuantity: number): boolean;
export function offerUnlockTier<T extends OfferTier>(rule: Pick<OfferRule, 'trigger'>, tiers: readonly T[]): T | undefined;
export function offerQuota(rule: Pick<OfferRule, 'trigger' | 'quantity' | 'productId'>, tiers: readonly OfferTier[], mainProducts: readonly OfferMainProduct[]): number;
/** Per-unit savings. Unknown prices or unresolved auto-conversion return zero. */
export function offerDiscountMinor(unitPrice: number, rule: Pick<OfferRule, 'discountType' | 'discountValue'>, override?: OfferMarketOverride): number;
export function effectiveOfferColumns(width: number, layout: OfferLayout): 1 | 2 | 3;

export function formatOfferReceiptName(template: string, productTitle: string, variantName: string): string;
export function offerVariantName(title: string | undefined, values: string[], id: string): string;
export function receiptUnits<T extends { id: string; role?: string; ruleId?: string }>(units: T[]): Array<T & { quantity: number }>;
export function offerReceiptParts(template: string, productTitle: string, variantName: string): {title: string; detail: string};

/** Fixed tiers choose the bundle amount source; null means a required market amount is absent. */
export function offerMarketOverrideForTier(rule: Pick<OfferRule, 'discountType' | 'discountValue' | 'marketOverrides'>, tier: { discountType?: string; marketOverrides?: Record<string, { mode: 'auto_convert' } | { mode: 'specified_amount'; currencyCode: string; amountMinor?: number }> } | undefined, marketId?: string): OfferMarketOverride | null | undefined;

/** Visual module order; legacy campaigns keep gifts before bundles. */
export function offerModuleOrder(gifts?: Pick<OfferModuleConfig, 'displayOrder'>, bundles?: Pick<OfferModuleConfig, 'displayOrder'>, publicOrder?: readonly OfferModuleKind[]): OfferModuleKind[];

/** Gift badge amounts are formatted current-selection totals; unknown amounts hide money templates. */
export function giftOriginalTotalMinor(units: ReadonlyArray<{ priceMinor: number | null | undefined; compareAtPriceMinor?: number | null }>): number | undefined;
export function formatGiftLabel(template: string, originalPrice: string | undefined, price: string | undefined, discountText: string): string;
export function formatGiftLabelParts(template: string, originalPrice: string | undefined, price: string | undefined, discountText: string): { text: string; strikethrough: boolean }[];

/** Bundle badge values use current-market formatted savings and configured discount. */
export function formatBundleLabel(template: string, discountText: string, savingAmount: string | undefined, discountValue: string | undefined): string;

export function bundleCartLabel(locale: string): string;
type OfferStockUnit = { id: string; inventoryLimit?: number };
export function createGiftReservation(): {
  reserve(units: OfferStockUnit[]): void;
  hasSpare(unit: OfferStockUnit): boolean;
};
export function allocateOfferUnits<T extends { id: string; inventoryLimit?: number }>(options: T[], count: number, choices: (string | undefined)[], latest?: number): T[];
export function exceedsUnitLimit(units: { id: string; inventoryLimit?: number }[]): boolean;

export function supportsOfferCurrency(code: string): boolean;
