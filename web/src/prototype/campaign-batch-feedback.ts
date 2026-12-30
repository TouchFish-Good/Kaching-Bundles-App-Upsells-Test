import type { AdminLocale } from './admin-locale';
import { campaignText } from './campaign-editor-messages';
import type { CampaignStatusResult, OfferIssue } from './campaign-api';
import { offerText } from './offer-messages';

type Copy = [skipped: string, missing: string, remove: string, refresh: string];
const copy: Record<AdminLocale, Copy> = {
  en: ['{n} skipped.', 'Some variants could not be verified. Check the selection.', 'Remove missing variants', 'Refresh to check the campaign status.'],
  'zh-Hans': ['已跳过 {n} 个活动。', '部分款式无法核实，请重新选择。', '移除缺失款式', '请刷新后确认活动状态。'],
  'zh-Hant': ['已略過 {n} 個活動。', '部分款式無法核實，請重新選擇。', '移除缺失款式', '請重新整理以確認活動狀態。'],
  fr: ['{n} campagnes ignorées.', 'Certaines variantes sont introuvables. Vérifiez la sélection.', 'Retirer les variantes manquantes', 'Actualisez pour vérifier le statut de la campagne.'],
  de: ['{n} übersprungen.', 'Einige Varianten konnten nicht bestätigt werden. Bitte Auswahl prüfen.', 'Fehlende Varianten entfernen', 'Aktualisieren Sie die Seite, um den Kampagnenstatus zu prüfen.'],
  es: ['Se omitieron {n} campañas.', 'No se pudieron verificar algunas variantes. Revisa la selección.', 'Eliminar variantes no encontradas', 'Actualiza la página para comprobar el estado de la campaña.'],
  it: ['Campagne ignorate: {n}.', 'Impossibile verificare alcune varianti. Controlla la selezione.', 'Rimuovi varianti mancanti', 'Aggiorna per verificare lo stato della campagna.'],
  nl: ['{n} overgeslagen.', 'Sommige varianten konden niet worden geverifieerd. Controleer de selectie.', 'Ontbrekende varianten verwijderen', 'Vernieuw de pagina om de campagnestatus te controleren.'],
  sv: ['{n} hoppades över.', 'Vissa varianter kunde inte verifieras. Kontrollera valet.', 'Ta bort saknade varianter', 'Uppdatera för att kontrollera kampanjens status.'],
  tr: ['{n} kampanya atlandı.', 'Bazı varyantlar doğrulanamadı. Seçiminizi kontrol edin.', 'Eksik varyantları kaldır', 'Kampanya durumunu kontrol etmek için sayfayı yenileyin.'],
  'pt-BR': ['{n} campanhas ignoradas.', 'Não foi possível verificar algumas variantes. Confira a seleção.', 'Remover variantes ausentes', 'Atualize a página para conferir o status da campanha.'],
  ms: ['{n} kempen dilangkau.', 'Beberapa varian tidak dapat disahkan. Semak pilihan anda.', 'Alih keluar varian yang tiada', 'Muat semula untuk menyemak status kempen.'],
  th: ['ข้าม {n} แคมเปญแล้ว', 'ไม่สามารถตรวจสอบตัวเลือกสินค้าบางรายการได้ โปรดตรวจสอบอีกครั้ง', 'ลบตัวเลือกสินค้าที่หาไม่พบ', 'รีเฟรชเพื่อตรวจสอบสถานะแคมเปญ'],
  id: ['{n} kampanye dilewati.', 'Beberapa varian tidak dapat diverifikasi. Periksa pilihan Anda.', 'Hapus varian yang hilang', 'Muat ulang untuk memeriksa status kampanye.'],
  vi: ['Đã bỏ qua {n} chiến dịch.', 'Không thể xác minh một số biến thể. Hãy kiểm tra lựa chọn.', 'Xóa biến thể bị thiếu', 'Tải lại để kiểm tra trạng thái chiến dịch.'],
  ja: ['{n} 件をスキップしました。', '一部のバリエーションを確認できません。選択し直してください。', '見つからないバリエーションを削除', '更新してキャンペーンの状態を確認してください。'],
};

export function batchCopy(locale: string) {
  const [skipped, missing, remove, refresh] = copy[locale as AdminLocale] ?? copy.en;
  return { skipped: (n: number) => skipped.replace('{n}', String(n)), missing, remove, refresh };
}

export function offerIssueMessage(locale: string, issue: OfferIssue) {
  return [offerText(locale, issue.kind), issue.productTitle || issue.productId, batchCopy(locale).missing].join(' · ');
}

