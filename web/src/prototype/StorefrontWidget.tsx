import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { defaultTiers, variants } from "./data";
import { normalizeImageTileSize, normalizeWidgetFontSize } from "./variant-display.js";
import type { SlotSelection, Tier, Variant } from "./model";
import type { ProductVariant } from './CampaignProductPicker';
import { Button } from "./ui";
import { allocateTierPrices, calculateTierPricing, validateTierQuote } from "./tier-pricing";
import { minorUnits, formatMinorMoney } from './money';
import { resolveMarketPreviewTier } from './market-preview';
import { chooseManualOptions, chooseAvailableVariant, extendSlotsWithInventory, hasPurchasableOption, isVariantSoldOut } from "./slot-selection";
import { renderStorefrontCopy, type StorefrontCopyKey, type StorefrontTranslations } from "./storefront-copy";
import type { CampaignWidgetStyleConfig } from './widget-config';
import styles from "../pages/quantity-breaks.module.css";
import type { OfferModuleConfig } from '../../../shared/offer-core.mjs';
import type { OfferPreviewState, OfferModulePreviewState } from './offer-preview-client';
import { useOfferSelection } from './offer-selection';
import { OfferPreview, OfferReceipt } from './OfferPreview';
import { offerText } from './offer-messages';
import { initialTranslationDraft, selectionButtonDefaults } from './storefront-translation-defaults';
import { exceedsUnitLimit, formatBundleLabel } from '../../../shared/offer-core.mjs';
import type { CountdownConfig, ScratchCardConfig, EngagementDeviceStyle } from './engagement-config';

const firstSlots: SlotSelection[] = [
  { Color: "Black", Size: "M" }, { Color: "White", Size: "L" }, { Color: "Black", Size: "S" }, { Color: "Black", Size: "L" }, { Color: "White", Size: "S" },
];


const slotCapacity = 10000;
const slotCount = (quantity: number) => Number.isSafeInteger(quantity) && quantity > 0 && quantity <= slotCapacity ? quantity : 0;
const selectedVariant = (slot: SlotSelection | null, catalog: Variant[]) => slot && catalog.find((variant) => Object.keys(variant.options).length === Object.keys(slot).length && Object.entries(variant.options).every(([name, value]) => slot[name] === value));
function exceedsStock(variant: Variant, count: number) {
  return isVariantSoldOut(variant) || (variant.inventoryTracker !== false && variant.inventoryPolicy !== 'continue' && count > variant.inventory);
}

function normalizeSlots(current: (SlotSelection | null)[], quantity: number, catalog: Variant[], previewFallback?: Variant) {
  if (!slotCount(quantity)) return [];
  // Only explicit picks in this tier reserve stock. Automatic choices are
  // derived again after an edit, without moving the buyer's chosen slots.
  const pinned = current.slice(0, quantity).map(slot => selectedVariant(slot, catalog) ? slot : null);
  const reserved = pinned.filter((slot): slot is SlotSelection => !!slot);
  const filled = extendSlotsWithInventory(reserved, quantity, catalog);
  let cursor = reserved.length;
  const selections = Array.from({ length: quantity }, (_, i) => pinned[i] ?? filled[cursor++]);
  // As in the app-block, keep over-limit automatic slots editable. The
  // aggregate stock guard disables checkout until the selection is valid.
  const fallback = previewFallback ?? catalog.find(variant =>
    variant.inventoryTracker === true && variant.inventoryPolicy === 'deny' && !isVariantSoldOut(variant));
  return fallback ? selections.map(slot => slot ?? { ...fallback.options }) : selections;
}

function selectedTier(tiers: Tier[], quantity: number) {
  return [...tiers].filter((tier) => tier.quantity <= quantity).sort((a, b) => b.quantity - a.quantity)[0] ?? tiers[0];
}

function calculatePreviewPricing(variantPrices: number[], tier?: Tier) {
  const original = variantPrices.reduce((sum, price) => sum + price, 0);
  if (!tier || validateTierQuote(tier)) return { original, discounted: original, savings: 0 };
  return calculateTierPricing(variantPrices, tier);
}

export function tierDescription(option: Tier) {
  return option.subtitle?.trim() ? option.subtitle : '';
}

export type WidgetPreviewConfig = {
  allowMixed: boolean;
  showSelectors: boolean;
  selectorStyle: "Text values" | "Dropdown" | "Original variant images";
  imageTileSize: number;
  imageTileRadius: number;
  showImageColorValue: boolean;
  widgetFontSize: number;
  showStock: boolean;
  showPricing: boolean;
};

export type CartPreviewOutcome = 'success' | 'failure' | 'uncertain' | 'no_stock';
const cartFeedbackKeys = { success: 'widget.cart_success', failure: 'widget.cart_failure', uncertain: 'widget.cart_uncertain', no_stock: 'widget.no_stock' } as const;

type WidgetProps = {
  gifts?: OfferModuleConfig;
  bundles?: OfferModuleConfig;
  offerCurrencyCode?: string;
  showEmptyOfferHeadings?: boolean;
  offerPreview?: OfferPreviewState | OfferModulePreviewState;
  device: "desktop" | "mobile";
  accent: string;
  locale: string;
  config: WidgetPreviewConfig;
  notify: (message: string, tone?: "success" | "error" | "notice") => void;
  tiers?: Tier[];
  compact?: boolean;
  translations?: StorefrontTranslations;
  campaignConfig?: CampaignWidgetStyleConfig;
  previewOnly?: boolean;
  autoSelectPreviewVariant?: boolean;
  previewCartOutcome?: CartPreviewOutcome;
  campaignProduct?: { id: string; title: string; imageUrl?: string | null; optionNames?: string[]; variants?: ProductVariant[] };
  previewPricing?: { state: 'loading' | 'ready' | 'unavailable'; amountsByVariant?: Record<string, number>; unavailableVariantIds?: string[]; currencyCode?: string; isPrimaryMarket?: boolean; shopCurrencyCode?: string; autoExchangeRate?: boolean; exchangeRate?: number | null };
  previewMarketId?: string;
  onPreviewPriceDemand?: (productId: string, ids: string[]) => void;
  onRetryPreviewPrices?: () => void;
  previewMessages?: { loading: string; unavailable: string; conversionUnavailable: string; retry?: string };
};

const safeColor = (value: string, fallback: string) => /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(value) ? value : fallback;
const formatCountdown = (milliseconds: number) => { const seconds = Math.max(0, Math.floor(milliseconds / 1000)); const days = Math.floor(seconds / 86400); const hours = Math.floor((seconds % 86400) / 3600); const minutes = Math.floor((seconds % 3600) / 60); const remaining = seconds % 60; return `${days}d ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`; };
const splitCountdownLabel = (template: string, time: string) => {
  const marker = '__QB_COUNTDOWN_TIME__';
  const rendered = template.replace(marker, time);
  const index = rendered.indexOf(time);
  return { title: index >= 0 ? rendered.slice(0, index).trim() : rendered, time: index >= 0 ? rendered.slice(index, index + time.length) : '' };
};

