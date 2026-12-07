import type { OfferMoneyConflict, OfferMoneyRuleReference } from '../../../shared/offer-money-conflicts.mjs';
import { APP_LOCALES } from './admin-locale';
import { campaignText } from './campaign-editor-messages';
import { offerText } from './offer-messages';
import styles from '../pages/quantity-breaks.module.css';

export type MarketMoneyIssue = { source: OfferMoneyRuleReference };
export type MarketMoneyFocus = { kind: OfferMoneyRuleReference['kind']; id: string; marketId: string; revision: number; field?: 'mode' | 'amount' };
const modeKey = (rule: OfferMoneyRuleReference) => rule.mode === 'auto_convert' ? 'auto' : `specified:${rule.currencyCode}`;

export function getMarketMoneyIssue(conflicts: OfferMoneyConflict[], kind: OfferMoneyRuleReference['kind'], id: string, marketId: string): MarketMoneyIssue | null {
  const conflict = conflicts.find(c => c.marketId === marketId);
  const current = conflict?.rules.find(r => r.kind === kind && r.id === id);
  if (!conflict || !current) return null;
  const groups = new Map<string, OfferMoneyRuleReference[]>();
  for (const rule of conflict.rules) groups.set(modeKey(rule), [...(groups.get(modeKey(rule)) ?? []), rule]);
  const ranked = [...groups.values()].sort((a, b) => b.length - a.length);
  if (ranked.length < 2) return null;
  if (ranked[0].length > ranked[1].length) {
    return modeKey(current) === modeKey(ranked[0][0]) ? null : { source: ranked[0][0] };
  }
  const source = conflict.rules.find(r => modeKey(r) !== modeKey(current));
  return source ? { source } : null;
}

export function marketMoneyRowId(kind: string, id: string, marketId: string): string {
  return `money-${kind}-${encodeURIComponent(id)}-${encodeURIComponent(marketId)}`;
}

export function focusMarketMoney(kind: string, id: string, marketId: string, field: 'mode' | 'amount' = 'mode'): void {
  const row = document.getElementById(marketMoneyRowId(kind, id, marketId));
  row?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  const control = row?.querySelector<HTMLInputElement | HTMLSelectElement>(field === 'amount' ? 'input' : 'select');
  (control && !control.disabled ? control : row)?.focus();
}

const copy = {
  'zh-Hans': ['与{{source}}的{{mode}}设置不一致。', '改为{{mode}}', '查看来源', '请先处理市场金额设置冲突。'],
  'zh-Hant': ['與{{source}}的{{mode}}設定不一致。', '改為{{mode}}', '查看來源', '請先處理市場金額設定衝突。'],
  en: ['Differs from {{source}}: {{mode}}.', 'Use {{mode}}', 'View source', 'Resolve the market amount conflict first.'],
  fr: ['Diffère de {{source}} : {{mode}}.', 'Utiliser {{mode}}', 'Voir la source', 'Résolvez le conflit de montants par marché.'],
  de: ['Weicht von {{source}} ab: {{mode}}.', '{{mode}} verwenden', 'Quelle ansehen', 'Beheben Sie zuerst den Konflikt bei Marktbeträgen.'],
  es: ['Difiere de {{source}}: {{mode}}.', 'Usar {{mode}}', 'Ver origen', 'Resuelve primero el conflicto de importes por mercado.'],
  it: ['Diverso da {{source}}: {{mode}}.', 'Usa {{mode}}', 'Vedi origine', 'Risolvi prima il conflitto degli importi per mercato.'],
  nl: ['Verschilt van {{source}}: {{mode}}.', 'Gebruik {{mode}}', 'Bron bekijken', 'Los eerst het conflict in marktbedragen op.'],
  sv: ['Skiljer sig från {{source}}: {{mode}}.', 'Använd {{mode}}', 'Visa källa', 'Lös först konflikten i marknadsbelopp.'],
  tr: ['{{source}} ayarından farklı: {{mode}}.', '{{mode}} kullan', 'Kaynağı gör', 'Önce pazar tutarı çakışmasını giderin.'],
  'pt-BR': ['Difere de {{source}}: {{mode}}.', 'Usar {{mode}}', 'Ver origem', 'Resolva primeiro o conflito de valores por mercado.'],
  ja: ['{{source}}の{{mode}}設定と一致していません。', '{{mode}}に変更', '設定元を表示', '市場金額の設定競合を解消してください。'],
  id: ['Berbeda dari {{source}}: {{mode}}.', 'Gunakan {{mode}}', 'Lihat sumber', 'Selesaikan konflik nominal pasar terlebih dahulu.'],
  ms: ['Berbeza daripada {{source}}: {{mode}}.', 'Gunakan {{mode}}', 'Lihat sumber', 'Selesaikan konflik amaun pasaran dahulu.'],
  th: ['ต่างจากการตั้งค่าของ {{source}}: {{mode}}', 'ใช้ {{mode}}', 'ดูต้นทาง', 'แก้ไขการตั้งค่าจำนวนเงินตลาดที่ขัดแย้งกันก่อน'],
  vi: ['Khác với {{source}}: {{mode}}.', 'Dùng {{mode}}', 'Xem nguồn', 'Hãy xử lý xung đột số tiền thị trường trước.'],
} as const;

const amountRequired = {
  'zh-Hans': '请填写市场金额。', 'zh-Hant': '請填寫市場金額。', en: 'Enter the market amount.',
  fr: 'Saisissez le montant du marché.', de: 'Geben Sie den Marktbetrag ein.', es: 'Introduce el importe del mercado.',
  it: 'Inserisci l’importo per il mercato.', nl: 'Vul het marktbedrag in.', sv: 'Ange marknadsbeloppet.',
  tr: 'Pazar tutarını girin.', 'pt-BR': 'Insira o valor do mercado.', ja: '市場金額を入力してください。',
  id: 'Masukkan nominal pasar.', ms: 'Masukkan amaun pasaran.', th: 'ระบุจำนวนเงินของตลาด', vi: 'Nhập số tiền thị trường.',
};
export function marketMoneyAmountRequired(locale: string): string {
  return amountRequired[APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en'];
}

export function marketMoneySaveMessage(locale: string): string {
  return copy[APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en'][3];
}

export function MarketMoneyFeedback({ id, issue, locale, productTitles = {}, canApply, onApply, onLocate }: {
  id: string; issue: MarketMoneyIssue | null; locale: string; productTitles?: Record<string, string>;
  canApply: boolean; onApply: () => void; onLocate: () => void;
}) {
  if (!issue) return null;
  const source = issue.source;
  const language = APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en';
  const text = copy[language];
  const role = source.kind === 'tier' ? campaignText(language, 'offerBar') : offerText(language, source.kind === 'bundle' ? 'bundles' : 'gifts');
  const title = source.kind === 'tier' ? source.label : productTitles[source.productId!];
  const name = `${role} #${source.index + 1}${title ? `「${title}」` : ''}`;
  const mode = `${campaignText(language, source.mode === 'auto_convert' ? 'autoConvert' : 'specifyAmount')}${source.mode === 'specified_amount' ? ` ${source.currencyCode}` : ''}`;
  return <div id={id} className={styles.marketMoneyHint} data-money-conflict role="note">
    <p>{text[0].replace('{{source}}', name).replace('{{mode}}', mode)}</p>
    <div className={styles.marketMoneyActions}>
      <button type="button" data-money-apply disabled={!canApply} onClick={onApply}>{text[1].replace('{{mode}}', mode)}</button>
      <button type="button" data-money-source onClick={onLocate}>{text[2]}</button>
    </div>
  </div>;
}