type ActivationText = [
  confirm: string, skipped: string, failed: string, overlap: string, products: string, collections: string,
];
const activation: Record<AdminLocale, ActivationText> = {
  'zh-Hans': [
    '将立即启用 {count} 个活动，跳过 {skip} 个已生效活动。', '已跳过 {skip} 个已生效活动。', '启用失败',
    '活动「{name}」与「{other}」存在商品范围冲突。', '冲突商品', '冲突商品分类',
  ],
  'zh-Hant': [
    '將立即啟用 {count} 個活動，略過 {skip} 個已生效活動。', '已略過 {skip} 個已生效活動。', '啟用失敗',
    '活動「{name}」與「{other}」的商品範圍重疊。', '衝突商品', '衝突商品分類',
  ],
  en: [
    'Enable {count} now and skip {skip} already active?', '{skip} already active and skipped.', 'Activation failed',
    '“{name}” and “{other}” have overlapping product scopes.', 'Overlapping products', 'Overlapping collections',
  ],
  fr: [
    'À activer maintenant : {count}. Déjà actives et ignorées : {skip}.', 'Campagnes déjà actives ignorées : {skip}.', 'Échec de l’activation',
    'Les sélections de produits de « {name} » et « {other} » se chevauchent.', 'Produits communs', 'Collections communes',
  ],
  de: [
    'Jetzt aktivieren: {count}. Bereits aktiv und daher übersprungen: {skip}.', 'Bereits aktiv und übersprungen: {skip}.', 'Aktivierung fehlgeschlagen',
    'Die Produktauswahl von „{name}“ und „{other}“ überschneidet sich.', 'Gemeinsame Produkte', 'Gemeinsame Kollektionen',
  ],
  es: [
    'Campañas que se activarán ahora: {count}. Ya activas que se omitirán: {skip}.', 'Campañas omitidas por estar activas: {skip}.', 'Error de activación',
    'Las selecciones de productos de «{name}» y «{other}» se superponen.', 'Productos en común', 'Colecciones en común',
  ],
  it: [
    'Campagne da attivare ora: {count}. Campagne da saltare perché già attive: {skip}.', 'Campagne già attive saltate: {skip}.', 'Attivazione non riuscita',
    'Le selezioni di prodotti di «{name}» e «{other}» si sovrappongono.', 'Prodotti in comune', 'Collezioni in comune',
  ],
  nl: [
    'Nu activeren: {count}. Al actief en over te slaan: {skip}.', 'Overgeslagen omdat ze al actief zijn: {skip}.', 'Activeren mislukt',
    'De productselecties van “{name}” en “{other}” overlappen.', 'Overlappende producten', 'Overlappende collecties',
  ],
  sv: [
    'Aktivera nu: {count}. Hoppa över redan aktiva: {skip}.', 'Redan aktiva som hoppades över: {skip}.', 'Aktiveringen misslyckades',
    'Produkturvalen för ”{name}” och ”{other}” överlappar.', 'Gemensamma produkter', 'Gemensamma kollektioner',
  ],
  tr: [
    'Hemen etkinleştirilecek kampanya sayısı: {count}. Zaten etkin olduğu için atlanacak: {skip}.', 'Zaten etkin olduğu için atlanan kampanya sayısı: {skip}.', 'Etkinleştirme başarısız',
    '“{name}” ve “{other}” kampanyalarının ürün seçimleri çakışıyor.', 'Çakışan ürünler', 'Çakışan koleksiyonlar',
  ],
  'pt-BR': [
    'Campanhas a ativar agora: {count}. Já ativas que serão ignoradas: {skip}.', 'Campanhas ignoradas por já estarem ativas: {skip}.', 'Falha na ativação',
    'As seleções de produtos de “{name}” e “{other}” se sobrepõem.', 'Produtos em comum', 'Coleções em comum',
  ],
  ms: [
    'Aktifkan {count} kempen sekarang dan langkau {skip} kempen yang sudah aktif.', '{skip} kempen yang sudah aktif dilangkau.', 'Pengaktifan gagal',
    'Pilihan produk untuk “{name}” dan “{other}” bertindih.', 'Produk bertindih', 'Koleksi bertindih',
  ],
  th: [
    'เปิดใช้งาน {count} แคมเปญทันที และข้าม {skip} แคมเปญที่เปิดใช้งานแล้ว', 'ข้าม {skip} แคมเปญที่เปิดใช้งานแล้ว', 'เปิดใช้งานไม่สำเร็จ',
    'รายการสินค้าของ “{name}” และ “{other}” ซ้ำกัน', 'สินค้าที่ซ้ำกัน', 'คอลเลกชันที่ซ้ำกัน',
  ],
  id: [
    'Aktifkan {count} kampanye sekarang dan lewati {skip} kampanye yang sudah aktif.', '{skip} kampanye yang sudah aktif dilewati.', 'Aktivasi gagal',
    'Pilihan produk untuk “{name}” dan “{other}” tumpang tindih.', 'Produk yang sama', 'Koleksi yang sama',
  ],
  vi: [
    'Kích hoạt ngay {count} chiến dịch và bỏ qua {skip} chiến dịch đã hoạt động.', 'Đã bỏ qua {skip} chiến dịch đang hoạt động.', 'Kích hoạt thất bại',
    'Phạm vi sản phẩm của “{name}” và “{other}” trùng nhau.', 'Sản phẩm trùng', 'Bộ sưu tập trùng',
  ],
  ja: [
    '{count} 件を今すぐ有効にし、有効な {skip} 件をスキップします。', 'すでに有効な {skip} 件をスキップしました。', '有効化に失敗しました',
    '「{name}」と「{other}」の対象商品が重複しています。', '重複する商品', '重複するコレクション',
  ],
};

export function activationCopy(locale: string) {
  const [confirm, skipped, failed] = activation[locale as AdminLocale] ?? activation.en;
  return {
    confirm: (count: number, skip: number) => confirm.replace('{count}', String(count)).replace('{skip}', String(skip)),
    skipped: (skip: number) => skipped.replace('{skip}', String(skip)),
    failed,
  };
}

export function scopeConflictMessage(locale: string, conflict: NonNullable<CampaignStatusResult['conflict']>) {
  const [, , , template, products, collections] = activation[locale as AdminLocale] ?? activation.en;
  const summary = template.replace(/\{(name|other)\}/g, (_, key) =>
    key === 'name' ? conflict.campaignName : conflict.conflictingCampaignName);
  const { type, ids, names } = conflict.overlap;
  if (type === 'all') return summary + ' ' + campaignText(locale, 'allProducts');
  const items = ids.length ? ids.map((id, index) => names[index]?.trim() || id) : names;
  if (!items.length) return summary;
  const eastAsian = /^(zh|ja)/.test(locale);
  return summary + ' ' + (type === 'collections' ? collections : products)
    + (eastAsian ? '：' : ': ') + items.join(eastAsian ? '、' : ', ');
}
