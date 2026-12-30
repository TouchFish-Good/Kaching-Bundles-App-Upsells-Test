import { getAppBridgeContext } from './embedded-context';
import { advanceSchedule, nextBoundary, scheduleAt } from './schedule-boundary';
import { discountSourceId, focusDiscountSource, type DiscountSourceFocus } from './discount-source-navigation';
import type { CombinationSource } from './combination-policy';
import { OfferModuleSorter } from './OfferModuleSorter';
import { collectionPages } from './collection-pages';
import { editorScope, scopeLabels, scopeOptions, selectedScope } from './product-scope';
import { collectionScopeText, type CampaignSaveContext } from './collection-scope-feedback';
import { findOfferMoneyConflicts, type OfferMoneyRuleReference } from '../../../shared/offer-money-conflicts.mjs';
import { MarketMoneyFeedback, getMarketMoneyIssue, marketMoneyRowId, focusMarketMoney, marketMoneySaveMessage, marketMoneyAmountRequired, type MarketMoneyFocus } from './MarketMoneyFeedback';
import { MarketCombinationNotice } from './MarketCombinationNotice';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SaveBar } from "@shoplineos/app-bridge";
import { Check, ChevronDown, ChevronRight, Copy, GripVertical, Tag, Settings2, Paintbrush, Trash2, Clock3, Sparkles } from "lucide-react";
import { DndContext, PointerSensor, closestCenter, useSensor, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { defaultTiers } from "./data";
import type { Campaign, MarketOverride, Tier } from "./model";
import { StorefrontWidget, tierDescription, type WidgetPreviewConfig } from "./StorefrontWidget";
import { CampaignStyleEditor } from './CampaignStyleEditor';
import { isHexColor } from './color-picker';
import { defaultCampaignWidgetConfig, normalizeCampaignWidgetConfig, type CampaignWidgetStyleConfig } from './widget-config';
import { campaignText, type CampaignEditorMessageKey } from './campaign-editor-messages';
import { browserStorage } from './browser-storage';
import { recoveryCopy, editorButtons } from './recovery-copy';
import { campaignRecovery, editorSnapshot as snapshotOf } from './campaign-recovery';
import { editorActionFor, editorActionMessage, type EditorAction } from './editor-status';
import { workspaceText } from './admin-workspace-messages';
import { Button, StatusPill, Toggle } from "./ui";
import { findCollectionPriorityNotices, type CollectionPriorityNotice, type PrototypeScope } from "./coverage";
import { checkCampaignCoverage, type CampaignCoverage, type CampaignCoverageCandidate } from "./campaign-api";
import { createCoverageCheckCache, coverageContextKey, coverageRequestKey, type CoverageCheckSnapshot } from './coverage-check-cache';
import { validateTierPricing } from "./tier-pricing";
import { formatMoneyInput, parseMoney } from "./money";
import { setMarketOverrideMode, validateMarketOverrides, type MarketsResponse } from "./market-config";
import { reorderFromDragEnd } from "./tier-order";
import { copyTierAfter, removeTierById, reconcileOfferTierPresets } from './tier-actions';
import { offerValidationMessage } from './offer-validation-messages';
import { TierDeleteDialog } from './TierDeleteDialog';
import { CampaignProductPicker, productPickerLabels, type Product } from './CampaignProductPicker';
import { CampaignCollectionPicker } from './CampaignCollectionPicker';
import { SelectionDialog } from './SelectionDialog';
import { formatCampaignDateTime } from './campaign-adapter';
import { toDateTimeInput, fromDateTimeInput, scheduleTimeZone, minimumEndInput, withSeconds, validScheduleRange } from "./campaign-datetime";
import { DateTimeInput } from './DateTimeInput';
import { getEnabledCombinationTypes, getSpecifiedMarketCombinationRows } from './combination-policy';
import { readTranslations } from './translations-api';
import type { StorefrontTranslations } from './storefront-copy';
import { normalizeStorefrontLocale } from './storefront-locales';
import { createPreviewPriceClient } from './preview-price-client';
import { useCampaignPreviewProduct } from './campaign-preview-product';
import { previewCurrency, previewExchangeRate, selectPreviewMarket } from './market-preview';
import { useAppBridge } from '../hooks/useAppBridge';
import { BridgeConfirmation } from './BridgeConfirmation';
import { openEditorExitConfirmation } from './admin-feedback';
import { editorSaveBarText } from './editor-save-bar-messages';
import styles from "../pages/quantity-breaks.module.css";
import { defaultOfferModule, validateOfferModule } from '../../../shared/offer-core.mjs';
import { OfferModulePanel, type OfferMarketDraftTarget } from './OfferModulePanel';
import { OfferTriggerEditor } from './OfferTriggerEditor';
import { OfferColorPicker } from './OfferColorPicker';
import { useOfferModulePreview } from './offer-preview-client';
import { offerBundleLabelVariables } from './offer-ui-copy';
import offerStyles from './offers.module.css';
import engagementControls from './offer-module-controls.module.css';
import { defaultCountdownConfig, defaultScratchCardConfig, normalizeCountdownConfig, normalizeScratchCardConfig, validateCountdownConfig } from './engagement-config';

type Props = {
  hasPlatformDiscount?: boolean;
  fetcher: typeof fetch;
  previewSessionKey?: string;
  backGuard?: React.MutableRefObject<(() => boolean) | null>;
  shopTimeZone?: string;
  campaign: Campaign | null;
  campaigns: Campaign[];
  onCancel: () => void;
  onSave: (campaign: Campaign, intent: 'draft' | 'publish' | 'update', context?: CampaignSaveContext) => Promise<void>;
  notify: (message: string, tone?: "success" | "error" | "notice") => void;
  languageControl?: React.ReactNode;
};
type EditorTier = Tier & { tierId: string };
type CollectionProduct = { id: string; title: string };
type PreviewPricingState = { contextKey?: string; state: 'loading' | 'ready' | 'unavailable'; amountsByVariant?: Record<string, number>; unavailableVariantIds?: string[]; currencyCode?: string; isPrimaryMarket?: boolean; shopCurrencyCode?: string; autoExchangeRate?: boolean; exchangeRate?: number | null };

async function loadSelectedCollectionProducts(readPage: ReturnType<typeof collectionPages>, collectionIds: string[], signal: AbortSignal): Promise<CollectionProduct[]> {
  const products = new Map<string, CollectionProduct>();
  for (const collectionId of collectionIds) {
    const seenCursors = new Set<string>();
    let pageInfo: string | null = null;
    do {
      const query = pageInfo ? `?page_info=${encodeURIComponent(pageInfo)}` : '';
      signal?.throwIfAborted();
      const page = await readPage(`/api/quantity-breaks/collections/${encodeURIComponent(collectionId)}/products${query}`, signal);
      for (const product of page.products) if (typeof product.id === 'string' && typeof product.title === 'string') products.set(product.id, product);
      pageInfo = typeof page.nextPageInfo === 'string' ? page.nextPageInfo : null;
      if (pageInfo && (seenCursors.has(pageInfo) || pageInfo.length > 2048)) throw new Error('Collection pagination is invalid.');
      if (pageInfo) seenCursors.add(pageInfo);
    } while (pageInfo);
  }
  return [...products.values()];
}

function EditorPanel({ title, icon: Icon, children, initiallyOpen = false, panelRef, headerAction }: {
  title: string;
  icon?: typeof Tag;
  children: React.ReactNode;
  initiallyOpen?: boolean;
  panelRef?: React.Ref<HTMLDetailsElement>;
  headerAction?: React.ReactNode;
}) {
  const panel = <details className={styles.editorPanel} open={initiallyOpen} ref={panelRef}>
    <summary><ChevronDown size={16} aria-hidden="true" />{Icon && <Icon size={16} aria-hidden="true" />}<span>{title}</span>{headerAction && <div className={styles.editorPanelHeaderAction}>{headerAction}</div>}</summary>
    <div className={styles.editorPanelBody}>{children}</div>
  </details>;
  return headerAction ? <div className={styles.editorPanelWithAction}>{panel}</div> : panel;
}

function SortableTierRow({ tier, children, onKeyboardMove, label, hint }: { tier: EditorTier; children: React.ReactNode; onKeyboardMove: (direction: -1 | 1) => void; label: string; hint: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tier.tierId });
  return <div
    ref={setNodeRef}
    className={`${styles.offerPanelRow} ${isDragging ? styles.offerPanelDragging : ""}`}
    style={{ transform: CSS.Transform.toString(transform), transition }}
  >
    <button type="button" className={styles.tierDragHandle} {...attributes} {...listeners} aria-describedby={undefined} aria-roledescription="reorder handle" aria-label={label} title={hint} onKeyDown={(event) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      onKeyboardMove(event.key === "ArrowUp" ? -1 : 1);
    }}><GripVertical size={16} aria-hidden="true" /></button>
    {children}
  </div>;
}

function editorFields({ campaign, shopTimeZone }: Props): import('./campaign-recovery').Fields {
  const timeZone = (scheduleTimeZone(campaign ? campaign.timeZone : shopTimeZone));
  return {
    name: campaign?.name ?? "",
    discountName: campaign?.discountName ?? campaign?.name ?? "",
    scope: editorScope(campaign?.scope),
    selectedProductIds: campaign?.scope?.productIds ?? [],
    selectedCollectionIds: campaign?.scope?.collectionIds ?? [],
    excludedProductIds: campaign?.scope?.kind === 'all' ? campaign.scope.excludedProductIds ?? [] : [],
    tiers: (campaign?.tiers ?? defaultTiers).map((tier) => ({ ...tier, tierId: tier.tierId ?? crypto.randomUUID() })),
    startsAt: toDateTimeInput(campaign?.startsAt, timeZone),
    endsAt: toDateTimeInput(campaign?.endsAt, timeZone),
    neverExpires: campaign?.neverExpires ?? !campaign?.endsAt,
    timeZone,
    combineOrder: campaign?.combineOrder ?? false,
    combineProduct: campaign?.combineProduct ?? false,
    combineShipping: campaign?.combineShipping ?? false,
    widget: (campaign?.widget ? normalizeCampaignWidgetConfig(campaign.widget) : defaultCampaignWidgetConfig()),
    gifts: campaign?.gifts ?? defaultOfferModule('gifts'),
    bundles: campaign?.bundles ?? defaultOfferModule('bundles'),
    amountDrafts: {},
    amountErrors: {},
    marketAmountDrafts: {},
    marketAmountErrors: {},
  };
}

export function CampaignEditor(props: Props) {
  const { i18n } = useTranslation();
  const recovery = campaignRecovery(browserStorage('sessionStorage'), props.previewSessionKey, props.campaign?.id, props.campaign?.revision);
  const [conflict, setConflict] = useState(() => recovery.conflict());
  if (!conflict) return <EditorForm {...props} />;
  const [message, latest, restore] = recoveryCopy(i18n.language);
  return <section className={styles.errorSummary} role="alert">
    <p>{message}</p>
    <div className={styles.headerButtons}>
      <Button type="button" variant="secondary" onClick={() => { recovery.clear(); setConflict(undefined); }}>{latest}</Button>
      <Button type="button" onClick={() => {
        // Only an explicit choice may rebase local fields onto the detail read.
        recovery.write(conflict.values, snapshotOf({ ...editorFields(props), giftDraftError: '', bundleDraftError: '' }));
        setConflict(undefined);
      }}>{restore}</Button>
    </div>
  </section>;
}

