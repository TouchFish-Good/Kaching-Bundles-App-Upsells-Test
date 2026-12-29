import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "./ui";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  effectiveOfferColumns,
  offerReceiptParts,
  receiptUnits,
  offerVariantName,
  formatGiftLabelParts,
  giftOriginalTotalMinor,
  formatBundleLabel,
  offerUnlockTier,
  offerEligible,
} from "../../../shared/offer-core.mjs";
import type { OfferModuleKind } from "../../../shared/offer-core.mjs";
import type { Tier } from "./model";
import type { OfferSelection } from "./offer-selection";
import type { OfferPreviewState, OfferModulePreviewState } from "./offer-preview-client";
import {
  renderStorefrontCopy,
  type StorefrontTranslations,
} from "./storefront-copy";
import { offerText } from "./offer-messages";
import { formatMinorMoney } from "./money";
import styles from "./offers.module.css";
import tierStyles from "../pages/quantity-breaks.module.css";
import { offerPreviewHelp, offerUiText } from "./offer-ui-copy";
export function OfferPreview({
  selection,
  device,
  locale,
  translations,
  preview,
  tiers,
  onUnlock,
  mainTotal,
  mainReady,
  currencyCode,
  tierQuantity,
}: {
  tierQuantity?: number;
  selection: OfferSelection;
  device: "desktop" | "mobile";
  locale: string;
  translations: StorefrontTranslations;
  preview?: OfferPreviewState | OfferModulePreviewState;
  tiers: Tier[];
  onUnlock: (quantity: number) => void;
  mainTotal: number;
  mainReady: boolean;
  currencyCode: string;
}) {
  const groups = selection.groups.filter(group => {
    const attached = group.kind === 'gifts' && group.module.style[device].layout.cardLayout === 'tiered';
    return tierQuantity === undefined ? !attached : attached;
  });
  return <>{groups.map(source => {
    // Placement follows the candidate tier; lock state and cart inclusion keep
    // following the actual selected quantity from the original selection.
    const offerTiers = tiers.filter((tier): tier is Tier & {tierId: string} => typeof tier.tierId === 'string');
    const group = tierQuantity === undefined ? source : {...source, cards: source.cards.filter(card =>
      offerEligible(card.rule, offerTiers, tierQuantity),
    )};
    if (tierQuantity !== undefined && group.cards.length === 0) return null;
    return <OfferGroup key={group.kind} {...{
      group, selection, device, locale, translations, tiers, onUnlock, currencyCode, tierQuantity,
      preview: preview && "gifts" in preview ? preview[group.kind] : preview,
    }} />;
  })}</>;
}

