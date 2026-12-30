import { offerPreviewHelp } from './offer-ui-copy';
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SaveBar, SaveBarAction } from "@shoplineos/app-bridge";
import { RefreshCw } from "lucide-react";
import { storefrontCopy, type StorefrontCopyKey } from "./storefront-copy";
import type { StoreLanguages } from "./store-languages";
import { readTranslations, TranslationApiError, writeTranslations } from "./translations-api";
import { Button } from "./ui";
import { useAppBridge } from "../hooks/useAppBridge";
import { workspaceText } from './admin-workspace-messages';
import { createTranslationDraft, finishTranslationSave, refreshTranslationDraft, translationPatch, restoreStoreLanguages, restoreTranslationDrafts, restoreTranslationLocale, saveStoreLanguages, saveTranslationDrafts, saveTranslationLocale, type TranslationDrafts } from './translation-drafts';
import { BridgeConfirmation } from './BridgeConfirmation';
import { StorefrontWidget, type WidgetPreviewConfig, type CartPreviewOutcome } from './StorefrontWidget';
import { defaultTiers } from './data';
import { defaultCampaignWidgetConfig } from './widget-config';
import { CampaignProductPicker, productPickerLabels, type Product } from './CampaignProductPicker';
import styles from "../pages/quantity-breaks.module.css";
import { useTranslationOffersPreview } from './translation-offers-preview';
import { translationCopy } from './translation-preview';
import { translationEditorLabelLines } from './translation-editor-labels';
import { browserStorage } from './browser-storage';

type Props = { shopId: string | null; notify: (message: string, tone?: "success" | "error" | "notice") => void; fetcher: typeof fetch; languageControl?: React.ReactNode };
type LoadState = { status: "loading" | "ready" | "error"; data?: StoreLanguages; error?: string };
const groupKey = {
  'Widget header': 'translationGroupRegionTitle', 'Offer badge': 'translationGroupOfferBadge', 'Cart details': 'translationGroupCartDetails',
  'Price summary': 'translationGroupPriceSummary', 'Cart button': 'translationGroupCartAction', 'Cart action': 'translationGroupCartAction', 'Cart feedback': 'translationGroupCartFeedback',
  'Tier selection': 'translationGroupTierSelection', 'Variant selection': 'translationGroupVariantSelection', 'Checkout note': 'translationGroupCheckout',
  'Countdown': 'translationGroupCountdown', 'Scratch card': 'translationGroupScratchCard',
} as const satisfies Record<(typeof storefrontCopy)[number]['location'], string>;

const translationPreviewStyle = { ...defaultCampaignWidgetConfig(), showTierSavingsBadge: true, showCartVariantDetails: true, showPriceSummary: true };
const manualPreviewStyle = { ...translationPreviewStyle, variants: { ...translationPreviewStyle.variants, defaultSelection: 'none' as const } };
// Sample tiers exercise editable quantity labels and tier discount wording.
const translationPreviewTiers = defaultTiers.map(tier => ({ ...tier, label: '', tag: tier.discountPercent > 0 ? '{discount_text} {discount_value}' : '' }));
const cartPreviewLabels = { success: 'translationCartSuccess', failure: 'translationCartFailure', uncertain: 'translationCartUncertain', no_stock: 'translationCartNoStock' } as const;
const translationPreviewConfig: WidgetPreviewConfig = {
  allowMixed: true,
  showSelectors: translationPreviewStyle.variants.showSelectors,
  selectorStyle: 'Dropdown',
  imageTileSize: translationPreviewStyle.variants.imageSizePx,
  imageTileRadius: translationPreviewStyle.variants.imageRadiusPx,
  showImageColorValue: translationPreviewStyle.variants.showImageColorValue,
  widgetFontSize: translationPreviewStyle.typography.bodyPx,
  showStock: false,
  showPricing: translationPreviewStyle.showPriceSummary,
};

