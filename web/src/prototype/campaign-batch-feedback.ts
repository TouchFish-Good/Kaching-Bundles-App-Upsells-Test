import type { AdminLocale } from './admin-locale';
import type { OfferIssue } from './campaign-api';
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
