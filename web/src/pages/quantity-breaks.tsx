import { activationCopy, batchCopy, offerIssueMessage, scopeConflictMessage } from '../prototype/campaign-batch-feedback';
import { advanceSchedule, nextBoundary, scheduleAt } from '../prototype/schedule-boundary';
import { collectionScopeText, type CampaignSaveContext } from '../prototype/collection-scope-feedback';
import { campaignSaveErrorMessage } from '../prototype/offer-money-conflict-details';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Search, RefreshCw } from "lucide-react";
import { type OfferIssue, waitForCampaignOperationBatch, deleteCampaigns, readCampaign, readCampaignByPlatformDiscount, readCampaigns, saveCampaign as persistCampaign, deleteCampaign as removeCampaign, changeCampaignStatus, changeCampaignStatuses, readCampaignProductTitles } from "../prototype/campaign-api";
import { campaignProductsLabel, endedCampaignsLabel, formatCampaignDateTime, formatTierSummary, formatTierRows, toAdminCampaign, toCampaignDraft, type ServerCampaign } from "../prototype/campaign-adapter";
import type { Campaign, CampaignStatus, Tier, Toast, WorkspacePage } from "../prototype/model";
import { campaignRecovery } from '../prototype/campaign-recovery';
import { CampaignEditor } from "../prototype/CampaignEditor";
import { ThemeSetupGuide, ThemeSetupGuideDialog } from "../prototype/ThemeSetupGuide";
import { themeSetupGuideText } from "../prototype/theme-setup-guide-messages";
import { campaignText } from "../prototype/campaign-editor-messages";
import { Translations, TranslationsLoading } from "../prototype/Translations";
import { Button, StatusPill, ToastRegion } from "../prototype/ui";
import { embeddedHref, readWorkspaceLocation, workspaceHref } from "../prototype/navigation";
import { findPrototypeCoverageConflicts } from "../prototype/coverage";
import { readShopIdentity, type ShopIdentity } from "../prototype/shop-identity-api";
import { DEFAULT_ADMIN_LOCALE, resolveAdminLocale, setAdminLocale } from "../prototype/admin-locale";
import { AdminLanguageSelect } from "../prototype/AdminLanguageSelect";
import { workspaceText } from "../prototype/admin-workspace-messages";
import { useAuthenticatedFetch } from "../hooks/useAuthenticatedFetch";
import { getAppBridgeContext } from '../prototype/embedded-context';
import { useAppBridge } from "../hooks/useAppBridge";
import { beginAdminLoading, isEmbeddedAdmin, showAdminMessage } from "../prototype/admin-feedback";
import { BridgeConfirmation } from "../prototype/BridgeConfirmation";
import { FeedbackBoard, FeedbackBoardLoading } from '../prototype/FeedbackBoard';
import QuantityBreaksPlan from "./quantity-breaks/plan";
import { readSubscription, startSubscriptionCheckout, type SubscriptionResponse } from "../prototype/subscription-api";
import { openNativePackagePurchase } from "../prototype/subscription-navigation";
import { subscriptionText } from "../prototype/subscription-messages";
import { subscriptionNotice, subscriptionNoticeParts } from "../prototype/subscription-notice";
import { readBootstrap } from "../prototype/bootstrap-api";
import { markStartup } from "../prototype/startup-performance";
import { browserStorage } from "../prototype/browser-storage";
import { readStartupResource, reportStartupFailure } from "../prototype/startup-read";
import { startupLoadError } from "../prototype/startup-messages";
import styles from "./quantity-breaks.module.css";

const tierSummary = (tiers: Tier[], locale: string) => formatTierSummary(tiers, locale);
type BatchHandler = (ids: string[], action: 'activate' | 'pause' | 'delete', skippedActive?: number) => Promise<void>;
const normalizedListStatus = (campaign: Campaign): Campaign['listStatus'] => campaign.listStatus ?? (campaign.status === 'Paused' ? 'Ended' : campaign.status);