function OfferGroup({
  group,
  selection,
  device,
  locale,
  translations,
  preview,
  tiers,
  onUnlock,
  currencyCode,
  tierQuantity,
}: {
  tierQuantity?: number;
  group: OfferSelection["groups"][number];
  selection: OfferSelection;
  device: "desktop" | "mobile";
  locale: string;
  translations: StorefrontTranslations;
  preview?: OfferPreviewState;
  tiers: Tier[];
  onUnlock: (quantity: number) => void;
  currencyCode: string;
}) {
  const latest = useRef({selection, onUnlock, tierQuantity});
  latest.current = {selection, onUnlock, tierQuantity};
  const select = useCallback<OfferSelection["select"]>((...args) => latest.current.selection.select(...args), []);
  const selectVariant = useCallback<OfferSelection["selectVariant"]>((...args) => latest.current.selection.selectVariant(...args), []);
  const unlockLatest = useCallback((quantity: number) => latest.current.onUnlock(latest.current.tierQuantity ?? quantity), []);
  const cardSelection = {mainQualifies: selection.mainQualifies, select, selectVariant};
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout>>();
  const cancelReveal = () => clearTimeout(revealTimer.current);
  useEffect(() => cancelReveal, []);
  const [width, setWidth] = useState(0);
  const [bounds, setBounds] = useState({ previous: false, next: false });
  const updateBounds = () => {
    const el = track.current;
    if (el) {
      const position = el.ownerDocument.defaultView?.getComputedStyle(el).direction === "rtl" ? -el.scrollLeft : el.scrollLeft;
      setBounds({ previous: position > 1, next: position + el.clientWidth < el.scrollWidth - 1 });
    }
  };
  const style = group.module.style[device];
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const update = () => setWidth(el.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const columns = effectiveOfferColumns(width, tierQuantity !== undefined || style.layout.cardLayout === "stacked" || style.layout.cardLayout === "list" ? { ...style.layout, columns: 1 } : style.layout);
  const { i18n } = useTranslation();
  const adminLocale = i18n.language || locale;
  const text = (key: Parameters<typeof offerText>[1]) => offerText(locale, key);
  const statusText = (key: Parameters<typeof offerText>[1]) => offerText(adminLocale, key);
  const title = renderStorefrontCopy(
    `widget.${group.kind}.title`,
    translations,
  );
  const carousel = tierQuantity === undefined && style.layout.mode === "carousel";
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    updateBounds();
    const frame = window.requestAnimationFrame?.(updateBounds);
    const observer = new ResizeObserver(updateBounds);
    observer.observe(el);
    return () => { observer.disconnect(); if (frame !== undefined) window.cancelAnimationFrame(frame); };
  }, [carousel, width, columns, group.cards.length]);
  const scroll = (direction: number) =>
    track.current?.scrollBy({
      left: direction * (track.current.ownerDocument.defaultView?.getComputedStyle(track.current).direction === "rtl" ? -1 : 1) * (track.current.clientWidth + style.layout.columnGapPx),
      behavior: "smooth",
    });
  const revealCard = (target: Element | null) => {
    const el = track.current;
    const card = target?.closest("article");
    if (!carousel || !el || !card || !el.contains(card)) return;
    const a = card.getBoundingClientRect(), b = el.getBoundingClientRect();
    const left = a.left < b.left ? a.left - b.left : a.right > b.right ? a.right - b.right : 0;
    if (left) el.scrollBy({ left, behavior: "instant" });
  };
  const scheduleReveal = (target: Element) => {
    cancelReveal();
    revealTimer.current = setTimeout(() => {
      if (target.ownerDocument.activeElement === target) revealCard(target);
    }, 350);
  };
  const hideEmpty = group.module.display?.hideUntilUnlocked === true && !group.cards.some(card => card.eligible);
  const css = {
    "--offer-tier-variant-color": style.colors?.variant ?? style.colors?.text ?? "currentColor",
    "--offer-columns": columns,
    "--offer-column-gap": `${style.layout.columnGapPx}px`,
    "--offer-row-gap": `${style.layout.rowGapPx}px`,
    "--offer-image-size": `${Math.min(200, style.image.sizePx)}px`,
    "--offer-image-radius": `${style.image.radiusPx}px`,
    "--offer-card-radius": `${style.card?.radiusPx ?? 8}px`,
    "--offer-border": style.colors?.border ?? "#dedede",
    "--offer-selected-border": style.colors?.selectedBorder ?? style.colors?.text ?? "#171717",
    ...Object.fromEntries(["price", "comparePrice", "savings"].flatMap(key => {
      const name = key === "comparePrice" ? "compare-price" : key;
      return [[`--offer-${name}-color`, style.colors?.[key] ?? (key === "comparePrice" ? "#777777" : style.colors?.text ?? "#171717")], [`--offer-${name}-size`, `${style.typography?.[key]?.sizePx ?? (key === "price" ? 14 : 12)}px`], [`--offer-${name}-weight`, style.typography?.[key]?.weight ?? (key === "price" ? 600 : 400)]];
    })),
    // Bundle selectors inherit the main selector unless an older activity saved an override.
    "--offer-variant-color": style.colors?.variant ?? style.colors?.text ?? (group.kind === "bundles" ? "var(--variant-value-color, #262626)" : "#171717"),
    "--offer-variant-size": style.typography?.variant?.sizePx !== undefined ? `${style.typography.variant.sizePx}px` : group.kind === "bundles" ? "var(--variant-value-size, 12px)" : "13px",
    "--offer-variant-weight": style.typography?.variant?.weight ?? (group.kind === "bundles" ? "var(--variant-value-weight, 700)" : 400),
    "--offer-locked-background": style.colors?.lockedBackground ?? "#eeeeee80",
    "--offer-locked-text": style.colors?.lockedText ?? "#667085",
    "--offer-locked-icon": style.colors?.lockedIcon ?? "#667085",
    "--offer-lock-filter": group.module.display?.showLockedProductInfo ? "none" : `blur(${style.lock?.blurPx ?? 5}px)`,
    "--offer-locked-content-opacity": group.module.display?.showLockedProductInfo ? 1 : .5,
    "--offer-background": style.colors?.background ?? "#ffffff",
    "--offer-eligible-background": style.colors?.eligibleBackground ?? "#ffffff",
    "--offer-text": style.colors?.text ?? "#171717",
    "--offer-title-size": `${style.typography?.title?.sizePx ?? 14}px`,
    "--offer-title-weight": style.typography?.title?.weight ?? 600,
    "--offer-title-color": style.colors?.title ?? style.colors?.text ?? (tierQuantity !== undefined ? "currentColor" : "#171717"),
    "--offer-section-color": style.colors?.sectionTitle ?? style.colors?.text ?? "#171717",
    "--offer-section-size": `${style.typography?.sectionTitle?.sizePx ?? 16}px`,
    "--offer-section-weight": style.typography?.sectionTitle?.weight ?? 600,
    "--offer-badge-text": style.colors?.badgeText ?? "#ffffff",
    "--offer-badge-background": style.colors?.badgeBackground ?? "#171717",
    "--offer-badge-radius": `${style.badge?.radiusPx ?? 4}px`,
    "--offer-badge-size": `${style.typography?.badge?.sizePx ?? 11}px`,
    "--offer-badge-weight": style.typography?.badge?.weight ?? 600,
  } as CSSProperties;
  return (
    <section
      ref={root}
      data-tier-gifts={tierQuantity}
      data-show-locked-info={group.module.display?.showLockedProductInfo === true}
      onClick={(event) => { if (tierQuantity !== undefined && !(event.target as Element).closest('[data-locked="true"]')) onUnlock(tierQuantity); }}
      onChange={() => { if (tierQuantity !== undefined) onUnlock(tierQuantity); }}
      className={styles.group}
      data-offer-kind={group.kind}
      hidden={hideEmpty}
      data-columns={columns}
      data-layout={style.layout.mode}
      data-card-layout={style.layout.cardLayout ?? (style.layout.columns === 1 ? "stacked" : style.layout.columns === 2 ? "grid" : "horizontal")}
      style={{...css, ...(hideEmpty ? {display: "none"} : {})}}
      aria-busy={preview?.state === "loading"}
    >
      {tierQuantity === undefined && title.trim() && <div className={styles.groupHeading}>
        <h3>{title}</h3>
      </div>}
      {preview?.state === "loading" && <p role="status">{statusText("loading")}</p>}
      {preview?.retryAt && (
        <p role="status">
          {statusText("unavailable")} · {statusText("retry")}{" "}
          {new Date(preview.retryAt).toLocaleTimeString(adminLocale)}
        </p>
      )}
      {preview?.retry && (
        <Button type="button" variant="secondary" style={{display: "block", margin: "0 auto 12px"}} data-offer-retry={group.kind} onClick={event => {
          event.stopPropagation();
          preview.retry?.();
        }}>{statusText("retry")}</Button>
      )}
      <div className={styles.cardList}>
        {carousel && (
          <div className={styles.arrows}>
            <button
              type="button"
              aria-label={`${text("previous")} ${text(group.kind)}`}
              hidden={!bounds.previous}
              disabled={!bounds.previous}
              onClick={() => scroll(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label={`${text("next")} ${text(group.kind)}`}
              hidden={!bounds.next}
              disabled={!bounds.next}
              onClick={() => scroll(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
        <div
          ref={track}
          className={`${styles.cards} ${carousel ? styles.carousel : ""}`}
          tabIndex={carousel ? 0 : undefined}
          role={carousel ? "region" : undefined}
          aria-label={carousel ? title || text(group.kind) : undefined}
          onScroll={updateBounds}
          onPointerDown={cancelReveal}
          onTouchStart={cancelReveal}
          onWheel={cancelReveal}
          onFocusCapture={(event) => revealCard(event.target as Element)}
          onKeyUp={(event) => {
            if (event.target !== event.currentTarget && ["ArrowLeft", "ArrowRight"].includes(event.key)) scheduleReveal(event.target as Element);
          }}
          onKeyDown={(e) => {
            if (!carousel) return;
            if (e.target !== e.currentTarget) {
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) scheduleReveal(e.target as Element);
              return;
            }
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              scroll((e.key === "ArrowRight" ? 1 : -1) * (e.currentTarget.ownerDocument.defaultView?.getComputedStyle(e.currentTarget).direction === "rtl" ? -1 : 1));
            }
          }}
        >
          {group.cards.map((card) => {
            const renderKey = JSON.stringify({card, module: {...group.module, items: undefined}, kind: group.kind, mainQualifies: selection.mainQualifies, columns, tierQuantity, tiers, locale, adminLocale, translations, currencyCode, previewState: !card.ready || !card.product ? preview?.state : undefined});
            return <OfferCard key={card.rule.ruleId} {...{renderKey, card, group, inline: tierQuantity !== undefined, selection: cardSelection, columns, text, tiers, locale, adminLocale, translations, currencyCode, preview, onUnlock: unlockLatest}} />;
          })}
        </div>
      </div>
    </section>
  );
}

type OfferCardProps = {
  adminLocale: string;
  inline?: boolean;
  renderKey: string;
  card: OfferSelection["groups"][number]["cards"][number];
  group: Pick<OfferSelection["groups"][number], "kind" | "module">;
  selection: Pick<OfferSelection, "mainQualifies" | "select" | "selectVariant">;
  columns: number;
  text: (key: Parameters<typeof offerText>[1]) => string;
  tiers: Tier[];
  locale: string;
  translations: StorefrontTranslations;
  currencyCode: string;
  preview?: OfferPreviewState;
  onUnlock: (quantity: number) => void;
};
// Compare the displayed data rather than container identity: editing one rule or
// refreshing another module must not rerender an unchanged card. Action bridges
// above always dispatch through the latest selection and unlock handlers.
const OfferCard = memo(function OfferCard({card, group, inline, selection, columns, text, tiers, locale, adminLocale, translations, currencyCode, preview, onUnlock}: OfferCardProps) {
            const unlock = selection.mainQualifies ? offerUnlockTier(
              card.rule,
              tiers.filter(
                (t): t is Tier & { tierId: string } =>
                  typeof t.tierId === "string",
              ),
            ) : undefined;
            const displayedSavings = card.eligible ? card.savings : card.potentialSavings;
            const showImage = group.module.display?.showImage ?? card.rule.showImage;
            const showSavings = group.module.display?.showSavings !== false;
            const labelPosition = inline ? "below_title" : group.module.display?.labelPosition ?? card.rule.labelPosition;
            const image = card.selected[0]?.imageUrl || card.product?.imageUrl;
            const bundle = group.kind === "bundles";
            const referenceOriginal = !bundle && card.ready ? giftOriginalTotalMinor(card.selected.map(variant => {
              const price = variant?.price;
              const compare = variant?.compareAtPrice;
              return {
                priceMinor: price?.amountMinor,
                compareAtPriceMinor: compare && compare.currencyCode === currencyCode && compare.currencyDecimals === price?.currencyDecimals
                  ? compare.amountMinor : undefined,
              };
            })) : undefined;
            const discountValue = card.ready && card.discountValue !== undefined
              ? card.rule.discountType === 'percentage'
                ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(card.discountValue / 10000)
                : formatMinorMoney(card.discountValue, currencyCode, locale)
              : undefined;
            const giftLabelParts = bundle ? [] : formatGiftLabelParts(card.rule.label,
              referenceOriginal !== undefined ? formatMinorMoney(referenceOriginal, currencyCode, locale) : undefined,
              card.ready ? formatMinorMoney(card.original, currencyCode, locale) : undefined,
              renderStorefrontCopy("widget.gifts.discount_text", translations));
            const label = bundle ? formatBundleLabel(card.rule.label,
              renderStorefrontCopy("widget.bundles.discount_text", translations),
              card.ready ? formatMinorMoney(displayedSavings, currencyCode, locale) : undefined,
              discountValue) : giftLabelParts.map(part => part.text).join('');
            const labelContent = bundle ? label : giftLabelParts.map((part, index) => part.strikethrough
              ? <del key={index} className={styles.labelPrice}>{part.text}</del> : part.text);
            const lockBadge = !bundle && !card.eligible && labelPosition === "below_title" ? label : "";
            const showVariantDropdown = card.eligible && (!bundle || card.checked);
            const cardChoice = bundle && columns > 1;
            const choose = () => {
              if (card.selectable && card.eligible) selection.select(group.module, card.rule, !card.checked);
            };
            const priceRow = (<div className={styles.bundlePriceRow} data-offer-price-row data-has-savings={showSavings && displayedSavings > 0}>
                  {cardChoice && <input
                    className={styles.bundleChoice}
                    data-visually-hidden={cardChoice}
                    type="checkbox"
                    aria-label={card.product?.title ?? text("bundles")}
                    checked={card.checked}
                    disabled={!card.selectable || !card.eligible}
                    onChange={(event) => selection.select(group.module, card.rule, event.currentTarget.checked)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      choose();
                    }}
                  />}
                  {card.ready && <>
                    <div className={styles.bundleCurrentPrices}>
                      <span className={styles.price} data-offer-discounted>{formatMinorMoney(card.original - displayedSavings, currencyCode, locale)}</span>
                      {showSavings && displayedSavings > 0 && <span data-offer-savings className={styles.savings}>{renderStorefrontCopy("widget.tier_savings_badge", translations, { saving_amount: formatMinorMoney(displayedSavings, currencyCode, locale) })}</span>}
                    </div>
                    {displayedSavings > 0 && <del className={styles.comparePrice}>{formatMinorMoney(card.original, currencyCode, locale)}</del>}
                  </>}
                </div>);
  return (
              <article
                key={card.rule.ruleId}
                className={`${styles.card} ${(bundle ? card.checked : card.included) ? styles.included : ""}`}
                data-rule-id={card.rule.ruleId}
                data-included={card.included}
                data-locked={!card.eligible}
                data-eligible={card.eligible}
                style={{display: !card.eligible && group.module.display?.hideUntilUnlocked ? "none" : undefined}}
                data-checked={bundle ? card.checked : undefined}
                data-has-image={showImage}
                data-selectable={bundle ? card.selectable && card.eligible : undefined}
                data-offer-orientation={columns === 1 ? "horizontal" : "vertical"}
                role={bundle ? cardChoice ? "group" : "checkbox" : undefined}
                tabIndex={bundle && !cardChoice ? 0 : undefined}
                aria-checked={bundle && !cardChoice ? card.checked : undefined}
                aria-disabled={bundle && !cardChoice ? !card.selectable || !card.eligible : undefined}
                aria-label={bundle ? card.product?.title ?? text("bundles") : undefined}
                onKeyDown={(event) => {
                  if (!bundle || cardChoice || event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
                  event.preventDefault();
                  choose();
                }}
                onClick={(event) => {
                  if (!bundle && inline && !card.eligible && group.module.display?.showLockedProductInfo && unlock && !(event.target as Element).closest("input, select, option, button, label, a")) {
                    onUnlock(unlock.quantity);
                    return;
                  }
                  if (!bundle || (event.target as Element).closest("input, select, option, button, label, a")) return;
                  choose();
                  if (cardChoice) event.currentTarget.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
                  else event.currentTarget.focus();
                }}
              >
                {label && labelPosition === "corner" && (
                  <span className={styles.badge}>{labelContent}</span>
                )}
                {bundle && columns > 1 && priceRow}
                {showImage &&
                  (image ? (
                    <img className={styles.productImage} src={image} alt="" />
                  ) : <div className={styles.imageBlank} aria-hidden="true" />)}
                <div className={styles.productDescription}>
                <strong className={styles.productTitle}>
                  {card.product?.title ?? text(preview?.state === "loading" ? "loading" : bundle ? "bundles" : "unavailable")}
                </strong>
                {label && !lockBadge && labelPosition === "below_title" && (
                  <span className={styles.inlineBadge}>{labelContent}</span>
                )}
                {bundle && columns === 1 && priceRow}
                {!card.ready ? (
                  <span className={styles.availability} role="status">{
                    card.conversionUnavailable ? offerPreviewHelp(adminLocale, "conversion")
                    : preview?.state === "loading" ? offerText(adminLocale, "loading")
                    : card.product?.unavailableReason?.startsWith("unsupported_") || card.product?.reason === "unsupported_market" ? offerUiText(adminLocale, "unsupportedMarket")
                    : card.selected.some(v => v?.unavailableReason === "price_unavailable") ? offerPreviewHelp(adminLocale, "price")
                    : card.selected.some(v => v?.availability === "unknown") ? offerUiText(adminLocale, "unknownStock")
                    : preview?.state === "unavailable" ? offerUiText(adminLocale, "failed")
                    : offerUiText(adminLocale, "unknownPrice")
                  }</span>
                ) : null}
                {card.options.length > 0 && (card.options.length === 1
                  ? <span className={styles.variantValue} data-offer-variant-value>{offerVariantName(card.options[0].title, card.options[0].options?.map(option => option.value) ?? [], card.options[0].id)}</span>
                  : showVariantDropdown && card.selected.map((variant, index) => (
                    <label key={index} className={`${tierStyles.dropdownLine} ${styles.variantDropdown}`}>
                      <select
                        aria-label={`${text(group.kind)} ${card.product?.title} ${renderStorefrontCopy("widget.choose_option", translations)} ${index + 1}`}
                        disabled={!card.eligible}
                        value={variant?.id ?? ""}
                        onChange={(e) =>
                          selection.selectVariant(
                            group.kind as OfferModuleKind,
                            card.rule.ruleId,
                            index,
                            e.target.value,
                          )
                        }
                      >
                        {!variant && <option value="" disabled>{text("unavailable")}</option>}
                        {card.options.map((v) => (
                          <option key={v.id} value={v.id}>
                            {offerVariantName(v.title, v.options?.map(o => o.value) ?? [], v.id) || v.id}
                          </option>
                        ))}
                      </select>
                    </label>
                  )))}

                </div>
                {!card.eligible && <button type="button" className={styles.lockOverlay} data-offer-lock disabled={!unlock} aria-label={`${text("locked")} ${card.product?.title ?? text(group.kind)}`} onClick={() => {
                  if (!unlock) return;
                  onUnlock(unlock.quantity);
                  if (group.kind === "bundles") selection.select(group.module, card.rule, true);
                }}><svg width="42" height="56" viewBox="0 0 48 56" aria-hidden="true"><path d="M12 23V15a12 12 0 0 1 24 0v8" fill="none" stroke="currentColor" strokeWidth="5" /><path d="M7 22h34a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4Z M24 30a4.5 4.5 0 0 0-2.5 8.24L19.5 45h9l-2-6.76A4.5 4.5 0 0 0 24 30Z" fill="currentColor" fillRule="evenodd" /></svg>{lockBadge && <span className={`${styles.inlineBadge} ${styles.lockBadge}`} data-offer-lock-badge>{labelContent}</span>}</button>}
              </article>
            );
}, (before, after) => before.renderKey === after.renderKey);

export function OfferReceipt({
  selection,
  locale,
  currencyCode,
  translations = {},
  device = "desktop",
}: {
  selection: OfferSelection;
  device?: "desktop" | "mobile";
  locale: string;
  currencyCode: string;
  translations?: StorefrontTranslations;
}) {
  if (
    !selection.groups.some((group) => group.cards.some((card) => card.included))
  )
    return null;
  return (
    <div data-offer-receipt className={styles.receipt}>
      {selection.groups.flatMap((group) =>
        group.cards
          .filter((card) => card.included)
          .flatMap((card) => receiptUnits(card.selected.filter(v => v !== undefined)).map(variant => {
            const name = offerVariantName(variant.title, variant.options?.map(option => option.value) ?? [], variant.id);
            const { title, detail } = offerReceiptParts(
              renderStorefrontCopy(`widget.${group.kind}.cart_label`, translations),
              card.product?.title ?? '',
              name,
            );
            const suffix = group.kind === 'bundles' || variant.quantity > 1 ? ` × ${variant.quantity}` : '';
            return (
              <div key={`${group.kind}:${card.rule.ruleId}:${variant.id}`} data-offer-receipt-kind={group.kind}>
                <span>
                  {title}{detail ? <span data-receipt-variant>{detail}{suffix}</span> : suffix}
                </span>
                {group.kind === 'bundles' ? <b className={styles.receiptPrices} data-offer-receipt-amount>
                  <strong data-offer-receipt-sale className={tierStyles.summarySalePrice} style={{ color: group.module.style[device].colors?.price ?? group.module.style[device].colors?.text ?? '#171717', fontSize: `${group.module.style[device].typography?.price?.sizePx ?? 14}px`, fontWeight: group.module.style[device].typography?.price?.weight ?? 600 }}>{formatMinorMoney(card.original - card.savings, currencyCode, locale)}</strong>
                  {card.savings > 0 && <del data-offer-receipt-original className={tierStyles.summaryOriginalPrice} style={{ color: group.module.style[device].colors?.comparePrice ?? '#777777', fontSize: `${group.module.style[device].typography?.comparePrice?.sizePx ?? 12}px`, fontWeight: group.module.style[device].typography?.comparePrice?.weight ?? 400 }}>{formatMinorMoney(card.original, currencyCode, locale)}</del>}
                </b> : null}
              </div>
            );
          })),
      )}
    </div>
  );
}
