import { APP_LOCALES, type AdminLocale } from './admin-locale';

type NoticeText = { current: string; currentWithNext: string; next: string; urgent: string };
const messages: Record<AdminLocale, NoticeText> = {
  en: { currentWithNext: 'Current plan expires on {{date}}.', current: 'Current plan expires on {{date}}. Related discounts and storefront displays will stop working then.', next: 'Next plan starts on {{date}}.', urgent: 'Your plan expires on {{date}}. Related discounts and storefront displays will stop working then.' },
  fr: { currentWithNext: 'Le forfait actuel expire le {{date}}.', current: 'Le forfait actuel expire le {{date}}. Les remises associées et l’affichage sur la boutique cesseront alors de fonctionner.', next: 'Le prochain forfait prend effet le {{date}}.', urgent: 'Votre forfait expire le {{date}}. Les remises associées et l’affichage sur la boutique cesseront alors de fonctionner.' },
  de: { currentWithNext: 'Der aktuelle Tarif läuft am {{date}} ab.', current: 'Der aktuelle Tarif läuft am {{date}} ab. Zugehörige Rabatte und die Anzeige im Shop werden dann deaktiviert.', next: 'Der nächste Tarif beginnt am {{date}}.', urgent: 'Ihr Tarif läuft am {{date}} ab. Zugehörige Rabatte und die Anzeige im Shop werden dann deaktiviert.' },
  es: { currentWithNext: 'El plan actual vence el {{date}}.', current: 'El plan actual vence el {{date}}. Los descuentos asociados y la visualización en la tienda dejarán de funcionar.', next: 'El próximo plan comienza el {{date}}.', urgent: 'Tu plan vence el {{date}}. Los descuentos asociados y la visualización en la tienda dejarán de funcionar.' },
  it: { currentWithNext: 'Il piano attuale scade il {{date}}.', current: 'Il piano attuale scade il {{date}}. Gli sconti collegati e la visualizzazione nel negozio smetteranno di funzionare.', next: 'Il prossimo piano inizia il {{date}}.', urgent: 'Il piano scade il {{date}}. Gli sconti collegati e la visualizzazione nel negozio smetteranno di funzionare.' },
  nl: { currentWithNext: 'Het huidige abonnement verloopt op {{date}}.', current: 'Het huidige abonnement verloopt op {{date}}. Bijbehorende kortingen en de weergave in de webshop werken dan niet meer.', next: 'Het volgende abonnement begint op {{date}}.', urgent: 'Je abonnement verloopt op {{date}}. Bijbehorende kortingen en de weergave in de webshop werken dan niet meer.' },
  sv: { currentWithNext: 'Nuvarande abonnemang löper ut {{date}}.', current: 'Nuvarande abonnemang löper ut {{date}}. Tillhörande rabatter och visningen i butiken slutar då fungera.', next: 'Nästa abonnemang börjar {{date}}.', urgent: 'Ditt abonnemang löper ut {{date}}. Tillhörande rabatter och visningen i butiken slutar då fungera.' },
  tr: { currentWithNext: 'Mevcut paket {{date}} tarihinde sona erer.', current: 'Mevcut paket {{date}} tarihinde sona erer. İlgili indirimler ve mağaza görünümü artık devre dışı kalır.', next: 'Sonraki paket {{date}} tarihinde başlar.', urgent: 'Paketiniz {{date}} tarihinde sona erer. İlgili indirimler ve mağaza görünümü artık devre dışı kalır.' },
  'pt-BR': { currentWithNext: 'O plano atual expira em {{date}}.', current: 'O plano atual expira em {{date}}. Os descontos associados e a exibição na loja deixarão de funcionar.', next: 'O próximo plano começa em {{date}}.', urgent: 'Seu plano expira em {{date}}. Os descontos associados e a exibição na loja deixarão de funcionar.' },
  'zh-Hans': { currentWithNext: '当前套餐将于{{date}}到期，', current: '当前套餐将于{{date}}到期，到期后对应折扣和前台效果将直接失效。', next: '下一期套餐将于{{date}}生效。', urgent: '套餐即将在{{date}}到期，到期后对应折扣和前台效果将直接失效。' },
  'zh-Hant': { currentWithNext: '目前方案將於{{date}}到期，', current: '目前方案將於{{date}}到期，到期後對應折扣和前台效果將直接失效。', next: '下一期方案將於{{date}}生效。', urgent: '方案即將在{{date}}到期，到期後對應折扣和前台效果將直接失效。' },
  ms: { currentWithNext: 'Pelan semasa tamat pada {{date}}.', current: 'Pelan semasa tamat pada {{date}}. Diskaun berkaitan dan paparan kedai akan berhenti berfungsi.', next: 'Pelan seterusnya bermula pada {{date}}.', urgent: 'Pelan anda tamat pada {{date}}. Diskaun berkaitan dan paparan kedai akan berhenti berfungsi.' },
  th: { currentWithNext: 'แพ็กเกจปัจจุบันหมดอายุวันที่ {{date}}', current: 'แพ็กเกจปัจจุบันหมดอายุวันที่ {{date}} ส่วนลดที่เกี่ยวข้องและการแสดงผลหน้าร้านจะหยุดทำงาน', next: 'แพ็กเกจถัดไปเริ่มวันที่ {{date}}', urgent: 'แพ็กเกจของคุณหมดอายุวันที่ {{date}} ส่วนลดที่เกี่ยวข้องและการแสดงผลหน้าร้านจะหยุดทำงาน' },
  id: { currentWithNext: 'Paket saat ini berakhir pada {{date}}.', current: 'Paket saat ini berakhir pada {{date}}. Diskon terkait dan tampilan etalase akan berhenti berfungsi.', next: 'Paket berikutnya mulai pada {{date}}.', urgent: 'Paket Anda berakhir pada {{date}}. Diskon terkait dan tampilan etalase akan berhenti berfungsi.' },
  vi: { currentWithNext: 'Gói hiện tại hết hạn vào {{date}}.', current: 'Gói hiện tại hết hạn vào {{date}}. Các ưu đãi liên quan và phần hiển thị trên cửa hàng sẽ ngừng hoạt động.', next: 'Gói tiếp theo có hiệu lực vào {{date}}.', urgent: 'Gói của bạn hết hạn vào {{date}}. Các ưu đãi liên quan và phần hiển thị trên cửa hàng sẽ ngừng hoạt động.' },
  ja: { currentWithNext: '現在のプランは{{date}}に期限切れになります。', current: '現在のプランは{{date}}に期限切れになります。関連する割引とストアフロント表示はその時点で無効になります。', next: '次のプランは{{date}}に有効になります。', urgent: 'プランは{{date}}に期限切れになります。関連する割引とストアフロント表示はその時点で無効になります。' },
};