function EditorForm(props: Props) {
  const { campaign, campaigns, onCancel: leave, onSave, notify, fetcher, languageControl, previewSessionKey, shopTimeZone, backGuard } = props;
  const { t, i18n } = useTranslation();
  const app = useAppBridge();
  const ct = (key: CampaignEditorMessageKey, params: Record<string, string | number> = {}) => campaignText(i18n.language ?? 'en', key, params);
  const saveBarCopy = editorSaveBarText(i18n.language);
  const saveBarFinishText = campaign ? saveBarCopy.save : saveBarCopy.create;
  const productCopy = productPickerLabels(i18n.language ?? 'en');
  const tierDragText = (key: 'reorderTier' | 'reorderTierHint' | 'tierMoved', tier: EditorTier, position?: number) => ct(key).replace('{tier}', tier.label || `${ct('quantity')} ${tier.quantity}`).replace('{position}', String(position ?? ''));
  const recovery = useMemo(() => campaignRecovery(browserStorage('sessionStorage'), previewSessionKey, campaign?.id, campaign?.revision),
    [previewSessionKey, campaign?.id, campaign?.revision]);
  const [snapshot] = useState(() => recovery.read());
  const [initial] = useState(() => snapshot?.values ?? editorFields(props));
  const onCancel = useCallback(() => { recovery.clear(); leave(); }, [recovery, leave]);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  const scopeRef = useRef<HTMLDetailsElement>(null);
  const newCampaignId = useRef(campaign?.id ?? snapshot?.creationId ?? `local-${crypto.randomUUID()}`);
  const styleRef = useRef<HTMLDetailsElement>(null);
  const tierPanelRefs = useRef<(HTMLDetailsElement | null)[]>([]);
  const [moneyFocus, setMoneyFocus] = useState<MarketMoneyFocus>();
  const moneyFocusRevision = useRef(0);
  const [sourceFocus, setSourceFocus] = useState<DiscountSourceFocus>();
  const sourceFocusRevision = useRef(0);
  const [moneyProductTitles, setMoneyProductTitles] = useState<Record<string, string>>({});
  const onMoneyProducts = useCallback((products: Product[]) => {
    setMoneyProductTitles(current => products.some(p => current[p.id] !== p.title) ? { ...current, ...Object.fromEntries(products.map(p => [p.id, p.title])) } : current);
  }, []);
  const [name, setName] = useState(initial.name);
  const [discountName, setDiscountName] = useState(initial.discountName);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [confirmAction, setConfirmAction] = useState<EditorAction>();
  const [pendingAction, setPendingAction] = useState<EditorAction>();
  const [scheduleNow, setScheduleNow] = useState(Date.now);
  const persisted = campaign && advanceSchedule(campaign, scheduleNow);
  const action = editorActionFor(persisted);
  useEffect(() => {
    if (!campaign) return;
    return scheduleAt(nextBoundary(campaign, scheduleNow), () => {
      setConfirmAction(undefined);
      setScheduleNow(Date.now());
    });
  }, [campaign, scheduleNow]);
  const actionLabel = workspaceText(i18n.language, action === 'disable' ? 'pause' : 'enable');
  const actionTitle = actionLabel + ' · ' + (name.trim() || campaign?.name || '');
  const [scope, setScope] = useState<PrototypeScope>(initial.scope);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(initial.selectedProductIds);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>(initial.selectedCollectionIds);
  const [excludedProductIds, setExcludedProductIds] = useState<string[]>(initial.excludedProductIds ?? []);
  const scopeCopy = scopeLabels(i18n.language ?? 'en');
  const excluding = scope === 'Exclude specific products';
  const readCollection = useMemo(() => collectionPages(fetcher), [fetcher, previewSessionKey]);
  const currentScope = useMemo(() => {
    const selected = selectedScope(scope, selectedProductIds, selectedCollectionIds, excludedProductIds);
    // A name-only edit must not expand an older rule with generated exclusions.
    if (selected.kind !== 'all' && selected.kind === campaign?.scope?.kind && campaign.scope.excludedProductIds?.length) {
      return { ...selected, excludedProductIds: campaign.scope.excludedProductIds };
    }
    return selected;
  }, [scope, selectedProductIds, selectedCollectionIds, excludedProductIds, campaign?.scope]);
  const { key: previewScopeKey, product: previewProduct, products: previewProducts, chooseProduct: setPreviewProduct, state: previewProductState, emptyReason: previewEmptyReason, retry: retryPreviewProduct } = useCampaignPreviewProduct({ fetcher, scope, productIds: selectedProductIds, collectionIds: selectedCollectionIds, excludedProductIds: currentScope.excludedProductIds, readCollection });
  const [tiers, setTiers] = useState<EditorTier[]>(() => initial.tiers);
  const initialCountdown = useMemo(() => normalizeCountdownConfig(initial.tiers.find((tier) => tier.countdown)?.countdown), [initial.tiers]);
  const initialScratchTierIds = useMemo(() => initial.tiers.filter((tier) => tier.scratchCard?.enabled).map((tier) => tier.tierId), [initial.tiers]);
  const initialScratch = useMemo(() => normalizeScratchCardConfig(initial.tiers.find((tier) => tier.scratchCard)?.scratchCard), [initial.tiers]);
  const [countdown, setCountdown] = useState(initialCountdown);
  const [scratchCard, setScratchCard] = useState(initialScratch);
  const [scratchTierIds, setScratchTierIds] = useState<string[]>(initialScratchTierIds);
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>(initial.amountDrafts);
  const [amountErrors, setAmountErrors] = useState<Record<string, string>>(initial.amountErrors);
  const [marketAmountDrafts, setMarketAmountDrafts] = useState<Record<string, string>>(initial.marketAmountDrafts);
  const [marketAmountErrors, setMarketAmountErrors] = useState<Record<string, string>>(initial.marketAmountErrors);
  const [markets, setMarkets] = useState<{ state: "loading" | "ready" | "error"; data?: MarketsResponse; error?: string }>({ state: "loading" });
  const [marketRefresh, setMarketRefresh] = useState(0);
  const shopCurrencyCode = markets.data?.shopCurrencyCode ?? "";
  const [combineOrder, setCombineOrder] = useState(initial.combineOrder);
  const [combineProduct, setCombineProduct] = useState(initial.combineProduct);
  const [combineShipping, setCombineShipping] = useState(initial.combineShipping);
  const [checkState, setCheckState] = useState<"idle" | "checking" | "clear" | "conflict" | "unverified" | "empty">("idle");
  const [coverageConflicts, setCoverageConflicts] = useState<CampaignCoverage['conflicts']>([]);
  const [priorityNotices, setPriorityNotices] = useState<CollectionPriorityNotice[]>([]);
  const [coverageDetails, setCoverageDetails] = useState<'priority' | null>(null);
  const coverageController = useRef<AbortController | null>(null);
  const [coverageSelectionRevision, setCoverageSelectionRevision] = useState(0);
  const [coverageCache] = useState(() => createCoverageCheckCache(() => Date.now()));
  useEffect(() => () => coverageController.current?.abort(), []);
  const resetCoverage = () => {
    coverageController.current?.abort();
    coverageController.current = null;
    setCoverageDetails(null);
    setCheckState('idle');
    setCoverageConflicts([]);
    setPriorityNotices([]);
  };
  const [scheduleTouched, setScheduleTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Pin the zone once editing begins. A late shop lookup must not reinterpret typed values.
  const [timeZone] = useState(() => initial.timeZone);
  const [startsAt, setStartsAt] = useState(() => initial.startsAt);
  const [endsAt, setEndsAt] = useState(() => initial.endsAt);
  const [neverExpires, setNeverExpires] = useState(initial.neverExpires);
  const [gifts, setGifts] = useState(() => initial.gifts);
  const [bundles, setBundles] = useState(() => initial.bundles);
  const previousOfferTiers = useRef<Tier[]>(tiers);
  useEffect(() => {
    const previous = previousOfferTiers.current;
    previousOfferTiers.current = tiers;
    setGifts(current => reconcileOfferTierPresets(current, previous, tiers));
    setBundles(current => reconcileOfferTierPresets(current, previous, tiers));
  }, [tiers]);
  const [giftDraftError, setGiftDraftError] = useState('');
  const [bundleDraftError, setBundleDraftError] = useState('');
  const [giftMarketErrorTarget, setGiftMarketErrorTarget] = useState<OfferMarketDraftTarget>();
  const [bundleMarketErrorTarget, setBundleMarketErrorTarget] = useState<OfferMarketDraftTarget>();
  const onGiftDraftError = useCallback((message: string, target?: OfferMarketDraftTarget) => { setGiftDraftError(message); setGiftMarketErrorTarget(target); }, []);
  const onBundleDraftError = useCallback((message: string, target?: OfferMarketDraftTarget) => { setBundleDraftError(message); setBundleMarketErrorTarget(target); }, []);
  const [postApplyTierFocus, setPostApplyTierFocus] = useState<{ id: string; marketId: string; field: 'mode' | 'amount' }>();
  useEffect(() => {
    if (!postApplyTierFocus) return;
    focusMarketMoney('tier', postApplyTierFocus.id, postApplyTierFocus.marketId, postApplyTierFocus.field);
    setPostApplyTierFocus(undefined);
  }, [postApplyTierFocus, tiers]);
  const [widget, setWidget] = useState(() => initial.widget);
  const [activeStyleDevice, setActiveStyleDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [engagementDevice, setEngagementDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [engagementOpenColor, setEngagementOpenColor] = useState<string | null>(null);
  const [engagementExpanded, setEngagementExpanded] = useState<{ countdown: boolean; scratchCard: boolean }>({ countdown: false, scratchCard: false });
  const [engagementTab, setEngagementTab] = useState<{ countdown: 'settings' | 'style'; scratchCard: 'settings' | 'style' }>({ countdown: 'settings', scratchCard: 'settings' });
  const [previewMarketId, setPreviewMarketId] = useState('');
  const [previewCountryChoice, setPreviewCountryChoice] = useState<{ marketId: string; code: string }>();
  const [priceDemand, setPriceDemand] = useState<{ productId: string; ids: string[] }>({ productId: '', ids: [] });
  const priceClient = useMemo(() => createPreviewPriceClient(fetcher), [fetcher, previewSessionKey]);
  const onPreviewPriceDemand = useCallback((productId: string, ids: string[]) => {
    setPriceDemand(current => current.productId === productId && current.ids.join(',') === ids.join(',') ? current : { productId, ids });
  }, []);
  const [previewPriceRefresh, setPreviewPriceRefresh] = useState(0);
  const refreshExpiredPrices = useRef<() => void>();
  const onOfferExpiry = useCallback(() => refreshExpiredPrices.current?.(), []);
  const [mainPricing, setPreviewPricing] = useState<PreviewPricingState>({ state: 'loading' });
  const [previewTranslations, setPreviewTranslations] = useState<StorefrontTranslations>({});
  const [orderAnnouncement, setOrderAnnouncement] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [exitConfirmationOpen, setExitConfirmationOpen] = useState(false);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);
  const dragSensor = useSensor(PointerSensor, { activationConstraint: { distance: 5 } });
  const initialSnapshotRef = useRef<string | null>(snapshot?.initial ?? null);
  const saveBarRef = useRef<ReturnType<typeof SaveBar.create> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setMarkets({ state: "loading" });
    fetcher("/api/quantity-breaks/markets", { signal: controller.signal, credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 401 ? "Connect a SHOPLINE store to load markets." : `Markets could not be loaded (${response.status}).`);
        return response.json() as Promise<MarketsResponse>;
      })
      .then((data) => {
        if (!Array.isArray(data.markets) || !data.shopCurrencyCode) throw new Error("Market data is incomplete.");
        setMarkets({ state: "ready", data });
        setPreviewMarketId((current) => data.markets.some((market) => market.id === current) ? current : (selectPreviewMarket(data.markets)?.id ?? ''));
      })
      .catch((error) => { if (error.name !== "AbortError") setMarkets({ state: "error", error: error.message }); });
    return () => controller.abort();
  }, [marketRefresh, fetcher]);

  const previewMarket = markets.data?.markets.find((market) => market.id === previewMarketId);
  const previewCountry = previewCountryChoice?.marketId === previewMarketId && previewMarket?.regionCodes.includes(previewCountryChoice.code) ? previewCountryChoice.code : previewMarket?.regionCodes[0] ?? '';
  const requestedLocale = previewMarket?.defaultLocale ?? '';
  const previewCopyLocale = normalizeStorefrontLocale(requestedLocale) ??
    (/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){1,3}$/i.test(requestedLocale) ? requestedLocale : 'en');
  const previewLocale = normalizeStorefrontLocale(previewCopyLocale) ??
    normalizeStorefrontLocale(previewCopyLocale.split('-')[0]) ?? 'en';
  const offerCurrencyCode = previewCurrency(previewMarket, previewCountry, shopCurrencyCode);
  const contextKey = JSON.stringify([previewSessionKey, previewProduct?.id, previewMarketId, previewCountry, offerCurrencyCode]);
  const primaryPricing = previewMarket?.primary === true && offerCurrencyCode === shopCurrencyCode;
  const offerPreviewContext = { onOfferExpiry, primary: primaryPricing, sessionKey: previewSessionKey, marketId: previewMarketId,
    currencyCode: offerCurrencyCode, countryCode: previewCountry, locale: previewLocale };
  const previewPricing: PreviewPricingState = {
    ...(mainPricing.contextKey === contextKey ? mainPricing : { state: 'loading' as const }),
    isPrimaryMarket: primaryPricing, shopCurrencyCode,
    autoExchangeRate: previewMarket?.autoExchangeRate, exchangeRate: previewExchangeRate(previewMarket, offerCurrencyCode),
  };
  const giftPreview = useOfferModulePreview("gifts", markets.state === "loading" ? undefined : gifts, offerPreviewContext, fetcher);
  const bundlePreview = useOfferModulePreview("bundles", markets.state === "loading" ? undefined : bundles, offerPreviewContext, fetcher);
  const pendingPreview = { state: 'loading' as const, products: [] };
  const offerPreview = markets.state === 'loading'
    ? { gifts: pendingPreview, bundles: pendingPreview }
    : { gifts: giftPreview, bundles: bundlePreview };
  const moneyConflicts = useMemo(() => gifts.enabled || bundles.enabled ? findOfferMoneyConflicts({ tiers, gifts, bundles, scope: currentScope }) : [], [tiers, gifts, bundles, currentScope]);
  const knownMoneyProducts = { ...Object.fromEntries([...giftPreview.products, ...bundlePreview.products].map(p => [p.id, p.title])), ...moneyProductTitles };
  const locateMoneyRule = (rule: Pick<OfferMoneyRuleReference, 'kind' | 'id'>, marketId: string, field: 'mode' | 'amount' = 'mode') => {
    if (rule.kind === 'tier') {
      const index = tiers.findIndex(tier => tier.tierId === rule.id);
      if (index < 0) return;
      tierPanelRefs.current[index]?.setAttribute('open', '');
      window.requestAnimationFrame(() => focusMarketMoney('tier', rule.id, marketId, field));
    } else {
      setMoneyFocus({ kind: rule.kind, id: rule.id, marketId, field, revision: ++moneyFocusRevision.current });
    }
  };
  const locateCombinationSource = (source: CombinationSource, tierId: string) => {
    if (source.kind === 'tier') {
      const index = tiers.findIndex(tier => tier.tierId === tierId);
      if (index < 0) return;
      tierPanelRefs.current[index]?.setAttribute('open', '');
      window.requestAnimationFrame(() => focusDiscountSource('tier', tierId));
    } else {
      setSourceFocus({ ruleId: source.ruleId, revision: ++sourceFocusRevision.current });
    }
  };
  const rawOfferValidation = giftDraftError || bundleDraftError || [...validateOfferModule(gifts, 'gifts', tiers), ...validateOfferModule(bundles, 'bundles', tiers)][0] || '';
  const offerValidation = offerValidationMessage(rawOfferValidation, i18n.language ?? 'en');
  const invalidOfferKind = giftDraftError ? 'gifts' : bundleDraftError ? 'bundles' : /^(?:Unknown )?gifts(?=[. ]|$)/.test(rawOfferValidation) ? 'gifts' : 'bundles';

  useEffect(() => {
    if (!previewMarket) return;
    let active = true;
    setPreviewTranslations({});
    readTranslations(previewCopyLocale, fetcher, true)
      .then((translations) => { if (active) setPreviewTranslations(translations); })
      .catch(() => { if (active) setPreviewTranslations({}); });
    return () => { active = false; };
  }, [previewCopyLocale, previewMarket, fetcher]);

  useEffect(() => {
    const controller = new AbortController();
    const variantIds = priceDemand.productId === previewProduct?.id ? priceDemand.ids : [];
    if (!variantIds.length || !previewMarket || !previewCountry) {
      setPreviewPricing({ contextKey, state: 'unavailable' });
      return () => controller.abort();
    }
    const amountsByVariant: Record<string, number> = {};
    const unavailableVariantIds: string[] = [];
    let currencyCode: string | undefined;
    let remaining = variantIds.length;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let refreshing = false;
    const refreshIfStale = () => {
      if (refreshing || remaining || document.visibilityState === 'hidden') return;
      if (!variantIds.some(id => priceClient.expired(id, previewCountry, offerCurrencyCode))) return;
      refreshing = true;
      setPreviewPriceRefresh(n => n + 1);
    };
    refreshExpiredPrices.current = refreshIfStale;
    document.addEventListener('visibilitychange', refreshIfStale);
    const publish = () => {
      if (controller.signal.aborted) return;
      if (!remaining) timer = setTimeout(refreshIfStale, 5 * 60_000);
      setPreviewPricing({ contextKey, state: currencyCode ? 'ready' : remaining ? 'loading' : 'unavailable', amountsByVariant: { ...amountsByVariant }, unavailableVariantIds: [...unavailableVariantIds], currencyCode });
    };
    setPreviewPricing({ contextKey, state: 'loading' });
    for (const variantId of variantIds) {
      priceClient.load(variantId, previewCountry, controller.signal, offerCurrencyCode).then(price => {
        if ((offerCurrencyCode && offerCurrencyCode !== price.currencyCode) || (currencyCode && currencyCode !== price.currencyCode)) { unavailableVariantIds.push(variantId); return; }
        currencyCode = price.currencyCode;
        amountsByVariant[variantId] = price.amountMinor;
      }).catch(() => { unavailableVariantIds.push(variantId); }).finally(() => { remaining--; publish(); });
    }
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshIfStale);
      refreshExpiredPrices.current = undefined;
    };
  }, [priceClient, contextKey, offerCurrencyCode, previewProduct?.id, priceDemand, previewCountry, previewMarket, shopCurrencyCode, previewPriceRefresh]);

  const quantities = tiers.map((tier) => tier.quantity);
  const invalidTierIndex = quantities.findIndex((quantity, index) => !Number.isInteger(quantity) || quantity < 1 || quantities.indexOf(quantity) !== index);
  const invalidPriceIndex = tiers.findIndex((tier) => Boolean(validateTierPricing(tier)));
  const invalidAmountIndex = tiers.findIndex((tier) => Boolean(amountErrors[tier.tierId]));
  const invalidMarketIndex = tiers.findIndex((tier) => Boolean(validateMarketOverrides(tier.marketOverrides)));
  const activeStyle = activeStyleDevice === 'mobile' ? (widget.mobile ?? normalizeCampaignWidgetConfig(widget).mobile!) : widget;
  const invalidDesktopColorKey = (Object.keys(widget.colors) as Array<keyof typeof widget.colors>).find((key) => !isHexColor(widget.colors[key]));
  const invalidMobileColorKey = widget.mobile && (Object.keys(widget.mobile.colors) as Array<keyof typeof widget.mobile.colors>).find((key) => !isHexColor(widget.mobile!.colors[key]));
  const invalidActiveColorKey = (Object.keys(activeStyle.colors) as Array<keyof typeof activeStyle.colors>).find((key) => !isHexColor(activeStyle.colors[key]));
  const marketAmountError = Object.values(marketAmountErrors).find(Boolean);
  const configError = !name.trim() ? ct('nameRequired')
    : !discountName.trim() ? ct('discountNameRequired')
    : excluding && !excludedProductIds.length ? scopeCopy.required
    : scope === 'Specific products' && !selectedProductIds.length ? ct('coverageBlocked')
    : scope === 'Product collections' && !selectedCollectionIds.length ? collectionScopeText(i18n.language, 'select')
    : quantities.some((quantity) => !Number.isInteger(quantity) || quantity < 1) ? ct('quantityRequired')
    : new Set(quantities).size !== quantities.length ? ct('quantityUnique')
    : !tiers.length ? ct('tierRequired')
    : invalidAmountIndex >= 0 ? amountErrors[tiers[invalidAmountIndex].tierId]
    : marketAmountError ? marketAmountError
    : invalidMarketIndex >= 0 ? marketMoneyAmountRequired(i18n.language)
    : invalidPriceIndex >= 0 ? validateTierPricing(tiers[invalidPriceIndex])
    : invalidDesktopColorKey || invalidMobileColorKey ? ct('styleHexAlphaError')
    : offerValidation ? offerValidation
    : "";
  const summaryStartsAt = useMemo(() => fromDateTimeInput(startsAt, campaign?.startsAt, timeZone), [startsAt, campaign?.startsAt, timeZone]);
  const summaryEndsAt = useMemo(() => neverExpires ? undefined : fromDateTimeInput(endsAt, campaign?.endsAt, timeZone, summaryStartsAt), [endsAt, campaign?.endsAt, timeZone, neverExpires, summaryStartsAt]);
  const minimumEnd = useMemo(() => neverExpires ? '' : minimumEndInput(summaryStartsAt, timeZone), [summaryStartsAt, timeZone, neverExpires]);
  const invalidRange = Boolean(summaryStartsAt && summaryEndsAt && (
    !validScheduleRange(summaryStartsAt, summaryEndsAt) || (scheduleTouched && withSeconds(endsAt) < minimumEnd)
  ));
  const showRangeError = (scheduleTouched || submitted) && invalidRange;
  const updateEnd = (value: string) => {
    setScheduleTouched(true);
    setEndsAt(value);
  };
  const engagementError = tiers.map((tier) => tier.countdown ? validateCountdownConfig(normalizeCountdownConfig(tier.countdown)) : '').find(Boolean) ?? '';
  const validationError = configError || engagementError || (!summaryStartsAt ? ct('startRequired')
    : !neverExpires && !summaryEndsAt ? ct('endRequired')
    : invalidRange ? ct('endAfterStart')
    : "");
  const shownError = showRangeError ? ct('endAfterStart') : submitted ? validationError : '';
  const errorTarget = !name.trim() ? "campaign-name" : !discountName.trim() ? "campaign-discount-name" : excluding && !excludedProductIds.length ? 'campaign-exclude-search' : scope === 'Specific products' && !selectedProductIds.length ? 'campaign-product-search' : scope === 'Product collections' && !selectedCollectionIds.length ? 'campaign-collection-search' : invalidTierIndex >= 0 ? `tier-quantity-${invalidTierIndex}` : invalidAmountIndex >= 0 ? `tier-amount-${invalidAmountIndex}` : invalidMarketIndex >= 0 ? `tier-discount-${invalidMarketIndex}` : invalidPriceIndex >= 0 ? `tier-discount-${invalidPriceIndex}` : invalidActiveColorKey ? `widget-color-${activeStyleDevice}-${invalidActiveColorKey}` : invalidDesktopColorKey ? `widget-color-desktop-${invalidDesktopColorKey}` : invalidMobileColorKey ? `widget-color-mobile-${invalidMobileColorKey}` : offerValidation ? `offer-${invalidOfferKind}-panel` : engagementError ? 'tier-engagement' : !summaryStartsAt ? "schedule-starts-at" : "schedule-ends-at";
  const enabledCombinationTypes = getEnabledCombinationTypes({ combineOrder, combineProduct, combineShipping });
  const specifiedMarketRows = getSpecifiedMarketCombinationRows(tiers, Object.fromEntries((markets.data?.markets ?? []).map((market) => [market.id, market.name])), bundles, markets.state === 'ready' ? markets.data?.markets.filter(market => market.enabled).map(market => market.id) : undefined);
  const coverageCandidate: CampaignCoverageCandidate = {
    id: campaign?.id,
    scope: currentScope,
    startsAt: summaryStartsAt, endsAt: summaryEndsAt, neverExpires,
  };
  const coverageContext = useMemo(() => coverageContextKey(previewSessionKey, campaign?.id, campaigns), [previewSessionKey, campaign?.id, campaigns]);
  const coverageKey = coverageRequestKey(coverageContext, coverageCandidate);

  const fields = { name, discountName, scope, selectedProductIds, selectedCollectionIds, excludedProductIds, tiers,
    startsAt, endsAt, neverExpires, timeZone, combineOrder, combineProduct, combineShipping,
    widget, gifts, bundles, amountDrafts, amountErrors, marketAmountDrafts, marketAmountErrors };
  const editorSnapshot = snapshotOf({ ...fields, giftDraftError, bundleDraftError });
  if (initialSnapshotRef.current === null) initialSnapshotRef.current = editorSnapshot;
  const dirty = initialSnapshotRef.current !== editorSnapshot;
  useEffect(() => {
    if (dirty) recovery.write(fields, initialSnapshotRef.current!, campaign ? undefined : newCampaignId.current);
    else recovery.clear();
  }, [recovery, dirty, editorSnapshot]);
  const confirmationText = campaign && confirmAction
    ? editorActionMessage(i18n.language, confirmAction, (persisted?.listStatus ?? persisted?.status) === 'Scheduled', dirty) : '';
  const formatSummaryDateTime = (value: string) => formatCampaignDateTime(value, i18n.language, timeZone);
  const combinationLabels = enabledCombinationTypes.map((type) => type === 'product' ? ct('otherProductDiscounts') : type === 'order' ? ct('orderDiscounts') : ct('shippingDiscounts'));
  const previewConfig: WidgetPreviewConfig = {
    allowMixed: true,
    showSelectors: activeStyle.variants.showSelectors,
    selectorStyle: ({ dropdown: 'Dropdown', image: 'Original variant images', text: 'Text values', swatch: 'Text values' } as const)[activeStyle.variants.selectorStyle],
    imageTileSize: activeStyle.variants.imageSizePx,
    imageTileRadius: activeStyle.variants.imageRadiusPx,
    showImageColorValue: activeStyle.variants.showImageColorValue,
    widgetFontSize: 14,
    showStock: false,
    showPricing: activeStyle.showPriceSummary,
  };
  const changeActiveStyle = (next: CampaignWidgetStyleConfig) => setWidget((current) => activeStyleDevice === 'mobile' ? { ...current, mobile: next } : { ...current, ...next });
  const selectStyleDevice = (device: 'desktop' | 'mobile') => {
    styleRef.current?.setAttribute("open", "");
    setActiveStyleDevice(device);
  };
  const summaryDiscount = (tier: EditorTier) => {
    const type = tier.discountType ?? (tier.discountPercent ? 'percentage' : 'none');
    const typeLabel = type === 'none' ? ct('originalPrice') : type === 'percentage' ? ct('percentageOff') : type === 'fixed_amount' ? ct('amountOff') : type === 'fixed_price' ? ct('fixedPrice') : type === 'bundle_fixed_amount' ? ct('bundleAmountOff') : ct('bundleFixedPrice');
    const value = type === 'none' ? '—' : type === 'percentage' ? `${tier.discountValue ?? tier.discountPercent}%` : !shopCurrencyCode ? '…' : `${formatMoneyInput(tier.discountValue ?? 0, shopCurrencyCode)} ${shopCurrencyCode}`;
    return { typeLabel, value };
  };

  const addTier = () => {
    const tierId = crypto.randomUUID();
    setTiers((current) => [...current, {
      tierId,
      quantity: Math.max(0, ...current.map((tier) => tier.quantity)) + 1,
      label: "New tier",
      discountPercent: 10,
      countdown: countdown.enabled || countdown.endsAt ? countdown : undefined,
      scratchCard: undefined,
    }]);
  };
  const copyTier = (id: string) => {
    const tierId = crypto.randomUUID();
    const source = tiers.find((tier) => tier.tierId === id);
    setTiers((current) => copyTierAfter(current, id, tierId));
    if (source?.scratchCard?.enabled) setScratchTierIds((current) => current.includes(tierId) ? current : [...current, tierId]);
  };
  const confirmDeleteTier = () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    setTiers((current) => removeTierById(current, id));
    setScratchTierIds((current) => current.filter((tierId) => tierId !== id));
    setAmountDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
    setAmountErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
    setMarketAmountDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${id}:`))));
    setMarketAmountErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${id}:`))));
    setPendingDeleteId(null);
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`.${styles.addOfferRow} button`)?.focus());
  };
  const updateTier = (index: number, patch: Partial<Tier>) => setTiers((current) => current.map((tier, item) => item === index ? { ...tier, ...patch } : tier));
  const moveTier = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setTiers((current) => reorderFromDragEnd(current, sourceId, targetId));
    const source = tiers.find((tier) => tier.tierId === sourceId);
    const target = tiers.findIndex((tier) => tier.tierId === targetId);
    if (source && target >= 0) setOrderAnnouncement(tierDragText('tierMoved', source, target + 1));
  };
  const handleTierDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) moveTier(String(active.id), String(over.id));
  };
  const changeDiscountType = (index: number, discountType: Tier["discountType"]) => {
    const id = tiers[index].tierId;
    updateTier(index, { discountType, discountValue: discountType === "percentage" ? 0 : undefined, discountPercent: 0, marketOverrides: undefined });
    setAmountDrafts((current) => { const next = { ...current }; delete next[id]; return next; });
    setAmountErrors((current) => { const next = { ...current }; delete next[id]; return next; });
    setMarketAmountErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${id}:`))));
  };
  const changeAmount = (index: number, value: string, discountType: Tier["discountType"]) => {
    const id = tiers[index].tierId;
    setAmountDrafts((current) => ({ ...current, [id]: value }));
    const field = discountType === "fixed_price" || discountType === "bundle_fixed_price" ? "Fixed price" : "Amount off";
    try {
      const discountValue = parseMoney(value, shopCurrencyCode, field);
      updateTier(index, { discountValue });
      setAmountErrors((current) => { const next = { ...current }; delete next[id]; return next; });
    } catch (error) { setAmountErrors((current) => ({ ...current, [id]: (error as Error).message })); }
  };
  const changeMarketMode = (index: number, marketId: string, mode: MarketOverride["mode"], currencyCode: string) => {
    const tier = tiers[index];
    updateTier(index, { marketOverrides: setMarketOverrideMode(tier.marketOverrides ?? {}, marketId, mode, currencyCode) });
    const key = `${tier.tierId}:${marketId}`;
    setMarketAmountDrafts((current) => { const next = { ...current }; if (mode === 'specified_amount') next[key] = ''; else delete next[key]; return next; });
    setMarketAmountErrors((current) => { const next = { ...current }; if (mode === 'specified_amount') next[key] = marketMoneyAmountRequired(i18n.language ?? 'en'); else delete next[key]; return next; });
  };
  const changeMarketAmount = (index: number, marketId: string, currencyCode: string, value: string) => {
    const key = `${tiers[index].tierId}:${marketId}`;
    setMarketAmountDrafts((current) => ({ ...current, [key]: value }));
    try {
      const amountMinor = parseMoney(value, currencyCode, "Market amount");
      updateTier(index, { marketOverrides: { ...tiers[index].marketOverrides, [marketId]: { mode: "specified_amount", currencyCode, amountMinor } } });
      setMarketAmountErrors((current) => { const next = { ...current }; delete next[key]; return next; });
    } catch (error) { setMarketAmountErrors((current) => ({ ...current, [key]: value.trim() ? (error as Error).message : marketMoneyAmountRequired(i18n.language) })); }
  };
  const toggleRecommended = (index: number) => setTiers((current) => current.map((tier, item) => ({ ...tier, recommended: item === index && !current[index]?.recommended })));
  const checkOverlap = async (useCache = false, candidate = coverageCandidate): Promise<'clear' | 'empty' | 'blocked'> => {
    const requestKey = coverageRequestKey(coverageContext, candidate);
    coverageController.current?.abort();
    const controller = new AbortController();
    coverageController.current = controller;
    const current = () => coverageController.current === controller && !controller.signal.aborted;
    const kind = candidate.scope.kind;
    const ids = candidate.scope.collectionIds ?? [];
    if (excluding && !excludedProductIds.length) {
      notify(scopeCopy.required, 'notice');
      return 'blocked';
    }
    setCoverageDetails(null);
    const applySnapshot = (snapshot: CoverageCheckSnapshot) => {
      setCoverageConflicts(snapshot.conflicts);
      setPriorityNotices(snapshot.priorityNotices);
      setCheckState(snapshot.state);
      return snapshot.state === 'clear' ? 'clear' : snapshot.state === 'empty' ? 'empty' : 'blocked';
    };
    const cached = useCache ? coverageCache.get(requestKey) : undefined;
    if (cached) return applySnapshot(cached);
    // A failed forced refresh must not leave a previous success reusable.
    coverageCache.delete(requestKey);
    setCheckState('checking');
    setCoverageConflicts([]);
    setPriorityNotices([]);
    if (kind === 'collections' && !ids.length) {
      setCheckState('idle');
      notify(collectionScopeText(i18n.language ?? 'en', 'select'), 'notice');
      return 'blocked';
    }
    try {
      let nextPriorityNotices: CollectionPriorityNotice[] = [];
      if (kind === 'collections') {
        const excluded = new Set(candidate.scope.excludedProductIds);
        const products = (await loadSelectedCollectionProducts(readCollection, ids, controller.signal)).filter(item => !excluded.has(item.id));
        if (!current()) return 'blocked';
        if (!products.length) {
          const snapshot: CoverageCheckSnapshot = { state: 'empty', conflicts: [], priorityNotices: [] };
          coverageCache.set(requestKey, snapshot);
          return applySnapshot(snapshot);
        }
        nextPriorityNotices = findCollectionPriorityNotices(campaigns, products, campaign?.id, candidate);
      }
      const result = await checkCampaignCoverage(candidate, fetcher, controller.signal);
      if (!current()) return 'blocked';
      const snapshot: CoverageCheckSnapshot = { ...result, priorityNotices: nextPriorityNotices };
      coverageCache.set(requestKey, snapshot);
      return applySnapshot(snapshot);
    } catch {
      if (!current()) return 'blocked';
      setCoverageConflicts([]);
      setPriorityNotices([]);
      setCheckState('unverified');
      return 'blocked';
    }
  };
  const changeScopeSelection = (kind: 'products' | 'collections' | 'exclude', ids: string[]) => {
    resetCoverage();
    if (kind === 'products') setSelectedProductIds(ids);
    else if (kind === 'exclude') setExcludedProductIds(ids);
    else setSelectedCollectionIds(ids);
    setCoverageSelectionRevision(revision => revision + 1);
  };
  const changeScopeKind = (option: PrototypeScope) => {
    resetCoverage();
    setScope(option);
  };
  const previousCoverageInput = useRef<{ key: string; context: string; revision: number; fetcher: typeof fetcher } | null>(null);
  useEffect(() => {
    const previous = previousCoverageInput.current;
    previousCoverageInput.current = { key: coverageKey, context: coverageContext, revision: coverageSelectionRevision, fetcher };
    if (!previous && !campaign) return;
    if (previous?.key === coverageKey && previous.revision === coverageSelectionRevision && previous.fetcher === fetcher && !coverageController.current?.signal.aborted) return;
    if (previous && (previous.context !== coverageContext || previous.fetcher !== fetcher)) coverageCache.clear();
    resetCoverage();
    const ids = coverageCandidate.scope.kind === 'collections' ? selectedCollectionIds : selectedProductIds;
    if (coverageCandidate.scope.kind === 'all' ? !excluding || excludedProductIds.length > 0 : ids.length > 0) void checkOverlap(true);
  }, [coverageKey, coverageSelectionRevision, fetcher]);
  const coverageButtonLabel = checkState === 'checking' ? ct('checking')
    : checkState === 'clear' ? ct(priorityNotices.length ? 'checkCoverage' : 'coverageButtonClear')
      : checkState === 'conflict' ? ct('coverageButtonConflict')
        : checkState === 'unverified' ? ct('coverageUnverified')
          : checkState === 'empty' ? collectionScopeText(i18n.language ?? 'en', 'empty') : ct('checkCoverage');
  const { republish, coverageDetailsButton } = editorButtons(i18n.language);
  const conflictTable = (rows: CampaignCoverage['conflicts']) => <div className={styles.coverageConflictTable}><table><thead><tr><th scope="col">{ct('conflictActivityName')}</th><th scope="col">{ct('conflictDiscountName')}</th><th scope="col">{ct(rows[0]?.type === 'all' ? 'productScope' : rows.every((conflict) => conflict.type === 'collections') ? 'conflictCollectionName' : 'conflictProductName')}</th></tr></thead><tbody>{rows.map((conflict) => <tr key={`${conflict.campaignId}:${conflict.itemId}`}><td>{conflict.campaignName}</td><td>{conflict.discountName}</td><td>{conflict.type === 'all' ? ct('allProducts') : conflict.itemName}</td></tr>)}</tbody></table></div>;
  const priorityTable = (rows: CollectionPriorityNotice[]) => <div className={styles.coverageConflictTable}><table><thead><tr><th scope="col">{ct('conflictActivityName')}</th><th scope="col">{ct('conflictDiscountName')}</th><th scope="col">{ct('conflictProductName')}</th></tr></thead><tbody>{rows.map((notice) => <tr key={`${notice.productTitle}:${notice.campaignName}`}><td>{notice.campaignName}</td><td>{notice.discountName}</td><td>{notice.productTitle}</td></tr>)}</tbody></table></div>;
  const save = async (intent: 'draft' | 'publish' | 'update' = campaign ? 'update' : 'publish', editorAction?: EditorAction) => {
    if (saving || saveLock.current || (confirmAction && !editorAction)) return;
    if (editorAction && (!campaign || editorAction !== editorActionFor(advanceSchedule(campaign, Date.now())) || !campaign.revision)) return;
    setSubmitted(true);
    // Explicit status actions replace schedule fields. Ordinary saves still validate them.
    const error = editorAction ? configError : validationError;
    if (error) {
      if (marketAmountError && error === marketAmountError) {
        const key = Object.keys(marketAmountErrors)[0];
        const tier = tiers.find(t => key.startsWith(`${t.tierId}:`));
        if (tier) { locateMoneyRule({ kind: 'tier', id: tier.tierId }, key.slice(`${tier.tierId}:`.length), 'amount'); notify(error, 'error'); return; }
      }
      const marketTarget = invalidOfferKind === 'gifts' ? giftMarketErrorTarget : bundleMarketErrorTarget;
      if (error === offerValidation && marketTarget) {
        locateMoneyRule({ kind: invalidOfferKind === 'gifts' ? 'gift' : 'bundle', id: marketTarget.ruleId }, marketTarget.marketId, 'amount');
        notify(error, 'error');
        return;
      }
      if ((invalidDesktopColorKey || invalidMobileColorKey) && errorTarget.startsWith('widget-color-')) styleRef.current?.setAttribute("open", "");
      else if ((invalidTierIndex >= 0 || invalidPriceIndex >= 0 || invalidAmountIndex >= 0 || invalidMarketIndex >= 0) && name.trim()) tierPanelRefs.current[invalidTierIndex >= 0 ? invalidTierIndex : invalidAmountIndex >= 0 ? invalidAmountIndex : invalidMarketIndex >= 0 ? invalidMarketIndex : invalidPriceIndex]?.setAttribute("open", "");
      else if (errorTarget.startsWith('campaign-exclude') || errorTarget.startsWith('campaign-product') || errorTarget.startsWith('campaign-collection')) scopeRef.current?.setAttribute("open", "");
      else settingsRef.current?.setAttribute("open", "");
      notify(error, "error");
      window.requestAnimationFrame(() => document.getElementById(errorTarget)?.focus());
      return;
    }
    if (moneyConflicts.length) {
      const conflict = moneyConflicts[0];
      const target = conflict.rules.find(rule => getMarketMoneyIssue(moneyConflicts, rule.kind, rule.id, conflict.marketId)) ?? conflict.rules[0];
      locateMoneyRule(target, conflict.marketId);
      notify(marketMoneySaveMessage(i18n.language ?? 'en'), 'error');
      return;
    }
    saveLock.current = true;
    setPendingAction(editorAction);
    setSaving(true);
    try {
      const activating = editorAction === 'enable';
      const schedule = activating ? { startsAt: new Date().toISOString(), endsAt: undefined, neverExpires: true }
        : { startsAt: summaryStartsAt, endsAt: summaryEndsAt, neverExpires };
      const coverage = editorAction === 'disable' ? 'clear'
        : activating ? await checkOverlap(false, { ...coverageCandidate, ...schedule }) : await checkOverlap();
      if (coverage === 'blocked') { notify(ct('coverageBlocked'), 'error'); return; }
      if (coverage === 'empty' && intent !== 'draft') {
        scopeRef.current?.setAttribute('open', '');
        notify(collectionScopeText(i18n.language, 'activateBlocked'), 'error');
        return;
      }
      const status = campaign ? campaign.status : "Draft";
      await onSave({
        id: campaign?.id ?? newCampaignId.current,
        name: name.trim(),
        discountName: discountName.trim(),
        products: currentScope.kind === 'all' ? 'All eligible products' : scope === 'Product collections' ? `${selectedCollectionIds.length} collections` : `${selectedProductIds.length} selected products`,
        scope: currentScope,
        tiers,
        status,
        schedule: startsAt ? `Starts ${new Date(startsAt).toLocaleDateString("en-US")}` : "No schedule",
        updated: "Just now",
        revision: campaign?.revision,
        ...schedule,
        timeZone,
        combineOrder,
        combineProduct,
        combineShipping,
        widget,
        gifts,
        bundles,
      }, intent, { emptyCollectionScope: coverage === 'empty', ...(editorAction && { editorAction }) });
    } finally {
      saveLock.current = false;
      setSaving(false);
      setPendingAction(undefined);
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  const exitConfirmationCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => { exitConfirmationCleanup.current?.(); }, []);
  const backRequested = useRef(false);
  const finishExit = useCallback(() => {
    if (!backRequested.current || !backGuard) { onCancel(); return; }
    backRequested.current = false;
    recovery.clear();
    backGuard.current = null;
    window.history.back();
  }, [backGuard, onCancel, recovery]);
  const requestExit = useCallback((source?: React.MouseEvent | "back") => {
    backRequested.current = source === "back";
    if (saving) return;
    if (!dirty) { onCancel(); return; }
    if (app) {
      exitConfirmationCleanup.current?.();
      exitConfirmationCleanup.current = openEditorExitConfirmation(app, {
        content: saveBarCopy.leaveBody, confirmText: saveBarCopy.leave, cancelText: saveBarCopy.cancel,
        onConfirm: finishExit,
      });
      return;
    }
    setExitConfirmationOpen(true);
  }, [app, dirty, onCancel, finishExit, saveBarCopy.leaveBody, saveBarCopy.leave, saveBarCopy.cancel, saving]);
  useEffect(() => {
    if (!dirty) return;
    const url = window.location.href;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    // Guard browser Back to the list. A subscription redirect or a shop
    // switch must still be allowed to leave, keeping the scoped snapshot.
    if (backGuard) backGuard.current = () => {
      const target = getAppBridgeContext(window.location.search, app?.config.appKey, app?.config.host);
      if (app && (target.host !== app.config.host || target.appKey !== app.config.appKey)) return false;
      window.history.pushState(null, '', url);
      if (!confirmAction && !saveLock.current) requestExit('back');
      return true;
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      if (backGuard) backGuard.current = null;
    };
  }, [app, dirty, requestExit, confirmAction, backGuard]);
  const confirmExit = () => { setExitConfirmationOpen(false); finishExit(); };
  const exitFromSaveBar = useCallback(() => { if (!saveLock.current && !confirmAction) onCancel(); }, [onCancel, confirmAction]);
  const confirmStatus = () => {
    if (!confirmAction) return;
    setConfirmAction(undefined);
    void save('update', confirmAction);
  };

  useEffect(() => {
    if (!app) return;
    const saveBar = SaveBar.create(app);
    saveBarRef.current = saveBar;
    return () => { saveBar.hide(); saveBarRef.current = null; };
  }, [app]);

  useEffect(() => {
    if (!app) return;
    const saveBar = saveBarRef.current;
    if (!saveBar) return;
    if (dirty) {
      saveBar.show({ onFinishText: saveBarFinishText, formType: campaign ? 'edit' : 'add', onSave: () => { void saveRef.current(campaign ? 'update' : 'publish'); }, onCancel: exitFromSaveBar });
      saveBar.setLoading(saving);
    } else {
      saveBar.hide();
    }
  }, [app, campaign, dirty, exitFromSaveBar, saveBarFinishText, saving]);

  const renderEngagementControls = () => {
    const deviceStyle = (config: typeof countdown) => config.style[engagementDevice];
    const applyCountdown = (next: typeof countdown) => {
      setCountdown(next);
      setTiers(current => current.map(tier => ({ ...tier, countdown: next })));
    };
    const applyScratch = (next: typeof scratchCard, ids = scratchTierIds) => {
      setScratchCard(next);
      setTiers(current => current.map(tier => ({ ...tier, scratchCard: ids.includes(tier.tierId) ? next : { ...next, enabled: false } })));
    };
    const updateStyle = (kind: 'countdown' | 'scratchCard', key: string, value: string | number) => {
      const current = kind === 'countdown' ? countdown : scratchCard;
      const currentDevice = current.style[engagementDevice];
      const nextDevice = key.startsWith('title.') || key.startsWith('time.')
        ? { ...currentDevice, [key.split('.')[0]]: { ...(currentDevice[key.split('.')[0] as 'title' | 'time'] ?? { color: currentDevice.textColor, fontSize: currentDevice.fontSize, fontWeight: currentDevice.fontWeight }), [key.split('.')[1]]: value } }
        : { ...currentDevice, [key]: value };
      const next = { ...current, style: { ...current.style, [engagementDevice]: nextDevice } };
      if (kind === 'countdown') applyCountdown(next);
      else applyScratch(next);
    };
    const styleFields = (kind: 'countdown' | 'scratchCard', config: typeof countdown) => {
      const style = deviceStyle(config);
      const colorKey = `${kind}:${engagementDevice}`;
      const titleStyle = style.title ?? { color: style.textColor, fontSize: 13, fontWeight: 600 };
      const timeStyle = style.time ?? { color: style.textColor, fontSize: 16, fontWeight: 700 };
      const textRow = (label: string, textStyle: { color: string; fontSize: number; fontWeight: number }, prefix: 'title' | 'time') => <div className={styles.styleTypeRow}>
        <span>{label}</span>
        <label>{ct('styleSize')}<input type="number" min="10" max="48" value={textStyle.fontSize} onChange={event => updateStyle(kind, `${prefix}.fontSize`, Number(event.target.value))} /></label>
        <label>{ct('styleWeight')}<select value={textStyle.fontWeight} onChange={event => updateStyle(kind, `${prefix}.fontWeight`, Number(event.target.value))}>{[100,200,300,400,500,600,700,800,900].map(weight => <option key={weight} value={weight}>{weight}</option>)}</select></label>
      </div>;
      return <div className={styles.engagementStyleFields}>
        <fieldset className={styles.styleGroup}><legend>{ct('scratchCardRadius')}</legend><div className={styles.styleFieldGrid}><label className={styles.field}><span>{ct('scratchCardRadius')} <output>{style.radiusPx}px</output></span><input type="range" min="0" max="64" value={style.radiusPx} aria-label={ct('scratchCardRadius')} onChange={event => updateStyle(kind, 'radiusPx', Number(event.target.value))} /></label></div></fieldset>
        <fieldset className={styles.styleGroup}><legend>{ct('styleColors')}</legend><div className={styles.styleColorGrid}>
          <OfferColorPicker name={ct('scratchCardBackground')} value={style.backgroundColor} fallback="#f1f5f3" locale={i18n.language ?? 'en'} open={engagementOpenColor === `${colorKey}:background`} onOpen={open => setEngagementOpenColor(open ? `${colorKey}:background` : null)} onChange={value => updateStyle(kind, 'backgroundColor', value)} />
          {kind === 'countdown' ? <>
            <OfferColorPicker name={ct('countdownTitle')} value={titleStyle.color} fallback="#171717" locale={i18n.language ?? 'en'} open={engagementOpenColor === `${colorKey}:title`} onOpen={open => setEngagementOpenColor(open ? `${colorKey}:title` : null)} onChange={value => updateStyle(kind, 'title.color', value)} />
            <OfferColorPicker name={ct('countdownTime')} value={timeStyle.color} fallback="#171717" locale={i18n.language ?? 'en'} open={engagementOpenColor === `${colorKey}:time`} onOpen={open => setEngagementOpenColor(open ? `${colorKey}:time` : null)} onChange={value => updateStyle(kind, 'time.color', value)} />
          </> : <OfferColorPicker name={ct('scratchCardText')} value={style.textColor} fallback="#171717" locale={i18n.language ?? 'en'} open={engagementOpenColor === `${colorKey}:text`} onOpen={open => setEngagementOpenColor(open ? `${colorKey}:text` : null)} onChange={value => updateStyle(kind, 'textColor', value)} />}
        </div></fieldset>
        <fieldset className={styles.styleGroup}><legend>{ct('engagementTypography')}</legend><div className={styles.styleTypeGrid}>
          {kind === 'countdown' ? <>{textRow(ct('countdownTitle'), titleStyle, 'title')}{textRow(ct('countdownTime'), timeStyle, 'time')}</> : <div className={styles.styleTypeRow}><span>{ct('scratchCardText')}</span><label>{ct('styleSize')}<input type="number" min="10" max="48" value={style.fontSize} onChange={event => updateStyle(kind, 'fontSize', Number(event.target.value))} /></label><label>{ct('styleWeight')}<select value={style.fontWeight} onChange={event => updateStyle(kind, 'fontWeight', Number(event.target.value))}>{[100,200,300,400,500,600,700,800,900].map(weight => <option key={weight} value={weight}>{weight}</option>)}</select></label></div>}
        </div></fieldset>
      </div>;
    };
    const toggleScratchTier = (tierId: string) => {
      const nextIds = scratchTierIds.includes(tierId) ? scratchTierIds.filter(id => id !== tierId) : [...scratchTierIds, tierId];
      setScratchTierIds(nextIds);
      applyScratch(scratchCard, nextIds);
    };
    const panelHeader = (kind: 'countdown' | 'scratchCard', title: string, Icon: typeof Clock3, enabled: boolean, onToggle: () => void) => {
      const expanded = engagementExpanded[kind];
      const panelId = `engagement-config-${kind}`;
      return <header className={offerStyles.panelHeader}>
        <button type="button" className={offerStyles.expand} aria-expanded={expanded} aria-controls={panelId} onClick={() => setEngagementExpanded(current => ({ ...current, [kind]: !current[kind] }))}>
          <ChevronRight size={16} className={expanded ? offerStyles.rotated : ''} aria-hidden="true" />
          <Icon size={16} aria-hidden="true" />
          <span>{title}</span>
        </button>
        {expanded && <div className={styles.styleDeviceToggle} role="group" aria-label={title}>
          <button type="button" aria-pressed={engagementDevice === 'desktop'} onClick={() => setEngagementDevice('desktop')}>PC</button>
          <button type="button" aria-pressed={engagementDevice === 'mobile'} onClick={() => setEngagementDevice('mobile')}>Mobile</button>
        </div>}
        <Toggle label={title} checked={enabled} onChange={onToggle} />
      </header>;
    };
    return <div id="tier-engagement" className={styles.tierEngagementControls}>
      <section className={`${offerStyles.panel} ${styles.tierEngagementPanel}`} data-engagement-panel="countdown">
        {panelHeader('countdown', ct('countdown'), Clock3, countdown.enabled, () => { const enabled = !countdown.enabled; setEngagementExpanded(current => ({ ...current, countdown: true })); applyCountdown({ ...countdown, enabled }); })}
        {engagementExpanded.countdown && <div id="engagement-config-countdown" className={offerStyles.panelBody}>
          <div role="tablist" aria-label={ct('countdown')} className={engagementControls.tabs}>
            {(['settings', 'style'] as const).map(tab => <button key={tab} type="button" role="tab" aria-selected={engagementTab.countdown === tab} aria-controls={`engagement-countdown-${tab}`} onClick={() => setEngagementTab(current => ({ ...current, countdown: tab }))}>{ct(tab)}</button>)}
          </div>
          {engagementTab.countdown === 'settings' && <div role="tabpanel" id="engagement-countdown-settings"><label className={styles.field}>{ct('countdownEndsAt')}<DateTimeInput id="countdown-ends-at" field="endsAt" required={countdown.enabled} value={countdown.endsAt ? toDateTimeInput(countdown.endsAt) : ''} timeZone={timeZone} locale={i18n.language ?? 'en'} onValueChange={value => applyCountdown({ ...countdown, endsAt: fromDateTimeInput(value, countdown.endsAt, timeZone) })} /></label></div>}
          {engagementTab.countdown === 'style' && <div role="tabpanel" id="engagement-countdown-style">{styleFields('countdown', countdown)}</div>}
        </div>}
      </section>
      <section className={`${offerStyles.panel} ${styles.tierEngagementPanel}`} data-engagement-panel="scratch-card">
        {panelHeader('scratchCard', ct('scratchCard'), Sparkles, scratchCard.enabled, () => { const enabled = !scratchCard.enabled; const ids = scratchTierIds.length ? scratchTierIds : tiers.map(tier => tier.tierId); setScratchTierIds(ids); setEngagementExpanded(current => ({ ...current, scratchCard: true })); applyScratch({ ...scratchCard, enabled }, ids); })}
        {engagementExpanded.scratchCard && <div id="engagement-config-scratchCard" className={offerStyles.panelBody}>
          <div role="tablist" aria-label={ct('scratchCard')} className={engagementControls.tabs}>
            {(['settings', 'style'] as const).map(tab => <button key={tab} type="button" role="tab" aria-selected={engagementTab.scratchCard === tab} aria-controls={`engagement-scratchCard-${tab}`} onClick={() => setEngagementTab(current => ({ ...current, scratchCard: tab }))}>{ct(tab)}</button>)}
          </div>
          {engagementTab.scratchCard === 'settings' && <div role="tabpanel" id="engagement-scratchCard-settings"><OfferTriggerEditor value={{ type: 'tiers', tierIds: scratchTierIds }} onChange={trigger => { if (trigger.type !== 'tiers') return; setScratchTierIds(trigger.tierIds); applyScratch(scratchCard, trigger.tierIds); }} tiers={tiers} locale={i18n.language ?? 'en'} fullWidthTiers /></div>}
          {engagementTab.scratchCard === 'style' && <div role="tabpanel" id="engagement-scratchCard-style">{styleFields('scratchCard', scratchCard)}</div>}
        </div>}
      </section>
    </div>;
  };

  return <form className={styles.referenceEditor} onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <header className={styles.editorTopbar}>
      <div><h1>{campaign ? ct('editCampaign') : t('createCampaign')}</h1></div>
      <div className={styles.headerButtons}>
        {languageControl}
        {!campaign && <button type="button" className={styles.editorDraft} onClick={() => { void save('draft'); }} disabled={saving}>{t('saveDraft')}</button>}
        {campaign?.status === 'Draft' && campaign.revision && campaign.startsAt && !props.hasPlatformDiscount && !dirty &&
          <Button type="button" data-republish="true" disabled={saving || Boolean(confirmAction)} onClick={() => { void save('update'); }}>{republish}</Button>}
        {campaign && (action
          ? <Button type="button" data-editor-action={action} aria-busy={Boolean(pendingAction)}
              disabled={saving || Boolean(confirmAction) || !campaign.revision} onClick={() => setConfirmAction(action)}>
              {pendingAction ? workspaceText(i18n.language, pendingAction === 'disable' ? 'statusPausing' : 'statusStarting') : actionLabel}
            </Button>
          : <StatusPill status={campaign.listStatus ?? campaign.status} />)}
        <Button type="button" variant="secondary" onClick={requestExit} disabled={saving || Boolean(confirmAction)}>{saveBarCopy.exit}</Button>
      </div>
    </header>
    {shownError && <div className={styles.errorSummary} role="alert" tabIndex={-1}>
      <b>{ct('saveError')}</b>
      <a id="editor-error" href={showRangeError ? '#schedule-ends-at' : `#${errorTarget}`}>{shownError}</a>
    </div>}
    <div className={styles.editorContent} ref={node => { if (node) node.inert = saving || Boolean(confirmAction); }}>
      <div className={styles.editorFormColumn}>
      <EditorPanel title={ct('productScope')} icon={Tag} initiallyOpen panelRef={scopeRef} headerAction={<button type="button" data-coverage-state={checkState} aria-live="polite" aria-busy={checkState === 'checking'} title={checkState === 'empty' ? collectionScopeText(i18n.language ?? 'en', 'activateBlocked') : undefined} onClick={() => { if (scopeRef.current) scopeRef.current.open = true; void checkOverlap(); }} disabled={checkState === 'checking'}>{coverageButtonLabel}</button>}>
        {checkState === 'conflict' && <div className={`${styles.overlapGuard} ${styles.overlapClear} ${styles.overlapConflict}`} aria-live="polite"><div><b>{coverageConflicts[0]?.type === 'all' ? scopeCopy.conflict : ct(coverageConflicts.every((conflict) => conflict.type === 'collections') ? 'coverageConflictCollectionsTitle' : 'coverageConflictProductsTitle')}</b>{conflictTable(coverageConflicts)}</div></div>}
        {priorityNotices.length > 0 && <div className={`${styles.overlapGuard} ${styles.collectionPriorityGuard} ${priorityNotices.length > 5 ? styles.collectionPriorityGuardWithButton : ''}`} aria-live="polite"><div><b>{ct('collectionPriorityNotice')}</b>{priorityNotices.length > 5 ? <button type="button" className={styles.coverageDetailsButton} onClick={() => setCoverageDetails('priority')}>{coverageDetailsButton(priorityNotices.length)}</button> : priorityTable(priorityNotices)}</div></div>}
        <div className={styles.scopeOptions}>{scopeOptions.map(option => <label key={option}>
          <input type="radio" name="campaign-scope" value={option} checked={scope === option} onChange={() => changeScopeKind(option)} />
          {scopeCopy.labels[option]}
        </label>)}</div>
        {scope === 'Specific products' && <CampaignProductPicker key="products" fetcher={fetcher} lazy selectedIds={selectedProductIds} selectedProductsLoading={previewProductState === 'loading'} selectedProducts={previewProducts} conflictIds={coverageConflicts.filter((conflict) => conflict.type === 'products').map((conflict) => conflict.itemId)} onChange={(ids) => changeScopeSelection('products', ids)} locale={i18n.language ?? 'en'} mode="dialog" />}
        {excluding && <CampaignProductPicker key="exclude" fetcher={fetcher} lazy preloadSelection selectedIds={excludedProductIds} triggerLabel={scopeCopy.add}
          inputId="campaign-exclude-search" onChange={ids => changeScopeSelection('exclude', ids)} locale={i18n.language ?? 'en'} mode="dialog" />}
        {scope === 'Product collections' && <CampaignCollectionPicker fetcher={fetcher} selectedIds={selectedCollectionIds} conflictIds={coverageConflicts.filter((conflict) => conflict.type === 'collections').map((conflict) => conflict.itemId)} onChange={(ids) => changeScopeSelection('collections', ids)} locale={i18n.language ?? 'en'} mode="dialog" />}
      </EditorPanel>

      <EditorPanel title={ct('settings')} icon={Settings2} initiallyOpen panelRef={settingsRef}>
        <div className={styles.campaignNameFields} data-campaign-name-fields>
        <label className={styles.field}>{ct('internalName')}<input id="campaign-name" value={name} onChange={(event) => setName(event.target.value)} aria-invalid={submitted && Boolean(validationError)} placeholder="Renewal Serum multi-buy" /></label>
        <label className={styles.field}>{ct('discountName')}<input id="campaign-discount-name" value={discountName} onChange={(event) => setDiscountName(event.target.value)} aria-invalid={submitted && Boolean(validationError)} placeholder="Buy more, save more" /></label>
        </div>
        <div className={styles.scheduleFields}>
          <label className={styles.field}>{ct('startsAt')} <small>({timeZone})</small>
            <DateTimeInput id="schedule-starts-at" field="startsAt" required value={startsAt}
              timeZone={timeZone} locale={i18n.language || 'en'}
              onValueChange={value => { setScheduleTouched(true); setStartsAt(value); }} />
          </label>
          <label className={styles.field}>{ct('endsAt')}
            <DateTimeInput id="schedule-ends-at" field="endsAt" required={!neverExpires} disabled={neverExpires} value={endsAt}
              timeZone={timeZone} locale={i18n.language || 'en'} minimum={minimumEnd}
              aria-invalid={showRangeError} aria-describedby={showRangeError ? 'editor-error' : undefined}
              onValueChange={updateEnd} onInvalid={() => setScheduleTouched(true)} />
          </label>
          <label><input id="schedule-never-expires" type="checkbox" checked={neverExpires}
            onChange={event => { setNeverExpires(event.target.checked); if (event.target.checked) updateEnd(''); }} />{ct('neverExpires')}</label>
        </div>
        <h3 id="store-discount-combination-title" className={styles.combinationTitle}>{ct('storeDiscountCombinationTitle')}</h3>
        <MarketCombinationNotice locale={i18n.language ?? 'en'} rows={specifiedMarketRows} types={enabledCombinationTypes} onLocateSource={locateCombinationSource} />
        <div role="group" aria-labelledby="store-discount-combination-title" className={styles.combinationControls}><label><span>{ct('otherProductDiscounts')}</span><Toggle checked={combineProduct} onChange={() => setCombineProduct(!combineProduct)} label={ct('otherProductDiscounts')} /></label><label><span>{ct('orderDiscounts')}</span><Toggle checked={combineOrder} onChange={() => setCombineOrder(!combineOrder)} label={ct('orderDiscounts')} /></label><label><span>{ct('shippingDiscounts')}</span><Toggle checked={combineShipping} onChange={() => setCombineShipping(!combineShipping)} label={ct('shippingDiscounts')} /></label></div>
      </EditorPanel>

      <EditorPanel title={ct('style')} icon={Paintbrush} panelRef={styleRef} headerAction={<div className={styles.styleDeviceToggle} role="group" aria-label={ct('style')}><button type="button" aria-pressed={activeStyleDevice === 'desktop'} onClick={() => selectStyleDevice('desktop')}>PC</button><button type="button" aria-pressed={activeStyleDevice === 'mobile'} onClick={() => selectStyleDevice('mobile')}>Mobile</button></div>}>
        <CampaignStyleEditor device={activeStyleDevice} value={activeStyle} onChange={changeActiveStyle} autoOpenColor={submitted ? invalidActiveColorKey : undefined} />
      </EditorPanel>

      <OfferModuleSorter gifts={gifts} bundles={bundles} locale={i18n.language ?? 'en'} onChange={order => {
        setGifts(current => ({...current, displayOrder: order.indexOf('gifts') as 0 | 1}));
        setBundles(current => ({...current, displayOrder: order.indexOf('bundles') as 0 | 1}));
      }}>{(kind, sortControl) => kind === 'gifts' ? <OfferModulePanel showCartVariantDetails={activeStyle.showCartVariantDetails} sortControl={sortControl} device={activeStyleDevice} onDeviceChange={setActiveStyleDevice} kind="gifts" moneyConflicts={moneyConflicts} moneyProductTitles={knownMoneyProducts} onMoneyProducts={onMoneyProducts} onLocateMoneyRule={locateMoneyRule} moneyFocus={moneyFocus} value={gifts} onChange={setGifts} tiers={tiers} locale={i18n.language ?? 'en'} fetcher={fetcher} currencyCode={shopCurrencyCode} markets={markets} onRetryMarkets={() => setMarketRefresh(count => count + 1)} onDraftError={onGiftDraftError} /> : <OfferModulePanel showCartVariantDetails={activeStyle.showCartVariantDetails} sortControl={sortControl} device={activeStyleDevice} onDeviceChange={setActiveStyleDevice} kind="bundles" sourceFocus={sourceFocus} moneyConflicts={moneyConflicts} moneyProductTitles={knownMoneyProducts} onMoneyProducts={onMoneyProducts} onLocateMoneyRule={locateMoneyRule} moneyFocus={moneyFocus} combinationTypes={enabledCombinationTypes} value={bundles} onChange={setBundles} tiers={tiers} locale={i18n.language ?? 'en'} fetcher={fetcher} currencyCode={shopCurrencyCode} markets={markets} onRetryMarkets={() => setMarketRefresh(count => count + 1)} onDraftError={onBundleDraftError} />}</OfferModuleSorter>
      {submitted && offerValidation && <p role="alert">{offerValidation}</p>}
      {renderEngagementControls()}
      <DndContext sensors={[dragSensor]} collisionDetection={closestCenter} onDragEnd={handleTierDragEnd}><SortableContext items={tiers.map((tier) => tier.tierId)} strategy={verticalListSortingStrategy}><div className={styles.offerPanels}>{tiers.map((tier, index) => <SortableTierRow tier={tier} key={tier.tierId} label={tierDragText('reorderTier', tier)} hint={ct('reorderTierHint')} onKeyboardMove={(direction) => { const target = tiers[index + direction]; if (target) moveTier(tier.tierId, target.tierId); }}><div className={styles.tierPanelWithActions}><EditorPanel title={`${ct('offerBar')}#${index + 1}  ${tier.label || ct('untitledCampaign')}`} panelRef={(node) => { tierPanelRefs.current[index] = node; }}>
        <div id={discountSourceId('tier', tier.tierId)} tabIndex={-1} className={`${styles.tierEditRow} ${styles.discountSourceTarget}`}>
          <label>{ct('quantity')}<input id={`tier-quantity-${index}`} type="number" min="1" step="1" value={tier.quantity} onChange={(event) => updateTier(index, { quantity: Number(event.target.value) })} /></label>
          <label>{ct('tierLabel')}<input value={tier.label} onChange={(event) => updateTier(index, { label: event.target.value })} /></label>
          <label>{ct('tierSubtitle')}<input value={tier.subtitle ?? ''} placeholder={tierDescription(tier)} onChange={(event) => updateTier(index, { subtitle: event.target.value })} /></label>
          <label>{ct('discountType')}<select id={`tier-discount-${index}`} value={tier.discountType ?? (tier.discountPercent ? "percentage" : "none")} onChange={(event) => changeDiscountType(index, event.target.value as Tier["discountType"])}><option value="none">{ct('originalPrice')}</option><option value="percentage">{ct('percentageOff')}</option><option value="fixed_amount">{ct('amountOff')}</option><option value="fixed_price">{ct('fixedPrice')}</option><option value="bundle_fixed_amount">{ct('bundleAmountOff')}</option><option value="bundle_fixed_price">{ct('bundleFixedPrice')}</option></select></label>
          {(tier.discountType ?? (tier.discountPercent ? "percentage" : "none")) === "percentage" && <label>{ct('discountValue')}<input type="number" min="0" max="100" step="1" value={tier.discountValue ?? tier.discountPercent} onChange={(event) => updateTier(index, { discountValue: Number(event.target.value), discountPercent: Number(event.target.value) })} /></label>}
          {['fixed_amount', 'fixed_price', 'bundle_fixed_amount', 'bundle_fixed_price'].includes(tier.discountType ?? '') && <label>{ct(tier.discountType === 'fixed_amount' ? 'amountOffEach' : tier.discountType === 'fixed_price' ? 'fixedPriceEach' : tier.discountType === 'bundle_fixed_amount' ? 'amountOffTotal' : 'fixedPriceTotal')} ({shopCurrencyCode || ct("currencyUnavailable")})<input disabled={!shopCurrencyCode} id={`tier-amount-${index}`} type="text" inputMode="decimal" value={amountDrafts[tier.tierId] ?? (!shopCurrencyCode || tier.discountValue === undefined ? "" : formatMoneyInput(tier.discountValue, shopCurrencyCode))} onChange={(event) => changeAmount(index, event.target.value, tier.discountType)} aria-invalid={Boolean(amountErrors[tier.tierId])} />{amountErrors[tier.tierId] && <small role="alert">{amountErrors[tier.tierId]}</small>}</label>}
          <div className={offerStyles.labelEditor}>
            <div className={offerStyles.labelHeading}>
              <label htmlFor={`tier-tag-${index}`}>{ct('badgeText')}</label>
              <div className={offerStyles.labelVariables}>
                {offerBundleLabelVariables(i18n.language ?? 'en').map(({ token, title }) => <button type="button" key={token} data-tier-label-token={token} title={token} onClick={() => updateTier(index, { tag: `${tier.tag ?? ''}${tier.tag && !/\s$/.test(tier.tag) ? ' ' : ''}${token}` })}>{title}</button>)}
              </div>
            </div>
            <input id={`tier-tag-${index}`} value={tier.tag ?? ""} placeholder="Most popular" onChange={(event) => updateTier(index, { tag: event.target.value })} />
          </div>
          <div className={styles.tierDefaultSelection}><span>{ct('defaultSelected')}</span><Toggle checked={Boolean(tier.recommended)} onChange={() => toggleRecommended(index)} label={ct('defaultSelected')} /></div>
        </div>
        {['fixed_amount', 'fixed_price', 'bundle_fixed_amount', 'bundle_fixed_price'].includes(tier.discountType ?? '') && <div className={styles.tierMarkets}>
          <div className={styles.tierMarketsHeading}><b>{ct('marketAmounts')}</b><span>{ct('marketConversion')}</span></div>
          {markets.state === "loading" && <p role="status">{ct('loadingMarkets')}</p>}
          {markets.state === "error" && <div className={styles.marketError} role="alert"><span>{ct('marketUnavailable')}</span><button type="button" onClick={() => setMarketRefresh((count) => count + 1)}>{t('retry')}</button></div>}
          {markets.state === "ready" && !markets.data?.markets.length && <p>{ct('noMarkets')}</p>}
          {markets.state === "ready" && markets.data?.markets.map((market) => {
            const override = tier.marketOverrides?.[market.id] ?? { mode: "auto_convert" as const };
            const key = `${tier.tierId}:${market.id}`;
            const issue = getMarketMoneyIssue(moneyConflicts, 'tier', tier.tierId, market.id);
            const rowId = marketMoneyRowId('tier', tier.tierId, market.id);
            return <div key={market.id} id={rowId} tabIndex={-1} className={`${styles.tierMarketRow} ${override.mode === "specified_amount" && market.currencyCode ? styles.tierMarketRowWithAmount : styles.tierMarketRowWithoutAmount}`}>
              <div><strong>{market.name}</strong><span>{market.currencyCode ?? (market.regionCurrencyCodes.join(" / ") || ct('currencyUnavailable'))}{market.enabled ? "" : ` · ${ct('disabled')}`}</span></div>
              <div><label>{ct('amountMode')}<select value={override.mode} disabled={!market.enabled || !market.specifiedAmountSupported} aria-invalid={!!issue} aria-describedby={issue ? `${rowId}-hint` : undefined} onChange={(event) => changeMarketMode(index, market.id, event.target.value as MarketOverride["mode"], market.currencyCode!)}><option value="auto_convert">{ct('autoConvert')}</option><option value="specified_amount">{ct('specifyAmount')}</option></select></label>
                <MarketMoneyFeedback id={`${rowId}-hint`} issue={issue} locale={i18n.language ?? 'en'} productTitles={knownMoneyProducts} canApply={market.enabled && (issue?.source.mode === 'auto_convert' || market.specifiedAmountSupported && issue?.source.currencyCode === market.currencyCode)} onApply={() => { if (issue) { setPostApplyTierFocus({ id: tier.tierId, marketId: market.id, field: issue.source.mode === 'specified_amount' ? 'amount' : 'mode' }); changeMarketMode(index, market.id, issue.source.mode, market.currencyCode!); } }} onLocate={() => { if (issue) locateMoneyRule(issue.source, market.id); }} />
              </div>
              {override.mode === "specified_amount" && market.currencyCode && <label>{ct('marketAmount')} ({market.currencyCode})<input type="text" inputMode="decimal" value={marketAmountDrafts[key] ?? (override.amountMinor === undefined ? "" : formatMoneyInput(override.amountMinor, market.currencyCode))} onChange={(event) => changeMarketAmount(index, market.id, market.currencyCode!, event.target.value)} aria-invalid={Boolean(marketAmountErrors[key])} />{marketAmountErrors[key] && <small role="alert">{marketAmountErrors[key]}</small>}</label>}
              {!market.specifiedAmountSupported && <small>{ct('specifiedUnavailable')}</small>}
            </div>;
          })}
        </div>}
      </EditorPanel><div className={styles.tierPanelActions}>{tier.recommended && <span className={styles.defaultTierTag}>{ct('defaultSelected')}</span>}<button type="button" aria-label={ct('copyTier')} title={ct('copyTier')} onClick={() => copyTier(tier.tierId)}><Copy size={16} aria-hidden="true" /></button><button type="button" aria-label={ct('deleteTier')} title={ct('deleteTier')} disabled={tiers.length <= 1} onClick={(event) => { deleteTriggerRef.current = event.currentTarget; setPendingDeleteId(tier.tierId); }}><Trash2 size={16} aria-hidden="true" /></button></div></div></SortableTierRow>)}</div></SortableContext></DndContext>
      <span className={styles.srOnly} role="status" aria-live="polite">{orderAnnouncement}</span>
      <div className={styles.addOfferRow}><Button type="button" variant="secondary" onClick={addTier}>{ct('addTier')}</Button></div>
      <p className={styles.formHint}>{ct('tierRule')}</p>
      </div>
          <aside className={styles.editorPreviewColumn}>
          <section className={styles.ruleSummary}><dl><div><dt>{ct('internalName')}</dt><dd>{name || ct('untitledCampaign')}</dd></div><div><dt>{ct('discountName')}</dt><dd>{discountName || ct('none')}</dd></div><div><dt>{ct('summaryScope')}</dt><dd>{scopeCopy.labels[scope]}{excluding && ` (${excludedProductIds.length})`}</dd></div><div><dt>{ct('storeDiscountCombinationTitle')}</dt><dd>{combinationLabels.length > 0 ? <div className={styles.ruleSummaryCombination}>{combinationLabels.map((label) => <span key={label}>{label}</span>)}</div> : ct('none')}</dd></div><div><dt>{ct('summaryTiers')}</dt><dd><div className={styles.ruleSummaryTiers}><table><thead><tr><th>{ct('tierLabel')}</th><th>{ct('discountType')}</th><th>{ct('discountValue')}</th><th>{ct('quantity')}</th><th>{ct('defaultSelected')}</th></tr></thead><tbody>{tiers.map((tier) => { const discount = summaryDiscount(tier); return <tr key={tier.tierId}><td><button type="button" className={styles.marketSourceLink} onClick={() => locateCombinationSource({ kind: 'tier' }, tier.tierId)}>{tier.label || ct('untitledCampaign')}</button></td><td>{discount.typeLabel}</td><td>{discount.value}</td><td>{tier.quantity}</td><td>{tier.recommended && <Check size={16} strokeWidth={2} aria-label={ct('defaultSelected')} />}</td></tr>; })}</tbody></table></div></dd></div><div><dt>{ct('startsAt')}</dt><dd>{summaryStartsAt ? <time dateTime={summaryStartsAt}>{formatSummaryDateTime(summaryStartsAt)}</time> : ct('none')}</dd></div><div><dt>{ct('endsAt')}</dt><dd>{neverExpires ? ct('neverExpires') : summaryEndsAt ? <time dateTime={summaryEndsAt}>{formatSummaryDateTime(summaryEndsAt)}</time> : ct('none')}</dd></div></dl></section>
          <section className={styles.editorPreview} aria-live="polite" aria-label={ct('livePreview')}><header className={styles.previewToolbar} data-preview-toolbar><div className={styles.previewControl} data-preview-control="device"><span className={styles.previewControlLabel}>{ct('livePreview')}</span><div className={styles.previewDeviceToggle} role="group" aria-label={ct('livePreview')}><button type="button" aria-pressed={activeStyleDevice === 'desktop'} onClick={() => setActiveStyleDevice('desktop')}>PC</button><button type="button" aria-pressed={activeStyleDevice === 'mobile'} onClick={() => setActiveStyleDevice('mobile')}>{t('mobile', { defaultValue: 'Mobile' })}</button></div></div><div className={`${styles.previewControl} ${styles.previewProductPicker}`} data-preview-control="product"><span className={styles.previewControlLabel}>{productCopy.previewTrigger}</span><div className={styles.previewProductValue}><span data-preview-product-title title={previewProduct?.title ?? (previewProductState === 'error' ? productCopy.failed : previewProductState === 'empty' ? (previewEmptyReason ? collectionScopeText(i18n.language, previewEmptyReason === 'no-collection' ? 'select' : 'preview') : productCopy.empty) : productCopy.loading)}>{previewProduct?.title ?? (previewProductState === 'error' ? productCopy.failed : previewProductState === 'empty' ? (previewEmptyReason ? collectionScopeText(i18n.language, previewEmptyReason === 'no-collection' ? 'select' : 'preview') : productCopy.empty) : productCopy.loading)}</span><CampaignProductPicker fetcher={fetcher} selectedIds={previewProduct ? [previewProduct.id] : []} key={previewScopeKey} hiddenIds={currentScope.excludedProductIds} disabled={previewProducts !== undefined && previewProductState !== 'ready'} productsOverride={previewProducts} onChange={() => {}} onPreviewProduct={setPreviewProduct} lazy selectionLimit={1} triggerLabel={productCopy.previewTrigger} compactTrigger showSelectedItems={false} inputId="preview-product-search" locale={i18n.language ?? 'en'} mode="dialog" /></div></div><label className={`${styles.previewControl} ${styles.previewLanguageSelect}`} data-preview-control="country"><span className={styles.previewControlLabel}>{ct('previewCountry')}</span><select aria-label={ct('previewCountry')} value={previewCountry} disabled={!previewMarket?.regionCodes.length} onChange={event => setPreviewCountryChoice({ marketId: previewMarketId, code: event.target.value })}>{(previewMarket?.regionCodes ?? []).map(code => <option key={code} value={code}>{code}</option>)}</select></label><label className={`${styles.previewControl} ${styles.previewLanguageSelect}`} data-preview-control="market"><span className={styles.previewControlLabel}>{ct('specifiedMarket')}</span><select aria-label={ct('specifiedMarket')} value={previewMarketId} disabled={markets.state !== 'ready'} onChange={(event) => setPreviewMarketId(event.target.value)}>{(markets.data?.markets ?? []).map((market) => <option key={market.id} value={market.id} disabled={!market.enabled}>{market.name}{market.currencyCode ? ` (${market.currencyCode})` : ''}{market.enabled ? '' : ` · ${ct('disabled')}`}</option>)}</select></label></header><div className={styles.previewDeviceStage}><div className={activeStyleDevice === 'mobile' ? styles.previewPhoneFrame : undefined}>{activeStyleDevice === 'mobile' && <span className={styles.previewPhoneCamera} aria-hidden="true" />}{previewProduct ? <StorefrontWidget autoSelectPreviewVariant={scope === 'Product collections' && activeStyle.variants.defaultSelection !== 'none'} gifts={gifts} bundles={bundles} offerPreview={offerPreview} offerCurrencyCode={offerCurrencyCode} device={activeStyleDevice} accent={activeStyle.colors.border} locale={previewLocale} translations={previewTranslations} config={previewConfig} campaignConfig={activeStyle} tiers={tiers} compact previewOnly campaignProduct={previewProduct} previewPricing={previewPricing} onPreviewPriceDemand={onPreviewPriceDemand} onRetryPreviewPrices={() => setPreviewPriceRefresh(count => count + 1)} previewMarketId={previewMarketId} previewMessages={{ retry: t('retry'), loading: ct('marketPriceLoading'), unavailable: ct('marketPriceUnavailable'), conversionUnavailable: ct('marketConversionUnavailable') }} notify={notify} /> : <div className={styles.loadingFrame} role="status">{previewProductState === 'error' ? productCopy.failed : previewProductState === 'empty' ? (previewEmptyReason ? collectionScopeText(i18n.language, previewEmptyReason === 'no-collection' ? 'select' : 'preview') : productCopy.empty) : productCopy.loading}{previewProductState === 'error' && <button type="button" onClick={retryPreviewProduct}>{t('retry')}</button>}</div>}</div></div></section>
      </aside>
    </div>
    {pendingDeleteId && <TierDeleteDialog title={ct('deleteTierTitle')} body={ct('deleteTierBody').replace('{tier}', tiers.find((tier) => tier.tierId === pendingDeleteId)?.label || ct('offerBar'))} cancelLabel={ct('cancelDeleteTier')} confirmLabel={ct('confirmDeleteTier')} onCancel={() => setPendingDeleteId(null)} onConfirm={confirmDeleteTier} returnFocus={deleteTriggerRef.current} />}
    {!app && dirty && <div className={styles.editorSaveBar} role="status"><Button type="button" variant="secondary" onClick={requestExit} disabled={saving}>{saveBarCopy.exit}</Button><Button type="button" onClick={() => { void save(campaign ? 'update' : 'publish'); }} disabled={saving}>{saving ? `${saveBarFinishText}...` : saveBarFinishText}</Button></div>}
    {coverageDetails && <SelectionDialog ariaLabel={ct('collectionPriorityNotice')} title={ct('collectionPriorityNotice')} closeLabel={t('cancel')} onClose={() => setCoverageDetails(null)} footer={<button type="button" data-dialog-autofocus onClick={() => setCoverageDetails(null)}>{t('cancel')}</button>}>{priorityTable(priorityNotices)}</SelectionDialog>}
    {campaign && confirmAction && <BridgeConfirmation title={actionTitle}
      content={confirmationText}
      type="confirm" onCancel={() => setConfirmAction(undefined)} onConfirm={confirmStatus}
      fallback={<div className={styles.modalScrim}><div className={styles.modal} role="dialog" aria-modal="true" aria-label={actionTitle}>
        <h2>{actionTitle}</h2><p>{confirmationText}</p>
        <div><Button type="button" variant="secondary" onClick={() => setConfirmAction(undefined)}>{t('cancel')}</Button>
          <Button type="button" onClick={confirmStatus}>{actionLabel}</Button></div>
      </div></div>} />}
    {exitConfirmationOpen && <BridgeConfirmation title={saveBarCopy.leaveTitle} content={saveBarCopy.leaveBody} type="confirm" onCancel={() => setExitConfirmationOpen(false)} onConfirm={confirmExit} fallback={<div className={styles.modalScrim} role="presentation"><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="exit-editor-title"><h2 id="exit-editor-title">{saveBarCopy.leaveTitle}</h2><p>{saveBarCopy.leaveBody}</p><div><Button type="button" variant="secondary" onClick={() => setExitConfirmationOpen(false)}>{saveBarCopy.cancel}</Button><Button type="button" variant="danger" onClick={confirmExit}>{saveBarCopy.leave}</Button></div></div></div>} />}
  </form>;
}