function subscribeWorkspace(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

export default function QuantityBreaksPrototype() {
  const search = useSyncExternalStore(subscribeWorkspace, () => window.location.search, () => '');
  const app = useAppBridge();
  const fetcher = useAuthenticatedFetch();
  const context = getAppBridgeContext(search, app?.config.appKey, app?.config.host);
  // Drop forms, pending UI and read caches together, before the next bootstrap resolves.
  return <StoreWorkspace key={`${context.appKey ?? ''}:${context.host ?? ''}`} app={app} fetcher={fetcher} />;
}

function StoreWorkspace({ app, fetcher }: { app: ReturnType<typeof useAppBridge>; fetcher: typeof fetch }) {
  const { t, i18n } = useTranslation();
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const [location, setLocation] = useState(() => readWorkspaceLocation(typeof window === "undefined" ? "/quantity-breaks" : window.location.pathname));
  useEffect(() => { if (window.location.pathname === "/quantity-breaks/widget") window.history.replaceState(null, "", "/quantity-breaks"); }, []);
  const page = location.page;
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [serverCampaigns, setServerCampaigns] = useState<ServerCampaign[]>([]);
  const [campaignStatus, setCampaignStatus] = useState<"loading" | "ready" | "error">("loading");
  const [campaignRefresh, setCampaignRefresh] = useState(0);
  const [campaignRefreshing, setCampaignRefreshing] = useState(false);
  const [startupRefresh, setStartupRefresh] = useState(0);
  const campaignCacheReady = useRef(false);
  const confirmationPolling = useRef<{ storeId: string; until: number } | null>(null);
  const [activationConfirmations, setActivationConfirmations] = useState<{ storeId: string; ids: string[] } | null>(null);
  const deletedCampaignIds = useRef(new Map<string, Set<string>>());
  const batchRead = useRef<AbortController | null>(null);
  const keepCampaign = (storeId: string, id: string) => !deletedCampaignIds.current.get(storeId)?.has(id);
  const forgetDeletedCampaigns = (storeId: string, ids: string[]) => {
    if (verifiedStoreId.current !== storeId || !ids.length) return;
    const deleted = deletedCampaignIds.current.get(storeId) ?? new Set<string>();
    ids.forEach((id) => deleted.add(id));
    deletedCampaignIds.current.set(storeId, deleted);
    setCampaigns((items) => items.filter((item) => !deleted.has(item.id)));
    setServerCampaigns((items) => items.filter((item) => !deleted.has(item.id)));
    setEditorCampaign((item) => item && deleted.has(item.id) ? null : item);
  };
  const verifiedStoreId = useRef<string | null>(null);
  const pendingAdminLocale = useRef<string | null>(null);
  const [editorReadFailed, setEditorReadFailed] = useState(false);
  const [editorCampaign, setEditorCampaign] = useState<Campaign | null>(null);
  const [deepLinkStatus, setDeepLinkStatus] = useState<'idle' | 'loading' | 'missing'>(() => location.page === 'discount-detail' ? 'loading' : 'idle');
  const listedEditing = location.campaignId ? campaigns.find((campaign) => campaign.id === location.campaignId) ?? null : null;
  const editing = editorCampaign?.id === location.campaignId ? editorCampaign : null;
  const editorReadId = page === 'editor' && !editing ? listedEditing?.id : undefined;
  const [toast, setToast] = useState<Toast>(null);
  const [shop, setShop] = useState<ShopIdentity | null>(null);
  useEffect(() => () => { batchRead.current?.abort(); }, [shop?.storeId]);
  const [shopTimeZone, setShopTimeZone] = useState<{ storeId: string; value: string | null; attemptedAt: typeof location } | null>(null);
  const [shopStatus, setShopStatus] = useState<"loading" | "ready" | "error">("loading");
  const [subscriptionStatus, setSubscriptionStatus] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading');
  const [subscription, setSubscription] = useState<SubscriptionResponse | null>(null);
  const hasResolvedSubscription = useRef(false);
  const creating = page === 'editor' && !location.campaignId;
  const needsZone = Boolean(subscription?.access && (creating || subscription.entitlement?.validUntil));
  const zoneReady = shopTimeZone?.storeId === shop?.storeId &&
    Boolean(shopTimeZone?.value || !creating || shopTimeZone?.attemptedAt === location);
  useEffect(() => {
    if (!shop?.storeId || !needsZone || zoneReady) return;
    const controller = new AbortController();
    const finish = (value: string | null) => {
      if (!controller.signal.aborted) setShopTimeZone({storeId: shop.storeId, value, attemptedAt: location});
    };
    // Resolve once before a new draft mounts. A failed lookup falls back to the
    // labelled browser zone. Never reinterpret a date the merchant has typed.
    const timeout = setTimeout(() => { finish(null); controller.abort(); }, 8000);
    void fetcher('/api/quantity-breaks/shop-timezone', { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Store time zone is unavailable.');
        const body = await response.json() as { timeZone?: unknown };
        finish(typeof body.timeZone === 'string' ? body.timeZone : null);
      }).catch(() => finish(null)).finally(() => clearTimeout(timeout));
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [fetcher, shop?.storeId, needsZone, zoneReady, location]);
  const showPlan = useCallback(() => {
    setSubscriptionStatus('denied');
    setSubscription(null);
    hasResolvedSubscription.current = false;
    campaignCacheReady.current = false;
    setEditorCampaign(null); setShop(null); setShopTimeZone(null);
    setCampaigns([]); setServerCampaigns([]);
    window.history.replaceState(window.history.state, '', `/quantity-breaks/plan${window.location.search}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);
  const isPlanPage = page === 'plan';
  const needsCampaigns = !['translations', 'feedback', 'plan', 'not-found', 'discount-detail'].includes(page);
  const refreshStartup = useCallback(() => {
    setStartupRefresh((value) => value + 1);
  }, []);
  useEffect(() => {
    if (isPlanPage || needsCampaigns) return;
    let active = true;
    if (!hasResolvedSubscription.current) setSubscriptionStatus('loading');
    readStartupResource((signal) => readSubscription(fetcher, signal), () => active).then((subscription) => {
      if (!active) return;
      setSubscription(subscription);
      if (!(subscription.planPageRequired ?? !subscription.access)) {
        hasResolvedSubscription.current = true;
        setSubscriptionStatus('ready');
        markStartup('subscription-ready');
      }
      else {
        showPlan();
      }
    }).catch((error) => {
      if (!active) return;
      reportStartupFailure('subscription', error, fetcher);
      if (hasResolvedSubscription.current && (error as { status?: number }).status !== 401 && (error as { status?: number }).status !== 403) return;
      hasResolvedSubscription.current = false;
      setSubscriptionStatus('error');
    });
    return () => { active = false; };
  }, [fetcher, page, isPlanPage, needsCampaigns, startupRefresh, showPlan]);
  const validUntil = subscription?.entitlement?.validUntil;
  const graceUntil = subscription?.entitlement?.graceUntil;
  useEffect(() => {
    if (!shop?.storeId || subscriptionStatus !== 'ready' || (page !== 'dashboard' && page !== 'campaigns')) return;
    const controller = new AbortController();
    let cancel: () => void;
    let retries = 0;
    const now = Date.now();
    const boundary = validUntil && validUntil > now ? validUntil : graceUntil && graceUntil > now ? graceUntil : Infinity;
    const check = async () => {
      const requestedAt = Date.now();
      try {
        const fresh = await readSubscription(fetcher, controller.signal);
        if (controller.signal.aborted) return;
        if (!fresh.access || fresh.planPageRequired) { showPlan(); return; }
        setSubscription(fresh);
        // A changed period will reschedule this effect. Don't expire a store
        // locally when SHOPLINE confirms a renewal or a grace period.
        if (fresh.entitlement?.validUntil !== validUntil || fresh.entitlement?.graceUntil !== graceUntil) return;
        retries = 0;
        const receivedAt = Date.now();
        // A response sampled before expiry cannot confirm access after it.
        // Recheck each crossed boundary once, even when grace is still ahead.
        const crossed = [validUntil, graceUntil].some(at => at && requestedAt < at && at <= receivedAt);
        const next = crossed ? receivedAt + 1 : [validUntil, graceUntil].find(at => at && at > receivedAt);
        if (next) cancel = scheduleAt(next, check);
      } catch {
        if (controller.signal.aborted) return;
        if (retries >= 3) {
          if (Number.isFinite(boundary) && boundary > Date.now()) {
            retries = 0;
            cancel = scheduleAt(boundary, check);
          }
          return;
        }
        const retry = Date.now() + 3000 * 2 ** retries++;
        cancel = scheduleAt(boundary > Date.now() ? Math.min(boundary, retry) : retry, check);
      }
    };
    cancel = scheduleAt(Math.min(now + 3000, boundary), check);
    return () => { controller.abort(); cancel(); };
  }, [fetcher, page, shop?.storeId, subscriptionStatus, startupRefresh, showPlan, validUntil, graceUntil]);
  useEffect(() => {
    if (isPlanPage || !needsCampaigns) return;
    let active = true;
    const initial = !campaignCacheReady.current;
    if (!hasResolvedSubscription.current) setSubscriptionStatus('loading');
    if (!verifiedStoreId.current) setShopStatus('loading');
    if (initial) setCampaignStatus('loading');
    readStartupResource((signal) => readBootstrap(fetcher, true, signal), () => active).then((result) => {
      if (!active) return;
      const nextSubscription = result.subscription;
      if (nextSubscription.planPageRequired ?? !nextSubscription.access) {
        showPlan();
        return;
      }
      const storeId = result.shop!.storeId;
      if (verifiedStoreId.current && verifiedStoreId.current !== storeId) {
        pendingAdminLocale.current = null;
        setEditorCampaign(null);
      }
      verifiedStoreId.current = storeId;
      setSubscription(nextSubscription);
      setShop(result.shop!);
      const visibleCampaigns = result.campaigns!.filter((item) => keepCampaign(storeId, item.id));
      setServerCampaigns(visibleCampaigns);
      setCampaigns(visibleCampaigns.map((item) => toAdminCampaign(item)));
      campaignCacheReady.current = true;
      hasResolvedSubscription.current = true;
      setCampaignStatus('ready');
      setSubscriptionStatus('ready');
      setShopStatus('ready');
      markStartup('subscription-ready'); markStartup('shop-ready'); markStartup('campaigns-ready');
      setCampaignRefresh((value) => value + 1);
    }).catch((error) => {
      if (!active) return;
      reportStartupFailure('bootstrap', error, fetcher);
      if (hasResolvedSubscription.current && (error as { status?: number }).status !== 401 && (error as { status?: number }).status !== 403) return;
      hasResolvedSubscription.current = false;
      setSubscriptionStatus('error');
    });
    return () => { active = false; };
  }, [fetcher, isPlanPage, needsCampaigns, startupRefresh, showPlan]);
  useEffect(() => {
    if (isPlanPage) return;
    const refreshIdentity = () => {
      if (readWorkspaceLocation(window.location.pathname).page === 'editor') return;
      setStartupRefresh((value) => value + 1);
    };
    // Returning to the tab must not unmount an editor with unsaved form state.
    const onVisible = () => { if (document.visibilityState === "visible" && location.page !== 'editor') refreshIdentity(); };
    window.addEventListener("pageshow", refreshIdentity);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("pageshow", refreshIdentity); document.removeEventListener("visibilitychange", onVisible); };
  }, [location.page, isPlanPage]);
  useEffect(() => {
    if (isPlanPage || needsCampaigns) return;
    let active = true;
    if (!verifiedStoreId.current) setShopStatus("loading");
    readStartupResource((signal) => readShopIdentity(fetcher, signal), () => active).then((identity) => {
      if (!active) return;
      if (verifiedStoreId.current && verifiedStoreId.current !== identity.storeId) {
        pendingAdminLocale.current = null;
        campaignCacheReady.current = false;
        setCampaigns([]); setServerCampaigns([]); setEditorCampaign(null);
        setSubscription(null);
        setCampaignStatus('loading');
        hasResolvedSubscription.current = false;
        setSubscriptionStatus('loading');
        setStartupRefresh((value) => value + 1);
      } else if (verifiedStoreId.current) {
        setCampaignRefresh((value) => value + 1);
      }
      verifiedStoreId.current = identity.storeId;
      setShop(identity);
      setShopStatus("ready");
      markStartup('shop-ready');
    }).catch((error) => {
      if (!active) return;
      reportStartupFailure('shop', error, fetcher);
      if (verifiedStoreId.current && (error as { status?: number }).status !== 401 && (error as { status?: number }).status !== 403) return;
      setShopStatus("error");
    });
    return () => { active = false; };
  }, [fetcher, startupRefresh, isPlanPage, needsCampaigns]);
  useEffect(() => {
    if (!shop?.storeId) return;
    const selected = pendingAdminLocale.current;
    pendingAdminLocale.current = null;
    if (selected) {
      try { setAdminLocale(shop.storeId, selected, browserStorage('localStorage')); }
      catch { notify(wt('preferenceNotStored'), 'error'); }
    }
    void i18n.changeLanguage(selected ?? resolveAdminLocale({ storeId: shop.storeId, search: window.location.search, storage: browserStorage('localStorage') }));
  }, [shop?.storeId, i18n]);
  const changeAdminLanguage = (locale: string) => {
    if (!shop?.storeId) pendingAdminLocale.current = locale;
    if (shop?.storeId) {
      try { setAdminLocale(shop.storeId, locale, browserStorage('localStorage')); }
      catch { notify(wt('preferenceNotStored'), 'error'); }
    }
    void i18n.changeLanguage(locale);
  };
  useEffect(() => {
    if (!needsCampaigns || subscriptionStatus !== 'ready' || shopStatus !== 'ready') return;
    if (!shop?.storeId) return;
    let active = true;
    const isInitialLoad = !campaignCacheReady.current;
    setCampaignRefreshing(true);
    if (isInitialLoad) setCampaignStatus("loading");
    let confirmationTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleConfirmation = () => {
      clearTimeout(confirmationTimer);
      const polling = confirmationPolling.current;
      if (polling?.storeId === shop.storeId && Date.now() < polling.until) {
        const delay = polling.until - Date.now() > 50_000 ? 2_000 : 5_000;
        confirmationTimer = setTimeout(() => { if (active) setCampaignRefresh((value) => value + 1); }, delay);
      }
    };
    const read = (configurationOnly: boolean) => readStartupResource(async (signal) => {
      const items = await readCampaigns(fetcher, { configurationOnly, signal });
      // Validate adapters inside the bounded read, before changing any state.
      return { items, campaigns: items.map((item) => toAdminCampaign(item)) };
    }, () => active);
    const apply = ({ items, campaigns }: { items: ServerCampaign[]; campaigns: Campaign[] }) => {
      if (!active) return;
      setActivationConfirmations((current) => {
        if (!current || current.storeId !== shop.storeId) return null;
        const ids = current.ids.filter((id) => items.some((item) => item.id === id && ['publishing', 'activating', 'needs_reconciliation'].includes(item.platformOperationState ?? '') && item.platformStatus !== 'active' && item.platformStatus !== 'paused' && item.platformStatus !== 'missing'));
        return ids.length === current.ids.length ? current : ids.length ? { ...current, ids } : null;
      });
      const pending = items.some((item) => ['needs_reconciliation', 'publishing', 'activating', 'pausing'].includes(item.platformOperationState ?? '') && item.platformDiscountId);
      if (pending && confirmationPolling.current?.storeId !== shop.storeId) confirmationPolling.current = { storeId: shop.storeId, until: Date.now() + 60_000 };
      if (!pending) confirmationPolling.current = null;
      scheduleConfirmation();
      campaignCacheReady.current = true;
      setServerCampaigns(items.filter((item) => keepCampaign(shop.storeId, item.id)));
      setCampaigns(campaigns.filter((item) => keepCampaign(shop.storeId, item.id)));
      setCampaignStatus("ready");
      markStartup('campaigns-ready');
    };
    read(isInitialLoad).then(async (result) => {
      if (!active) return;
      apply(result);
      // Configuration is safe to render immediately, but linked discounts stay
      // unverified until the ordinary authoritative SHOPLINE read completes.
      if (isInitialLoad && result.items.some((item) => item.platformDiscountId)) {
        try { apply(await read(false)); }
        catch (error) { if (active) reportStartupFailure('campaigns', error, fetcher); }
      }
    }).catch((error) => {
      if (!active) return;
      reportStartupFailure('campaigns', error, fetcher);
      scheduleConfirmation();
      if (!isInitialLoad && (error as { status?: number }).status !== 401 && (error as { status?: number }).status !== 403) return;
      setCampaignStatus("error");
    }).finally(() => { if (active) setCampaignRefreshing(false); });
    return () => { active = false; clearTimeout(confirmationTimer); };
  }, [shop?.storeId, campaignRefresh, fetcher, needsCampaigns, subscriptionStatus, shopStatus]);
  useEffect(() => {
    if (!shop?.storeId || subscriptionStatus !== 'ready' || (page !== 'dashboard' && page !== 'campaigns')) return;
    const now = Date.now();
    const next = campaigns.reduce((at, item) => Math.min(at, nextBoundary(item, now)), Infinity);
    return scheduleAt(next, () => {
      const time = Date.now();
      setCampaigns(items => items.map(item => advanceSchedule(item, time)));
      setCampaignRefresh(value => value + 1);
    });
  }, [page, shop?.storeId, subscriptionStatus, campaigns]);
  // Only list/detail views display single-product titles. Never replace a newer
  // campaign snapshot with an older list response just to fill in a name.
  useEffect(() => {
    if (!['dashboard', 'campaigns', 'detail'].includes(page) || !shop?.storeId || campaignStatus !== 'ready') return;
    const ids = serverCampaigns.flatMap(({scope}) => scope.kind === 'products' && scope.productIds?.length === 1 ? scope.productIds : []);
    if (!ids.length) return;
    let active = true;
    void readCampaignProductTitles(ids, fetcher).then(titles => {
      if (active) setCampaigns(current => current.map(item => {
        const scope = item.scope;
        const id = scope?.kind === 'products' && scope.productIds?.length === 1 ? scope.productIds[0] : undefined;
        return id && titles[id] ? { ...item, products: titles[id] } : item;
      }));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [page, shop?.storeId, campaignStatus, serverCampaigns, fetcher]);
  const refreshCampaignsAfterWrite = (pending: boolean) => {
    if (pending && shop?.storeId) confirmationPolling.current = { storeId: shop.storeId, until: Date.now() + 60_000 };
    setCampaignRefresh((value) => value + 1);
  };
  const notify = (message: string, tone: NonNullable<Toast>["tone"] = "notice") => {
    if (isEmbeddedAdmin()) showAdminMessage(app, message, tone);
    else setToast({ message, tone });
  };
  const editorBackGuard = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    const onPopState = () => {
      const next = readWorkspaceLocation(window.location.pathname);
      if ((next.page === 'dashboard' || next.page === 'campaigns') && editorBackGuard.current?.()) return;
      setLocation(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = (next: WorkspacePage, campaignId?: string) => {
    const href = workspaceHref(next, campaignId);
    if (typeof window !== "undefined" && window.location.pathname !== href) window.history.pushState(null, "", embeddedHref(href, window.location.search));
    setLocation(readWorkspaceLocation(href));
  };
  useEffect(() => {
    if (location.page !== 'discount-detail' || subscriptionStatus !== 'ready') return;
    let active = true;
    setDeepLinkStatus('loading');
    readCampaignByPlatformDiscount(location.platformDiscountId, fetcher).then((campaign) => {
      if (!active) return;
      if (verifiedStoreId.current && !keepCampaign(verifiedStoreId.current, campaign.id)) { setDeepLinkStatus('missing'); return; }
      campaignCacheReady.current = true;
      setServerCampaigns((items) => [campaign, ...items.filter((item) => item.id !== campaign.id)]);
      const adminCampaign = toAdminCampaign(campaign);
      setCampaigns((items) => [adminCampaign, ...items.filter((item) => item.id !== campaign.id)]);
      setEditorCampaign(adminCampaign);
      setCampaignStatus('ready');
      const href = workspaceHref('editor', campaign.id);
      window.history.replaceState(null, '', `${href}${window.location.search}${window.location.hash}`);
      setLocation(readWorkspaceLocation(href));
    }).catch(() => { if (active) setDeepLinkStatus('missing'); });
    return () => { active = false; };
  }, [fetcher, location, subscriptionStatus]);
  // A form and its revision must come from the same detail read. Polling the
  // list must neither replace a dirty form nor advance its expected revision.
  useEffect(() => {
    if (page !== 'editor') {
      setEditorCampaign(null);
      setEditorReadFailed(false);
      return;
    }
    const storeId = shop?.storeId;
    if (!editorReadId || !storeId || editorReadFailed) return;
    let active = true;
    readStartupResource(signal => readCampaign(editorReadId, fetcher, signal), () => active).then((campaign) => {
      if (!active || verifiedStoreId.current !== storeId || !keepCampaign(storeId, editorReadId)) return;
      if (campaign.id !== editorReadId || !Number.isInteger(campaign.revision) || campaign.revision < 1) throw new Error('Invalid campaign detail');
      const detail = toAdminCampaign(campaign);
      setEditorCampaign(detail);
      setServerCampaigns(items => items.map(item => item.id === editorReadId && item.revision <= campaign.revision ? campaign : item));
      setCampaigns(items => items.map(item => item.id === editorReadId && (item.revision ?? 0) <= campaign.revision
        ? { ...detail, products: item.revision === campaign.revision ? item.products : detail.products } : item));
    }).catch(() => { if (active) setEditorReadFailed(true); });
    return () => { active = false; };
  }, [fetcher, editorReadId, editorReadFailed, page, shop?.storeId]);
  const openEditor = (campaign?: Campaign) => {
    setEditorCampaign(null);
    setEditorReadFailed(false);
    navigate("editor", campaign?.id);
  };
  const saveCampaign = async (draft: Campaign, intent: 'draft' | 'publish' | 'update', context?: CampaignSaveContext) => {
    const storeId = shop?.storeId;
    if (!storeId || verifiedStoreId.current !== storeId) return;
    const action = context?.editorAction;
    const finishLoading = (intent === 'publish' || intent === 'update') && isEmbeddedAdmin() ? beginAdminLoading(app) : undefined;
    try {
      const original = serverCampaigns.find((campaign) => campaign.id === draft.id);
      const saved = await persistCampaign(toCampaignDraft(draft, original), draft.revision ?? (intent === 'update' ? original?.revision : undefined) ?? 0, fetcher, action);
      if (verifiedStoreId.current !== storeId) return;
      setServerCampaigns((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
      // A draft has no Function discount. Saving it with a schedule is therefore its first
      // publication; a future start remains scheduled and a current/past start is active.
      const publishDraftAfterSave = action ? action === 'enable' && saved.status === 'draft'
        : intent === 'publish' || (intent === 'update' && !original?.platformDiscountId && draft.status === 'Draft');
      // A rejected first publication can be retried against the draft we just saved.
      if (publishDraftAfterSave && intent === 'update') setEditorCampaign(previous =>
        previous?.id === saved.id && previous.revision === draft.revision ? { ...previous, revision: saved.revision } : previous);
      // Once creation succeeds, refresh must load this exact draft even if
      // the separate publication request times out or the tab is reloaded.
      const creating = publishDraftAfterSave && intent === 'publish';
      const href = workspaceHref('editor', saved.id);
      if (creating && window.location.pathname === workspaceHref('editor')) {
        window.history.replaceState(window.history.state, '', href + window.location.search + window.location.hash);
        campaignRecovery(browserStorage('sessionStorage'), storeId).clear();
      }
      let published = saved;
      if (publishDraftAfterSave) {
        try {
          published = await changeCampaignStatus(saved.id, 'active', saved.revision, fetcher);
        } catch (error) {
          if (creating && verifiedStoreId.current === storeId && window.location.pathname === href) {
            const item = toAdminCampaign(saved);
            setCampaigns(items => [item, ...items.filter(entry => entry.id !== item.id)]);
            setEditorCampaign(item);
            setLocation(readWorkspaceLocation(href));
          }
          throw error;
        }
      }
      if (verifiedStoreId.current !== storeId) return;
      campaignRecovery(browserStorage('sessionStorage'), storeId, intent === 'update' ? draft.id : undefined).clear();
      const pending = published.platformOperationState === 'pausing'
        || (published.platformOperationState === 'needs_reconciliation' && published.platformStatus === 'unverified');
      if (action) {
        const updated = toAdminCampaign(published);
        setCampaigns(items => [updated, ...items.filter(item => item.id !== updated.id)]);
        if (pending && action === 'enable') setActivationConfirmations(current => ({
          storeId, ids: [...new Set([...(current?.storeId === storeId ? current.ids : []), updated.id])],
        }));
        notify(wt(action === 'disable' ? pending ? 'pausePending' : 'campaignPaused'
          : pending ? 'activationPending' : 'campaignPublished'), pending ? 'notice' : 'success');
        refreshCampaignsAfterWrite(pending);
        navigate('dashboard');
        return;
      }
      const emptyDraft = intent === 'draft' && context?.emptyCollectionScope;
      notify(emptyDraft ? collectionScopeText(i18n.language, 'draftSaved') : pending ? wt('activationPending') : wt(intent === 'publish' ? 'published' : 'saved', { name: draft.name }), emptyDraft || pending ? 'notice' : 'success');
      refreshCampaignsAfterWrite(pending);
      navigate("dashboard");
    } catch (error) {
      if (verifiedStoreId.current !== storeId) return;
      const message = await campaignSaveErrorMessage(error, i18n.language ?? 'en', fetcher);
      if (verifiedStoreId.current === storeId) notify(wt(intent === 'publish' ? 'publishFailed' : intent === 'update' ? 'campaignUpdateFailed' : 'saveFailed', { error: message }), "error");
    } finally {
      finishLoading?.();
    }
  };
  const toggleCampaign = async (id: string) => {
    const existing = serverCampaigns.find((campaign) => campaign.id === id);
    if (!existing) { notify(wt('campaignMissing'), 'error'); return; }
    try {
      const next = existing.status === 'active' || existing.status === 'scheduled' ? 'paused' : 'active';
      const changed = await changeCampaignStatus(id, next, existing.revision, fetcher);
      const pending = changed.platformOperationState === 'pausing' || (changed.platformOperationState === 'needs_reconciliation' && changed.platformStatus === 'unverified');
      refreshCampaignsAfterWrite(pending);
      notify(wt(pending ? next === 'paused' ? 'pausePending' : 'activationPending' : next === 'paused' ? 'campaignPaused' : 'campaignPublished'), pending ? 'notice' : 'success');
    } catch (error) { notify(wt('statusChangeFailed', { error: (error as Error).message }), 'error'); }
  };
  const deleteCampaign = async (id: string) => {
    const existing = serverCampaigns.find((campaign) => campaign.id === id);
    if (!existing) { notify(wt('campaignMissing'), "error"); return; }
    try {
      const storeId = shop!.storeId;
      await removeCampaign(id, existing.revision, fetcher);
      if (verifiedStoreId.current !== storeId) return;
      forgetDeletedCampaigns(storeId, [id]);
      setCampaignRefresh((value) => value + 1);
      notify(wt('campaignDeleted'), "success");
    } catch (error) { notify(wt('campaignDeleteFailed', { error: (error as Error).message }), "error"); }
  };
  const batchCampaignAction: BatchHandler = async (ids, action, skippedActive = 0) => {
    const selected = ids.map(id => serverCampaigns.find(item => item.id === id)).filter((item): item is ServerCampaign => Boolean(item));
    if (!selected.length) return;
    const storeId = shop!.storeId;
    const controller = new AbortController();
    batchRead.current?.abort();
    batchRead.current = controller;
    const current = () => !controller.signal.aborted && verifiedStoreId.current === storeId;
    const messages: string[] = [];
    const failures: string[] = [];
    const conflicts: string[] = [];
    const activation = activationCopy(i18n.language);
    const copy = batchCopy(i18n.language);
    let succeeded = 0, skipped = skippedActive, pending = false, requiresPause = false;
    const failed = (id: string, message?: string, issue?: OfferIssue) => {
      const name = selected.find(item => item.id === id)?.name || id;
      const reason = issue ? offerIssueMessage(i18n.language, issue)
        : message === 'Campaign product scope overlaps another enabled campaign.' ? campaignText(i18n.language, 'coverageConflict')
        : message === 'Configured variant ownership is unverified.' ? copy.missing
        : !message || /revision has changed|already active|temporarily unavailable/i.test(message) ? copy.refresh
        : message;
      failures.push(name + ' · ' + reason);
    };
    try {
      // The list offers 50 rows. Each API call accepts at most 35. Keep
      // revisions from the confirmed selection and never replay a lost write.
      const limit = 35;
      for (let start = 0; start < selected.length && current(); start += limit) {
        const items = selected.slice(start, start + limit).map(({ id, revision }) => ({ id, revision }));
        if (action !== 'delete') {
          const results = await changeCampaignStatuses(action === 'activate' ? 'active' : 'paused', items, fetcher);
          if (!current()) return;
          const updates: ServerCampaign[] = [], confirming: string[] = [];
          for (const { id } of items) {
            const result = results.find(item => item.id === id);
            if (!result) { failed(id); continue; }
            if (result.outcome === (action === 'activate' ? 'activated' : 'paused')) succeeded++;
            else if (result.outcome === (action === 'activate' ? 'already_active' : 'already_paused')) skipped++;
            else if (result.outcome === (action === 'activate' ? 'activation_pending' : 'pausing')) {
              pending = true;
              if (action === 'activate' && result.campaign) confirming.push(result.campaign.id);
            } else if (action === 'activate' && result.outcome === 'conflict' && result.conflict) {
              conflicts.push(scopeConflictMessage(i18n.language, result.conflict));
              continue;
            } else { failed(id, result.message, result.offerIssue); continue; }
            if (result.campaign && !result.outcome.startsWith('already_')) updates.push(result.campaign);
          }
          if (updates.length) {
            // An expired campaign can return a new ID. The subsequent list
            // read also resolves whether the old record was retained.
            setServerCampaigns(previous => [...new Map([...previous, ...updates].map(item => [item.id, item])).values()]);
            setCampaigns(previous => [...new Map([...previous, ...updates.map(item => toAdminCampaign(item))].map(item => [item.id, item])).values()]);
          }
          if (confirming.length) setActivationConfirmations(previous => ({
            storeId, ids: [...new Set([...(previous?.storeId === storeId ? previous.ids : []), ...confirming])],
          }));
          continue;
        }
        const deletion = await deleteCampaigns(items, fetcher);
        if (!current()) return;
        const batch = deletion.batch && await waitForCampaignOperationBatch(deletion.batch.id, fetcher, { signal: controller.signal });
        if (!current()) return;
        const removed: string[] = [];
        for (const { id } of items) {
          const result = deletion.results.find(item => item.id === id);
          if (result?.outcome === 'requires_pause') { requiresPause = true; continue; }
          if (result?.outcome !== 'queued') { failed(id, result?.message); continue; }
          const operation = batch?.operations.find(item => item.campaignId === id);
          if (operation?.state === 'succeeded') removed.push(id);
          else if (operation?.state === 'requires_pause') requiresPause = true;
          else if (operation?.state === 'failed') failed(id, operation.lastError ?? undefined);
          else pending = true;
        }
        succeeded += removed.length;
        if (removed.length) forgetDeletedCampaigns(storeId, removed);
      }
    } catch (error) {
      if (!current()) return;
      failures.push(error instanceof Error ? error.message : copy.refresh);
    }
    if (!current()) return;
    if (action === 'delete') setCampaignRefresh(value => value + 1);
    else refreshCampaignsAfterWrite(pending);
    if (succeeded) messages.push(wt(action === 'delete' ? 'batchDeleted' : action === 'pause' ? 'batchPaused' : 'batchEnabled', { count: succeeded }));
    if (pending) messages.push(wt(action === 'delete' ? 'batchDeletePending' : action === 'pause' ? 'pausePending' : 'activationPending'));
    if (requiresPause) messages.push(wt('activeCampaignCannotDelete'));
    if (failures.length) messages.push(wt('batchFailed', { error: failures.join(' · ') }));
    if (conflicts.length) messages.push(activation.failed, ...conflicts);
    if (skipped) messages.push(action === 'activate' ? activation.skipped(skipped) : copy.skipped(skipped));
    if (messages.length) notify(messages.join(conflicts.length ? '\n' : ' '),
      conflicts.length || failures.length || requiresPause ? 'error' : pending ? 'notice' : 'success');
  };
  const isHome = page === "dashboard" || page === "campaigns";
  // The list timer is stopped in the editor. Revalidate on return, including
  // browser Back, without waiting for the next future boundary.
  const lastView = useRef({ page, campaignRefresh });
  useEffect(() => {
    const previous = lastView.current;
    lastView.current = { page, campaignRefresh };
    if (isHome && previous.campaignRefresh === campaignRefresh && (previous.page === 'editor' || previous.page === 'detail')) {
      setCampaignRefresh(value => value + 1);
    }
  }, [isHome, page, campaignRefresh]);
  const listTime = Date.now();
  const [currency, setCurrency] = useState<{ store: string; code: string } | null>(null);
  const needsCurrency = (isHome || page === 'detail') && campaigns.some(campaign =>
    campaign.tiers.some(tier => tier.discountType && !['none', 'percentage'].includes(tier.discountType)));
  const shopCurrency = currency?.store === shop?.storeId ? currency?.code : undefined;
  useEffect(() => {
    const store = shop?.storeId;
    if (!needsCurrency || !store || shopCurrency) return;
    const controller = new AbortController();
    fetcher('/api/quantity-breaks/markets', { credentials: 'same-origin', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        const code = data?.shopCurrencyCode;
        if (!controller.signal.aborted && typeof code === 'string' && /^[A-Z]{3}$/.test(code)) setCurrency({ store, code });
      }).catch(() => { /* Unknown currency must never be displayed as a guessed amount. */ });
    return () => controller.abort();
  }, [needsCurrency, shop?.storeId, shopCurrency, fetcher, campaignRefresh]);
  const languageControl = <AdminLanguageSelect value={i18n.language ?? DEFAULT_ADMIN_LOCALE} onChange={changeAdminLanguage} label={t('language')} />;
  const detailCampaign = location.campaignId ? campaigns.find((campaign) => campaign.id === location.campaignId) ?? null : null;
  const editorHasSnapshot = page === 'editor' && (!location.campaignId || Boolean(editing));
  const isIndependentPage = page === 'translations' || page === 'feedback';
  const usesCampaignLoadingFrame = !isIndependentPage && (isHome || page === 'editor' || page === 'detail' || page === 'discount-detail');
  const hasPageLoadError = (Boolean(editorReadId) && editorReadFailed) || subscriptionStatus === 'error' || shopStatus === 'error' || (needsCampaigns && campaignStatus === 'error');
  const identityReady = subscriptionStatus === 'ready' && shopStatus === 'ready';
  const retryStartupRegion = () => {
    if (editorReadFailed) setEditorReadFailed(false);
    else if (subscriptionStatus === 'error' || shopStatus === 'error') refreshStartup();
    else setCampaignRefresh((value) => value + 1);
  };
  const pageLoading = !hasPageLoadError && (subscriptionStatus === 'loading' || shopStatus === 'loading'
    || Boolean(editorReadId)
    || (creating && needsZone && !zoneReady)
    || needsCampaigns && !editorHasSnapshot && campaignStatus === 'loading'
    || page === 'discount-detail' && deepLinkStatus === 'loading');
  if (page === 'plan') return <QuantityBreaksPlan />;
  const notice = subscription?.access ? subscriptionNotice({
    validUntil: subscription.entitlement?.validUntil,
    nextValidFrom: subscription.entitlement?.nextDisplayFrom === undefined ? subscription.entitlement?.nextValidFrom : subscription.entitlement.nextDisplayFrom,
    nextValidUntil: subscription.entitlement?.nextDisplayUntil === undefined ? subscription.entitlement?.nextValidUntil : subscription.entitlement.nextDisplayUntil,
    timeZone: shopTimeZone && shopTimeZone.storeId === shop?.storeId ? shopTimeZone.value : null,
    locale: i18n.language,
    now: Date.now(),
  }) : null;
  const renewPlan = async () => {
    try {
      if (app?.config.appKey) openNativePackagePurchase(app);
      else {
        const { checkoutUrl } = await startSubscriptionCheckout(fetcher);
        window.location.assign(checkoutUrl);
      }
    } catch { notify(subscriptionText(i18n.language, 'checkoutError'), 'error'); }
  };
  return <div className={`${styles.appShell} ${styles.homeShell}`}>
    <main className={styles.main}>
      {notice && <div className={`${styles.collectionConflictNotice} ${notice.urgent ? styles.subscriptionNoticeUrgent : ''}`} role={notice.urgent ? 'alert' : 'status'}>
        <div className={styles.subscriptionNoticeCopy}><span>{subscriptionNoticeParts(notice.current, i18n.language ?? "en").map((part, index) => part.emphasized ? <strong key={index}>{part.text}</strong> : part.text)}{notice.next && <> {notice.next}</>}</span></div>
        <Button variant="secondary" onClick={() => { void renewPlan(); }}>{subscriptionText(i18n.language, 'renew')}</Button>
      </div>}
      {isHome && <Dashboard fetcher={fetcher} storeId={shop?.storeId} currency={shopCurrency} key={shop?.storeId ?? "unverified"} campaigns={identityReady ? campaigns.map((campaign) => activationConfirmations?.storeId === shop?.storeId && activationConfirmations?.ids.includes(campaign.id) ? { ...campaign, listStatus: 'Starting' } : advanceSchedule(campaign, listTime)) : []} onCreate={() => openEditor()} onEdit={openEditor} onBatchAction={batchCampaignAction} onStatusAction={toggleCampaign} languageControl={languageControl} refreshing={campaignRefreshing} onRefresh={() => { setCampaignRefreshing(true); setCampaignRefresh((value) => value + 1); }}
        loadState={hasPageLoadError ? 'error' : identityReady && campaignStatus === 'ready' ? 'ready' : 'loading'} onRetry={retryStartupRegion} />}
      {isIndependentPage && !identityReady && <header className={page === 'translations' ? styles.translationsHeader : styles.feedbackHeader}><div>{page === 'translations' ? <><span className={styles.eyebrow}>{t('translationTitle')}</span><p className={styles.feedbackContact}>{t('feedbackContact')}<a href="mailto:appideasbox@gmail.com">appideasbox@gmail.com</a></p></> : <h1>{t('feedbackTitle')}</h1>}</div><div className={styles.headerButtons}>{languageControl}</div></header>}
      {!isHome && usesCampaignLoadingFrame && pageLoading && <CampaignLoading />}
      {page === 'translations' && pageLoading && <TranslationsLoading />}
      {page === 'feedback' && pageLoading && <FeedbackBoardLoading />}
      {!isHome && hasPageLoadError && <div role="alert"><p>{startupLoadError(i18n.language)}</p><Button onClick={retryStartupRegion}>{t('retry')}</Button></div>}
      {!hasPageLoadError && identityReady && <>
        {page === 'editor' && !pageLoading && (editorHasSnapshot || campaignStatus === 'ready') && (!location.campaignId || editing
          ? <CampaignEditor hasPlatformDiscount={Boolean(serverCampaigns.find(row => row.id === editing?.id)?.platformDiscountId)} backGuard={editorBackGuard} shopTimeZone={shopTimeZone?.storeId === shop?.storeId ? shopTimeZone?.value ?? undefined : undefined} previewSessionKey={shop?.storeId} key={`${shop?.storeId ?? "unverified"}:${location.campaignId ?? "new"}`} campaign={editing} campaigns={campaigns} onCancel={() => navigate("dashboard")} onSave={saveCampaign} notify={notify} fetcher={fetcher} languageControl={languageControl} />
          : <div role="alert"><h1>{wt('campaignNotFound')}</h1><Button onClick={() => navigate("dashboard")}>{wt('backToCampaigns')}</Button></div>)}
        {campaignStatus === 'ready' && page === 'detail' && (detailCampaign
          ? <CampaignDetail currency={shopCurrency} campaign={detailCampaign} onEdit={() => openEditor(detailCampaign)} onBack={() => navigate('dashboard')} />
          : <div role="alert"><h1>{wt('campaignNotFound')}</h1><Button onClick={() => navigate('dashboard')}>{wt('backToCampaigns')}</Button></div>)}
        {page === 'discount-detail' && deepLinkStatus === 'missing' && <div role="alert"><h1>{wt('campaignNotFound')}</h1><p>{wt('campaignMissing')}</p><Button onClick={() => navigate('dashboard')}>{wt('backToCampaigns')}</Button></div>}
        {page === "translations" && <Translations key={shop?.storeId ?? "unverified"} shopId={shop?.storeId ?? null} notify={notify} fetcher={fetcher} languageControl={languageControl} />}
        {page === 'feedback' && <FeedbackBoard key={shop?.storeId} fetcher={fetcher} notify={notify} languageControl={languageControl} />}
      </>}
      {page === "not-found" && <div role="alert"><h1>{t('404')}</h1><Button onClick={() => navigate("dashboard")}>{wt('backToOverview')}</Button></div>}
    </main>
    <ToastRegion toast={toast} onClose={() => setToast(null)} />
  </div>;
}
function CampaignLoading() {
  const { t } = useTranslation();
  return <div className={styles.loadingFrame} role="status"><div className={styles.loadingFrameCards}><span /><span /><span /><span /></div><p>{t('loadingCampaigns')}</p></div>;
}

export function Dashboard({ fetcher = fetch, storeId, currency, campaigns, onCreate, onEdit, onBatchAction, languageControl, loadState = 'ready', onRetry, onRefresh, refreshing = false }: { fetcher?: typeof fetch; storeId?: string; currency?: string; campaigns: Campaign[]; onCreate: () => void; onEdit: (campaign: Campaign) => void; onBatchAction: BatchHandler; onStatusAction?: (id: string) => Promise<void>; languageControl?: React.ReactNode; loadState?: 'loading' | 'ready' | 'error'; onRetry?: () => void; onRefresh?: () => void; refreshing?: boolean }) {
  const { t, i18n } = useTranslation();
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);
  const [searchVersion, setSearchVersion] = useState(0);
  const setupGuide = themeSetupGuideText(i18n.language);
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const [metricFilter, setMetricFilter] = useState<Campaign['listStatus'] | 'All'>('All');
  const count = (status: CampaignStatus) => campaigns.filter((campaign) => normalizedListStatus(campaign) === status).length;
  const listCampaigns = campaigns.map((campaign) => ({ ...campaign, products: campaignProductsLabel(campaign, i18n.language), listStatus: normalizedListStatus(campaign) }));
  return <div className={styles.homeContent}>
    <ThemeSetupGuide storeId={storeId} language={i18n.language} onOpenGuide={() => setSetupGuideOpen(true)} />
    <header className={styles.homePageHeader}><div><h1>{t('campaignTitle')}</h1><p className={styles.feedbackContact}>{t('feedbackContact')}<a href="mailto:appideasbox@gmail.com">appideasbox@gmail.com</a></p></div><div className={styles.headerButtons}>{languageControl}{onRefresh && <button type="button" data-refresh-campaigns className={styles.translationRefreshButton} disabled={refreshing || loadState !== 'ready'} aria-busy={refreshing} aria-label={t('translationRefresh')} title={t('translationRefresh')} onClick={() => { setSearchVersion(v => v + 1); onRefresh(); }}><RefreshCw size={14} aria-hidden="true" /><span>{t(refreshing ? 'translationRefreshing' : 'translationRefresh')}</span></button>}<button type="button" className={styles.themeSetupGuideButton} onClick={() => setSetupGuideOpen(true)}>{setupGuide.setupGuide}</button><Button disabled={loadState !== 'ready'} onClick={onCreate}>{t('createCampaign')}</Button></div></header>
    {loadState === 'loading' && <CampaignLoading />}
    {loadState === 'error' && <div role="alert"><p>{startupLoadError(i18n.language)}</p><Button onClick={onRetry}>{t('retry')}</Button></div>}
    {loadState === 'ready' && <><section className={styles.overviewSurface} aria-label={t('overview')}><div className={styles.metricGrid}><Metric value={String(count("Active"))} label={wt('activeCampaigns')} onClick={() => setMetricFilter('Active')} /><Metric value={String(count("Scheduled"))} label={wt('scheduledCampaigns')} onClick={() => setMetricFilter('Scheduled')} /><Metric value={String(count("Ended"))} label={endedCampaignsLabel(i18n.language)} onClick={() => setMetricFilter('Ended')} /><Metric value={String(campaigns.length)} label={wt('allCampaigns')} onClick={() => setMetricFilter('All')} /></div></section>
    <CampaignListBatchOnly searchVersion={searchVersion} fetcher={fetcher} currency={currency} campaigns={listCampaigns} status={metricFilter} setStatus={setMetricFilter} onEdit={onEdit} onBatchAction={onBatchAction} /></>}
    {setupGuideOpen && <ThemeSetupGuideDialog language={i18n.language} onClose={() => setSetupGuideOpen(false)} />}
  </div>;
}
function Metric({ value, label, detail, onClick }: { value: string; label: string; detail?: string; onClick?: () => void }) { return <button type="button" className={`${styles.metric} ${onClick ? styles.metricClickable : ''}`} onClick={onClick}><span>{label}</span>{detail && <small>{detail}</small>}<strong>{value}</strong></button>; }

function CombinationList({ campaign, text }: { campaign: Campaign; text: (key: Parameters<typeof campaignText>[1]) => string }) {
  const combinations = [
    campaign.combineProduct && text('otherProductDiscounts'),
    campaign.combineOrder && text('orderDiscounts'),
    campaign.combineShipping && text('shippingDiscounts'),
  ].filter(Boolean) as string[];
  return combinations.length ? <>{combinations.map((label) => <span key={label}>{label}</span>)}</> : <span>{text('neverCombine')}</span>;
}


function CampaignListBatchOnly({ searchVersion, fetcher, currency, campaigns, status, setStatus, onEdit, onBatchAction }: { searchVersion: number; fetcher: typeof fetch; currency?: string; campaigns: Campaign[]; status: Campaign['listStatus'] | 'All'; setStatus: (status: Campaign['listStatus'] | 'All') => void; onEdit: (campaign: Campaign) => void; onBatchAction: BatchHandler }) {
  const { t, i18n } = useTranslation();
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const ct = (key: Parameters<typeof campaignText>[1]) => campaignText(i18n.language, key);
  const [query, setQuery] = useState('');
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingBatch, setPendingBatch] = useState<'activate' | 'pause' | 'delete' | null>(null);
  const [runningBatch, setRunningBatch] = useState<{ ids: string[]; action: 'activate' | 'pause' | 'delete' } | null>(null);
  const batchLock = useRef(false);
  const submittingBatch = runningBatch !== null;
  const displayStatus = (campaign: Campaign): CampaignStatus => runningBatch?.ids.includes(campaign.id) && runningBatch.action !== 'delete' ? runningBatch.action === 'activate' ? 'Starting' : 'Pausing' : campaign.listStatus ?? 'Ended';
  const rowBusy = (campaign: Campaign) => ['Starting', 'Pausing'].includes(displayStatus(campaign));
  const confirmBatch = () => {
    if (batchLock.current || !pendingBatch) return;
    const action = pendingBatch;
    const ids = action === 'activate' ? activationIds : selectedPageIds;
    if (!ids.length || selectedPageIds.length !== selectedIds.size) { setPendingBatch(null); return; }
    batchLock.current = true;
    setRunningBatch({ ids, action });
    setPendingBatch(null);
    void onBatchAction(ids, action, action === 'activate' ? skippedActive : 0).finally(() => {
      batchLock.current = false;
      setRunningBatch(null);
      setSelectedIds(new Set());
    });
  };
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreSearchFocus = useRef(false);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  // Multi-product names are needed only when searching. Keep the localized
  // count in the table and load titles once per distinct set of IDs.
  const searchIds = searchOpen && deferredQuery ? JSON.stringify([...new Set(campaigns.flatMap(({scope}) =>
    scope?.kind === 'products' && scope.productIds && scope.productIds.length > 1 ? scope.productIds : []))].sort()) : '[]';
  const [index, setIndex] = useState<{ version: number; ids: string; titles: Record<string, string>; failed?: boolean }>();
  const loadingTitles = searchIds !== '[]' && (index?.ids !== searchIds || index.version !== searchVersion);
  useEffect(() => {
    if (!loadingTitles) return;
    let active = true;
    const controller = new AbortController();
    void readCampaignProductTitles(JSON.parse(searchIds), fetcher, controller.signal).then(titles => {
      if (active) setIndex({ version: searchVersion, ids: searchIds, titles });
    }).catch(() => {
      if (active) setIndex({ version: searchVersion, ids: searchIds, titles: {}, failed: true });
    });
    return () => { active = false; controller.abort(); };
  }, [searchIds, fetcher, loadingTitles, searchVersion]);
  const filtered = useMemo(() => campaigns.filter((campaign) =>
    (status === 'All' || campaign.listStatus === status)
      && (!deferredQuery || `${campaign.name} ${campaign.discountName ?? ''} ${campaign.products}`.toLowerCase().includes(deferredQuery)
        || (!loadingTitles && index?.ids === searchIds && campaign.scope?.kind === 'products'
          && campaign.scope.productIds?.some(id => index.titles[id]?.toLowerCase().includes(deferredQuery)))),
  ), [campaigns, deferredQuery, status, index, searchIds, loadingTitles]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageIds = pageItems.filter((campaign) => !rowBusy(campaign)).map((campaign) => campaign.id);
  // Share the exact selection between the confirmation, busy rows and write.
  // A scheduled campaign still needs an explicit start-now request.
  const selectedRows = pageItems.filter(item => selectedIds.has(item.id) && !rowBusy(item));
  const selectedPageIds = selectedRows.map(item => item.id);
  const activationIds = selectedRows.filter(item => item.listStatus !== 'Active').map(item => item.id);
  const skippedActive = selectedPageIds.length - activationIds.length;
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const toggleSelected = (id: string) => setSelectedIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const togglePage = () => setSelectedIds((current) => {
    const next = new Set(current);
    if (allPageSelected) pageIds.forEach((id) => next.delete(id)); else pageIds.forEach((id) => next.add(id));
    return next;
  });
  const closeSearch = () => { setQuery(''); restoreSearchFocus.current = true; setSearchOpen(false); };
  useEffect(() => {
    if (!searchOpen && restoreSearchFocus.current) {
      searchTriggerRef.current?.focus();
      restoreSearchFocus.current = false;
    }
  }, [searchOpen]);
  useEffect(() => { setPage(1); }, [deferredQuery, status, pageSize]);
  useEffect(() => {
    setSelectedIds(new Set());
    setPendingBatch(null);
  }, [status, query, deferredQuery, currentPage, pageSize]);
  // Also invalidate a pending confirmation if a background refresh removes
  // a selected row from this page or makes it unavailable for bulk actions.
  useEffect(() => {
    if (submittingBatch) return;
    if (selectedPageIds.length !== selectedIds.size) {
      setSelectedIds(new Set());
      setPendingBatch(null);
    } else if (pendingBatch === 'activate' && !activationIds.length) {
      setPendingBatch(null);
    }
  }, [selectedPageIds.length, selectedIds.size, activationIds.length, pendingBatch, submittingBatch]);
  const selectedCount = selectedIds.size;
  const collectionIssues = campaigns.filter((campaign) => campaign.status === 'Active' && campaign.scope?.kind === 'collections' && campaign.collectionConflict?.state === 'conflict');

  return <section className={styles.campaignSurface} id="campaigns" aria-label={t('campaignList')} aria-busy={submittingBatch}>
    {collectionIssues.length > 0 && <div className={`${styles.collectionConflictNotice} ${styles.collectionIssueNotice}`} role="alert">{collectionIssues.map((campaign) => `${campaign.name}: ${campaignText(i18n.language, 'coverageConflict')}`).join(' · ')}</div>}
    <div className={styles.campaignToolbar}>{searchOpen
      ? <div className={styles.campaignSearch}><label className={styles.srOnly} htmlFor="campaign-search">{wt('searchCampaigns')}</label><input id="campaign-search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={wt('searchPlaceholder')} /><button type="button" onClick={closeSearch}>{t('cancel')}</button></div>
      : <><div className={styles.campaignTabs} role="group" aria-label={wt('filterStatus')}>{(['All', 'Active', 'Scheduled', 'Ended', 'Draft'] as const).map((tab) => <button type="button" aria-pressed={status === tab} key={tab} className={status === tab ? styles.campaignTabActive : ''} onClick={() => setStatus(tab)}>{tab === 'All' ? wt('allCampaigns') : wt(`status${tab}` as Parameters<typeof workspaceText>[1])}</button>)}</div><button type="button" ref={searchTriggerRef} className={styles.searchTrigger} aria-label={wt('searchCampaigns')} title={wt('searchCampaigns')} onClick={() => setSearchOpen(true)}><Search size={16} strokeWidth={2} aria-hidden="true" /></button></>}
    </div>
    {selectedCount > 0 && <div className={styles.bulkToolbar} role="toolbar"><span>{wt('selectedCampaigns', { count: selectedCount })}</span><button type="button" disabled={submittingBatch || !activationIds.length} title={!submittingBatch && !activationIds.length ? wt('statusActive') : undefined} onClick={() => setPendingBatch('activate')}>{runningBatch?.action === 'activate' ? wt('statusStarting') : wt('enable')}</button><button type="button" disabled={submittingBatch} onClick={() => setPendingBatch('pause')}>{runningBatch?.action === 'pause' ? wt('statusPausing') : wt('pause')}</button><button type="button" className={styles.bulkDanger} disabled={submittingBatch} onClick={() => setPendingBatch('delete')}>{wt('deleteAction')}</button><button type="button" disabled={submittingBatch} onClick={() => setSelectedIds(new Set())}>{wt('clearSelection')}</button></div>}
    {!loadingTitles && index?.ids === searchIds && index.failed && <div role="alert">{startupLoadError(i18n.language)} <Button variant="secondary" onClick={() => setIndex(undefined)}>{t('retry')}</Button></div>}
    {loadingTitles && !filtered.length ? <CampaignLoading /> : filtered.length ? <>
      <div className={styles.campaignTableScroll}><table className={styles.homeCampaignTable}><colgroup><col className={styles.listCheckCol} /><col className={styles.listCampaignCol} /><col className={styles.listDiscountNameCol} /><col className={styles.listProductsCol} /><col className={styles.listTiersCol} /><col className={styles.listStatusCol} /><col className={styles.listDateCol} /><col className={styles.listDateCol} /><col className={styles.listCombinationsCol} /></colgroup><thead><tr><th scope="col" className={styles.checkboxColumn}><input type="checkbox" aria-label={wt('selectAllCampaigns')} disabled={submittingBatch} checked={allPageSelected} onChange={togglePage} /></th><th scope="col">{wt('campaign')}</th><th scope="col">{wt('discountName')}</th><th scope="col">{wt('products')}</th><th scope="col">{wt('tiers')}</th><th scope="col">{wt('status')}</th><th scope="col">{wt('startTime')}</th><th scope="col">{wt('endTime')}</th><th scope="col">{wt('combinableDiscounts')}</th></tr></thead><tbody>{pageItems.map((campaign) => <tr key={campaign.id} onClick={() => { if (!submittingBatch && !rowBusy(campaign)) onEdit(campaign); }}><td className={styles.checkboxColumn} onClick={(event) => event.stopPropagation()}><input type="checkbox" aria-label={wt('selectCampaign', { name: campaign.name })} disabled={submittingBatch || rowBusy(campaign)} checked={selectedIds.has(campaign.id)} onChange={() => toggleSelected(campaign.id)} /></td><td><a href={workspaceHref('editor', campaign.id)} className={styles.campaignName} aria-disabled={submittingBatch || rowBusy(campaign)} onClick={(event) => { event.stopPropagation(); if (submittingBatch || rowBusy(campaign)) { event.preventDefault(); return; } if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onEdit(campaign); } }}>{campaign.name}</a></td><td>{campaign.discountName || campaign.name}</td><td>{campaign.products}</td><td className={styles.tierCell}>{formatTierRows(campaign.tiers, i18n.language, currency).map((row) => <span key={row}>{row}</span>)}</td><td><StatusPill status={displayStatus(campaign)} /></td><td>{formatCampaignDateTime(campaign.startsAt, i18n.language, campaign.timeZone)}</td><td>{formatCampaignDateTime(campaign.endsAt, i18n.language, campaign.timeZone)}</td><td className={styles.combinationCell}><CombinationList campaign={campaign} text={ct} /></td></tr>)}</tbody></table></div>
      <div className={styles.mobileCampaignList}>{pageItems.map((campaign) => <article key={campaign.id} className={styles.mobileCampaignCard} onClick={() => { if (!submittingBatch && !rowBusy(campaign)) onEdit(campaign); }}><header><div><input type="checkbox" aria-label={wt('selectCampaign', { name: campaign.name })} disabled={submittingBatch || rowBusy(campaign)} checked={selectedIds.has(campaign.id)} onClick={(event) => event.stopPropagation()} onChange={() => toggleSelected(campaign.id)} /><a href={workspaceHref('editor', campaign.id)} className={styles.campaignName} aria-disabled={submittingBatch || rowBusy(campaign)} onClick={(event) => { event.stopPropagation(); event.preventDefault(); if (!submittingBatch && !rowBusy(campaign)) onEdit(campaign); }}>{campaign.name}</a></div><StatusPill status={displayStatus(campaign)} /></header><dl><div><dt>{wt('discountName')}</dt><dd>{campaign.discountName || campaign.name}</dd></div><div><dt>{wt('products')}</dt><dd>{campaign.products}</dd></div><div><dt>{wt('tiers')}</dt><dd>{formatTierRows(campaign.tiers, i18n.language, currency).map((row) => <span key={row}>{row}</span>)}</dd></div><div><dt>{wt('startTime')}</dt><dd>{formatCampaignDateTime(campaign.startsAt, i18n.language, campaign.timeZone)}</dd></div><div><dt>{wt('endTime')}</dt><dd>{formatCampaignDateTime(campaign.endsAt, i18n.language, campaign.timeZone)}</dd></div><div><dt>{wt('combinableDiscounts')}</dt><dd className={styles.combinationCell}><CombinationList campaign={campaign} text={ct} /></dd></div></dl></article>)}</div>
      <footer className={styles.pagination}><span>{wt('pageRange', { from: (currentPage - 1) * pageSize + 1, to: Math.min(currentPage * pageSize, filtered.length), total: filtered.length })}</span><label>{wt('rowsPerPage')} <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label><button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{wt('previous')}</button><button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>{wt('next')}</button></footer>
    </> : <div className={styles.homeEmpty}><strong>{campaigns.length ? wt('noMatch') : t('noCampaigns')}</strong><p>{campaigns.length ? wt('tryAnother') : t('createFirst')}</p>{campaigns.length > 0 && <Button variant="secondary" onClick={() => { setQuery(''); setStatus('All'); setSearchOpen(false); }}>{wt('clearFilters')}</Button>}</div>}
    {pendingBatch && <ConfirmBatch action={pendingBatch} count={pendingBatch === 'activate' ? activationIds.length : selectedCount} skippedActive={skippedActive} submitting={submittingBatch} onClose={() => { if (!submittingBatch) setPendingBatch(null); }} requiresDisable={campaigns.some((campaign) => selectedIds.has(campaign.id) && ['Active', 'Scheduled', 'Pausing', 'Starting', 'Unverified'].includes(displayStatus(campaign)))} onConfirm={confirmBatch} />}
  </section>;
}

function CampaignList({ campaigns, onCreate, onEdit, onBatchAction, onStatusAction }: { campaigns: Campaign[]; onCreate: () => void; onEdit: (campaign: Campaign) => void; onBatchAction: (ids: string[], action: 'activate' | 'pause' | 'delete') => Promise<void>; onStatusAction: (id: string) => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const ct = (key: Parameters<typeof campaignText>[1]) => campaignText(i18n.language, key);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Campaign['listStatus'] | "All">("All");
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingBatch, setPendingBatch] = useState<'activate' | 'pause' | 'delete' | null>(null);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [pendingStatusCampaign, setPendingStatusCampaign] = useState<Campaign | null>(null);
  const [submittingStatus, setSubmittingStatus] = useState(false);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreSearchFocus = useRef(false);
  useEffect(() => {
    if (!searchOpen && restoreSearchFocus.current) {
      searchTriggerRef.current?.focus();
      restoreSearchFocus.current = false;
    }
  }, [searchOpen]);
  const closeSearch = () => { setQuery(""); restoreSearchFocus.current = true; setSearchOpen(false); };
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const filtered = useMemo(() => campaigns.filter((campaign) => (status === "All" || campaign.listStatus === status) && (!deferredQuery || `${campaign.name} ${campaign.products}`.toLowerCase().includes(deferredQuery))), [campaigns, deferredQuery, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageIds = pageItems.map((campaign) => campaign.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const toggleSelected = (id: string) => setSelectedIds((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const togglePage = () => setSelectedIds((current) => { const next = new Set(current); if (allPageSelected) pageIds.forEach((id) => next.delete(id)); else pageIds.forEach((id) => next.add(id)); return next; });
  const selectedCount = selectedIds.size;
  const displayStatus = (campaign: Campaign) => campaign.listStatus ?? (campaign.status === 'Active' ? 'Active' : campaign.status === 'Scheduled' ? 'Scheduled' : 'Ended');
  useEffect(() => { setPage(1); }, [deferredQuery, status, pageSize]);
  useEffect(() => { setSelectedIds((current) => new Set([...current].filter((id) => campaigns.some((campaign) => campaign.id === id)))); }, [campaigns]);
  const collectionIssues = campaigns.filter((campaign) => campaign.status === 'Active' && campaign.scope?.kind === 'collections' && campaign.collectionConflict?.state === 'conflict');
  return <section className={styles.campaignSurface} id="campaigns" aria-label={t('campaignList')}>{collectionIssues.length > 0 && <div className={`${styles.collectionConflictNotice} ${styles.collectionIssueNotice}`} role="alert">{collectionIssues.map((campaign) => `${campaign.name}: ${campaignText(i18n.language, 'coverageConflict')}`).join(' · ')}</div>}
    <div className={styles.campaignToolbar}>{searchOpen ? <div className={styles.campaignSearch}><label className={styles.srOnly} htmlFor="campaign-search">{wt('searchCampaigns')}</label><input id="campaign-search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={wt('searchPlaceholder')} /><button type="button" onClick={closeSearch}>{t('cancel')}</button></div> : <><div className={styles.campaignTabs} role="group" aria-label={wt('filterStatus')}>{(["All", "Active", "Scheduled", "Ended"] as const).map((tab) => <button type="button" aria-pressed={status === tab} key={tab} className={status === tab ? styles.campaignTabActive : ""} onClick={() => setStatus(tab)}>{tab === 'All' ? wt('allCampaigns') : wt(`status${tab}` as Parameters<typeof workspaceText>[1])}</button>)}</div><button type="button" ref={searchTriggerRef} className={styles.searchTrigger} aria-label={wt('searchCampaigns')} title={wt('searchCampaigns')} onClick={() => setSearchOpen(true)}><Search size={16} strokeWidth={2} aria-hidden="true" /></button></>}</div>
    {selectedCount > 0 && <div className={styles.bulkToolbar} role="toolbar"><span>{wt('selectedCampaigns', { count: selectedCount })}</span><button type="button" onClick={() => setPendingBatch('activate')}>{wt('enable')}</button><button type="button" onClick={() => setPendingBatch('pause')}>{wt('pause')}</button><button type="button" className={styles.bulkDanger} onClick={() => setPendingBatch('delete')}>{wt('deleteAction')}</button><button type="button" onClick={() => setSelectedIds(new Set())}>{wt('clearSelection')}</button></div>}
    {filtered.length ? <><div className={styles.campaignTableScroll}><table className={styles.homeCampaignTable}><colgroup><col className={styles.listCheckCol} /><col className={styles.listCampaignCol} /><col className={styles.listProductsCol} /><col className={styles.listTiersCol} /><col className={styles.listStatusCol} /><col className={styles.listDateCol} /><col className={styles.listDateCol} /><col className={styles.listCombinationsCol} /><col className={styles.listStatusCol} /></colgroup><thead><tr><th scope="col" className={styles.checkboxColumn}><input type="checkbox" aria-label={wt('selectAllCampaigns')} checked={allPageSelected} onChange={togglePage} /></th><th scope="col">{wt('campaign')}</th><th scope="col">{wt('products')}</th><th scope="col">{wt('tiers')}</th><th scope="col">{wt('status')}</th><th scope="col">{wt('startTime')}</th><th scope="col">{wt('endTime')}</th><th scope="col">{wt('combinableDiscounts')}</th><th scope="col">{wt('actions')}</th></tr></thead><tbody>{pageItems.map((campaign) => <tr key={campaign.id} onClick={() => onEdit(campaign)}><td className={styles.checkboxColumn} onClick={(event) => event.stopPropagation()}><input type="checkbox" aria-label={wt('selectCampaign', { name: campaign.name })} checked={selectedIds.has(campaign.id)} onChange={() => toggleSelected(campaign.id)} /></td><td><a href={workspaceHref('editor', campaign.id)} className={styles.campaignName} onClick={(event) => { event.stopPropagation(); if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onEdit(campaign); } }}>{campaign.name}</a></td><td>{campaign.products}</td><td className={styles.tierCell}>{formatTierRows(campaign.tiers, i18n.language).map((row) => <span key={row}>{row}</span>)}</td><td><StatusPill status={campaign.listStatus ?? 'Ended'} /></td><td>{formatCampaignDateTime(campaign.startsAt, i18n.language, campaign.timeZone)}</td><td>{formatCampaignDateTime(campaign.endsAt, i18n.language, campaign.timeZone)}</td><td className={styles.combinationCell}><CombinationList campaign={campaign} text={ct} /></td><td onClick={(event) => event.stopPropagation()}><Button variant="secondary" disabled={submittingStatus} onClick={() => setPendingStatusCampaign(campaign)}>{['Active', 'Scheduled'].includes(displayStatus(campaign)) ? wt('pause') : wt('enable')}</Button></td></tr>)}</tbody></table></div><div className={styles.mobileCampaignList}>{pageItems.map((campaign) => <article key={campaign.id} className={styles.mobileCampaignCard} onClick={() => onEdit(campaign)}><header><div><input type="checkbox" aria-label={wt('selectCampaign', { name: campaign.name })} checked={selectedIds.has(campaign.id)} onClick={(event) => event.stopPropagation()} onChange={() => toggleSelected(campaign.id)} /><a href={workspaceHref('editor', campaign.id)} className={styles.campaignName} onClick={(event) => { event.stopPropagation(); event.preventDefault(); onEdit(campaign); }}>{campaign.name}</a></div><StatusPill status={campaign.listStatus ?? 'Ended'} /></header><dl><div><dt>{wt('products')}</dt><dd>{campaign.products}</dd></div><div><dt>{wt('tiers')}</dt><dd>{formatTierRows(campaign.tiers, i18n.language).map((row) => <span key={row}>{row}</span>)}</dd></div><div><dt>{wt('startTime')}</dt><dd>{formatCampaignDateTime(campaign.startsAt, i18n.language, campaign.timeZone)}</dd></div><div><dt>{wt('endTime')}</dt><dd>{formatCampaignDateTime(campaign.endsAt, i18n.language, campaign.timeZone)}</dd></div><div><dt>{wt('combinableDiscounts')}</dt><dd className={styles.combinationCell}><CombinationList campaign={campaign} text={ct} /></dd></div></dl><div onClick={(event) => event.stopPropagation()}><Button variant="secondary" disabled={submittingStatus} onClick={() => setPendingStatusCampaign(campaign)}>{['Active', 'Scheduled'].includes(displayStatus(campaign)) ? wt('pause') : wt('enable')}</Button></div></article>)}</div><footer className={styles.pagination}><span>{wt('pageRange', { from: (currentPage - 1) * pageSize + 1, to: Math.min(currentPage * pageSize, filtered.length), total: filtered.length })}</span><label>{wt('rowsPerPage')} <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label><button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{wt('previous')}</button><button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>{wt('next')}</button></footer></> : <div className={styles.homeEmpty}><strong>{campaigns.length ? wt('noMatch') : t('noCampaigns')}</strong><p>{campaigns.length ? wt('tryAnother') : t('createFirst')}</p>{campaigns.length > 0 && <Button variant="secondary" onClick={() => { setQuery(""); setStatus("All"); setSearchOpen(false); }}>{wt('clearFilters')}</Button>}</div>}
    {pendingBatch && <ConfirmBatch action={pendingBatch} count={selectedCount} submitting={submittingBatch} requiresDisable={campaigns.some(item => selectedIds.has(item.id) && ['Active', 'Scheduled', 'Pausing', 'Starting', 'Unverified'].includes(item.listStatus ?? item.status))} onClose={() => { if (!submittingBatch) setPendingBatch(null); }} onConfirm={() => { if (submittingBatch) return; setSubmittingBatch(true); void onBatchAction([...selectedIds], pendingBatch).finally(() => { setSubmittingBatch(false); setPendingBatch(null); setSelectedIds(new Set()); }); }} />}
    {pendingStatusCampaign && <ConfirmCampaignStatus campaign={pendingStatusCampaign} submitting={submittingStatus} onClose={() => { if (!submittingStatus) setPendingStatusCampaign(null); }} onConfirm={() => { if (submittingStatus) return; setSubmittingStatus(true); void onStatusAction(pendingStatusCampaign.id).finally(() => { setSubmittingStatus(false); setPendingStatusCampaign(null); }); }} />}</section>;
}

function CampaignDetail({ currency, campaign, onEdit, onBack }: { currency?: string; campaign: Campaign; onEdit: () => void; onBack: () => void }) {
  const { i18n } = useTranslation();
  const wt = (key: Parameters<typeof workspaceText>[1]) => workspaceText(i18n.language, key);
  const ct = (key: Parameters<typeof campaignText>[1]) => campaignText(i18n.language, key);
  const scopeLabel = campaign.scope?.kind === 'products' ? ct('specificProducts') : campaign.scope?.kind === 'collections' ? ct('productCollections') : campaignProductsLabel(campaign, i18n.language);
  const combinations = [campaign.combineOrder && ct('orderDiscounts'), campaign.combineShipping && ct('shippingDiscounts')].filter(Boolean).join(' · ') || ct('neverCombine');
  const isChinese = i18n.language.toLowerCase().startsWith('zh');
  const layoutName = (value: string) => isChinese ? ({ stacked: '纵向', horizontal: '横向', grid: '网格', list: '列表' } as Record<string, string>)[value] ?? value : value;
  return <section className={styles.campaignSurface} aria-labelledby="campaign-detail-title">
    <div className={styles.homePageHeader}><div><span className={styles.eyebrow}>{wt('campaign')}</span><h1 id="campaign-detail-title">{campaign.name}</h1></div><div className={styles.headerButtons}><Button variant="secondary" onClick={onBack}>{wt('backToCampaigns')}</Button><Button onClick={onEdit}>{wt('edit')}</Button></div></div>
    <dl className={styles.detailGrid}><div><dt>{wt('status')}</dt><dd><StatusPill status={campaign.status} /></dd></div><div><dt>{ct('productScope')}</dt><dd>{scopeLabel} · {campaignProductsLabel(campaign, i18n.language)}</dd></div><div><dt>{wt('startTime')}</dt><dd>{formatCampaignDateTime(campaign.startsAt, i18n.language, campaign.timeZone)}</dd></div><div><dt>{wt('endTime')}</dt><dd>{formatCampaignDateTime(campaign.endsAt, i18n.language, campaign.timeZone)}</dd></div></dl>
    <div className={styles.detailSection}><h2>{ct('ruleSummary')}</h2><ol className={styles.detailTiers}>{campaign.tiers.map((tier, index) => <li key={tier.tierId ?? index}><span>{tier.label || `${ct('quantity')} ${tier.quantity}`}</span><strong>{formatTierSummary([tier], i18n.language, currency)}</strong></li>)}</ol></div>
    <div className={styles.detailSection}><h2>{ct('settings')}</h2><dl className={styles.detailGrid}><div><dt>{ct('otherProductDiscounts')}</dt><dd>{combinations}</dd></div></dl></div>
    {campaign.widget && <div className={styles.detailSection}><h2>{ct('style')}</h2><dl className={styles.detailGrid}><div><dt>PC</dt><dd>{layoutName(campaign.widget?.layout)}</dd></div><div><dt>Mobile</dt><dd>{layoutName(campaign.widget.mobile?.layout ?? campaign.widget.layout)}</dd></div><div><dt>{ct('offerBar')}</dt><dd>{campaign.widget.badgePosition === 'corner' ? (isChinese ? '右上角' : 'Corner') : (isChinese ? '副标题下方' : 'Below subtitle')}</dd></div></dl></div>}
  </section>;
}

function ConfirmBatch({ action, count, skippedActive = 0, submitting, requiresDisable = false, onClose, onConfirm }: { action: 'activate' | 'pause' | 'delete'; count: number; skippedActive?: number; submitting: boolean; requiresDisable?: boolean; onClose: () => void; onConfirm: () => void }) {
  const { t, i18n } = useTranslation();
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const title = wt(action === 'delete' ? 'batchDeleteTitle' : action === 'pause' ? 'batchPauseTitle' : 'batchEnableTitle');
  if (action === 'delete' && requiresDisable) {
    const content = wt('activeCampaignCannotDelete');
    return <BridgeConfirmation title={title} content={content} type="warn" onCancel={onClose} onConfirm={onClose}
      fallback={<div className={styles.modalScrim} role="presentation"><div className={styles.modal} role="dialog" aria-modal="true">
        <h2>{title}</h2><p>{content}</p><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button>
      </div></div>} />;
  }
  const content = action === 'activate' && skippedActive
    ? activationCopy(i18n.language).confirm(count, skippedActive)
    : wt(action === 'delete' ? 'batchDeleteBody' : action === 'pause' ? 'batchPauseBody' : 'batchEnableBody', { count });
  const actionLabel = action === 'delete' ? wt('deleteAction') : action === 'pause' ? wt('pause') : wt('enable');
  return <BridgeConfirmation title={title} content={content} type={action === 'delete' ? 'danger' : 'confirm'} onCancel={onClose} onConfirm={onConfirm} fallback={<div className={styles.modalScrim} role="presentation"><div className={styles.modal} role="dialog" aria-modal="true"><h2>{title}</h2><p>{content}</p><div><Button variant="secondary" disabled={submitting} onClick={onClose}>{t('cancel')}</Button><Button variant={action === 'delete' ? 'danger' : 'primary'} disabled={submitting} onClick={onConfirm}>{actionLabel}</Button></div></div></div>} />;
}

function ConfirmCampaignStatus({ campaign, submitting, onClose, onConfirm }: { campaign: Campaign; submitting: boolean; onClose: () => void; onConfirm: () => void }) {
  const { t, i18n } = useTranslation();
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const pausing = ['Active', 'Scheduled'].includes(campaign.listStatus ?? campaign.status);
  const title = wt(pausing ? 'batchPauseTitle' : 'batchEnableTitle');
  const content = wt(pausing ? 'batchPauseBody' : 'batchEnableBody', { count: 1 });
  const actionLabel = wt(pausing ? 'pause' : 'enable');
  return <BridgeConfirmation title={title} content={content} type={pausing ? "warn" : "confirm"} onCancel={onClose} onConfirm={onConfirm} fallback={<div className={styles.modalScrim} role="presentation"><div className={styles.modal} role="dialog" aria-modal="true"><h2>{title}</h2><p>{content}</p><div><Button variant="secondary" disabled={submitting} onClick={onClose}>{t('cancel')}</Button><Button disabled={submitting} onClick={onConfirm}>{actionLabel}</Button></div></div></div>} />;
}

function ConfirmDelete({ campaign, onClose, onConfirm }: { campaign: Campaign; onClose: () => void; onConfirm: () => void }) {
  const { t, i18n } = useTranslation();
  const title = workspaceText(i18n.language, 'deleteTitle');
  const content = workspaceText(i18n.language, 'deleteBody', { name: campaign.name });
  return <BridgeConfirmation title={title} content={content} type="danger" onCancel={onClose} onConfirm={onConfirm} fallback={<div className={styles.modalScrim} role="presentation"><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="delete-title"><span className={styles.modalMark}>!</span><h2 id="delete-title">{title}</h2><p>{content}</p><div><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="danger" onClick={onConfirm}>{t('delete')}</Button></div></div></div>} />;
}