export function Translations({ shopId, notify, fetcher, languageControl }: Props) {
  const { t, i18n } = useTranslation();
  const app = useAppBridge();
  const wt = (key: Parameters<typeof workspaceText>[1], params: Record<string, string | number> = {}) => workspaceText(i18n.language, key, params);
  const storage = browserStorage('sessionStorage');
  const cachedLanguages = shopId ? restoreStoreLanguages(shopId, storage) : undefined;
  const cachedLocale = shopId ? restoreTranslationLocale(shopId, storage) : '';
  const [load, setLoad] = useState<LoadState>(() => cachedLanguages ? { status: 'ready', data: cachedLanguages } : { status: "loading" });
  const [refresh, setRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [locale, setLocale] = useState(cachedLocale);
  const [translationDrafts, setTranslationDrafts] = useState<TranslationDrafts>(() =>
    Object.fromEntries(Object.entries(shopId ? restoreTranslationDrafts(shopId, storage) : {}).map(([code, state]) => {
      const baseline = createTranslationDraft(code, state.saved);
      return [code, { ...state, saved: baseline.saved, draft: { ...baseline.draft, ...state.draft }, conflicts: state.conflicts ?? [] }];
    })));
  const [copyRetry, setCopyRetry] = useState(0);
  const [copyState, setCopyState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [conflictNoticeOpen, setConflictNoticeOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingLocale, setPendingLocale] = useState("");
  const [discardConfirmationOpen, setDiscardConfirmationOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [showSelectionProgress, setShowSelectionProgress] = useState(false);
  const editRevision = useRef(0);
  const savingRef = useRef(false);
  const [previewCartOutcome, setPreviewCartOutcome] = useState<CartPreviewOutcome>('success');
  const [previewProduct, setPreviewProduct] = useState<Product | undefined>();
  const [previewCatalog, setPreviewCatalog] = useState<Product[]>([]);
  const translationOffers = useTranslationOffersPreview(shopId, fetcher, previewCatalog, previewProduct?.id);
  const languages = load.data?.languages ?? [];
  const previewProductCopy = productPickerLabels(i18n.language ?? 'en');
  const draftState = translationDrafts[locale];
  const draft = draftState?.draft ?? {};
  const previewTranslations = draft;
  const hasEdits = (code: string) => {
    const state = translationDrafts[code];
    return Boolean(state && translationCopy.some(({ key }) => state.draft[key] !== state.saved[key]));
  };
  const dirty = hasEdits(locale);
  const conflicts = draftState?.conflicts ?? [];
  const hasConflict = copyState === 'ready' && conflicts.length > 0;
  useEffect(() => { setConflictNoticeOpen(hasConflict); }, [locale, hasConflict]);
  const canSave = dirty && !conflicts.length && load.status === "ready" && copyState === "ready";
  const groups = ['Widget header', 'Offer badge', 'Cart details', 'Price summary', 'Cart button', 'Tier selection', 'Variant selection', 'Countdown', 'Scratch card'].filter((group) => translationCopy.some((entry) => entry.location === group)) as Array<(typeof translationCopy)[number]['location']>;

  useEffect(() => {
    const controller = new AbortController();
    if (!shopId) return () => controller.abort();
    const cached = refresh === 0 ? restoreStoreLanguages(shopId, storage) : undefined;
    if (cached) {
      setLoad({ status: 'ready', data: cached });
      setLocale((current) => cached.languages.includes(current) ? current : cached.defaultLanguage);
    }
    if (!cached) setLoad({ status: "loading" });
    fetcher("/api/quantity-breaks/store-languages", { credentials: "same-origin", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 401 ? "Connect a SHOPLINE store to load storefront languages." : `Storefront languages could not be loaded (${response.status}).`);
        return response.json() as Promise<StoreLanguages>;
      })
      .then((data) => {
        if (!data.languages?.length || !data.languages.includes(data.defaultLanguage)) throw new Error("Storefront language data is incomplete.");
        saveStoreLanguages(shopId, data, storage);
        setLoad({ status: "ready", data });
        setLocale((current) => data.languages.includes(current) ? current : data.defaultLanguage);
      })
      .catch((error) => { if (error.name !== "AbortError" && !cached) setLoad({ status: "error", error: error.message }); })
      .finally(() => { if (!controller.signal.aborted) setRefreshing(false); });
    return () => controller.abort();
  }, [refresh, shopId, fetcher]);

  useEffect(() => {
    if (!locale || !shopId) return;
    let active = true;
    setCopyState("loading");
    readTranslations(locale, fetcher).then((copy) => {
      if (!active) return;
      setTranslationDrafts((current) => ({ ...current, [locale]: refreshTranslationDraft(locale, current[locale], copy) }));
      setCopyState("ready");
    }).catch(() => { if (active) setCopyState("error"); });
    return () => { active = false; };
  }, [locale, shopId, fetcher, refresh, copyRetry]);

  useEffect(() => {
    if (!shopId || typeof window === 'undefined') return;
    saveTranslationDrafts(shopId, translationDrafts, storage);
  }, [shopId, translationDrafts]);

  useEffect(() => {
    if (!shopId || !locale || typeof window === 'undefined') return;
    saveTranslationLocale(shopId, locale, storage);
  }, [shopId, locale]);

  const languageName = (code: string) => {
    try { return new Intl.DisplayNames([i18n.language], { type: "language" }).of(code) ?? code; }
    catch { return code; }
  };
  const resizeTranslation = (element: HTMLTextAreaElement | null) => {
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  };
  const update = (key: StorefrontCopyKey, value: string, reviewed = false) => {
    editRevision.current++;
    setTranslationDrafts((current) => {
      const state = current[locale] ?? createTranslationDraft(locale, {});
      const conflicts = reviewed || value === state.saved[key] ? state.conflicts.filter(item => item !== key) : state.conflicts;
      return { ...current, [locale]: { ...state, conflicts, draft: { ...state.draft, [key]: value } } };
    });
  };
  const save = async (): Promise<boolean> => {
    if (savingRef.current || !canSave || !draftState) return false;
    const submittedRevision = editRevision.current;
    savingRef.current = true;
    setSaving(true);
    try {
      const copy = await writeTranslations(locale, translationPatch(draftState), fetcher);
      setTranslationDrafts((current) => ({ ...current, [locale]: finishTranslationSave(locale, draftState, current[locale]?.draft ?? draft, copy) }));
      notify(wt('translationSaved', { language: languageName(locale) }), "success");
      return editRevision.current === submittedRevision;
    } catch (error) {
      if (error instanceof TranslationApiError && error.status === 409 && error.translations) {
        const latest = error.translations;
        setTranslationDrafts((current) => ({ ...current, [locale]: refreshTranslationDraft(locale, current[locale], latest, draft) }));
        if (!app) notify(wt('translationConflict'), "error");
      } else {
        notify(wt('translationSaveFailed'), "error");
      }
      return false;
    } finally { savingRef.current = false; setSaving(false); }
  };
  const chooseLocale = (next: string) => {
    setShowSelectionProgress(false);
    if (savingRef.current || next === locale) return;
    if (app && hasConflict) { setConflictNoticeOpen(true); return; }
    if (dirty) setPendingLocale(next);
    else setLocale(next);
  };
  const resolveSwitch = () => {
    setLocale(pendingLocale);
    setPendingLocale("");
  };
  const saveAndSwitch = async () => {
    // Never let a later save complete a cancelled or failed switch.
    if (app) setPendingLocale("");
    if (await save() && pendingLocale) resolveSwitch();
  };
  const discardAndSwitch = () => {
    if (savingRef.current) return;
    setTranslationDrafts((current) => {
      const state = current[locale];
      return state ? { ...current, [locale]: { ...state, conflicts: [], draft: { ...state.saved } } } : current;
    });
    if (pendingLocale) resolveSwitch();
  };
  const saveBarUpdateLabel = wt('translationUpdate');
  const saveAndSwitchRef = useRef(saveAndSwitch);
  const saveBarRef = useRef<ReturnType<typeof SaveBar.create> | null>(null);
  saveAndSwitchRef.current = saveAndSwitch;
  const handleDiscard = useCallback(() => {
    if (!savingRef.current) setDiscardConfirmationOpen(true);
  }, []);

  useEffect(() => {
    if (!app) return;
    const saveBar = SaveBar.create(app);
    saveBarRef.current = saveBar;
    return () => {
      app.propsActionUnsubscribe(SaveBarAction.SAVE_SAVE_BAR);
      app.propsActionUnsubscribe(SaveBarAction.DISCARD_SAVE_BAR);
      saveBar.hide();
      saveBarRef.current = null;
    };
  }, [app]);

  useEffect(() => {
    if (!app) return;
    const saveBar = saveBarRef.current;
    if (!saveBar) return;
    if (canSave) {
      saveBar.show({ onFinishText: saveBarUpdateLabel, formType: 'edit', onSave: () => saveAndSwitchRef.current(), onCancel: handleDiscard });
      saveBar.setLoading(saving);
    } else {
      app.propsActionUnsubscribe(SaveBarAction.SAVE_SAVE_BAR);
      app.propsActionUnsubscribe(SaveBarAction.DISCARD_SAVE_BAR);
      saveBar.hide();
    }
  }, [app, canSave, handleDiscard, saveBarUpdateLabel, saving, discardConfirmationOpen]);

  return <div className={styles.translationsWorkspace}>
    <header className={styles.translationsHeader}><div><span className={styles.eyebrow}>{t('translationTitle')}</span><p className={styles.feedbackContact}>{t('feedbackContact')}<a href="mailto:appideasbox@gmail.com">appideasbox@gmail.com</a></p></div><div className={styles.headerButtons}>{languageControl}<button type="button" className={styles.translationRefreshButton} disabled={saving || refreshing || load.status === "loading" || !shopId} aria-busy={refreshing} onClick={() => { setRefreshing(true); setRefresh((count) => count + 1); }} aria-label={t('translationRefresh')} title={t('translationRefresh')}><RefreshCw size={14} aria-hidden="true" /><span>{t(refreshing ? 'translationRefreshing' : 'translationRefresh')}</span></button></div></header>
    {load.status === "loading" && <TranslationsLoading />}
    {load.status === "error" && <div className={styles.translationLoadError} role="alert"><p>{t('translationUnavailable')}</p><button type="button" onClick={() => setRefresh((count) => count + 1)}>{t('retry')}</button></div>}
    {load.status !== "loading" && <div className={styles.translationWorkspaceGrid}>
      <section className={styles.translationEditor}>
        {copyState === "loading" && <p className={styles.translationStatus} role="status">{wt('loadingTranslation')}</p>}
        {copyState === "error" && <div className={styles.translationLoadError} role="alert"><p>{wt('copyReadError')}</p><button type="button" onClick={() => setCopyRetry(count => count + 1)}>{t('retry')}</button></div>}
        {groups.map((group) => <section key={group} className={styles.translationGroup}><h3>{t(groupKey[group])}</h3><div className={styles.translationGroupRows}>{translationCopy.filter((entry) => entry.location === group).map((entry) => <div key={entry.key} className={styles.translationRow}><div className={styles.translationOriginalValue}>{translationEditorLabelLines(i18n.language, entry.key, entry.source).map((line, index) => <span key={`${entry.key}-${index}`}>{line}</span>)}</div><div className={styles.translationValueField}><textarea rows={1} ref={resizeTranslation} onFocus={() => setShowSelectionProgress(entry.key === 'widget.select_options_progress' || entry.key === 'widget.choose_option')} onInput={(event) => resizeTranslation(event.currentTarget)} value={draft[entry.key] ?? ""} disabled={copyState !== "ready" || load.status !== "ready"} onChange={(event) => update(entry.key, event.target.value)} placeholder={entry.source} aria-label={`${t('translationMerchant')}: ${entry.source}`} aria-describedby={conflicts.includes(entry.key) ? `translation-conflict-${entry.key}` : undefined} />
          {copyState === "ready" && (entry.key === "widget.gifts.cart_label" || entry.key === "widget.bundles.cart_label") &&
            !(draft[entry.key] ?? entry.source).includes("{variant_name}") &&
            <small role="status">{offerPreviewHelp(i18n.language, "variant")}</small>}
          {copyState === "ready" && conflicts.includes(entry.key) && (
            <div className={styles.translationLoadError} id={`translation-conflict-${entry.key}`} role="alert" style={{ flexWrap: 'wrap', gap: 8 }}>
              <p style={{ width: '100%', overflowWrap: 'anywhere' }}>{wt('translationConflict')} <q style={{ whiteSpace: 'pre-wrap' }}>{draftState.saved[entry.key]}</q></p>
              <button type="button" onClick={() => update(entry.key, draftState.saved[entry.key] ?? '', true)}>{wt('translationUseSaved')}</button>
              <button type="button" onClick={() => update(entry.key, draft[entry.key] ?? '', true)}>{wt('translationKeepDraft')}</button>
            </div>
          )}
        </div></div>)}</div></section>)}
      </section>
      <aside className={styles.translationPreviewColumn}><section className={styles.editorPreview} aria-live="polite" aria-label={t('widgetLivePreview')}><header className={styles.previewToolbar} data-preview-toolbar><div className={styles.previewControl} data-preview-control="device"><span className={styles.previewControlLabel}>{t('widgetLivePreview')}</span><div className={styles.previewDeviceToggle} role="group" aria-label={t('widgetLivePreview')}><button type="button" aria-pressed={previewDevice === 'desktop'} onClick={() => setPreviewDevice('desktop')}>PC</button><button type="button" aria-pressed={previewDevice === 'mobile'} onClick={() => setPreviewDevice('mobile')}>{t('mobile', { defaultValue: 'Mobile' })}</button></div></div>{load.status === "ready" && <label className={`${styles.previewControl} ${styles.previewLanguageSelect}`} data-preview-control="language"><span className={styles.previewControlLabel}>{t('translationLanguage')}</span><select aria-label={t('translationLanguage')} value={locale} onChange={(event) => chooseLocale(event.target.value)}>{languages.map((code) => <option key={code} value={code}>{code.toUpperCase()} - {languageName(code)}{hasEdits(code) ? ` (${wt('unsaved')})` : ""}</option>)}</select></label>}<div className={`${styles.previewControl} ${styles.previewProductPicker}`} data-preview-control="product"><span className={styles.previewControlLabel}>{previewProductCopy.previewTrigger}</span><div className={styles.previewProductValue}><span data-preview-product-title title={previewProduct?.title ?? previewProductCopy.loading}>{previewProduct?.title ?? previewProductCopy.loading}</span><CampaignProductPicker fetcher={fetcher} selectedIds={previewProduct ? [previewProduct.id] : []} onChange={() => {}} onPreviewProduct={setPreviewProduct} onInitialProducts={setPreviewCatalog} autoPreviewFirst selectionLimit={1} triggerLabel={previewProductCopy.previewTrigger} compactTrigger showSelectedItems={false} inputId="translation-preview-product-search" locale={i18n.language ?? 'en'} mode="dialog" /></div></div><label className={`${styles.previewControl} ${styles.translationCartResult}`} data-preview-control="cart-result"><span className={styles.previewControlLabel}>{t('translationCartResult')}</span><select aria-label={t('translationCartResult')} value={previewCartOutcome} onChange={(event) => { setShowSelectionProgress(false); setPreviewCartOutcome(event.target.value as CartPreviewOutcome); }}>{(['success', 'failure', 'uncertain', 'no_stock'] as const).map((outcome) => <option key={outcome} value={outcome}>{t(cartPreviewLabels[outcome])}</option>)}</select></label></header>{translationOffers.error && <p role="alert">{previewProductCopy.failed} <button type="button" onClick={translationOffers.retry}>{previewProductCopy.retry}</button></p>}<div className={styles.previewDeviceStage}><div className={previewDevice === 'mobile' ? styles.previewPhoneFrame : undefined}>{previewDevice === 'mobile' && <span className={styles.previewPhoneCamera} aria-hidden="true" />}<StorefrontWidget showEmptyOfferHeadings gifts={translationOffers.gifts} bundles={translationOffers.bundles} offerPreview={translationOffers.preview} offerCurrencyCode={translationOffers.currencyCode} previewMarketId={translationOffers.marketId} device={previewDevice} accent={translationPreviewStyle.colors.border} locale={locale} translations={previewTranslations} config={translationPreviewConfig} campaignConfig={showSelectionProgress ? manualPreviewStyle : translationPreviewStyle} tiers={translationPreviewTiers} compact previewOnly previewCartOutcome={previewCartOutcome} campaignProduct={previewProduct} notify={notify} /></div></div></section></aside>
    </div>}
    {!app && dirty && load.status === "ready" && <div className={styles.translationSaveBar} role="status"><div><Button type="button" variant="secondary" onClick={() => setDiscardConfirmationOpen(true)} disabled={saving}>{wt('discardChanges')}</Button><Button type="button" onClick={saveAndSwitch} disabled={!canSave || saving}>{saving ? wt('saving') : saveBarUpdateLabel}</Button></div></div>}
    {app && pendingLocale && canSave && <BridgeConfirmation title={wt('dialogTitle')}
      content={wt('translationSwitchConfirm', { language: languageName(pendingLocale) })} type="confirm"
      onCancel={() => setPendingLocale("")} onConfirm={() => { void saveAndSwitch(); }} fallback={null} />}
    {app && hasConflict && conflictNoticeOpen && <BridgeConfirmation title={t('translationTitle')}
      content={wt('translationConflict')} type="warn" onCancel={() => setConflictNoticeOpen(false)}
      onConfirm={() => {
        setConflictNoticeOpen(false);
        document.getElementById(`translation-conflict-${conflicts[0]}`)?.scrollIntoView?.({ block: 'center' });
      }} fallback={null} />}
    {discardConfirmationOpen && dirty && <BridgeConfirmation title={wt('discardChanges')} content={wt('discardChangesConfirm')} type="danger" onCancel={() => setDiscardConfirmationOpen(false)} onConfirm={() => { setDiscardConfirmationOpen(false); discardAndSwitch(); }} fallback={<div className={styles.modalScrim} role="presentation"><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="discard-translation-title"><h2 id="discard-translation-title">{wt('discardChanges')}</h2><p>{wt('discardChangesConfirm')}</p><div><Button type="button" variant="secondary" onClick={() => setDiscardConfirmationOpen(false)}>{t('cancel')}</Button><Button type="button" variant="danger" onClick={() => { setDiscardConfirmationOpen(false); discardAndSwitch(); }}>{wt('discardChanges')}</Button></div></div></div>} />}
  </div>;
}

export function TranslationsLoading() {
  const { t } = useTranslation();
  return <div className={styles.translationLoadingWorkspaceGrid} role="status"><section className={`${styles.translationLoadingFrame} ${styles.translationLoadingEditor}`}><div className={styles.translationLoadingToolbar}><span /><span /></div><div className={styles.translationLoadingRows}>{translationCopy.slice(0, 6).map((entry) => <div key={entry.key}><span /><span /></div>)}</div><p>{t('translationLoading')}</p></section><section className={`${styles.editorPreview} ${styles.translationLoadingPreview}`}><header><div className={styles.translationPreviewLoadingControl} /><div className={styles.translationPreviewLoadingControl} /></header><div className={styles.previewDeviceStage}><div className={styles.translationPreviewLoadingCanvas}><span /><span /><span /></div></div></section></div>;
}
