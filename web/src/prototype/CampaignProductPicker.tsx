import { type ReactNode, useMemo, useEffect, useRef, useState } from 'react';
import { offerLockText } from './offer-lock-messages';
import { Plus, X } from 'lucide-react';
import styles from '../pages/quantity-breaks.module.css';
import offerStyles from './offers.module.css';
import { SelectionDialog } from './SelectionDialog';
import { SelectorListHeader } from './SelectorListHeader';
import { ProductSoldOutBadge } from './ProductSoldOutBadge';
import { unpublishedProductLabel, isUnpublishedProductStatus } from './offer-messages';

export type ProductVariant = { id: string; title: string; price: number | null; compareAtPrice: number | null; options: Array<{ name: string; value: string }>; imageUrl: string | null; inventory: number; inventoryPolicy: 'deny' | 'continue'; inventoryTracker?: boolean; available: boolean };
export type Product = { status?: string; id: string; title: string; imageUrl: string | null; optionNames?: string[]; variants?: ProductVariant[] };
type Labels = { search: string; loading: string; empty: string; failed: string; unavailable?: string; previous: string; next: string; retry: string; remove: string; add: string; selectTitle: string; selectedTitle: string; viewSelected: string; cancel: string; selectItems: (count: number) => string; close: string; selectedCount: (count: number) => string };
const labels: Record<string, Labels> = {
  en: { search: 'Search products', loading: 'Loading products...', empty: 'No products found', failed: 'Could not load products', unavailable: 'Unavailable product', previous: 'Previous', next: 'Next', retry: 'Retry', remove: 'Remove', add: 'Add products', selectTitle: 'Select products', selectedTitle: 'Selected products', viewSelected: 'View selected items', cancel: 'Cancel', selectItems: (count) => `Select ${count} ${count === 1 ? 'item' : 'items'}`, close: 'Close', selectedCount: (count) => `${count} selected` },
  fr: { search: 'Rechercher des produits', loading: 'Chargement des produits...', empty: 'Aucun produit trouvé', failed: 'Chargement impossible', unavailable: 'Produit indisponible', previous: 'Précédent', next: 'Suivant', retry: 'Réessayer', remove: 'Retirer', add: 'Ajouter des produits', selectTitle: 'Sélectionner des produits', selectedTitle: 'Produits sélectionnés', viewSelected: 'Voir les éléments sélectionnés', cancel: 'Annuler', selectItems: (count) => `Sélectionner ${count} ${count === 1 ? 'article' : 'articles'}`, close: 'Fermer', selectedCount: (count) => `${count} sélectionnés` },
  de: { search: 'Produkte suchen', loading: 'Produkte werden geladen...', empty: 'Keine Produkte gefunden', failed: 'Produkte konnten nicht geladen werden', previous: 'Zurück', next: 'Weiter', retry: 'Erneut versuchen', remove: 'Entfernen', add: 'Produkte hinzufügen', selectTitle: 'Produkte auswählen', selectedTitle: 'Ausgewählte Produkte', viewSelected: 'Ausgewählte Elemente anzeigen', cancel: 'Abbrechen', selectItems: (count) => `${count} Elemente auswählen`, close: 'Schließen', selectedCount: (count) => `${count} ausgewählt` },
  es: { search: 'Buscar productos', loading: 'Cargando productos...', empty: 'No se encontraron productos', failed: 'No se pudieron cargar los productos', previous: 'Anterior', next: 'Siguiente', retry: 'Reintentar', remove: 'Quitar', add: 'Añadir productos', selectTitle: 'Seleccionar productos', selectedTitle: 'Productos seleccionados', viewSelected: 'Ver elementos seleccionados', cancel: 'Cancelar', selectItems: (count) => `Seleccionar ${count} elementos`, close: 'Cerrar', selectedCount: (count) => `${count} seleccionados` },
  it: { search: 'Cerca prodotti', loading: 'Caricamento prodotti...', empty: 'Nessun prodotto trovato', failed: 'Impossibile caricare prodotti', previous: 'Precedente', next: 'Successivo', retry: 'Riprova', remove: 'Rimuovi', add: 'Aggiungi prodotti', selectTitle: 'Seleziona prodotti', selectedTitle: 'Prodotti selezionati', viewSelected: 'Visualizza elementi selezionati', cancel: 'Annulla', selectItems: (count) => `Seleziona ${count} elementi`, close: 'Chiudi', selectedCount: (count) => `${count} selezionati` },
  nl: { search: 'Producten zoeken', loading: 'Producten laden...', empty: 'Geen producten gevonden', failed: 'Producten laden mislukt', previous: 'Vorige', next: 'Volgende', retry: 'Opnieuw proberen', remove: 'Verwijderen', add: 'Producten toevoegen', selectTitle: 'Producten selecteren', selectedTitle: 'Geselecteerde producten', viewSelected: 'Geselecteerde items bekijken', cancel: 'Annuleren', selectItems: (count) => `${count} items selecteren`, close: 'Sluiten', selectedCount: (count) => `${count} geselecteerd` },
  sv: { search: 'Sök produkter', loading: 'Läser in produkter...', empty: 'Inga produkter hittades', failed: 'Kunde inte läsa in produkter', previous: 'Föregående', next: 'Nästa', retry: 'Försök igen', remove: 'Ta bort', add: 'Lägg till produkter', selectTitle: 'Välj produkter', selectedTitle: 'Valda produkter', viewSelected: 'Visa valda objekt', cancel: 'Avbryt', selectItems: (count) => `Välj ${count} objekt`, close: 'Stäng', selectedCount: (count) => `${count} valda` },
  tr: { search: 'Ürün ara', loading: 'Ürünler yükleniyor...', empty: 'Ürün bulunamadı', failed: 'Ürünler yüklenemedi', previous: 'Önceki', next: 'Sonraki', retry: 'Yeniden dene', remove: 'Kaldır', add: 'Ürün ekle', selectTitle: 'Ürünleri seç', selectedTitle: 'Seçilen ürünler', viewSelected: 'Seçilenleri görüntüle', cancel: 'İptal', selectItems: (count) => `${count} öğe seç`, close: 'Kapat', selectedCount: (count) => `${count} seçildi` },
  'pt-BR': { search: 'Buscar produtos', loading: 'Carregando produtos...', empty: 'Nenhum produto encontrado', failed: 'Não foi possível carregar produtos', previous: 'Anterior', next: 'Próxima', retry: 'Tentar novamente', remove: 'Remover', add: 'Adicionar produtos', selectTitle: 'Selecionar produtos', selectedTitle: 'Produtos selecionados', viewSelected: 'Ver itens selecionados', cancel: 'Cancelar', selectItems: (count) => `Selecionar ${count} itens`, close: 'Fechar', selectedCount: (count) => `${count} selecionados` },
  'zh-Hans': { search: '搜索商品', loading: '正在加载商品...', empty: '未找到商品', failed: '商品加载失败', unavailable: '商品暂不可用', previous: '上一页', next: '下一页', retry: '重试', remove: '移除', add: '添加商品', selectTitle: '选择商品', selectedTitle: '已选商品', viewSelected: '查看已选项', cancel: '取消', selectItems: (count) => `选择 ${count} 项`, close: '关闭', selectedCount: (count) => `已选 ${count} 项` },
  'zh-Hant': { search: '搜尋商品', loading: '正在載入商品...', empty: '找不到商品', failed: '商品載入失敗', unavailable: '商品暫不可用', previous: '上一頁', next: '下一頁', retry: '重試', remove: '移除', add: '新增商品', selectTitle: '選擇商品', selectedTitle: '已選商品', viewSelected: '查看已選項', cancel: '取消', selectItems: (count) => `選擇 ${count} 項`, close: '關閉', selectedCount: (count) => `已選 ${count} 項` },
};
const previewLabels = {
  en: { product: 'Product', previewTrigger: 'Choose preview product' }, fr: { product: 'Produit', previewTrigger: 'Choisir le produit à prévisualiser' }, de: { product: 'Produkt', previewTrigger: 'Vorschauprodukt auswählen' }, es: { product: 'Producto', previewTrigger: 'Elegir producto de vista previa' }, it: { product: 'Prodotto', previewTrigger: 'Scegli prodotto di anteprima' }, nl: { product: 'Product', previewTrigger: 'Voorbeeldproduct kiezen' }, sv: { product: 'Produkt', previewTrigger: 'Välj produkt för förhandsvisning' }, tr: { product: 'Ürün', previewTrigger: 'Önizleme ürünü seç' }, 'pt-BR': { product: 'Produto', previewTrigger: 'Escolher produto para prévia' }, 'zh-Hans': { product: '商品', previewTrigger: '指定商品预览' }, 'zh-Hant': { product: '商品', previewTrigger: '指定商品預覽' },
};

