import { useCallback, useState } from "react";
import {
  allocateOfferUnits,
  supportsOfferCurrency,
  createGiftReservation,
  offerModuleOrder,
  offerEligible,
  offerUnlockTier,
  offerMarketOverrideForTier,
  offerDiscountMinor,
  offerQuota,
} from "../../../shared/offer-core.mjs";
import type {
  OfferModuleConfig,
  OfferModuleKind,
  OfferRule,
} from "../../../shared/offer-core.mjs";
import type { Tier } from "./model";
import { minorUnits } from "./money";
import type {
  OfferPreviewState,
  OfferModulePreviewState,
  OfferPreviewVariant,
} from "./offer-preview-client";
// Only the simulated preview's expanded per-unit controls are bounded. Preserve
// configured quantities above this budget and mark that accessory unavailable;
// this is not a Product, campaign, or checkout quantity limit.
const MAX_PREVIEW_UNIT_CONTROLS = 100;
export function trustedOfferVariant(
  v: OfferPreviewVariant | undefined,
  currency?: string,
): v is OfferPreviewVariant & {
  price: NonNullable<OfferPreviewVariant["price"]>;
} {
  if (
    !v ||
    v.available !== true ||
    v.availability === "sold_out" || v.availability === "unknown" ||
    !v.price ||
    !Number.isSafeInteger(v.price.amountMinor) ||
    v.price.amountMinor < 0 ||
    !/^[A-Z]{3}$/.test(v.price.currencyCode) ||
    (currency !== undefined && v.price.currencyCode !== currency)
  )
    return false;
  try {
    return (
      supportsOfferCurrency(v.price.currencyCode) &&
      minorUnits(v.price.currencyCode) === v.price.currencyDecimals
    );
  } catch {
    return false;
  }
}
function soldOut(v: OfferPreviewVariant) {
  return v.availability === "sold_out" || (v.availability == null && v.available === false);
}
export function useOfferSelection({
  gifts,
  bundles,
  preview,
  tiers,
  mainProductId,
  mainQuantity,
  currencyCode,
  marketId,
  pricingContext,
  showEmptyOfferHeadings,
}: {
  gifts?: OfferModuleConfig;
  bundles?: OfferModuleConfig;
  preview?: OfferPreviewState | OfferModulePreviewState;
  tiers: Tier[];
  mainProductId?: string;
  mainQuantity: number;
  currencyCode?: string;
  marketId?: string;
  showEmptyOfferHeadings?: boolean;
  pricingContext?: { primary: boolean; shopCurrencyCode?: string; autoExchangeRate: boolean; exchangeRate: number | null };
}) {
  const offerTiers = tiers.filter(
    (t): t is Tier & { tierId: string } => typeof t.tierId === "string",
  );
  const [choices, setChoices] = useState<string[]>([]);
  const [variants, setVariants] = useState<Record<string, string>>({});
  const mainQualifies = true;
  const reservation = createGiftReservation();
  const displayOrder = offerModuleOrder(gifts, bundles);
  const groups = (["gifts", "bundles"] as const)
    .map(kind => [kind, kind === "gifts" ? gifts : bundles] as const)
    .filter(
      (p): p is readonly [OfferModuleKind, OfferModuleConfig] =>
        !!p[1]?.enabled,
    )
    .map(([kind, module]) => ({
      kind,
      module,
      cards: module.items.filter(rule => rule.productId !== mainProductId).map((rule) => {
        const modulePreview = preview && "gifts" in preview ? preview[kind] : preview;
        const product =
          modulePreview
            ? modulePreview.products.find(
                (p) => p.id === rule.productId && p.identityVerified === true,
              )
            : undefined;
        const eligible =
          mainQualifies && offerEligible(rule, offerTiers, mainQuantity);
        const count =
          kind === "gifts"
            ? rule.quantity
            : Number.isSafeInteger(rule.quantity) && rule.quantity >= 1 ? 1 : 0;
        const allowed = product?.variants.filter(v => rule.allowedVariantIds.includes(v.id)) ?? [];
        const options = allowed.filter(v =>
          !soldOut(v) && (kind === "gifts" || reservation.hasSpare(v)),
        );
        const countPreviewable =
          Number.isSafeInteger(count) &&
          count >= 1 &&
          count <= MAX_PREVIEW_UNIT_CONTROLS;
        const key = `${kind}:${rule.ruleId}`;
        const available = options.filter(v => v.availability === "available" || (v.available === true && v.availability !== "unknown"));
        const requested = countPreviewable
          ? Array.from({ length: count }, (_, index) => variants[`${key}:${index}`]) : [];
        // Default to usable prices without changing dropdown order or overriding
        // an explicit selection when a price is still being fetched.
        const priced = available.filter(v => trustedOfferVariant(v, currencyCode));
        const candidates = priced.length === available.length ? available :
          [...priced, ...available.filter(v => !trustedOfferVariant(v, currencyCode))];
        const allocated = countPreviewable
          ? allocateOfferUnits(candidates, count, requested, Number(variants[`${key}:latest`])) : [];
        const complete = allowed.length === rule.allowedVariantIds.length ||
          (modulePreview?.state === "ready" && !!product && !product.stale);
        const insufficient = countPreviewable && allocated.length < count && complete &&
          allowed.every(v => soldOut(v) || v.availability === "available" ||
            (v.available && v.availability !== "unknown"));
        // An explicit pending choice remains visible but cannot authorize a quote.
        const selected = requested.map((id, index) => {
          const pending = options.find(v => v.id === id && v.availability === "unknown");
          return pending ?? allocated[index] ?? options.find(v => v.id === id) ?? options[0];
        });
        const ready =
          product?.available === true && !product.stale &&
          countPreviewable &&
          allocated.length === count &&
          selected.every((v) => trustedOfferVariant(v, currencyCode));
        const cap = !mainQualifies ? 0 : mainProductId
          ? offerQuota(kind === "bundles" ? { ...rule, quantity: count } : rule, offerTiers, [
              { productId: mainProductId, quantity: mainQuantity },
            ])
          : offerEligible(rule, offerTiers, mainQuantity)
            ? count
            : 0;
        const currentTier = [...offerTiers].sort((a, b) => b.quantity - a.quantity).find(tier => tier.quantity <= mainQuantity);
        const moneyTier = eligible ? currentTier : offerUnlockTier(rule, offerTiers) ?? currentTier;
        const resolvedOverride = kind === "bundles" ? offerMarketOverrideForTier(rule, moneyTier, marketId) : marketId ? rule.marketOverrides?.[marketId] : undefined;
        const missingMarketAmount = resolvedOverride === null;
        let override = resolvedOverride ?? undefined;
        const currencyIndependent = rule.discountType === "percentage" || rule.discountValue === 0;
        if (override?.mode === "auto_convert" && (currencyIndependent || pricingContext?.primary || (pricingContext?.shopCurrencyCode && pricingContext.shopCurrencyCode === currencyCode))) override = undefined;
        const needsConversion = !currencyIndependent && pricingContext && !pricingContext.primary && pricingContext.shopCurrencyCode !== currencyCode;
        if (needsConversion && override?.mode !== "specified_amount") {
          const rate = pricingContext.exchangeRate;
          if (!pricingContext.autoExchangeRate && rate && rate > 0 && currencyCode && pricingContext.shopCurrencyCode) {
            const amountMinor = Math.round(rule.discountValue * rate * 10 ** (minorUnits(currencyCode) - minorUnits(pricingContext.shopCurrencyCode)));
            override = Number.isSafeInteger(amountMinor) && amountMinor >= 0 ? { mode: "specified_amount", currencyCode, amountMinor } : { mode: "auto_convert" };
          } else override = { mode: "auto_convert" };
        }
        // Unknown conversion / mismatching specified currency cannot produce a quoted discounted price.
        const discountReady = !missingMarketAmount && (
          !override ||
          (override.mode === "specified_amount" &&
            selected.every(
              (v) => v?.price?.currencyCode === override.currencyCode,
            )));
        const original = ready
          ? selected.reduce((n, v) => n + v!.price!.amountMinor, 0)
          : 0;
        const savings =
          ready && eligible && discountReady
            ? selected.reduce(
                (n, v, i) =>
                  n +
                  (i < cap
                    ? offerDiscountMinor(v!.price!.amountMinor, rule, override)
                    : 0),
                0,
              )
            : 0;
        // Display the configured offer before unlock without including it in any quote/cart totals.
        const potentialSavings = ready && discountReady
          ? selected.reduce((n, v) => n + offerDiscountMinor(v!.price!.amountMinor, rule, override), 0) : 0;
        const safeMoney =
          Number.isSafeInteger(original) && Number.isSafeInteger(savings);
        const hidden = insufficient || ["draft", "archived"].includes(product?.status ?? "") ||
          (allowed.length > 0 && allowed.length === rule.allowedVariantIds.length && allowed.every(soldOut));
        if (kind === "gifts" && eligible && ready && discountReady && safeMoney && !hidden) {
          reservation.reserve(allocated);
        }
        return {
          rule,
          product,
          eligible,
          hidden,
          selectable: !!product && countPreviewable && options.length > 0,
          chosen: kind === "gifts" ? eligible : choices.includes(rule.ruleId) && eligible,
          checked: kind === "bundles" && eligible && choices.includes(rule.ruleId),
          ready: ready && discountReady && safeMoney,
          conversionUnavailable: ready && !discountReady,
          options,
          selected,
          count,
          original: safeMoney ? original : 0,
          savings: safeMoney ? savings : 0,
          discountValue: discountReady ? (rule.discountType === "percentage" ? rule.discountValue : override?.mode === "specified_amount" ? override.amountMinor : rule.discountValue) : undefined,
          potentialSavings: safeMoney && Number.isSafeInteger(potentialSavings) ? potentialSavings : 0,
          included:
            safeMoney &&
            ((kind === "gifts" && eligible && ready && discountReady) ||
              (kind === "bundles" &&
                choices.includes(rule.ruleId) &&
                eligible &&
                ready &&
                discountReady)),
        };
      }).filter(card => !card.hidden),
    })).filter(group => group.cards.length > 0 || showEmptyOfferHeadings);
  groups.sort((a, b) => displayOrder.indexOf(a.kind) - displayOrder.indexOf(b.kind));
  const bundle = groups.find((g) => g.kind === "bundles");
  if (bundle?.module.selectionMode === "single") {
    const selected = bundle.cards
      .filter((c) => c.checked)
      .sort((a, b) => Number(b.ready) - Number(a.ready) || b.savings - a.savings || a.rule.displayOrder - b.rule.displayOrder);
    for (const card of bundle.cards) {
      card.checked = selected[0] === card;
      card.chosen = card.checked && card.eligible;
      card.included = card.chosen && card.ready;
    }
  }
  const included = groups.flatMap((g) => g.cards.filter((c) => c.included));
  const original = included.reduce((n, c) => n + c.original, 0),
    savings = included.reduce((n, c) => n + c.savings, 0),
    quantity = included.reduce((n, c) => n + c.count, 0);
  const quoteReady = groups.every(g => g.cards.every(c => !c.chosen || c.ready));
  const safe = quoteReady &&
    Number.isSafeInteger(original) &&
    Number.isSafeInteger(savings) &&
    Number.isSafeInteger(quantity) &&
    Number.isSafeInteger(original - savings);
  const select = useCallback((module: OfferModuleConfig, rule: OfferRule, checked: boolean) =>
      setChoices((current) =>
        !checked
          ? current.filter((id) => id !== rule.ruleId)
          : module.selectionMode === "single"
            ? [rule.ruleId]
            : [...current.filter((id) => id !== rule.ruleId), rule.ruleId],
      ), []);
  const selectVariant = useCallback((
      kind: OfferModuleKind,
      id: string,
      index: number,
      variantId: string,
    ) =>
      setVariants((current) => ({
        ...current,
        [`${kind}:${id}:${index}`]: variantId,
        [`${kind}:${id}:latest`]: String(index),
      })), []);
  return {
    groups,
    mainQualifies,
    original: safe ? original : 0,
    discounted: safe ? original - savings : 0,
    savings: safe ? savings : 0,
    quantity: safe ? quantity : 0,
    lines: safe ? included.flatMap((c) => c.selected.map((v) => v!.id)) : [],
    safe,
    quoteReady,
    select,
    selectVariant,
  };
}
export type OfferSelection = ReturnType<typeof useOfferSelection>;