export function StorefrontWidget({ device, accent, locale, config, notify, tiers, compact = false, translations: overrides, campaignConfig, previewOnly = false, autoSelectPreviewVariant = false, previewCartOutcome, campaignProduct, previewPricing, previewMarketId, previewMessages, onPreviewPriceDemand, onRetryPreviewPrices, gifts, bundles, offerPreview, offerCurrencyCode, showEmptyOfferHeadings }: WidgetProps) {
  const translations = useMemo(() => initialTranslationDraft(locale, overrides ?? {}), [locale, overrides]);
  const tierChoicesRef = useRef<HTMLFieldSetElement>(null);
  const [engagementTick, setEngagementTick] = useState(0);
  const copy = (key: StorefrontCopyKey, variables?: Record<string, string | number>) => renderStorefrontCopy(key, translations, variables);
  const activeTiers = useMemo(() => {
    const source = tiers?.length ? tiers : defaultTiers;
    // A countdown controls the whole offer block. Once any enabled countdown
    // reaches its end, the complete block is removed from the preview.
    const expired = source.some((option) => {
      if (!option.countdown?.enabled || !option.countdown.endsAt) return false;
      const end = Date.parse(option.countdown.endsAt);
      return Number.isFinite(end) && end <= Date.now();
    });
    // The live storefront hides the complete widget after expiry. The editor
    // preview stays visible so merchants can still inspect and edit an
    // expired campaign without the detail page turning into an empty panel.
    if (expired && !previewOnly) return [];
    return source.filter((option) => {
      if (!option.countdown?.enabled || !option.countdown.endsAt) return true;
      const end = Date.parse(option.countdown.endsAt);
      return previewOnly || !Number.isFinite(end) || end > Date.now();
    });
  }, [tiers, engagementTick, previewOnly]);
  const overallCountdown = useMemo(() => {
    const source = tiers?.length ? tiers : defaultTiers;
    return source.find((option) => option.countdown?.enabled && option.countdown.endsAt)?.countdown;
  }, [tiers]);
  const catalog = useMemo<Variant[]>(() => {
    if (!campaignProduct) return variants;
    const productVariants = Array.isArray(campaignProduct.variants) ? campaignProduct.variants : [];
    if (!productVariants.length) return variants;
    return productVariants.map((item, index) => ({
      id: item.id || `${campaignProduct.id}-${index + 1}`,
      options: Object.fromEntries((Array.isArray(item.options) ? item.options : []).map((option, optionIndex) => [campaignProduct.optionNames?.[optionIndex] || option.name, option.value])),
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      inventory: item.inventory,
      inventoryPolicy: item.inventoryPolicy,
      inventoryTracker: item.inventoryTracker,
      available: item.available,
      image: item.imageUrl || null,
    }));
  }, [campaignProduct]);
  // Resolve one stable image per value before falling back to the product.
  const tileImages = useMemo(() => {
    const images = new Map<string, string[]>();
    const first = campaignProduct?.optionNames?.[0] ?? Object.keys(catalog[0]?.options ?? {})[0];
    for (const variant of catalog) {
      const value = variant.options[first];
      const url = variant.image?.trim();
      if (!value || !url) continue;
      const sources = images.get(value) ?? [];
      if (!sources.includes(url)) sources.push(url);
      images.set(value, sources);
    }
    return images;
  }, [campaignProduct, catalog]);
  const optionLabels = useMemo(() => {
    if (!campaignProduct) return [{ name: 'Color', value: 'Color' }, { name: 'Size', value: 'Size' }];
    const productVariants = Array.isArray(campaignProduct.variants) ? campaignProduct.variants : [];
    if (!productVariants.length) return [{ name: 'Color', value: 'Color' }, { name: 'Size', value: 'Size' }];
    const names = Array.isArray(campaignProduct.optionNames) ? campaignProduct.optionNames : [];
    if (names.length) return names.map((name) => ({ name, value: name }));
    return productVariants.flatMap((item) => Array.isArray(item.options) ? item.options : []).reduce<Array<{ name: string; value: string }>>((result, option) => result.some((item) => item.name === option.name) ? result : [...result, option], []);
  }, [campaignProduct]);
  const hasVariantChoices = optionLabels.length > 0;
  const optionValues = useMemo(() => optionLabels.map((option) => [...new Set(catalog.map((item) => item.options[option.name]).filter((value): value is string => Boolean(value)))]), [catalog, optionLabels]);
  const previewFallback = previewOnly && campaignProduct && catalog.length > 0 && catalog.every(isVariantSoldOut)
    ? catalog[0]
    : undefined;
  const autoSelectPreview = previewOnly && autoSelectPreviewVariant;
  const manualRequested = campaignConfig?.variants.defaultSelection === 'none' && !previewFallback && !autoSelectPreview;
  const multiple = catalog.filter(item => !isVariantSoldOut(item)).length > 1;
  const manuallySelectSlots = manualRequested && (multiple || (hasVariantChoices && config.showSelectors));
  const previousManualSelection = useRef(manuallySelectSlots);
  const slotsProductId = useRef(campaignProduct?.id);
  const recommended = activeTiers.find(option => option.recommended);
  const defaultKey = recommended && JSON.stringify([recommended.tierId, recommended.quantity]);
  const previousDefault = useRef(defaultKey);
  const [quantity, setQuantity] = useState(() => recommended?.quantity ?? activeTiers[0]?.quantity ?? 1);
  const [choices, setChoices] = useState<(SlotSelection | null)[]>(() =>
    campaignProduct || manuallySelectSlots || autoSelectPreview ? [] : firstSlots);
  const switchingProduct = slotsProductId.current !== campaignProduct?.id;
  const resetChoices = switchingProduct || (manuallySelectSlots && !previousManualSelection.current);
  const picks = resetChoices ? [] : choices;
  const slotsForTier = (count: number) => manuallySelectSlots
    ? Array.from({ length: slotCount(count) }, (_, index) => picks[index] ?? null)
    : normalizeSlots(picks, count, catalog, previewFallback);
  const [adding, setAdding] = useState(false);
  const [cartFailure, setCartFailure] = useState(false);
  const [cartFeedback, setCartFeedback] = useState<{ outcome: CartPreviewOutcome; quantity: number; lines: number } | null>(null);
  const [revealedScratchGroups, setRevealedScratchGroups] = useState<string[]>([]);
  useEffect(() => {
    const timer = window.setInterval(() => setEngagementTick(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const engagementTiers = activeTiers;
  const scratchGroups = useMemo(() => {
    const groups: string[][] = [];
    activeTiers.forEach((option, index) => {
      if (!option.scratchCard?.enabled) return;
      const key = option.tierId ?? `tier-${index}`;
      const previous = groups.at(-1);
      const previousIndex = previous ? activeTiers.findIndex(item => (item.tierId ?? `tier-${activeTiers.indexOf(item)}`) === previous.at(-1)) : -2;
      if (previous && previousIndex + 1 === index) previous.push(key);
      else groups.push([key]);
    });
    return groups;
  }, [activeTiers]);
  useEffect(() => {
    // Starting a scratch-card configuration again always restores its mask.
    // A revealed group stays revealed only while the same group is mounted.
    setRevealedScratchGroups([]);
  }, [scratchGroups.map(group => group.join('|')).join('||')]);
  const hiddenScratchTierIds = new Set(scratchGroups.filter(group => !revealedScratchGroups.includes(group.join('|'))).flat());
  const cartTimer = useRef<number>();
  useEffect(() => {
    window.clearTimeout(cartTimer.current);
    setAdding(false);
    setCartFeedback(null);
    return () => window.clearTimeout(cartTimer.current);
  }, [locale, campaignProduct?.id, previewCartOutcome, manuallySelectSlots, quantity]);
  const tier = selectedTier(activeTiers, quantity);
  const oversized = quantity > slotCapacity;
  const visibleSlots = slotsForTier(quantity);
  const selected = visibleSlots.map((slot) => selectedVariant(slot, catalog)).filter(Boolean) as Variant[];
  const missingSelection = selected.length < quantity;
  const choosing = manuallySelectSlots && missingSelection;
  const grouped = useMemo(() => selected.reduce<Record<string, { variant: Variant; quantity: number }>>((result, variant) => {
    result[variant.id] = result[variant.id] ? { variant, quantity: result[variant.id].quantity + 1 } : { variant, quantity: 1 };
    return result;
  }, {}), [selected]);
  // Price every variant actually used by a displayed tier, not the entire catalog.
  const neededVariantIds = [...new Set(activeTiers.flatMap(option => slotsForTier(option.quantity)
    .flatMap(slot => { const variant = selectedVariant(slot, catalog); return variant ? [variant.id] : []; })).concat(selected.map(variant => variant.id)))].sort();
  const priceDemandKey = neededVariantIds.join(',');
  useEffect(() => {
    if (campaignProduct) onPreviewPriceDemand?.(campaignProduct.id, neededVariantIds);
  }, [campaignProduct?.id, priceDemandKey, onPreviewPriceDemand]);
  const partialStockIssue = visibleSlots.some(slot => slot && !selectedVariant(slot, catalog) &&
    !catalog.some(v => !isVariantSoldOut(v) && Object.entries(slot).every(([key, value]) => v.options[key] === value)));
  const insufficient = Object.values(grouped).some(({ variant, quantity: count }) => !isVariantSoldOut(variant) && exceedsStock(variant, count));
  const stockIssue = partialStockIssue || insufficient || selected.some(isVariantSoldOut);
  const showSelectors = hasVariantChoices && (config.showSelectors || manuallySelectSlots || stockIssue);
  const marketCurrencyReady = previewPricing?.state === 'ready' && /^[A-Z]{3}$/.test(previewPricing.currencyCode ?? '');
  const marketPriceFor = (variant: Variant | null | undefined) => {
    const amountMinor = variant ? previewPricing?.amountsByVariant?.[variant.id] : undefined;
    return Number.isSafeInteger(amountMinor) && (amountMinor ?? -1) >= 0 ? amountMinor : undefined;
  };
  const marketPriceReady = marketCurrencyReady && selected.every((variant) => marketPriceFor(variant) !== undefined);
  const previewCurrency = offerCurrencyCode || previewPricing?.currencyCode ||
    (previewPricing?.isPrimaryMarket ? previewPricing.shopCurrencyCode : undefined);
  const previewScale = previewCurrency ? 10 ** minorUnits(previewCurrency) : 100;
  const moneyFor = (amountMinor: number) => previewCurrency
    ? formatMinorMoney(amountMinor, previewCurrency, locale) : '…';
  const previewMarket = { primary: previewPricing?.isPrimaryMarket === true, shopCurrencyCode: previewPricing?.shopCurrencyCode, marketCurrencyCode: previewCurrency, autoExchangeRate: previewPricing?.autoExchangeRate !== false, exchangeRate: previewPricing?.exchangeRate ?? null };
  const previewTier = marketCurrencyReady && previewMarketId ? resolveMarketPreviewTier(tier, previewMarketId, previewMarket) : { status: 'ready' as const, tier };
  const catalogPriceMissing = !previewPricing && selected.some(variant => variant.price == null);
  const tierPrices = selected.map((variant) => marketCurrencyReady ? marketPriceFor(variant) ?? 0 : Math.round((variant.price ?? 0) * previewScale));
  const groupPricing = previewTier.tier.discountType === 'bundle_fixed_amount' || previewTier.tier.discountType === 'bundle_fixed_price';
  const pricedTier = missingSelection || stockIssue || catalogPriceMissing || previewTier.status === 'unavailable'
    || (previewPricing && (!marketCurrencyReady || (groupPricing && !marketPriceReady))) ? undefined : previewTier.tier;
  const pricing = calculatePreviewPricing(tierPrices, pricedTier);
  const linePrices = allocateTierPrices(tierPrices, pricedTier, pricing.discounted);
  const totalsByVariant = new Map<string, number>();
  selected.forEach(({ id }, index) => totalsByVariant.set(id, (totalsByVariant.get(id) ?? 0) + linePrices[index]));
  // Tier savings are relative to the normal selling price, as in the theme.
  const original = pricing.original;
  const discounted = pricing.discounted;
  const previewBlocked = catalogPriceMissing || Boolean(previewPricing && (!marketPriceReady || previewTier.status === 'unavailable'));
  const offers = useOfferSelection({ gifts, bundles, showEmptyOfferHeadings, preview: offerPreview, tiers: activeTiers, mainProductId: campaignProduct?.id ?? '__simulated_main', mainQuantity: quantity, currencyCode: previewCurrency ?? '', marketId: previewMarketId, pricingContext: previewPricing ? previewMarket : undefined });
  const combinedStockIssue = stockIssue || (offers.quantity > 0 && exceedsUnitLimit([
    ...selected.map(v => ({ id: v.id, inventoryLimit: v.inventoryTracker === true && v.inventoryPolicy === 'deny' ? v.inventory : undefined })),
    ...offers.groups.flatMap(group => group.cards.flatMap(card => card.included ? card.selected.flatMap(v => v ? [v] : []) : [])),
  ]));
  const combinedQuantity = quantity + offers.quantity;
  const combinedTotal = discounted + offers.discounted;
  const combinedOriginal = original + offers.original;
  const combinedSafe = offers.safe && Number.isSafeInteger(combinedQuantity) && Number.isSafeInteger(combinedTotal) && Number.isSafeInteger(combinedOriginal);
  const summaryReady = combinedSafe && !previewBlocked && !missingSelection;
  const calculatedAtCheckout = copy('widget.calculated_at_checkout');
  const selectedPriceFailed = selected.some(variant => previewPricing?.unavailableVariantIds?.includes(variant.id));
  const previewStatus = previewTier.status === 'unavailable'
    ? previewMessages?.conversionUnavailable ?? 'Market discount conversion is unavailable.'
    : previewPricing?.state === 'unavailable' || selectedPriceFailed
      ? previewMessages?.unavailable ?? 'Market prices are unavailable.'
      : previewPricing && !marketPriceReady
        ? previewMessages?.loading ?? 'Market prices are loading.'
        : '';

  const legacyComparison = (campaignConfig as (CampaignWidgetStyleConfig & { showOriginalAndDiscountedPrice?: boolean }) | undefined)?.showOriginalAndDiscountedPrice;
  const showOriginalPrices = legacyComparison !== false;
  const showPriceSummary = campaignConfig ? config.showPricing && campaignConfig.showPriceSummary !== false : config.showPricing;
  const showCartVariantDetails = campaignConfig?.showCartVariantDetails ?? true;
  const showOfferDetails = showCartVariantDetails && !oversized && !stockIssue && offers.groups.some(group => group.cards.some(card => card.included));
  const showDetails = showCartVariantDetails && (selected.length > 0 || showOfferDetails);
  const showTotals = showPriceSummary && summaryReady && !stockIssue;
  const priceLoading = previewPricing?.state === 'loading' || (previewPricing?.state === 'ready' && !marketPriceReady && !selectedPriceFailed);
  const offersLoading = !offers.safe && offerPreview && ('gifts' in offerPreview
    ? offerPreview.gifts.state === 'loading' || offerPreview.bundles.state === 'loading'
    : offerPreview.state === 'loading');
  const showCheckoutNote = showPriceSummary && !missingSelection && !stockIssue && !summaryReady && !priceLoading && !offersLoading;
  const buttonDefaults = selectionButtonDefaults(locale);
  const cartButtonLabel = oversized ? offerText(locale, 'unavailable') : combinedStockIssue ? copy('widget.sold_out')
    : choosing ? renderStorefrontCopy('widget.select_options_progress', {
      'widget.select_options_progress': translations['widget.select_options_progress']?.trim() || buttonDefaults.progress,
    }, { selected_quantity: selected.length, quantity })
    : priceLoading ? previewStatus
    : offersLoading ? offerText(locale, 'loading')
    : !summaryReady ? buttonDefaults.quantityOnly.replace('{quantity}', String(combinedQuantity))
    : copy('widget.add_to_cart', { quantity: combinedQuantity, price: moneyFor(combinedTotal) });

  useEffect(() => {
    const keepChoice = previousDefault.current === defaultKey && activeTiers.some(option => option.quantity === quantity);
    previousDefault.current = defaultKey;
    const next = keepChoice ? quantity : (recommended?.quantity ?? activeTiers[0]?.quantity ?? 1);
    setQuantity(next);
    previousManualSelection.current = manuallySelectSlots;
    slotsProductId.current = campaignProduct?.id;
    setChoices(current => resetChoices ? [] : current.map(slot =>
      slot && catalog.some(v => Object.entries(slot).every(([name, value]) => v.options[name] === value)) ? slot : null));
  }, [activeTiers, manuallySelectSlots, catalog, resetChoices, campaignProduct?.id]);

  const updateSlot = (index: number, patch: Partial<SlotSelection>) => {
    const names = optionLabels.map(option => option.name);
    const next = manuallySelectSlots
      ? chooseManualOptions(visibleSlots[index], patch, catalog, names)
      : chooseAvailableVariant(visibleSlots[index], patch, catalog, names);
    setChoices(current => {
      const updated = current.slice();
      updated[index] = next;
      return updated;
    });
  };
  const chooseTier = (next: number) => setQuantity(next);
  const addBundle = () => {
    if (adding || choosing) return;
    if (missingSelection) {
      setCartFeedback({ outcome: 'no_stock', quantity: combinedQuantity, lines: Object.keys(grouped).length + new Set(offers.lines).size });
      notify(copy("widget.no_stock"), "error");
      return;
    }
    if (combinedStockIssue) return;
    setCartFeedback(null);
    setAdding(true);
    const outcome = previewCartOutcome ?? (cartFailure ? 'failure' : 'success');
    const feedback = { outcome, quantity: combinedQuantity, lines: Object.keys(grouped).length + new Set(offers.lines).size };
    cartTimer.current = window.setTimeout(() => {
      setAdding(false);
      setCartFeedback(feedback);
      if (!previewOnly) notify(copy(cartFeedbackKeys[outcome], feedback), outcome === 'success' ? 'success' : 'error');
    }, 700);
  };
  const label = copy('widget.title');

  useEffect(() => {
    const root = tierChoicesRef.current;
    if (!root) return;
    const alignHeaders = () => {
      const options = Array.from(root.querySelectorAll<HTMLLabelElement>(`.${styles.tierOption}`));
      options.forEach((option) => { option.style.minHeight = ''; });
      const height = Math.max(...options.map((option) => option.scrollHeight));
      if (height > 0) options.forEach((option) => { option.style.minHeight = `${height}px`; });
    };
    let width = root.getBoundingClientRect().width;
    alignHeaders();
    const observer = new ResizeObserver(() => {
      const nextWidth = root.getBoundingClientRect().width;
      if (Math.abs(nextWidth - width) > 0.5) { width = nextWidth; alignHeaders(); }
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [activeTiers, campaignConfig?.layout, campaignConfig?.typography, quantity]);

  const widgetStyle = {
    '--accent': safeColor(accent, '#171717'),
    '--widget-font-size': `${normalizeWidgetFontSize(config.widgetFontSize)}px`,
    ...(campaignConfig ? {
      '--card-gap': `${campaignConfig.card.gapPx}px`,
      '--card-radius': `${campaignConfig.card.radiusPx}px`,
      '--card-color': safeColor(campaignConfig.colors.card, '#F7F7F7'),
      '--selected-color': safeColor(campaignConfig.colors.selected, '#FFFFFF'),
      '--card-border-color': safeColor(campaignConfig.colors.cardBorder, '#D4D4D4'),
      '--border-color': safeColor(campaignConfig.colors.border, '#171717'),
      '--section-title-color': safeColor(campaignConfig.colors.sectionTitle, '#171717'),
      '--title-color': safeColor(campaignConfig.colors.title, '#171717'),
      '--subtitle-color': safeColor(campaignConfig.colors.subtitle, '#555555'),
      '--price-color': safeColor(campaignConfig.colors.price, '#171717'),
      '--compare-price-color': safeColor(campaignConfig.colors.comparePrice, '#666666'),
      '--badge-bg': safeColor(campaignConfig.colors.badgeBackground, '#171717'),
      '--badge-color': safeColor(campaignConfig.colors.badgeText, '#FFFFFF'),
      '--tier-savings-badge-background': safeColor(campaignConfig.colors.tierSavingsBadgeBackground, '#171717'),
      '--tier-savings-badge-text': safeColor(campaignConfig.colors.tierSavingsBadgeText, '#FFFFFF'),
      '--tier-savings-badge-radius': `${campaignConfig.card.tierSavingsBadgeRadiusPx}px`,
      '--variant-title-color': safeColor(campaignConfig.colors.variantTitle, '#626262'),
      '--variant-value-color': safeColor(campaignConfig.colors.variantValue, '#262626'),
      '--variant-price-color': safeColor(campaignConfig.colors.variantPrice, '#6D6D6D'),
      '--variant-original-price-color': safeColor(campaignConfig.colors.variantOriginalPrice, '#8A8A8A'),
      '--variant-background': safeColor(campaignConfig.colors.variantBackground, '#FFFFFF'),
      '--slot-number-color': safeColor(campaignConfig.colors.slotNumber, '#262626'),
      '--variant-border': safeColor(campaignConfig.colors.variantBorder, '#C6C6C6'),
      '--variant-selected-border': safeColor(campaignConfig.colors.variantSelectedBorder, '#171717'),
      '--variant-selected-background': safeColor(campaignConfig.colors.variantSelectedBackground, '#FFFFFF'),
      '--variant-selected-text': safeColor(campaignConfig.colors.variantSelectedText, '#171717'),
      '--add-button-bg': safeColor(campaignConfig.colors.addButtonBackground, '#171717'),
      '--add-button-color': safeColor(campaignConfig.colors.addButtonText, '#FFFFFF'),
      '--add-button-border': safeColor(campaignConfig.colors.addButtonBorder, '#171717'),
      '--savings-label-color': safeColor(campaignConfig.colors.savingsLabel, '#A13D29'),
      '--savings-price-color': safeColor(campaignConfig.colors.savingsPrice, '#A13D29'),
      '--cart-line-color': safeColor(campaignConfig.colors.cartLine, '#52615C'),
      '--status-color': safeColor(campaignConfig.colors.status, '#52615C'),
      '--status-size': `${campaignConfig.typography.status.sizePx}px`,
      '--status-weight': campaignConfig.typography.status.weight,
      '--summary-label-color': safeColor(campaignConfig.colors.summaryLabel, '#666666'),
      '--summary-amount-color': safeColor(campaignConfig.colors.summaryAmount, '#171717'),
      '--section-title-size': `${campaignConfig.typography.sectionTitle.sizePx}px`,
      '--section-title-weight': campaignConfig.typography.sectionTitle.weight,
      '--title-size': `${campaignConfig.typography.title.sizePx}px`,
      '--title-weight': campaignConfig.typography.title.weight,
      '--subtitle-size': `${campaignConfig.typography.subtitle.sizePx}px`,
      '--subtitle-weight': campaignConfig.typography.subtitle.weight,
      '--price-size': `${campaignConfig.typography.price.sizePx}px`,
      '--price-weight': campaignConfig.typography.price.weight,
      '--compare-price-size': `${campaignConfig.typography.comparePrice?.sizePx ?? 11}px`,
      '--compare-price-weight': campaignConfig.typography.comparePrice?.weight ?? 600,
      '--badge-size': `${campaignConfig.typography.badge.sizePx}px`,
      '--badge-weight': campaignConfig.typography.badge.weight,
      '--tier-savings-badge-size': `${campaignConfig.typography.tierSavingsBadge.sizePx}px`,
      '--tier-savings-badge-weight': campaignConfig.typography.tierSavingsBadge.weight,
      '--add-button-size': `${campaignConfig.typography.addButton?.sizePx ?? 14}px`,
      '--add-button-weight': campaignConfig.typography.addButton?.weight ?? 700,
      '--variant-title-size': `${campaignConfig.typography.variantTitle.sizePx}px`,
      '--variant-title-weight': campaignConfig.typography.variantTitle.weight,
      '--variant-value-size': `${campaignConfig.typography.variantValue.sizePx}px`,
      '--variant-value-weight': campaignConfig.typography.variantValue.weight,
      '--variant-price-size': `${campaignConfig.typography.variantPrice.sizePx}px`,
      '--variant-price-weight': campaignConfig.typography.variantPrice.weight,
      '--variant-original-price-size': `${campaignConfig.typography.variantOriginalPrice?.sizePx ?? 11}px`,
      '--variant-original-price-weight': campaignConfig.typography.variantOriginalPrice?.weight ?? 600,
      '--slot-number-size': `${campaignConfig.typography.slotNumber.sizePx}px`,
      '--slot-number-weight': campaignConfig.typography.slotNumber.weight,
      '--savings-label-size': `${campaignConfig.typography.savingsLabel.sizePx}px`,
      '--savings-label-weight': campaignConfig.typography.savingsLabel.weight,
      '--savings-price-size': `${campaignConfig.typography.savingsPrice.sizePx}px`,
      '--savings-price-weight': campaignConfig.typography.savingsPrice.weight,
      '--cart-line-size': `${campaignConfig.typography.cartLine.sizePx}px`,
      '--cart-line-weight': campaignConfig.typography.cartLine.weight,
      '--summary-label-size': `${campaignConfig.typography.summaryLabel.sizePx}px`,
      '--summary-label-weight': campaignConfig.typography.summaryLabel.weight,
      '--summary-amount-size': `${campaignConfig.typography.summaryAmount.sizePx}px`,
      '--summary-amount-weight': campaignConfig.typography.summaryAmount.weight,
      '--checkout-note-size': `${campaignConfig.typography.checkoutNote.sizePx}px`,
      '--checkout-note-weight': campaignConfig.typography.checkoutNote.weight,
    } : {}),
  } as React.CSSProperties;

  if (!engagementTiers.length) return null;
  return <div className={`${styles.storefront} ${compact ? styles.storefrontEditor : ""} ${device === "mobile" ? styles.storefrontMobile : ""}`} style={widgetStyle}>
    {!compact && <div className={styles.storeNav}><strong>Atelier Mora</strong><span>Skin care / Renewal serum</span></div>}
    <div className={styles.productFrame}>
      {!compact && <div className={styles.productImage}><img src="https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=900&q=85" alt="Amber skincare serum bottle" /></div>}
      <div className={styles.productInfo}>
        {!previewOnly && <><span className={styles.productEyebrow}>Daily ritual</span><p className={styles.productLead}>A focused formula with three selectable finish-and-size variants.</p></>}
        <div className={styles.widget}>
          {(!previewOnly || label) && <div className={styles.widgetIntro}><div>{label && <strong>{label}</strong>}{!previewOnly && <p>{copy("widget.description")}</p>}</div>{!previewOnly && <span className={styles.widgetRule}>{copy("widget.tier_rule")}</span>}</div>}
          {overallCountdown?.enabled && overallCountdown.endsAt && (() => { const time = formatCountdown(Date.parse(overallCountdown.endsAt) - Date.now()); const parts = splitCountdownLabel(copy('widget.countdown_label', { time: '__QB_COUNTDOWN_TIME__' }), time); const style = overallCountdown.style?.[device] ?? { backgroundColor: '#f1f5f3', textColor: '#171717', fontSize: 14, fontWeight: 700, radiusPx: 8 }; const titleStyle = style.title ?? { color: style.textColor, fontSize: 13, fontWeight: 600 }; const timeStyle = style.time ?? { color: style.textColor, fontSize: 16, fontWeight: 700 }; return <div className={styles.tierCountdown} style={{ '--engagement-bg': style.backgroundColor, '--engagement-radius': `${style.radiusPx}px`, '--engagement-title': titleStyle.color, '--engagement-title-size': `${titleStyle.fontSize}px`, '--engagement-title-weight': titleStyle.fontWeight, '--engagement-time': timeStyle.color, '--engagement-time-size': `${timeStyle.fontSize}px`, '--engagement-time-weight': timeStyle.fontWeight } as React.CSSProperties} role="timer"><span className={styles.tierCountdownTitle}>{parts.title}</span><strong className={styles.tierCountdownTime}>{parts.time || time}</strong></div>; })()}
          {previewBlocked && previewStatus && !choosing && <p className={styles.stockError} role="status">{previewStatus}</p>}
          {Boolean(previewPricing?.unavailableVariantIds?.length) && onRetryPreviewPrices && <button type="button" onClick={onRetryPreviewPrices}>{previewMessages?.retry ?? 'Retry'}</button>}
          <fieldset ref={tierChoicesRef} className={styles.tierChoices} data-layout={campaignConfig?.layout ?? 'stacked'} data-badge-position={campaignConfig?.badgePosition ?? 'corner'}>
            <legend className={styles.srOnly}>Quantity tier</legend>
            {activeTiers.map((option, index) => {
              const isSelectedTier = quantity === option.quantity && activeTiers.findIndex((candidate) => candidate.quantity === quantity) === index;
              const tierVariants = (isSelectedTier ? visibleSlots : slotsForTier(option.quantity)).map(slot => selectedVariant(slot, catalog));
              const counts = new Map<string, number>();
              const tierIncomplete = tierVariants.length < option.quantity || tierVariants.some(variant => {
                if (!variant || (!previewPricing && variant.price == null)) return true;
                const count = (counts.get(variant.id) ?? 0) + 1;
                counts.set(variant.id, count);
                return exceedsStock(variant, count);
              });
              const optionPriceReady = !previewPricing || (marketCurrencyReady && tierVariants.every(variant => !variant || marketPriceFor(variant) !== undefined));
              const optionPriceFailed = tierVariants.some(variant => variant && previewPricing?.unavailableVariantIds?.includes(variant.id));
              const optionTier = marketCurrencyReady && previewMarketId ? resolveMarketPreviewTier(option, previewMarketId, previewMarket) : { status: 'ready' as const, tier: option };
              const optionPrices = tierVariants.map(variant => previewPricing
                ? marketPriceFor(variant) ?? 0 : Math.round((variant?.price ?? 0) * previewScale));
              const optionPricing = calculatePreviewPricing(optionPrices, tierIncomplete || optionTier.status === 'unavailable' ? undefined : optionTier.tier);
              const displayedOriginal = isSelectedTier ? original : optionPricing.original;
              const displayedDiscounted = isSelectedTier ? discounted : optionPricing.discounted;
              const percentageTier = optionTier.tier.discountType === 'percentage' || (!optionTier.tier.discountType && optionTier.tier.discountPercent > 0);
              const discountValue = percentageTier
                ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format((optionTier.tier.discountValue ?? optionTier.tier.discountPercent) / 100)
                : optionTier.tier.discountValue !== undefined ? moneyFor(optionTier.tier.discountValue) : '';
              const tierTag = option.tag ? formatBundleLabel(option.tag, copy('widget.tier_discount_text'),
                !tierIncomplete && optionPriceReady && optionTier.status !== 'unavailable' ? moneyFor(optionPricing.savings) : undefined,
                percentageTier || (!tierIncomplete && optionPriceReady && optionTier.status !== 'unavailable') ? discountValue : undefined) : '';
              const subtitle = tierDescription(option);
              const tierKey = option.tierId ?? `tier-${index}`;
              const scratchGroup = scratchGroups.find(group => group.includes(tierKey));
              const scratchAnchor = scratchGroup?.[0] === tierKey;
              const scratchHidden = Boolean(scratchGroup && hiddenScratchTierIds.has(tierKey));
              return <div key={index}>
                {scratchAnchor && scratchGroup && scratchHidden && <ScratchReveal tierCount={scratchGroup.length} style={option.scratchCard?.style?.[device]} title={copy('widget.scratch_card_title')} hint={copy('widget.scratch_card_hint')} revealedTitle={copy('widget.scratch_card_revealed')} ariaLabel={copy('widget.scratch_card_title')} onReveal={() => setRevealedScratchGroups(current => [...current, scratchGroup.join('|')])}>
                  {scratchGroup.map(groupTierKey => {
                    const groupOption = activeTiers.find(candidate => (candidate.tierId ?? '') === groupTierKey);
                    if (!groupOption) return null;
                    const groupTierIndex = activeTiers.findIndex(candidate => (candidate.tierId ?? '') === groupTierKey);
                    const candidateSlots = slotsForTier(groupOption.quantity);
                    const candidateVariants = candidateSlots.map(slot => selectedVariant(slot, catalog));
                    const candidatePrices = candidateVariants.map(variant => previewPricing ? marketPriceFor(variant) ?? 0 : Math.round((variant?.price ?? 0) * previewScale));
                    const candidatePricing = calculatePreviewPricing(candidatePrices, groupOption);
                    const candidateTag = groupOption.tag ? formatBundleLabel(groupOption.tag, copy('widget.tier_discount_text'), moneyFor(candidatePricing.savings), undefined) : '';
                    return <div key={groupTierKey} className={`${styles.tierChoice} ${styles.scratchUnderlyingCard}`} data-tier-selected="false" aria-hidden="true">
                      <div className={styles.tierOption}><span className={styles.tierHeader}><span className={styles.tierTitleRow}><strong>{groupOption.label || copy('widget.tier_items', { quantity: groupOption.quantity })}</strong></span>{tierDescription(groupOption) && <small className={styles.tierSubtitle}>{tierDescription(groupOption)}</small>}{candidateTag && <em className={styles.tierTag}>{candidateTag}</em>}</span><span className={styles.tierAmount}><b>{moneyFor(candidatePricing.discounted)}</b>{showOriginalPrices && candidatePricing.original > candidatePricing.discounted && <small>{moneyFor(candidatePricing.original)}</small>}</span></div>
                      {showSelectors && <VariantBundleComposer slots={candidateSlots} linePrices={undefined} locale={locale} showComparison={showOriginalPrices} config={config} onChange={() => {}} copy={copy} catalog={catalog} optionLabels={optionLabels} optionValues={optionValues} priceOverridesByVariant={previewPricing ? previewPricing.amountsByVariant ?? {} : offerCurrencyCode ? Object.fromEntries(catalog.flatMap(v => v.price == null ? [] : [[v.id, Math.round(v.price * previewScale)]])) : undefined} tileImages={tileImages} productImage={campaignProduct?.imageUrl} formatMoney={moneyFor} />}
                      <OfferPreview selection={offers} tierQuantity={groupOption.quantity} device={device} locale={locale} translations={translations} preview={offerPreview} tiers={activeTiers} onUnlock={() => {}} mainTotal={candidatePricing.discounted} mainReady={!previewBlocked} currencyCode={previewCurrency ?? ''} />
                    </div>;
                  })}
                </ScratchReveal>}
                {!scratchHidden && <div data-tier-selected={isSelectedTier} className={`${styles.tierChoice} ${isSelectedTier ? styles.tierChoiceSelected : ""}`}>
                <button type="button" className={styles.tierOption} aria-pressed={isSelectedTier} onClick={() => chooseTier(option.quantity)}>
                  <span className={styles.tierHeader}><span className={styles.tierTitleRow}><strong>{option.label || copy('widget.tier_items', { quantity: option.quantity })}</strong>{optionPriceReady && campaignConfig?.showTierSavingsBadge && optionPricing.savings > 0 && <span className={styles.tierSavingsBadge}>{copy('widget.tier_savings_badge', { saving_amount: moneyFor(optionPricing.savings), discount_text: copy('widget.tier_discount_text'), discount_value: discountValue })}</span>}</span>{subtitle && <small className={styles.tierSubtitle}>{subtitle}</small>}{tierTag && <em className={styles.tierTag}>{tierTag}</em>}</span>
                  {!tierIncomplete && <span className={styles.tierAmount}>{!optionPriceReady ? <small>{optionPriceFailed || previewPricing?.state === 'unavailable' ? previewMessages?.unavailable ?? 'Market prices are unavailable.' : previewMessages?.loading ?? 'Market prices are loading.'}</small> : optionTier.status === 'unavailable' ? <small>{previewMessages?.conversionUnavailable ?? 'Market discount conversion is unavailable.'}</small> : <><b>{moneyFor(displayedDiscounted)}</b>{showOriginalPrices && displayedDiscounted < displayedOriginal && <small>{moneyFor(displayedOriginal)}</small>}{optionTier.status === 'auto_convert' && <small className={styles.tierConversionNotice}>{previewMessages?.conversionUnavailable ?? 'Actual price prevails.'}</small>}</>}</span>}
                </button>
                {showSelectors && isSelectedTier && (
                  <VariantBundleComposer
                    slots={visibleSlots}
                    linePrices={pricedTier ? linePrices : undefined}
                    locale={locale}
                    showComparison={showOriginalPrices && !missingSelection && !stockIssue}
                    config={config}
                    onChange={updateSlot}
                    copy={copy}
                    catalog={catalog}
                    optionLabels={optionLabels}
                    optionValues={optionValues}
                    priceOverridesByVariant={previewPricing ? previewPricing.amountsByVariant ?? {} : offerCurrencyCode ? Object.fromEntries(catalog.flatMap(v => v.price == null ? [] : [[v.id, Math.round(v.price * previewScale)]])) : undefined}
                    tileImages={tileImages} productImage={campaignProduct?.imageUrl}
                    formatMoney={moneyFor}
                  />
                )}
                <OfferPreview selection={offers} tierQuantity={option.quantity} device={device} locale={locale} translations={translations} preview={offerPreview} tiers={activeTiers} onUnlock={chooseTier} mainTotal={displayedDiscounted} mainReady={!previewBlocked && !missingSelection && !stockIssue} currencyCode={previewCurrency ?? ''} />
                {hasVariantChoices && !showSelectors && isSelectedTier && !previewOnly && <p className={styles.selectorFallback}>Variant selectors are hidden in this widget style.</p>}
              </div>}
              </div>;
            })}
          </fieldset>
          <OfferPreview selection={offers} device={device} locale={locale} translations={translations} preview={offerPreview} tiers={activeTiers} onUnlock={chooseTier} mainTotal={discounted} mainReady={!previewBlocked && !missingSelection && !stockIssue} currencyCode={previewCurrency ?? ''} />
          {missingSelection && !choosing && <p className={styles.stockError} role="alert">{copy('widget.no_stock')}</p>}
          {(showDetails || showTotals || showCheckoutNote) && <div className={styles.bundleSummary}>
            {showDetails && Object.values(grouped).map(({ variant, quantity: count }) => {
              const itemName = Object.values(variant.options).join(' / ') || campaignProduct?.title || '';
              const itemSoldOut = exceedsStock(variant, count);
              const priceKnown = previewPricing ? marketCurrencyReady && marketPriceFor(variant) !== undefined : variant.price != null;
              const itemBasePrice = marketPriceFor(variant) ?? Math.round((variant.price ?? 0) * previewScale);
              const itemOriginal = itemBasePrice * count;
              const showDiscount = summaryReady && !stockIssue;
              const itemDiscounted = showDiscount ? totalsByVariant.get(variant.id)! : itemBasePrice * count;
              return <div key={variant.id}><span>{itemName}{itemSoldOut ? ` (${copy('widget.sold_out')})` : ''} × {count}</span>
                {priceKnown && <b><strong className={styles.summarySalePrice}>{moneyFor(itemDiscounted)}</strong> {showDiscount && showOriginalPrices && itemDiscounted < itemOriginal && <del className={styles.summaryOriginalPrice}>{moneyFor(itemOriginal)}</del>}</b>}
              </div>;
            })}
            {showOfferDetails && <OfferReceipt device={device} selection={offers} translations={translations} locale={locale} currencyCode={previewCurrency ?? ''} />}
            {showTotals && <>
              <div className={styles.totalRow}><span>{copy("widget.original")}</span><b>{moneyFor(combinedOriginal)}</b></div>
              <div className={styles.savingsRow}><span>{copy("widget.savings")}</span><b>{combinedOriginal > combinedTotal ? '-' : ''}{moneyFor(combinedOriginal - combinedTotal)}</b></div>
              <div className={styles.grandTotal}><span>{copy("widget.total")}</span><b>{moneyFor(combinedTotal)}</b></div>
            </>}
            {showCheckoutNote && <p className={styles.checkoutNote}>{calculatedAtCheckout}</p>}
          </div>}
          <Button onClick={addBundle} disabled={!combinedSafe || previewBlocked || adding || Boolean(combinedStockIssue) || missingSelection} aria-busy={adding} aria-label={cartButtonLabel} className={styles.addBundle}><span hidden={adding}>{cartButtonLabel}</span>{adding && <div className={styles.cartLoadingRotator}><svg aria-hidden="true" focusable="false" className="icon" width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18.3332 9.99935C18.3332 14.6017 14.6022 18.3327 9.99984 18.3327C5.39746 18.3327 1.6665 14.6017 1.6665 9.99935C1.6665 5.39698 5.39746 1.66602 9.99984 1.66602" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg></div>}</Button>
          <p className={styles.cartFeedback} data-cart-feedback role="status" aria-live="polite">{insufficient ? copy('widget.no_stock') : !stockIssue && !choosing && cartFeedback && copy(cartFeedbackKeys[cartFeedback.outcome], cartFeedback)}</p>
          {!previewOnly && <label className={styles.failureToggle}><input type="checkbox" checked={cartFailure} onChange={(event) => setCartFailure(event.target.checked)} /> Preview cart failure feedback</label>}
          {!previewOnly && <p className={styles.checkoutNote}>{copy("widget.checkout_note")}</p>}
        </div>
      </div>
    </div>
  </div>;
}

type CopyRenderer = (key: StorefrontCopyKey, variables?: Record<string, string | number>) => string;

function ScratchReveal({ tierCount = 1, style, onReveal, title, hint, revealedTitle, ariaLabel, children }: { tierCount?: number; style?: EngagementDeviceStyle; onReveal: () => void; title: string; hint: string; revealedTitle: string; ariaLabel: string; children?: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackNotifiedRef = useRef(false);
  const [revealing, setRevealing] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const scratchingRef = useRef(false);
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const resolved = style ?? { backgroundColor: '#d9b765', textColor: '#4f3a12', fontSize: 14, fontWeight: 700, radiusPx: 10 };
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.parentElement?.clientHeight || canvas.clientHeight);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.setAttribute('width', String(Math.round(width * ratio)));
      canvas.setAttribute('height', String(Math.round(height * ratio)));
      canvas.style.height = `${height}px`;
      let context: CanvasRenderingContext2D | null = null;
      try { context = canvas.getContext('2d'); } catch { context = null; }
      if (!context) {
        if (!fallbackNotifiedRef.current) {
          fallbackNotifiedRef.current = true;
          onReveal();
        }
        return;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.fillStyle = resolved.backgroundColor;
      context.fillRect(0, 0, width, height);
      context.fillStyle = 'rgba(255,255,255,.08)';
      context.fillRect(0, 0, width, height);
      fallbackNotifiedRef.current = false;
    };
    draw();
    const Observer = typeof ResizeObserver === 'function' ? ResizeObserver : undefined;
    if (!Observer) return;
    const observer = new Observer(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [onReveal, resolved.backgroundColor, tierCount]);
  const celebrateAndReveal = (immediate = false) => {
    setCelebrating(true);
    if (immediate) onReveal();
    else window.setTimeout(onReveal, 850);
  };
  const eraseAt = (x: number, y: number) => {
    const canvas = canvasRef.current;
    let context: CanvasRenderingContext2D | null = null;
    try { context = canvas?.getContext('2d') ?? null; } catch { context = null; }
    if (!context) return;
    context.save(); context.globalCompositeOperation = 'destination-out';
    const brush = context.createRadialGradient(x, y, 0, x, y, 28);
    brush.addColorStop(0, 'rgba(0,0,0,1)');
    brush.addColorStop(.72, 'rgba(0,0,0,.92)');
    brush.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = brush;
    context.beginPath(); context.arc(x, y, 28, 0, Math.PI * 2); context.fill();
    context.restore();
  };
  const eraseBetween = (x: number, y: number) => {
    const previous = lastPointRef.current;
    if (!previous) {
      eraseAt(x, y);
      lastPointRef.current = { x, y };
      return;
    }
    const distance = Math.hypot(x - previous.x, y - previous.y);
    const steps = Math.max(1, Math.ceil(distance / 10));
    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps;
      eraseAt(previous.x + (x - previous.x) * progress, previous.y + (y - previous.y) * progress);
    }
    lastPointRef.current = { x, y };
  };
  const scratchCoverage = () => {
    const canvas = canvasRef.current;
    let context: CanvasRenderingContext2D | null = null;
    try { context = canvas?.getContext('2d') ?? null; } catch { context = null; }
    if (!canvas || !context || canvas.width < 1 || canvas.height < 1) return 0;
    try {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const step = Math.max(8, Math.floor(Math.min(canvas.width, canvas.height) / 36));
      let sampled = 0;
      let transparent = 0;
      for (let y = 0; y < canvas.height; y += step) {
        for (let x = 0; x < canvas.width; x += step) {
          sampled += 1;
          if (pixels[(y * canvas.width + x) * 4 + 3] < 8) transparent += 1;
        }
      }
      return sampled ? transparent / sampled : 0;
    } catch {
      return 0;
    }
  };
  const reveal = () => {
    if (revealing) return;
    setRevealing(true);
    const canvas = canvasRef.current;
    let context: CanvasRenderingContext2D | null = null;
    try { context = canvas?.getContext('2d') ?? null; } catch { context = null; }
    if (!canvas || !context) { celebrateAndReveal(true); return; }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    let frame = 0;
    const clear = () => {
      context.save(); context.globalCompositeOperation = 'destination-out';
      for (let index = 0; index < 14; index += 1) { context.beginPath(); context.arc(Math.random() * width, Math.random() * height, 24 + Math.random() * 36, 0, Math.PI * 2); context.fill(); }
      context.restore();
      frame += 1;
      if (frame < 8 && typeof requestAnimationFrame === 'function') requestAnimationFrame(clear); else celebrateAndReveal();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(clear); else celebrateAndReveal(true);
  };
  const moveScratch = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!scratchingRef.current || event.buttons === 0 || revealing) return;
    const rect = event.currentTarget.getBoundingClientRect();
    movedRef.current = true;
    eraseBetween(event.clientX - rect.left, event.clientY - rect.top);
    if (scratchCoverage() >= 0.6) reveal();
  };
  const startScratch = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (revealing) return;
    scratchingRef.current = true;
    movedRef.current = false;
    suppressClickRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    lastPointRef.current = { x, y };
    eraseAt(x, y);
  };
  const endScratch = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const shouldFinish = movedRef.current && !revealing;
    scratchingRef.current = false;
    lastPointRef.current = null;
    suppressClickRef.current = movedRef.current;
    try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* pointer capture may already be released */ }
    if (shouldFinish) reveal();
    window.setTimeout(() => { suppressClickRef.current = false; }, 0);
  };
  const clickToReveal = () => {
    if (suppressClickRef.current || movedRef.current) {
      movedRef.current = false;
      return;
    }
    reveal();
  };
  const confetti = Array.from({ length: 26 }, (_, index) => <i key={index} style={{ '--confetti-x': `${(index * 37) % 100}%`, '--confetti-delay': `${(index % 7) * 35}ms`, '--confetti-rotate': `${(index * 53) % 360}deg`, '--confetti-color': ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7'][index % 5] } as React.CSSProperties} />);
  return <div className={styles.scratchReveal} data-revealing={revealing ? 'true' : 'false'} style={{ '--scratch-radius': `${resolved.radiusPx}px`, '--scratch-text-color': resolved.textColor, '--scratch-font-size': `${resolved.fontSize}px`, '--scratch-font-weight': resolved.fontWeight } as React.CSSProperties}>
    <div className={styles.scratchRevealUnderlying}>{children}</div>
    <canvas ref={canvasRef} role="button" tabIndex={0} className={styles.scratchRevealCanvas} aria-label={ariaLabel} onClick={clickToReveal} onPointerDown={startScratch} onPointerMove={moveScratch} onPointerUp={endScratch} onPointerCancel={endScratch} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); reveal(); } }} />
    <svg viewBox="0 0 361 163" fill="none" aria-hidden="true" className={styles.scratchRevealHint}><path className={styles.scratchRevealHintPath} pathLength="1" d="M16 98C38 38 67 37 88 91C110 148 136 139 145 83C153 35 177 23 194 70C211 118 235 131 251 84C267 37 291 30 307 76C319 108 334 116 345 78" strokeDasharray="1" strokeDashoffset="1"><animate attributeName="stroke-dashoffset" values="1;0;0;1" keyTimes="0;0.72;0.84;1" dur="2.8s" repeatCount="indefinite" /></path><circle className={styles.scratchRevealBrush} r="5"><animateMotion dur="2.8s" repeatCount="indefinite" path="M16 98C38 38 67 37 88 91C110 148 136 139 145 83C153 35 177 23 194 70C211 118 235 131 251 84C267 37 291 30 307 76C319 108 334 116 345 78" /></circle></svg>
    <div aria-hidden="true" className={styles.scratchRevealTitle}><strong>{title}</strong><span className={styles.srOnly}>{hint} {revealedTitle}</span></div>
    {celebrating && <div className={styles.scratchConfetti} aria-hidden="true">{confetti}</div>}
  </div>;
}

function VariantBundleComposer({ slots, linePrices, locale, showComparison, config, onChange, copy, catalog, optionLabels, optionValues, priceOverridesByVariant, formatMoney, tileImages, productImage }: { tileImages: Map<string, string[]>; productImage?: string | null; slots: (SlotSelection | null)[]; linePrices?: number[]; locale: string; showComparison: boolean; config: WidgetPreviewConfig; onChange: (index: number, patch: Partial<SlotSelection>) => void; copy: CopyRenderer; catalog: Variant[]; optionLabels: Array<{ name: string; value: string }>; optionValues: string[][]; priceOverridesByVariant?: Record<string, number>; formatMoney: (amountMinor: number) => string }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(slots.length / 100);
  const current = Math.max(0, Math.min(page, pages - 1));
  const start = current * 100;
  return <div className={styles.tierComposer}>
    {pages > 1 && <div>
      <button type="button" disabled={!current} onClick={() => setPage(current - 1)} aria-label={offerText(locale, 'previous')}>‹</button>
      <span>{current + 1} / {pages}</span>
      <button type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)} aria-label={offerText(locale, 'next')}>›</button>
    </div>}
    <div className={styles.variantSlots}>{slots.slice(start, start + 100).map((slot, index) => <VariantSlot tileImages={tileImages} productImage={productImage} key={start + index} index={start + index} slot={slot} discounted={linePrices?.[start + index]} showComparison={showComparison} config={config} onChange={onChange} copy={copy} catalog={catalog} optionLabels={optionLabels} optionValues={optionValues} priceOverridesByVariant={priceOverridesByVariant} formatMoney={formatMoney} />)}</div>
  </div>;
}