export function productPickerLabels(locale: string) { return { ...(labels[locale] ?? labels.en), ...(previewLabels[locale as keyof typeof previewLabels] ?? previewLabels.en) }; }
type Props = { fetcher: typeof fetch; selectedIds: string[]; productsOverride?: Product[]; selectedProducts?: Product[]; selectedProductsLoading?: boolean; disabled?: boolean; onChange: (ids: string[]) => void; locale: string; onPreviewProduct?: (product: Product) => void; inputId?: string; pageSize?: number; autoPreviewFirst?: boolean; onInitialProducts?: (products: Product[]) => void; mode?: 'inline' | 'dialog'; selectionLimit?: number; triggerLabel?: string; compactTrigger?: boolean; showSelectedItems?: boolean; excludedIds?: string[]; lazy?: boolean; triggerIcon?: ReactNode; inlineTrigger?: boolean; conflictIds?: string[]; preloadSelection?: boolean; hiddenIds?: string[] };

export function CampaignProductPicker({ fetcher, selectedIds, productsOverride, selectedProducts, selectedProductsLoading, disabled, onChange, locale, onPreviewProduct, inputId = 'campaign-product-search', pageSize = 50, autoPreviewFirst = false, onInitialProducts, mode = 'inline', selectionLimit, triggerLabel, compactTrigger = false, showSelectedItems = true, excludedIds = [], lazy = false, triggerIcon, inlineTrigger = false, conflictIds = [], preloadSelection = false, hiddenIds = [] }: Props) {
  const copy = productPickerLabels(locale);
  const productTitle = (item: Product) => (
    <span className={styles.productTitleWithStatus}>
      <span>{item.title}</span>
      {isUnpublishedProductStatus(item.status) && (
        <span data-product-unpublished className={styles.unpublishedBadge}>
          {locale === 'zh-Hans' || locale === 'zh-Hant' ? '已下架' : unpublishedProductLabel(locale)}
        </span>
      )}
      <ProductSoldOutBadge product={item} />
    </span>
  );
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const composing = useRef(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [retry, setRetry] = useState(0);
  const hiddenKey = JSON.stringify(hiddenIds);
  const terminalPage = useRef<{ search: string; hiddenKey: string; cursor: string | null; products: Product[] }>();
  const [pageProducts, setProducts] = useState<Product[]>([]);
  const products = useMemo(() => {
    if (!hiddenIds.length) return pageProducts;
    const hidden = new Set(hiddenIds);
    return pageProducts.filter(item => !hidden.has(item.id));
  }, [pageProducts, hiddenIds]);
  const [selected, setSelected] = useState<Record<string, Product>>({});
  const [selectedLoadError, setSelectedLoadError] = useState(false);
  const [selectedRetry, setSelectedRetry] = useState(0);
  const [nextPageInfo, setNextPageInfo] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selecting, setSelecting] = useState(false);
  const [viewingSelected, setViewingSelected] = useState(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const active = !lazy || mode !== 'dialog' || selecting;

  useEffect(() => {
    if ((!active && !preloadSelection) || selectedProducts || productsOverride || !showSelectedItems) return;
    const controller = new AbortController();
    const ids = selectedIds.filter((id) => !selected[id]);
    if (!ids.length) return () => controller.abort();
    setSelectedLoadError(false);
    void (async () => {
      for (let start = 0; start < ids.length; start += 500) {
        controller.signal.throwIfAborted();
        const url = `/api/quantity-breaks/products?ids=${encodeURIComponent(ids.slice(start, start + 500).join(','))}`;
        const response = await fetcher(url, { signal: controller.signal, credentials: 'same-origin' });
        if (!response.ok) throw new Error('Product unavailable');
        const { products, missingIds = [] }: { products: Product[]; missingIds?: string[] } = await response.json();
        if (controller.signal.aborted) return;
        setSelected(current => ({
          ...current,
          ...Object.fromEntries(products.map(product => [product.id, product])),
          ...Object.fromEntries(missingIds.map(id => [id, { id, title: `${copy.unavailable ?? labels.en.unavailable!} (${id})`, imageUrl: null }])),
        }));
      }
    })().catch(() => { if (!controller.signal.aborted) setSelectedLoadError(true); });
    return () => controller.abort();
  }, [copy.unavailable, fetcher, selectedIds.join(','), selectedRetry, active, preloadSelection, selectedProducts, productsOverride, showSelectedItems]);

  useEffect(() => { terminalPage.current = undefined; }, [fetcher, search, hiddenKey, pageSize, active, retry]);
  useEffect(() => {
    if (!active) return;
    if (productsOverride !== undefined) {
      const normalized = search.trim().toLowerCase();
      setProducts(normalized ? productsOverride.filter((product) => product.title.toLowerCase().includes(normalized)) : productsOverride);
      setNextPageInfo(null);
      setState('ready');
      return;
    }
    const controller = new AbortController();
    setState('loading');
    const url = new URL('/api/quantity-breaks/products', window.location.origin);
    if (search) url.searchParams.set('title', search);
    url.searchParams.set('limit', String(pageSize));
    // A logical page can span several fully excluded SHOPLINE pages. Only
    // visible pages belong in the back/forward navigation history.
    const hidden = new Set<string>(JSON.parse(hiddenKey));
    const load = async () => {
      let cursor = cursors[pageIndex];
      const seen = new Set(cursors.slice(0, pageIndex + 1));
      const last = terminalPage.current;
      if (last && last.search === search && last.hiddenKey === hiddenKey && last.cursor === cursor) {
        return { products: last.products, nextPageInfo: null };
      }
      while (!controller.signal.aborted) {
        if (cursor) url.searchParams.set('page_info', cursor);
        const response = await fetcher(`${url.pathname}${url.search}`, { signal: controller.signal, credentials: 'same-origin' });
        if (!response.ok) throw new Error('Product search failed');
        const page: { products: Product[]; nextPageInfo?: string | null } = await response.json();
        const visible = page.products.slice(0, pageSize).filter(item => !hidden.has(item.id));
        const next = page.nextPageInfo ?? null;
        if (next !== null && (typeof next !== 'string' || !next || seen.has(next))) throw new Error('Invalid product pagination');
        if (visible.length || !next || !hidden.size) return { products: visible, nextPageInfo: next };
        seen.add(next);
        cursor = next;
      }
    };
    void load().then(page => {
      if (!page || controller.signal.aborted) return;
      if (hidden.size && !page.products.length && pageIndex > 0 && pageProducts.length) {
        // The remaining pages were all excluded. Stay on the last visible page.
        terminalPage.current = { search, hiddenKey, cursor: cursors[pageIndex - 1], products: pageProducts };
        setPageIndex(pageIndex - 1);
        return;
      }
      setProducts(page.products);
      setNextPageInfo(page.nextPageInfo);
      setState('ready');
    }).catch(() => { if (!controller.signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [fetcher, search, pageIndex, cursors, retry, pageSize, active, productsOverride, hiddenKey]);

  useEffect(() => {
    if (autoPreviewFirst && !selectedIds.length && products[0]) {
      onInitialProducts?.(products);
      onPreviewProduct?.(products[0]);
    }
  }, [autoPreviewFirst, onInitialProducts, onPreviewProduct, products, selectedIds.length]);
  useEffect(() => () => { if (debounce.current) clearTimeout(debounce.current); }, []);

  const updateSearch = (value: string) => {
    setQuery(value);
    if (debounce.current) clearTimeout(debounce.current);
    if (!composing.current) debounce.current = setTimeout(() => { setCursors([null]); setPageIndex(0); setSearch(value); }, 300);
  };
  const toggleDraft = (item: Product) => {
    if (excludedIds.includes(item.id)) return;
    setSelected((current) => ({ ...current, [item.id]: item }));
    setDraftIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : selectionLimit === 1 ? [item.id] : [...current, item.id]);
  };
  const openSelector = () => { setDraftIds(selectedIds.slice(0, selectionLimit)); setSelecting(true); };
  const selectFromInline = (item: Product) => { setSelected((current) => ({ ...current, [item.id]: item })); onPreviewProduct?.(item); if (!selectedIds.includes(item.id)) onChange([...selectedIds, item.id]); };
  const remove = (id: string) => onChange(selectedIds.filter((item) => item !== id));
  const provided = new Map((selectedProducts ?? productsOverride ?? []).map(item => [item.id, item]));
  const detailsComplete = selectedProducts !== undefined && !selectedProductsLoading;
  const selectedItems = selectedIds.map((id) => provided.get(id) ?? (detailsComplete ? undefined : selected[id]) ?? {
    id, title: selectedLoadError || detailsComplete ? `${copy.unavailable ?? labels.en.unavailable!} (${id})` : copy.loading, imageUrl: null,
  });
  const movePage = (direction: -1 | 1) => {
    if (direction < 0) setPageIndex((index) => index - 1);
    else if (nextPageInfo) { setCursors((current) => [...current.slice(0, pageIndex + 1), nextPageInfo]); setPageIndex((index) => index + 1); }
  };
  const pagination = <div className={styles.productPickerPagination}><button type="button" disabled={state === 'loading' || pageIndex === 0} onClick={() => movePage(-1)}>{copy.previous}</button><button type="button" disabled={state === 'loading' || !nextPageInfo || nextPageInfo === cursors[pageIndex]} onClick={() => movePage(1)}>{copy.next}</button></div>;
  const selectPage = (ids: string[]) => {
    setSelected(current => ({ ...current, ...Object.fromEntries(products.map(item => [item.id, item])) }));
    setDraftIds(ids);
  };
  const resultList = mode === 'dialog'
    ? <><SelectorListHeader locale={locale} candidateIds={products.filter(item => !excludedIds.includes(item.id)).map(item => item.id)} selectedIds={draftIds} onChange={selectPage} single={selectionLimit === 1} disabled={state !== 'ready'} /><ul className={styles.selectorResults}>{products.map((item) => <li key={item.id} className={excludedIds.includes(item.id) ? offerStyles.excludedProduct : undefined} data-picker-excluded={excludedIds.includes(item.id) || undefined} data-coverage-conflict={conflictIds.includes(item.id) || undefined}><label><input type="checkbox" checked={draftIds.includes(item.id)} disabled={excludedIds.includes(item.id)} onChange={() => toggleDraft(item)} />{item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className={styles.selectorImageFallback} aria-hidden="true" />}<span>{productTitle(item)}{excludedIds.includes(item.id) && <small className={offerStyles.selectorExisting}>{offerLockText(locale, "exists")}</small>}</span></label></li>)}</ul></>
    : <ul className={styles.productPickerResults}>{products.map((item) => <li key={item.id}><button type="button" aria-pressed={selectedIds.includes(item.id)} onClick={() => selectFromInline(item)}>{item.imageUrl && <img src={item.imageUrl} alt="" />}<span>{productTitle(item)}</span></button></li>)}</ul>;
  const listContent = <>{state === 'error' && <><p role="alert">{copy.failed}</p><button type="button" onClick={() => setRetry((count) => count + 1)}>{copy.retry}</button></>}{state === 'loading' && <p role="status">{copy.loading}</p>}{state === 'ready' && !products.length && <p role="status">{copy.empty}</p>}{products.length > 0 && resultList}{mode === 'inline' && (state === 'ready' || state === 'loading') && pagination}</>;

  if (mode === 'inline') return <div className={styles.productPicker}>
    <label className={styles.field}>{copy.search}<input id={inputId} type="search" value={query} onChange={(event) => updateSearch(event.target.value)} onCompositionStart={() => { composing.current = true; if (debounce.current) clearTimeout(debounce.current); }} onCompositionEnd={(event) => { composing.current = false; updateSearch((event.target as HTMLInputElement).value); }} /></label>
    {selectedIds.length > 0 && <ul className={styles.productPickerSelected}>{selectedItems.map((item) => <li key={item.id}><span>{productTitle(item)}</span><button type="button" aria-label={`${copy.remove} ${item.title}`} title={`${copy.remove} ${item.title}`} onClick={() => remove(item.id)}><X size={16} aria-hidden="true" /></button></li>)}</ul>}
    {listContent}
  </div>;

  const Container = inlineTrigger ? "span" : "div";
  return <Container className={styles.scopePicker}>
    <button type="button" className={styles.scopePickerAdd} disabled={disabled} onClick={openSelector} aria-label={compactTrigger ? triggerLabel ?? copy.add : undefined} title={compactTrigger ? triggerLabel ?? copy.add : undefined}>{triggerIcon ?? <Plus size={16} aria-hidden="true" />}{compactTrigger ? <span className={styles.srOnly}>{triggerLabel ?? copy.add}</span> : triggerLabel ?? copy.add}</button>
    {showSelectedItems && selectedIds.length > 0 && selectedIds.length <= 10 && <ul className={styles.scopePickerSelected}>{selectedItems.map((item) => <li key={item.id} data-coverage-conflict={conflictIds.includes(item.id) || undefined}>{item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className={styles.selectorImageFallback} aria-hidden="true" />}<span>{productTitle(item)}</span><button type="button" aria-label={`${copy.remove} ${item.title}`} title={`${copy.remove} ${item.title}`} onClick={() => remove(item.id)}><X size={16} aria-hidden="true" /></button></li>)}</ul>}
    {showSelectedItems && selectedIds.length > 10 && <button type="button" className={styles.scopePickerView} onClick={() => setViewingSelected(true)}>{copy.viewSelected} ({selectedIds.length})</button>}
    {selecting && <SelectionDialog portal={inlineTrigger} ariaLabel={copy.selectTitle} title={copy.selectTitle} closeLabel={copy.close} onClose={() => setSelecting(false)} footer={<>{(state === 'ready' || state === 'loading') && pagination}<span>{copy.selectedCount(draftIds.length)}</span><div><button type="button" onClick={() => setSelecting(false)}>{copy.cancel}</button><button type="button" className={styles.scopePickerConfirm} disabled={!draftIds.length || draftIds.some(id => excludedIds.includes(id))} onClick={() => { onChange(draftIds); const preview = productsOverride ? provided.get(draftIds[0]) : selected[draftIds[0]]; if (preview) onPreviewProduct?.(preview); setSelecting(false); }}>{copy.selectItems(draftIds.length)}</button></div></>}>
      <label className={styles.selectionDialogSearch}>{copy.search}<input data-dialog-autofocus type="search" value={query} onChange={(event) => updateSearch(event.target.value)} onCompositionStart={() => { composing.current = true; if (debounce.current) clearTimeout(debounce.current); }} onCompositionEnd={(event) => { composing.current = false; updateSearch((event.target as HTMLInputElement).value); }} /></label>{listContent}
    </SelectionDialog>}
    {viewingSelected && <SelectionDialog portal={inlineTrigger} ariaLabel={copy.selectedTitle} title={copy.selectedTitle} closeLabel={copy.close} onClose={() => setViewingSelected(false)} footer={<button type="button" data-dialog-autofocus onClick={() => setViewingSelected(false)}>{copy.close}</button>}>
      {selectedLoadError && <p role="alert">{copy.failed} <button type="button" onClick={() => setSelectedRetry((count) => count + 1)}>{copy.retry}</button></p>}
      <SelectorListHeader locale={locale} single /><ul className={styles.selectorResults}>{selectedItems.map((item) => <li key={item.id} data-coverage-conflict={conflictIds.includes(item.id) || undefined}><div>{item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className={styles.selectorImageFallback} aria-hidden="true" />}<span>{productTitle(item)}</span></div><button type="button" aria-label={`${copy.remove} ${item.title}`} onClick={() => remove(item.id)}><X size={16} aria-hidden="true" /></button></li>)}</ul>
    </SelectionDialog>}
  </Container>;
}
