import { useEffect, useRef } from 'react';
import styles from '../pages/quantity-breaks.module.css';

// [product information, collection information, type, count, select this page]
const copy: Record<string, readonly string[]> = {
  en: ['Product information', 'Collections', 'Type', 'Products', 'Select all on this page'],
  'zh-hans': ['商品信息', '商品分类', '类型', '商品数量', '全选本页'],
  'zh-hant': ['商品資訊', '商品分類', '類型', '商品數量', '全選本頁'],
  fr: ['Informations produit', 'Collections', 'Type', 'Produits', 'Tout sélectionner sur cette page'],
  de: ['Produktinformationen', 'Kollektionen', 'Typ', 'Produkte', 'Alle auf dieser Seite auswählen'],
  es: ['Información del producto', 'Colecciones', 'Tipo', 'Productos', 'Seleccionar toda esta página'],
  it: ['Informazioni prodotto', 'Collezioni', 'Tipo', 'Prodotti', 'Seleziona tutta la pagina'],
  nl: ['Productinformatie', 'Collecties', 'Type', 'Producten', 'Alles op deze pagina selecteren'],
  sv: ['Produktinformation', 'Kollektioner', 'Typ', 'Produkter', 'Välj alla på sidan'],
  tr: ['Ürün bilgileri', 'Koleksiyonlar', 'Tür', 'Ürün sayısı', 'Bu sayfanın tümünü seç'],
  'pt-br': ['Informações do produto', 'Coleções', 'Tipo', 'Produtos', 'Selecionar toda esta página'],
  ja: ['商品情報', 'コレクション', '種類', '商品数', 'このページをすべて選択'],
  id: ['Informasi produk', 'Koleksi', 'Jenis', 'Jumlah produk', 'Pilih semua di halaman ini'],
  ms: ['Maklumat produk', 'Koleksi', 'Jenis', 'Bilangan produk', 'Pilih semua pada halaman ini'],
  th: ['ข้อมูลสินค้า', 'คอลเลกชัน', 'ประเภท', 'จำนวนสินค้า', 'เลือกทั้งหมดในหน้านี้'],
  vi: ['Thông tin sản phẩm', 'Bộ sưu tập', 'Loại', 'Số sản phẩm', 'Chọn tất cả trên trang này'],
};

const emptyCollections: Record<string, string> = {
  'zh-hans': '所选分类暂无商品，添加商品后可启用活动。', 'zh-hant': '所選分類暫無商品，新增商品後可啟用活動。',
  en: 'The selected collections are empty. Add products before activating the campaign.',
  fr: 'Les collections sélectionnées sont vides. Ajoutez des produits avant d’activer la campagne.',
  de: 'Die ausgewählten Kollektionen sind leer. Fügen Sie Produkte hinzu, bevor Sie die Aktion aktivieren.',
  es: 'Las colecciones seleccionadas están vacías. Añade productos antes de activar la campaña.',
  it: 'Le collezioni selezionate sono vuote. Aggiungi prodotti prima di attivare la campagna.',
  nl: 'De geselecteerde collecties zijn leeg. Voeg producten toe voordat u de campagne activeert.',
  sv: 'De valda kollektionerna är tomma. Lägg till produkter innan kampanjen aktiveras.',
  tr: 'Seçilen koleksiyonlar boş. Kampanyayı etkinleştirmeden önce ürün ekleyin.',
  'pt-br': 'As coleções selecionadas estão vazias. Adicione produtos antes de ativar a campanha.',
  ja: '選択したコレクションに商品がありません。キャンペーンを有効にする前に商品を追加してください。',
  id: 'Koleksi yang dipilih kosong. Tambahkan produk sebelum mengaktifkan kampanye.',
  ms: 'Koleksi yang dipilih kosong. Tambah produk sebelum mengaktifkan kempen.',
  th: 'คอลเลกชันที่เลือกยังไม่มีสินค้า เพิ่มสินค้าก่อนเปิดใช้แคมเปญ',
  vi: 'Các bộ sưu tập đã chọn đang trống. Thêm sản phẩm trước khi kích hoạt chiến dịch.',
};
export function emptyCollectionSelectionText(locale: string): string { return emptyCollections[locale.toLowerCase()] ?? emptyCollections.en; }

export function SelectorListHeader({ locale, kind = 'products', candidateIds = [], selectedIds = [], onChange, single = false, disabled = false }: {
  locale: string; kind?: 'products' | 'collections'; candidateIds?: string[]; selectedIds?: string[]; onChange?: (ids: string[]) => void; single?: boolean; disabled?: boolean;
}) {
  const words = copy[locale.toLowerCase()] ?? copy.en;
  const input = useRef<HTMLInputElement>(null);
  const selected = candidateIds.filter(id => selectedIds.includes(id)).length;
  const all = candidateIds.length > 0 && selected === candidateIds.length;
  useEffect(() => { if (input.current) input.current.indeterminate = selected > 0 && !all; }, [selected, all]);
  const selectedCollections = single && kind === 'collections';
  return <div data-selector-header className={`${styles.selectorListHeader} ${kind === 'collections' ? selectedCollections ? styles.selectedCollectionHeader : styles.selectorListHeaderCount : ''}`}>
    {!single && onChange ? <input ref={input} data-select-page type="checkbox" aria-label={words[4]} title={words[4]} checked={all} disabled={disabled || !candidateIds.length} onChange={() => {
      onChange(all ? selectedIds.filter(id => !candidateIds.includes(id)) : [...new Set([...selectedIds, ...candidateIds])]);
    }} /> : !selectedCollections && <span aria-hidden="true" />}
    <strong data-column-title>{words[kind === 'collections' ? 1 : 0]}</strong>
    {kind === 'collections' && <><strong data-column-title className={styles.collectionTypeCell}>{words[2]}</strong><strong data-column-title className={styles.collectionProductCount}>{words[3]}</strong></>}
    {selectedCollections && <span aria-hidden="true" />}
  </div>;
}