function OptionImage({ sources, value, caption, radius }: { sources: string[]; value: string; caption: boolean; radius: number }) {
  const [index, setIndex] = useState(0);
  const image = sources[index];
  return <>
    {image && <img src={image} alt="" onError={() => setIndex(index + 1)} style={{ borderRadius: radius, clipPath: `inset(0 round ${radius}px)` }} />}
    {(!image || caption) && <span>{value}</span>}
  </>;
}

function VariantSlot({ index, slot, discounted, showComparison, config, onChange, copy, catalog, optionLabels, optionValues, priceOverridesByVariant, formatMoney, tileImages, productImage }: { tileImages: Map<string, string[]>; productImage?: string | null; index: number; slot: SlotSelection | null; discounted?: number; showComparison: boolean; config: WidgetPreviewConfig; onChange: (index: number, patch: Partial<SlotSelection>) => void; copy: CopyRenderer; catalog: Variant[]; optionLabels: Array<{ name: string; value: string }>; optionValues: string[][]; priceOverridesByVariant?: Record<string, number>; formatMoney: (amountMinor: number) => string }) {
  const variant = selectedVariant(slot, catalog);
  const priceOverrideMinor = variant ? priceOverridesByVariant?.[variant.id] : undefined;
  const pricePending = priceOverrideMinor === undefined && (priceOverridesByVariant !== undefined || variant?.price == null);
  const slotBasePrice = priceOverrideMinor ?? Math.round((variant?.price ?? 0) * 100);
  const soldOut = variant ? isVariantSoldOut(variant) : false;
  const slotPrice = !soldOut && discounted !== undefined ? discounted : slotBasePrice;
  const slotOriginal = slotBasePrice;
  const slotHeader = <><legend>#{index + 1}</legend>{slot && variant && <span className={styles.stockState}>{pricePending ? <span>…</span> : <><b>{formatMoney(slotPrice)}</b>{!soldOut && showComparison && slotOriginal > slotPrice && <del className={styles.variantOriginalPrice}>{formatMoney(slotOriginal)}</del>}</>}</span>}</>;
  const slotClassName = `${styles.variantSlot} ${config.selectorStyle === "Text values" ? styles.textValues : ""}`;
  return <fieldset className={slotClassName}>{slotHeader}<div className={styles.slotControls}>{optionLabels.map((option, optionIndex) => {
    const name = option.name;
    const values = optionValues[optionIndex] ?? [];
    const earlier = optionLabels.slice(0, optionIndex).map(item => item.name);
    if (config.selectorStyle === "Dropdown") return <label className={styles.dropdownLine} key={name}>{name}<select value={slot?.[name] ?? ''} onChange={(event) => onChange(index, { [name]: event.target.value })}>{!slot?.[name] && <option value="" disabled>{copy("widget.choose_option")}</option>}{values.map((value) => { const unavailable = !hasPurchasableOption(catalog, name, value, slot, earlier); return <option key={value} value={value}>{value}{unavailable ? ` (${copy("widget.sold_out")})` : ""}</option>; })}</select></label>;
    if (config.selectorStyle === "Original variant images" && optionIndex === 0) return <div className={styles.optionLine} key={name}><span>{name}</span><div className={styles.imageTileGrid} style={{ '--variant-tile-size': `${normalizeImageTileSize(config.imageTileSize)}px`, '--variant-tile-radius': `${config.imageTileRadius}px` } as React.CSSProperties}>{values.map((value) => {
      const unavailable = !hasPurchasableOption(catalog, name, value, slot, earlier);
      const sources = [...new Set([...(tileImages.get(value) ?? []), ...(productImage ? [productImage] : [])])];
      return <button type="button" key={value} aria-label={value} aria-pressed={slot?.[name] === value} className={`${styles.imageTile} ${slot?.[name] === value ? styles.imageTileActive : ''} ${unavailable ? styles.optionSoldOut : ''}`} style={{ borderRadius: config.imageTileRadius }} onClick={() => onChange(index, { [name]: value })}><OptionImage key={JSON.stringify(sources)} sources={sources} value={value} caption={config.showImageColorValue} radius={config.imageTileRadius} /></button>;
    })}</div></div>;
    return <div className={styles.optionLine} key={name}><span>{name}</span><div>{values.map((value) => {
      const unavailable = !hasPurchasableOption(catalog, name, value, slot, earlier);
      const active = slot?.[name] === value;
      return <button type="button" key={value} aria-label={value} aria-pressed={active} className={`${styles.sizeButton} ${unavailable ? styles.optionSoldOut : ''} ${active ? styles.sizeActive : ''}`} onClick={() => onChange(index, { [name]: value })}>{value}</button>;
    })}</div></div>;
  })}</div></fieldset>;
}
