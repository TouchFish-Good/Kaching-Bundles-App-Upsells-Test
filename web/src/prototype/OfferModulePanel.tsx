import { discountSourceId, focusDiscountSource, type DiscountSourceFocus } from './discount-source-navigation';
import type { OfferMoneyConflict, OfferMoneyRuleReference } from '../../../shared/offer-money-conflicts.mjs';
import { MarketMoneyFeedback, getMarketMoneyIssue, marketMoneyRowId, focusMarketMoney, marketMoneyAmountRequired, type MarketMoneyFocus } from './MarketMoneyFeedback';
import { offerMoneyText } from './offer-money-messages';
import { MarketCombinationNotice } from './MarketCombinationNotice';
import { getZeroDiscountBundleMarketRows, type CombinationType } from './combination-policy';
import shared from "../pages/quantity-breaks.module.css";
import { useEffect, useId, useRef, useState } from "react";
import { DndContext, PointerSensor, closestCenter, useSensor } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ReactNode } from "react";
import { ChevronRight, Gift, Package, Trash2, GripVertical } from "lucide-react";
import type {
  OfferModuleConfig,
  OfferModuleKind,
  OfferRule,
} from "../../../shared/offer-core.mjs";
import type { Tier } from "./model";
import { CampaignProductPicker, productPickerLabels, type Product } from "./CampaignProductPicker";
import { TierDeleteDialog } from './TierDeleteDialog';
import { offerRuleText } from './offer-rule-messages';
import { Toggle } from "./ui";
import { OfferVariantPicker } from "./OfferVariantPicker";
import { ProductSoldOutBadge } from "./ProductSoldOutBadge";
import { OfferTriggerEditor } from "./OfferTriggerEditor";
import { OfferStyleEditor } from "./OfferStyleEditor";
import { offerText, unpublishedProductLabel, isUnpublishedProductStatus } from "./offer-messages";
import { offerLockText } from "./offer-lock-messages";
import { offerRefinementText, offerGiftLabelVariables, offerBundleLabelVariables, offerBundleDiscountTypeTitle } from "./offer-ui-copy";
import { formatMoneyInput, parseMoney } from "./money";
import { campaignText } from "./campaign-editor-messages";
import type { MarketsResponse } from "./market-config";
import styles from "./offers.module.css";
import controls from "./offer-module-controls.module.css";
export type OfferMarketDraftTarget = { ruleId: string; marketId: string };
type Props = {
  showCartVariantDetails?: boolean;
  sortControl?: ReactNode;
  moneyConflicts?: OfferMoneyConflict[];
  moneyProductTitles?: Record<string, string>;
  onMoneyProducts?: (products: Product[]) => void;
  onLocateMoneyRule?: (rule: OfferMoneyRuleReference, marketId: string) => void;
  moneyFocus?: MarketMoneyFocus;
  sourceFocus?: DiscountSourceFocus;

  combinationTypes?: CombinationType[];
  device?: "desktop" | "mobile";
  onDeviceChange?: (device: "desktop" | "mobile") => void;
  kind: OfferModuleKind;
  value: OfferModuleConfig;
  onChange: (v: OfferModuleConfig) => void;
  tiers: Tier[];
  locale: string;
  fetcher: typeof fetch;
  currencyCode: string;
  onDraftError: (value: string, target?: OfferMarketDraftTarget) => void;
  markets?: { state: "loading" | "ready" | "error"; data?: MarketsResponse };
  onRetryMarkets?: () => void;
};
function SortableOfferRow({ id, label, children, onMove }: { id: string; label: string; children: ReactNode; onMove: (direction: -1 | 1) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return <div ref={setNodeRef} className={`${shared.offerPanelRow} ${isDragging ? shared.offerPanelDragging : ""}`} style={{ transform: CSS.Transform.toString(transform), transition }}>
    <button type="button" className={shared.tierDragHandle} {...attributes} {...listeners} aria-describedby={undefined} aria-label={label} onKeyDown={event => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      onMove(event.key === "ArrowUp" ? -1 : 1);
    }}><GripVertical size={16} aria-hidden="true" /></button>
    {children}
  </div>;
}
export function OfferModulePanel({
  showCartVariantDetails,
  sortControl,
  device: controlledDevice,
  onDeviceChange,
  kind,
  value,
  onChange,
  tiers,
  locale,
  fetcher,
  currencyCode,
  onDraftError,
  markets,
  onRetryMarkets,
  combinationTypes = [],
  moneyConflicts = [], moneyProductTitles = {}, onMoneyProducts, onLocateMoneyRule, moneyFocus, sourceFocus,
}: Props) {
  const labelInputPrefix = useId();
  const dragSensor = useSensor(PointerSensor, { activationConstraint: { distance: 5 } });
  const [tab, setTab] = useState<"settings" | "style">("settings");
  const [expanded, setExpanded] = useState(false);
  const [localDevice, setLocalDevice] = useState<"desktop" | "mobile">("desktop");
  const device = controlledDevice ?? localDevice;
  const setDevice = onDeviceChange ?? setLocalDevice;
  const [products, setProducts] = useState<Record<string, Product>>({});
  const [removing, setRemoving] = useState<{ruleId: string; title: string; returnFocus: HTMLElement} | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [postApplyFocus, setPostApplyFocus] = useState<{ id: string; marketId: string; field: 'mode' | 'amount' }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pending = useRef(new Set<string>());
  const handledMoneyFocus = useRef<number>();
  const handledSourceFocus = useRef<number>();
  const [pendingSourceId, setPendingSourceId] = useState<string>();
  const latest = useRef(value);
  latest.current = value;
  const text = (key: Parameters<typeof offerText>[1]) => offerText(locale, key);
  const title = text(kind);
  const ct = (key: Parameters<typeof campaignText>[1]) => campaignText(locale, key);
  const ids = [...new Set(value.items.map((r) => r.productId))];
  const marketRows = kind === 'bundles' ? getZeroDiscountBundleMarketRows(value, tiers, products, Object.fromEntries((markets?.data?.markets ?? []).filter(market => market.enabled).map(market => [market.id, market.name])), locale, markets?.state === 'ready' ? markets.data?.markets.filter(market => market.enabled).map(market => market.id) : undefined) : [];
  const loadMoneyNames = kind === 'bundles' && value.enabled && (combinationTypes.length > 0 || moneyConflicts.some(c => c.rules.some(r => r.kind === 'bundle')));
  const showMarketNotice = combinationTypes.length > 0 && marketRows.length > 0;
  useEffect(() => {
    if ((!expanded && !showMarketNotice && !loadMoneyNames) || !ids.length) return;
    const controller = new AbortController();
    setLoadError(false);
    void fetcher(
      `/api/quantity-breaks/products?ids=${encodeURIComponent(ids.join(","))}`,
      { credentials: "same-origin", signal: controller.signal },
    )
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<{ products: Product[] }>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setProducts((current) => ({
          ...current,
          ...Object.fromEntries(data.products.map((p) => [p.id, p])),
        }));
        onMoneyProducts?.(data.products);
        let changed = false;
        const items = latest.current.items.map((rule) => {
          if (!pending.current.has(rule.ruleId)) return rule;
          const product = data.products.find((p) => p.id === rule.productId);
          if (!product?.variants?.length) return rule;
          pending.current.delete(rule.ruleId);
          changed = true;
          return {
            ...rule,
            allowedVariantIds: product.variants.map((v) => v.id),
          };
        });
        if (changed) onChange({ ...latest.current, items });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [JSON.stringify([...ids].sort()), expanded, showMarketNotice, loadMoneyNames, value.enabled, fetcher, retry, onMoneyProducts]);
  useEffect(() => {
    if (!moneyFocus || handledMoneyFocus.current === moneyFocus.revision || moneyFocus.kind !== (kind === 'bundles' ? 'bundle' : 'gift') || !value.items.some(r => r.ruleId === moneyFocus.id)) return;
    setExpanded(true);
    setTab('settings');
    if (expanded && tab === 'settings' && markets?.state === 'ready') {
      handledMoneyFocus.current = moneyFocus.revision;
      window.requestAnimationFrame(() => focusMarketMoney(moneyFocus.kind, moneyFocus.id, moneyFocus.marketId, moneyFocus.field));
    }
  }, [moneyFocus, expanded, tab, markets?.state]);
  const locateBundleSource = (ruleId: string) => {
    if (kind !== 'bundles' || !value.items.some(rule => rule.ruleId === ruleId)) return;
    setExpanded(true);
    setTab('settings');
    setPendingSourceId(ruleId);
  };
  useEffect(() => {
    if (!sourceFocus || handledSourceFocus.current === sourceFocus.revision) return;
    handledSourceFocus.current = sourceFocus.revision;
    locateBundleSource(sourceFocus.ruleId);
  }, [sourceFocus, kind, value.items]);
  useEffect(() => {
    if (!pendingSourceId || !expanded || tab !== 'settings') return;
    const frame = window.requestAnimationFrame(() => {
      focusDiscountSource('bundle', pendingSourceId);
      setPendingSourceId(undefined);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pendingSourceId, expanded, tab]);
  const patch = (id: string, change: Partial<OfferRule>) =>
    onChange({
      ...value,
      items: value.items.map((r) =>
        r.ruleId === id ? { ...r, ...change } : r,
      ),
    });
  const reportDraftErrors = (next: Record<string, string>) => {
    const first = Object.entries(next)[0];
    const rule = first && value.items.find(r => first[0].startsWith(`${r.ruleId}:market:`));
    const target = rule ? { ruleId: rule.ruleId, marketId: first[0].slice(`${rule.ruleId}:market:`.length) } : undefined;
    onDraftError(first?.[1] ?? '', target);
  };
  useEffect(() => {
    if (!postApplyFocus) return;
    focusMarketMoney(kind === 'bundles' ? 'bundle' : 'gift', postApplyFocus.id, postApplyFocus.marketId, postApplyFocus.field);
    setPostApplyFocus(undefined);
  }, [postApplyFocus, value]);
  const replaceItems = (items: OfferRule[]) => {
    const retained = new Set(items.map((rule) => rule.ruleId));
    const retainDrafts = (drafts: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(drafts).filter(([id]) => [...retained].some(ruleId => id === ruleId || id.startsWith(`${ruleId}:market:`))),
      );
    const nextErrors = retainDrafts(errors);
    setErrors(nextErrors);
    setAmounts(retainDrafts);
    for (const id of pending.current) {
      if (!retained.has(id)) pending.current.delete(id);
    }
    reportDraftErrors(nextErrors);
    onChange({ ...value, items: items.map((rule, displayOrder) => ({ ...rule, displayOrder })) });
  };
  const selectProducts = (selected: string[]) => {
    const items = selected.map((id, index) => {
      const old = value.items.find((r) => r.productId === id);
      if (old) return { ...old, displayOrder: index };
      const ruleId = crypto.randomUUID();
      pending.current.add(ruleId);
      return {
        ruleId,
        displayOrder: index,
        productId: id,
        allowedVariantIds: [],
        quantity: 1,
        label: "",
        labelPosition: "corner",
        showImage: true,
        discountType: kind === "gifts" ? "fixed_price" : "percentage",
        discountValue: 0,
        trigger: {
          type: "tiers",
          tierIds: (() => {
            const valid = tiers.filter(tier => !!tier.tierId);
            const matching = valid.filter(tier => tier.quantity >= 2);
            return (matching.length ? matching : valid.slice(0, 1)).map(tier => tier.tierId!);
          })(),
        },
      } as OfferRule;
    });
    replaceItems(items);
  };
  const amount = (rule: OfferRule, input: string) => {
    setAmounts((current) => ({ ...current, [rule.ruleId]: input }));
    const next = { ...errors };
    try {
      const n =
        rule.discountType === "percentage"
          ? parseMoney(input, "USD", "Percentage")
          : parseMoney(input, currencyCode, "Amount");
      if (rule.discountType === "percentage" && n > 10000)
        throw Error(text("invalid"));
      patch(rule.ruleId, { discountValue: n });
      delete next[rule.ruleId];
    } catch {
      next[rule.ruleId] = text("invalid");
    }
    setErrors(next);
    reportDraftErrors(next);
  };
  const clearDraft = (key: string, allMarkets = false) => {
    const keep = ([id]: [string, string]) => id !== key && !(allMarkets && id.startsWith(`${key}:market:`));
    setAmounts(current => Object.fromEntries(Object.entries(current).filter(keep)));
    const next = Object.fromEntries(Object.entries(errors).filter(keep));
    setErrors(next);
    reportDraftErrors(next);
  };
  const marketAmount = (rule: OfferRule, marketId: string, currency: string, input: string) => {
    const key = `${rule.ruleId}:market:${marketId}`;
    setAmounts(current => ({ ...current, [key]: input }));
    const next = { ...errors };
    try {
      const amountMinor = parseMoney(input, currency, ct("marketAmount"));
      patch(rule.ruleId, { marketOverrides: { ...rule.marketOverrides, [marketId]: { mode: "specified_amount", currencyCode: currency, amountMinor } } });
      delete next[key];
    } catch { next[key] = text("invalid"); }
    setErrors(next);
    reportDraftErrors(next);
  };
  const changeRuleMarketMode = (rule: OfferRule, marketId: string, currency: string, mode: 'auto_convert' | 'specified_amount') => {
    const key = `${rule.ruleId}:market:${marketId}`;
    if (mode === 'auto_convert') {
      patch(rule.ruleId, { marketOverrides: { ...rule.marketOverrides, [marketId]: { mode: 'auto_convert' } } });
      clearDraft(key);
    } else {
      patch(rule.ruleId, { marketOverrides: { ...rule.marketOverrides, [marketId]: { mode: 'specified_amount', currencyCode: currency, amountMinor: 0 } } });
      setAmounts(current => ({ ...current, [key]: '' }));
      const next = { ...errors, [key]: marketMoneyAmountRequired(locale) };
      setErrors(next);
      reportDraftErrors(next);
    }
  };
  const tieredGifts = kind === "gifts" && value.style[device].layout.cardLayout === "tiered";
  const labelPositionControl = tieredGifts ? null : (
            <div className={`${shared.styleBadgePosition} ${styles.badgePositions}`} data-offer-label-position><span>{text("labelPosition")}</span><div>
              {(["corner", "below_title"] as const).map(position => <label key={position}><input type="radio" name={`${kind}-badge-position`} checked={(value.display?.labelPosition ?? "corner") === position} onChange={() => onChange({ ...value, display: { showImage: true, ...value.display, labelPosition: position } })} />{offerRefinementText(locale, position === "below_title" ? "belowTitle" : kind === "gifts" ? "giftBorder" : "bundleCorner")}</label>)}
            </div></div>
  );
  const addProductsControl = (
          <CampaignProductPicker
            fetcher={fetcher}
            selectedIds={ids}
            onChange={selectProducts}
            locale={locale}
            mode="dialog" lazy
            showSelectedItems={false}
          />
  );
  const selectionControl = (
    <div className={`${shared.styleBadgePosition} ${styles.badgePositions}`} data-offer-selection-mode>
      <span>{text("selection")}</span>
      <div>{(["single", "multiple"] as const).map(mode => <label key={mode}>
        <input type="radio" name={`${kind}-selection-mode`} checked={value.selectionMode === mode} onChange={() => onChange({ ...value, selectionMode: mode })} />
        {text(mode)}
      </label>)}</div>
    </div>
  );
  const hideLockedControl = (
    <label className={styles.check}><input type="checkbox" data-offer-hide-locked checked={value.display?.hideUntilUnlocked ?? false} onChange={event => onChange({ ...value, display: { showImage: true, labelPosition: "corner", ...value.display, hideUntilUnlocked: event.target.checked } })} />{offerLockText(locale, "hide")}</label>
  );
  return (
    <section className={styles.panel} data-offer-panel={kind} id={`offer-${kind}-panel`} tabIndex={-1} onFocus={event => { if (event.target === event.currentTarget) setExpanded(true); }}>
      <header className={styles.panelHeader}>
        {sortControl}
        <button
          type="button"
          className={styles.expand}
          aria-expanded={expanded}
          aria-controls={`offer-config-${kind}`}
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronRight
            size={16}
            className={expanded ? styles.rotated : ""}
            aria-hidden="true"
          />
          {kind === "gifts" ? (
            <Gift size={16} aria-hidden="true" />
          ) : (
            <Package size={16} aria-hidden="true" />
          )}
          <span>{title}</span>
        </button>
        {expanded && <div className={shared.styleDeviceToggle} role="group" aria-label={`${title} ${ct(tab)}`}>
          <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>PC</button>
          <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>Mobile</button>
        </div>}
        <Toggle
          label={title}
          checked={value.enabled}
          onChange={() => onChange({ ...value, enabled: !value.enabled })}
        />
      </header>
      {showMarketNotice && <div className={styles.panelBody}><MarketCombinationNotice locale={locale} rows={marketRows} types={combinationTypes} bundles onLocateRow={locateBundleSource} /></div>}
      {expanded && (
        <div id={`offer-config-${kind}`} className={styles.panelBody}>
          <div role="tablist" aria-label={title} className={controls.tabs}>
            {(["settings", "style"] as const).map(name => <button key={name} type="button" role="tab" id={`offer-${kind}-${name}-tab`} aria-selected={tab === name} aria-controls={`offer-${kind}-${name}`} tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)} onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "settings" : event.key === "End" ? "style" : name === "settings" ? "style" : "settings";
              setTab(next);
              document.getElementById(`offer-${kind}-${next}-tab`)?.focus();
            }}>{ct(name)}</button>)}
          </div>
          {tab === "settings" && <div role="tabpanel" id={`offer-${kind}-settings`} aria-labelledby={`offer-${kind}-settings-tab`}>

          <div data-offer-module-display={kind} className={styles.moduleSettings}>
            <div className={styles.moduleSettingsRow} data-offer-settings-row="primary">
              <div className={styles.moduleProductPicker} data-offer-settings-control="products">{addProductsControl}</div>
              {kind === "gifts" ? labelPositionControl : selectionControl}
            </div>
            <div className={styles.moduleSettingsRow} data-offer-settings-row="display">
            <label className={styles.check}><input type="checkbox" data-offer-show-image checked={value.display?.showImage ?? true} onChange={event => onChange({ ...value, display: { labelPosition: "corner", ...value.display, showImage: event.target.checked } })} />{text("showImage")}</label>

              {kind === "bundles" ? labelPositionControl : hideLockedControl}
            </div>
            {kind === "bundles" && <div className={styles.moduleSettingsRow} data-offer-settings-row="visibility">
              <label className={styles.check}><input type="checkbox" data-offer-show-savings checked={value.display?.showSavings !== false} onChange={event => onChange({ ...value, display: { showImage: true, labelPosition: "corner", ...value.display, showSavings: event.target.checked } })} />{offerRefinementText(locale, "showSavings")}</label>
              {hideLockedControl}
            </div>}
            <div className={styles.moduleSettingsRow} data-offer-settings-row="locked-info">
              <label className={styles.check}><input type="checkbox" data-offer-show-locked-info checked={value.display?.showLockedProductInfo ?? false} onChange={event => onChange({ ...value, display: { showImage: true, labelPosition: "corner", ...value.display, showLockedProductInfo: event.target.checked } })} />{offerLockText(locale, "showInfo")}</label>
              {!value.display?.showLockedProductInfo && <div data-offer-settings-row="blur">
              <label className={styles.moduleBlur}><span className={styles.moduleBlurHeading}>{offerLockText(locale, "blur")} <output>{value.style[device].lock?.blurPx ?? 5}px</output></span>
                <input data-offer-lock-blur aria-label={offerLockText(locale, "blur")} type="range" min="0" max="20" value={value.style[device].lock?.blurPx ?? 5} onChange={event => onChange({ ...value, style: { ...value.style, [device]: { ...value.style[device], lock: { blurPx: Number(event.target.value) } } } })} />
              </label>
              {/^#[0-9a-f]{6}(ff)?$/i.test(value.style[device].colors?.lockedBackground ?? "#eeeeee80") && <small>{offerLockText(locale, "opaque")}</small>}
              </div>}
            </div>
          </div>
          {loadError && (
            <p role="alert">
              {text("unavailable")}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                {text("retry")}
              </button>
            </p>
          )}
          <DndContext sensors={[dragSensor]} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
            if (!over || active.id === over.id) return;
            const from = value.items.findIndex(rule => rule.ruleId === active.id);
            const to = value.items.findIndex(rule => rule.ruleId === over.id);
            if (from >= 0 && to >= 0) replaceItems(arrayMove(value.items, from, to));
          }}><SortableContext items={value.items.map(rule => rule.ruleId)} strategy={verticalListSortingStrategy}>
          {value.items.map((rule, index) => {
            const product = products[rule.productId];
            return (
              <SortableOfferRow key={rule.ruleId} id={rule.ruleId} label={ct("reorderTier").replace("{tier}", product?.title ?? `${title} ${index + 1}`)} onMove={direction => {
                const to = index + direction;
                if (to >= 0 && to < value.items.length) replaceItems(arrayMove(value.items, index, to));
              }}>
              <fieldset id={discountSourceId(kind === 'bundles' ? 'bundle' : 'gift', rule.ruleId)} tabIndex={-1} className={`${styles.rule} ${shared.discountSourceTarget}`} style={{ minWidth: 0, flex: 1 }}>
                <legend>
                  {kind === "bundles" && <span data-offer-index={index + 1}>#{index + 1} </span>}
                  {product?.title ??
                    text(loadError ? "unavailable" : "loading")}
                  {isUnpublishedProductStatus(product?.status) && <span data-product-unpublished="true" className={styles.soldOutBadge}>{unpublishedProductLabel(locale)}</span>}
                  <ProductSoldOutBadge product={product} />
                <span className={styles.legendAction}>
                  <span data-offer-replace={rule.ruleId}><CampaignProductPicker fetcher={fetcher} selectedIds={[rule.productId]} locale={locale} mode="dialog" lazy inlineTrigger compactTrigger selectionLimit={1} showSelectedItems={false}
                    excludedIds={value.items.filter(item => item.ruleId !== rule.ruleId).map(item => item.productId)}
                    triggerLabel={offerRuleText(locale, "replace")} triggerIcon={<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11.5 4.5 15.5 8.5M4 12l8.8-8.8a1.9 1.9 0 0 1 2.7 0l1.3 1.3a1.9 1.9 0 0 1 0 2.7L8 16l-4.8.8L4 12Z" /><path d="M11 17H17" /></svg>}
                    onChange={selected => {
                      const productId = selected[0];
                      if (!productId || productId === rule.productId || latest.current.items.some(item => item.ruleId !== rule.ruleId && item.productId === productId)) return;
                      if (!latest.current.items.some(item => item.ruleId === rule.ruleId)) return;
                      pending.current.add(rule.ruleId);
                      onChange({...latest.current, items: latest.current.items.map(item => item.ruleId === rule.ruleId ? {...item, productId, allowedVariantIds: []} : item)});
                    }}
                    onPreviewProduct={product => setProducts(current => ({...current, [product.id]: product}))} />
                  </span>
                </span></legend>
                <OfferVariantPicker product={product} selected={rule.allowedVariantIds} onChange={ids => patch(rule.ruleId, {allowedVariantIds: ids})} locale={locale} action={
                  <button type="button" className={styles.remove} data-offer-remove={rule.ruleId}
                    aria-label={`${text("remove")} ${product?.title ?? ""}`}
                    onClick={event => setRemoving({ruleId: rule.ruleId, title: product?.title ?? rule.productId, returnFocus: event.currentTarget})}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                } />
                <div className={styles.fields} data-offer-rule-fields={kind}>
                  {kind === "gifts" && (
                  <label>
                    {text("quantity")}
                    <input
                      type="number"
                      min="1"
                      value={rule.quantity}
                      onChange={(e) =>
                        patch(rule.ruleId, { quantity: Number(e.target.value) })
                      }
                    />
                  </label>
                  )}
                  {kind === "bundles" && (
                    <>
                      <label>
                        {offerBundleDiscountTypeTitle(locale)}
                        <select
                          value={rule.discountType}
                          onChange={(e) => {
                            patch(rule.ruleId, {
                              discountType: e.target
                                .value as OfferRule["discountType"],
                              discountValue: 0,
                              marketOverrides: undefined,
                            });
                            clearDraft(rule.ruleId, true);
                          }}
                        >
                          {(
                            [
                              "fixed_amount",
                              "fixed_price",
                              "percentage",
                            ] as const
                          ).map((v) => (
                            <option key={v} value={v}>
                              {text(v)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {text(rule.discountType)}
                        {rule.discountType === "percentage"
                          ? " (%)"
                          : ` (${currencyCode})`}
                        <input
                          type="text"
                          inputMode="decimal"
                          value={
                            amounts[rule.ruleId] ??
                            formatMoneyInput(
                              rule.discountValue,
                              rule.discountType === "percentage"
                                ? "USD"
                                : currencyCode,
                            )
                          }
                          aria-invalid={!!errors[rule.ruleId]}
                          onChange={(e) => amount(rule, e.target.value)}
                        />
                        {errors[rule.ruleId] && (
                          <span role="alert">{errors[rule.ruleId]}</span>
                        )}
                      </label>
                    </>
                  )}
                  <div className={styles.labelEditor}>
                    <div className={styles.labelHeading}>
                      <label htmlFor={`${labelInputPrefix}-${rule.ruleId}`}>{text("label")}</label>
                      <div className={styles.labelVariables}>
                        {(kind === "gifts" ? offerGiftLabelVariables(locale) : offerBundleLabelVariables(locale)).map(({token, title}) => <button type="button" key={token} data-gift-label-token={kind === "gifts" ? token : undefined} data-bundle-label-token={kind === "bundles" ? token : undefined} title={token}
                          onClick={() => patch(rule.ruleId, {label: `${rule.label}${rule.label && !/\s$/.test(rule.label) ? " " : ""}${token}`})}>{title}</button>)}
                      </div>
                    </div>
                    <input
                      id={`${labelInputPrefix}-${rule.ruleId}`}
                      value={rule.label}
                      onChange={(e) => patch(rule.ruleId, { label: e.target.value })}
                    />
                  </div>
                  <OfferTriggerEditor fullWidthTiers={kind === 'bundles'} value={rule.trigger} onChange={trigger => patch(rule.ruleId, {trigger})} tiers={tiers} locale={locale} />
                  {kind === "bundles" && rule.discountType !== "percentage" && <div className={shared.tierMarkets}>
                    <div className={shared.tierMarketsHeading}><b>{ct("marketAmounts")}</b><span>{offerMoneyText(locale, "conversion", "", rule.discountType)}</span></div>
                    {(!markets || markets.state === "loading") && <p role="status">{ct("loadingMarkets")}</p>}
                    {markets?.state === "error" && <p role="alert">{ct("marketUnavailable")} <button type="button" onClick={onRetryMarkets}>{text("retry")}</button></p>}
                    {markets?.state === "ready" && !markets.data?.markets.length && <p>{ct("noMarkets")}</p>}
                    {markets?.state === "ready" && markets.data?.markets.map(market => {
                      const override = rule.marketOverrides?.[market.id] ?? { mode: "auto_convert" as const };
                      const key = `${rule.ruleId}:market:${market.id}`;
                      const supported = market.enabled && market.specifiedAmountSupported && !!market.currencyCode;
                      const issue = getMarketMoneyIssue(moneyConflicts, 'bundle', rule.ruleId, market.id);
                      const rowId = marketMoneyRowId('bundle', rule.ruleId, market.id);
                      return <div key={market.id} id={rowId} tabIndex={-1} data-offer-market={market.id} className={`${shared.tierMarketRow} ${override.mode === "specified_amount" && market.currencyCode ? shared.tierMarketRowWithAmount : shared.tierMarketRowWithoutAmount}`}>
                        <div><strong>{market.name}</strong><span>{market.currencyCode ?? (market.regionCurrencyCodes.join(" / ") || ct("currencyUnavailable"))}{market.enabled ? "" : ` · ${ct("disabled")}`}</span></div>
                        <div><label>{ct("amountMode")}<select value={override.mode} disabled={!supported} aria-invalid={!!issue} aria-describedby={issue ? `${rowId}-hint` : undefined} onChange={event => changeRuleMarketMode(rule, market.id, market.currencyCode!, event.target.value as 'auto_convert' | 'specified_amount')}><option value="auto_convert">{ct("autoConvert")}</option><option value="specified_amount">{ct("specifyAmount")}</option></select></label>
                          <MarketMoneyFeedback id={`${rowId}-hint`} issue={issue} locale={locale} productTitles={{ ...moneyProductTitles, ...Object.fromEntries(Object.values(products).map(p => [p.id, p.title])) }} canApply={market.enabled && (issue?.source.mode === 'auto_convert' || supported && issue?.source.currencyCode === market.currencyCode)} onApply={() => { if (issue) { setPostApplyFocus({ id: rule.ruleId, marketId: market.id, field: issue.source.mode === 'specified_amount' ? 'amount' : 'mode' }); changeRuleMarketMode(rule, market.id, market.currencyCode!, issue.source.mode); } }} onLocate={() => { if (issue) onLocateMoneyRule?.(issue.source, market.id); }} />
                        </div>
                        {override.mode === "specified_amount" && market.currencyCode && <label>{ct("marketAmount")} ({market.currencyCode})<input type="text" inputMode="decimal" disabled={!supported} value={amounts[key] ?? (override.amountMinor === undefined ? "" : formatMoneyInput(override.amountMinor, market.currencyCode))} aria-invalid={!!errors[key]} onChange={event => marketAmount(rule, market.id, market.currencyCode!, event.target.value)} />{errors[key] && <span role="alert">{errors[key]}</span>}</label>}
                        {!market.specifiedAmountSupported && <small>{ct("specifiedUnavailable")}</small>}
                      </div>;
                    })}
                  </div>}
                </div>
              </fieldset>
              </SortableOfferRow>
            );
          })}
          </SortableContext></DndContext>
          </div>}
          {tab === "style" && <div role="tabpanel" id={`offer-${kind}-style`} aria-labelledby={`offer-${kind}-style-tab`}>
            <OfferStyleEditor
              showCartVariantDetails={showCartVariantDetails}
              kind={kind}
              locale={locale}
              value={value.style[device]}
              showImage={value.display?.showImage !== false}
              showSavings={value.display?.showSavings !== false}
              onChange={(s) =>
                onChange({ ...value, style: { ...value.style, [device]: s }, ...(kind === "gifts" && s.layout.cardLayout === "tiered" ? { display: { showImage: true, ...value.display, labelPosition: "below_title" } } : {}) })
              }
            />
          </div>}
        </div>
      )}
      {removing && <TierDeleteDialog title={`${text("remove")} ${title}`} body={offerRuleText(locale, kind === "gifts" ? "removeGift" : "removeBundle", removing.title)} cancelLabel={productPickerLabels(locale).cancel} confirmLabel={offerRuleText(locale, "confirm")} onCancel={() => setRemoving(null)} onConfirm={() => { replaceItems(latest.current.items.filter(rule => rule.ruleId !== removing.ruleId)); setRemoving(null); }} returnFocus={removing.returnFocus} />}

    </section>
  );
}
