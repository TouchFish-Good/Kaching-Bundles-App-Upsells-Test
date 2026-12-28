import type { AdminLocale } from './admin-locale';
import type { Campaign } from './model';

export type EditorAction = 'enable' | 'disable';

export function editorActionFor(campaign: Campaign | null): EditorAction | undefined {
  switch (campaign?.listStatus ?? campaign?.status) {
    case 'Active': case 'Scheduled': return 'disable';
    case 'Draft': case 'Paused': case 'Ended': return 'enable';
  }
}

const copy: Record<AdminLocale, [string, string, string, string]> = {
  en: ['Changes will be saved.', 'The campaign will start now and never expire.', 'The campaign will end now.', 'The scheduled start will be cancelled. Both times will be set to now.'],
  fr: ['Les modifications seront enregistrées.', 'La campagne démarrera immédiatement, sans date de fin.', 'La campagne prendra fin maintenant.', 'La programmation sera annulée. Le début et la fin seront fixés à maintenant.'],
  de: ['Die Änderungen werden gespeichert.', 'Die Aktion startet sofort und läuft unbefristet.', 'Die Aktion endet jetzt.', 'Der geplante Start wird abgesagt. Beginn und Ende werden auf jetzt gesetzt.'],
  es: ['Se guardarán los cambios.', 'La campaña comenzará ahora y no caducará.', 'La campaña finalizará ahora.', 'Se cancelará la programación. La hora de inicio y fin será la actual.'],
  it: ['Le modifiche saranno salvate.', 'La campagna inizierà ora senza scadenza.', 'La campagna terminerà ora.', 'La programmazione verrà annullata. Inizio e fine saranno impostati sull’ora corrente.'],
  nl: ['Wijzigingen worden opgeslagen.', 'De campagne begint nu en verloopt nooit.', 'De campagne eindigt nu.', 'De planning wordt geannuleerd. De begin- en eindtijd worden ingesteld op nu.'],
  sv: ['Ändringarna sparas.', 'Kampanjen startar nu utan slutdatum.', 'Kampanjen avslutas nu.', 'Schemaläggningen avbryts. Start- och sluttid sätts till nu.'],
  tr: ['Değişiklikler kaydedilecek.', 'Kampanya hemen başlayacak ve süresiz olacak.', 'Kampanya şimdi sona erecek.', 'Planlama iptal edilecek. Başlangıç ve bitiş şu ana ayarlanacak.'],
  'pt-BR': ['As alterações serão salvas.', 'A campanha começará agora e nunca expirará.', 'A campanha terminará agora.', 'O agendamento será cancelado. O início e o fim serão definidos para agora.'],
  'zh-Hans': ['本次修改将一并保存。', '活动将立即生效，并设为永不过期。', '活动将立即结束。', '将取消排期，开始时间和结束时间均设为当前时间。'],
  'zh-Hant': ['本次修改將一併儲存。', '活動將立即生效，並設為永不過期。', '活動將立即結束。', '將取消排程，開始時間與結束時間均設為目前時間。'],
  ms: ['Perubahan akan disimpan.', 'Kempen bermula sekarang dan tidak akan tamat tempoh.', 'Kempen akan tamat sekarang.', 'Jadual akan dibatalkan. Masa mula dan tamat ditetapkan kepada masa sekarang.'],
  th: ['ระบบจะบันทึกการเปลี่ยนแปลง', 'แคมเปญจะเริ่มทันทีและไม่มีวันหมดอายุ', 'แคมเปญจะสิ้นสุดทันที', 'ระบบจะยกเลิกกำหนดการและตั้งเวลาเริ่มต้นและสิ้นสุดเป็นเวลาปัจจุบัน'],
  id: ['Perubahan akan disimpan.', 'Kampanye akan segera dimulai tanpa batas waktu.', 'Kampanye akan berakhir sekarang.', 'Jadwal akan dibatalkan. Waktu mulai dan selesai akan diatur ke waktu sekarang.'],
  vi: ['Các thay đổi sẽ được lưu.', 'Chiến dịch sẽ bắt đầu ngay và không bao giờ hết hạn.', 'Chiến dịch sẽ kết thúc ngay.', 'Lịch sẽ bị hủy. Thời gian bắt đầu và kết thúc sẽ được đặt thành thời điểm hiện tại.'],
  ja: ['変更内容も保存されます。', 'キャンペーンはすぐに開始され、有効期限なしに設定されます。', 'キャンペーンは今すぐ終了します。', '予約を取り消し、開始日時と終了日時を現在の日時に設定します。'],
};

export function editorActionMessage(locale: string, action: EditorAction, scheduled: boolean, dirty: boolean) {
  const [save, enable, disable, cancelSchedule] = copy[locale as AdminLocale] ?? copy.en;
  return [dirty && save, action === 'enable' ? enable : scheduled ? cancelSchedule : disable].filter(Boolean).join(' ');
}