const emphasis: Record<AdminLocale, readonly string[]> = {
  "en": ["discounts", "storefront displays", "stop working"],
  "fr": ["remises", "l’affichage sur la boutique", "cesseront alors de fonctionner"],
  "de": ["Rabatte", "die Anzeige im Shop", "deaktiviert"],
  "es": ["descuentos", "la visualización en la tienda", "dejarán de funcionar"],
  "it": ["sconti", "la visualizzazione nel negozio", "smetteranno di funzionare"],
  "nl": ["kortingen", "de weergave in de webshop", "werken dan niet meer"],
  "sv": ["rabatter", "visningen i butiken", "slutar då fungera"],
  "tr": ["indirimler", "mağaza görünümü", "devre dışı kalır"],
  "pt-BR": ["descontos", "a exibição na loja", "deixarão de funcionar"],
  "zh-Hans": ["折扣", "前台效果", "直接失效"],
  "zh-Hant": ["折扣", "前台效果", "直接失效"],
  "ms": ["Diskaun", "paparan kedai", "berhenti berfungsi"],
  "th": ["ส่วนลด", "การแสดงผลหน้าร้าน", "หยุดทำงาน"],
  "id": ["Diskon", "tampilan etalase", "berhenti berfungsi"],
  "vi": ["ưu đãi", "phần hiển thị trên cửa hàng", "ngừng hoạt động"],
  "ja": ["割引", "ストアフロント表示", "無効"],
};

export function subscriptionNoticeParts(text: string, locale: string): Array<{ text: string; emphasized: boolean }> {
  const supported = APP_LOCALES.find((item) => item.toLowerCase() === locale.toLowerCase()) ?? 'en';
  const terms = emphasis[supported];
  const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return text.split(new RegExp(`(${escaped.join('|')})`, 'g')).filter(Boolean).map((part) => ({ text: part, emphasized: terms.includes(part) }));
}

function formatStoreTime(value: number, locale: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}/${part('month')}/${part('day')} ${part('hour')}:${part('minute')}`;
}

export function subscriptionNotice(input: {
  validUntil: number | null | undefined; nextValidFrom: number | null | undefined; nextValidUntil: number | null | undefined;
  timeZone: string | null; locale: string; now: number;
}): { current: string; next: string | null; urgent: boolean } | null {
  const { validUntil, nextValidFrom, nextValidUntil, timeZone, locale, now } = input;
  if (!validUntil || validUntil <= now || !timeZone) return null;
  const supported = APP_LOCALES.find((item) => item.toLowerCase() === locale.toLowerCase()) ?? 'en';
  let currentDate: string;
  let nextDate: string | null = null;
  try {
    currentDate = formatStoreTime(validUntil, supported, timeZone);
    if (nextValidFrom && nextValidUntil && nextValidFrom > now && nextValidUntil > nextValidFrom) {
      nextDate = formatStoreTime(nextValidFrom, supported, timeZone);
    }
  } catch { return null; }
  const continuous = nextDate !== null && nextValidFrom !== null && nextValidFrom !== undefined && nextValidFrom <= validUntil;
  const urgent = validUntil - now <= 7 * 24 * 60 * 60 * 1000 && !continuous;
  const text = messages[supported];
  return {
    urgent,
    current: (urgent ? text.urgent : nextDate !== null ? text.currentWithNext : text.current).replace('{{date}}', currentDate),
    next: nextDate === null ? null : text.next.replace('{{date}}', nextDate),
  };
}
