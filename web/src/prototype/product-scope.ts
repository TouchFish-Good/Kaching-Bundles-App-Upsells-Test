import { campaignText } from './campaign-editor-messages';
import type { Campaign } from './model';

export const scopeOptions = ['All products', 'Product collections', 'Specific products', 'Exclude specific products'] as const;
export type ScopeOption = typeof scopeOptions[number];
type Scope = NonNullable<Campaign['scope']>;

export function editorScope(scope?: Scope): ScopeOption {
  if (scope?.kind === 'all') return scope.excludedProductIds?.length ? 'Exclude specific products' : 'All products';
  return scope?.kind === 'collections' ? 'Product collections' : 'Specific products';
}

export function selectedScope(option: ScopeOption, productIds: string[], collectionIds: string[], excludedProductIds: string[]): Scope {
  switch (option) {
    case 'All products': return { kind: 'all', excludedProductIds: [] };
    case 'Exclude specific products': return { kind: 'all', excludedProductIds };
    case 'Specific products': return { kind: 'products', productIds, excludedProductIds: [] };
    case 'Product collections': return { kind: 'collections', collectionIds, excludedProductIds: [] };
  }
}

const copy: Record<string, [string, string, string, string]> = {
  'zh-hans': ['排除指定商品', '添加排除商品', '请选择至少一件要排除的商品。', '该时段已有全部商品活动。'],
  'zh-hant': ['排除指定商品', '新增排除商品', '請選擇至少一件要排除的商品。', '該時段已有全部商品活動。'],
  en: ['Exclude specific products', 'Add products to exclude', 'Select at least one product to exclude.', 'An all-products campaign already covers this period.'],
  fr: ['Exclure certains produits', 'Ajouter des produits à exclure', 'Sélectionnez au moins un produit à exclure.', 'Une campagne sur tous les produits couvre déjà cette période.'],
  de: ['Bestimmte Produkte ausschließen', 'Auszuschließende Produkte hinzufügen', 'Wähle mindestens ein auszuschließendes Produkt aus.', 'Für diesen Zeitraum gibt es bereits eine Aktion für alle Produkte.'],
  es: ['Excluir productos específicos', 'Añadir productos para excluir', 'Selecciona al menos un producto para excluir.', 'Ya existe una campaña para todos los productos en este periodo.'],
  it: ['Escludi prodotti specifici', 'Aggiungi prodotti da escludere', 'Seleziona almeno un prodotto da escludere.', 'È già presente una campagna per tutti i prodotti in questo periodo.'],
  nl: ['Specifieke producten uitsluiten', 'Uit te sluiten producten toevoegen', 'Selecteer minstens één product om uit te sluiten.', 'Er is al een actie voor alle producten in deze periode.'],
  sv: ['Undanta vissa produkter', 'Lägg till produkter att undanta', 'Välj minst en produkt att undanta.', 'Det finns redan en kampanj för alla produkter under perioden.'],
  tr: ['Belirli ürünleri hariç tut', 'Hariç tutulacak ürünleri ekle', 'Hariç tutulacak en az bir ürün seçin.', 'Bu dönemde tüm ürünler için zaten bir kampanya var.'],
  'pt-br': ['Excluir produtos específicos', 'Adicionar produtos a excluir', 'Selecione pelo menos um produto a excluir.', 'Já existe uma campanha para todos os produtos neste período.'],
  ja: ['指定商品を除外', '除外する商品を追加', '除外する商品を1点以上選択してください。', 'この期間にはすでに全商品対象のキャンペーンがあります。'],
  id: ['Kecualikan produk tertentu', 'Tambah produk yang dikecualikan', 'Pilih setidaknya satu produk untuk dikecualikan.', 'Sudah ada promosi untuk semua produk pada periode ini.'],
  ms: ['Kecualikan produk tertentu', 'Tambah produk untuk dikecualikan', 'Pilih sekurang-kurangnya satu produk untuk dikecualikan.', 'Kempen untuk semua produk sudah wujud dalam tempoh ini.'],
  th: ['ยกเว้นสินค้าที่ระบุ', 'เพิ่มสินค้าที่ต้องการยกเว้น', 'เลือกสินค้าที่ต้องการยกเว้นอย่างน้อยหนึ่งรายการ', 'ช่วงเวลานี้มีแคมเปญสำหรับสินค้าทั้งหมดแล้ว'],
  vi: ['Loại trừ sản phẩm cụ thể', 'Thêm sản phẩm cần loại trừ', 'Chọn ít nhất một sản phẩm cần loại trừ.', 'Đã có chương trình cho tất cả sản phẩm trong thời gian này.'],
};

export function scopeLabels(locale: string) {
  const lang = locale.toLowerCase();
  const [exclude, add, required, conflict] = copy[lang] ?? copy.en;
  const labels: Record<ScopeOption, string> = {
    'All products': campaignText(locale, 'allProducts'),
    'Product collections': lang === 'zh-hans' ? '指定商品分类' : lang === 'zh-hant' ? '指定商品分類' : campaignText(locale, 'productCollections'),
    'Specific products': campaignText(locale, 'specificProducts'),
    'Exclude specific products': exclude,
  };
  return { labels, add, required, conflict };
}
