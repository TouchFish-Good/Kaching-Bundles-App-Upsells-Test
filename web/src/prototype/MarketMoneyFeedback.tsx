import type { OfferMoneyConflict, OfferMoneyRuleReference } from '../../../shared/offer-money-conflicts.mjs';
import { APP_LOCALES } from './admin-locale';
import { campaignText } from './campaign-editor-messages';
import { offerText } from './offer-messages';
import styles from '../pages/quantity-breaks.module.css';

export type MarketMoneyIssue = { source: OfferMoneyRuleReference; reason?: OfferMoneyConflict['reason']; triggerSources?: OfferMoneyRuleReference[]; mixedTriggerModes?: boolean };
export type MarketMoneyFocus = { kind: OfferMoneyRuleReference['kind']; id: string; marketId: string; revision: number; field?: 'mode' | 'amount' };
const modeKey = (rule: OfferMoneyRuleReference) => rule.mode === 'auto_convert' ? 'auto' : `specified:${rule.currencyCode}`;

export function getMarketMoneyIssue(conflicts: OfferMoneyConflict[], kind: OfferMoneyRuleReference['kind'], id: string, marketId: string): MarketMoneyIssue | null {
  if (kind === 'tier') return null;
  const conflict = conflicts.find(c => c.marketId === marketId && c.rules.some(r => r.kind === kind && r.id === id));
  const current = conflict?.rules.find(r => r.kind === kind && r.id === id);
  if (!conflict || !current) return null;
  if (conflict.reason) {
    const source = conflict.rules.find(r => modeKey(r) !== modeKey(current));
    const triggerSources = conflict.reason === 'bundle_trigger' ? conflict.rules.filter(r => r.kind === 'tier') : undefined;
    return source ? { source, reason: conflict.reason, triggerSources, mixedTriggerModes: triggerSources ? new Set(triggerSources.map(modeKey)).size > 1 : false } : null;
  }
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
  'zh-Hans': ['与{{source}}可能同时生效，需使用{{mode}}。', '改为{{mode}}', '查看来源', '请先处理市场金额设置冲突。'],
  'zh-Hant': ['與{{source}}可能同時生效，需使用{{mode}}。', '改為{{mode}}', '查看來源', '請先處理市場金額設定衝突。'],
  en: ['May apply with {{source}}. Use {{mode}}.', 'Use {{mode}}', 'View source', 'Resolve the market amount conflict first.'],
  fr: ['Peut s’appliquer avec {{source}}. Utilisez {{mode}}.', 'Utiliser {{mode}}', 'Voir la source', 'Résolvez le conflit de montants par marché.'],
  de: ['Kann zusammen mit {{source}} gelten. Verwenden Sie {{mode}}.', '{{mode}} verwenden', 'Quelle ansehen', 'Beheben Sie zuerst den Konflikt bei Marktbeträgen.'],
  es: ['Puede aplicarse con {{source}}. Usa {{mode}}.', 'Usar {{mode}}', 'Ver origen', 'Resuelve primero el conflicto de importes por mercado.'],
  it: ['Può applicarsi con {{source}}. Usa {{mode}}.', 'Usa {{mode}}', 'Vedi origine', 'Risolvi prima il conflitto degli importi per mercato.'],
  nl: ['Kan samen met {{source}} gelden. Gebruik {{mode}}.', 'Gebruik {{mode}}', 'Bron bekijken', 'Los eerst het conflict in marktbedragen op.'],
  sv: ['Kan gälla med {{source}}. Använd {{mode}}.', 'Använd {{mode}}', 'Visa källa', 'Lös först konflikten i marknadsbelopp.'],
  tr: ['{{source}} ile birlikte uygulanabilir. {{mode}} kullanın.', '{{mode}} kullan', 'Kaynağı gör', 'Önce pazar tutarı çakışmasını giderin.'],
  'pt-BR': ['Pode ser aplicado com {{source}}. Use {{mode}}.', 'Usar {{mode}}', 'Ver origem', 'Resolva primeiro o conflito de valores por mercado.'],
  ja: ['{{source}}と同時に適用される可能性があります。{{mode}}を使用してください。', '{{mode}}に変更', '設定元を表示', '市場金額の設定競合を解消してください。'],
  id: ['Dapat berlaku bersama {{source}}. Gunakan {{mode}}.', 'Gunakan {{mode}}', 'Lihat sumber', 'Selesaikan konflik nominal pasar terlebih dahulu.'],
  ms: ['Boleh digunakan bersama {{source}}. Gunakan {{mode}}.', 'Gunakan {{mode}}', 'Lihat sumber', 'Selesaikan konflik amaun pasaran dahulu.'],
  th: ['อาจใช้พร้อมกับ {{source}} โปรดใช้ {{mode}}', 'ใช้ {{mode}}', 'ดูต้นทาง', 'แก้ไขการตั้งค่าจำนวนเงินตลาดที่ขัดแย้งกันก่อน'],
  vi: ['Có thể áp dụng cùng {{source}}. Dùng {{mode}}.', 'Dùng {{mode}}', 'Xem nguồn', 'Hãy xử lý xung đột số tiền thị trường trước.'],
} as const;

const triggerCopy = {
  'zh-Hans': ['需与触发{{source}}的市场金额方式一致：{{mode}}。', '触发{{sources}}的市场金额方式不同，请调整档位设置或触发条件。'],
  'zh-Hant': ['須與觸發{{source}}的市場金額方式一致：{{mode}}。', '觸發{{sources}}的市場金額方式不同，請調整檔位設定或觸發條件。'],
  en: ['Match the market money mode of trigger {{source}}: {{mode}}.', 'Trigger tiers {{sources}} use different market money modes. Adjust the tiers or trigger conditions.'],
  fr: ['Utilisez le mode de montant du palier déclencheur {{source}} : {{mode}}.', 'Les paliers déclencheurs {{sources}} utilisent des modes différents. Modifiez les paliers ou les conditions.'],
  de: ['Verwenden Sie den Marktbetragsmodus der auslösenden Stufe {{source}}: {{mode}}.', 'Die auslösenden Stufen {{sources}} verwenden unterschiedliche Modi. Ändern Sie die Stufen oder Bedingungen.'],
  es: ['Usa el modo de importe del tramo que activa la oferta {{source}}: {{mode}}.', 'Los tramos {{sources}} usan modos distintos. Ajusta los tramos o las condiciones.'],
  it: ['Usa la modalità del livello di attivazione {{source}}: {{mode}}.', 'I livelli di attivazione {{sources}} usano modalità diverse. Modifica i livelli o le condizioni.'],
  nl: ['Gebruik de marktbedragmodus van activerende staffel {{source}}: {{mode}}.', 'Activerende staffels {{sources}} gebruiken verschillende modi. Pas de staffels of voorwaarden aan.'],
  sv: ['Använd marknadsbeloppsläget för utlösande nivå {{source}}: {{mode}}.', 'Utlösande nivåer {{sources}} använder olika lägen. Ändra nivåerna eller villkoren.'],
  tr: ['Tetikleyen {{source}} kademesinin pazar tutarı modunu kullanın: {{mode}}.', '{{sources}} kademeleri farklı modlar kullanıyor. Kademeleri veya tetikleme koşullarını düzenleyin.'],
  'pt-BR': ['Use o modo de valor da faixa que ativa a oferta {{source}}: {{mode}}.', 'As faixas {{sources}} usam modos diferentes. Ajuste as faixas ou condições.'],
  ja: ['適用条件の{{source}}と市場金額方式を統一してください：{{mode}}。', '適用条件の{{sources}}は市場金額方式が異なります。段階の設定または適用条件を変更してください。'],
  id: ['Samakan mode nominal pasar dengan tingkat pemicu {{source}}: {{mode}}.', 'Tingkat pemicu {{sources}} memakai mode berbeda. Ubah tingkat atau syarat pemicu.'],
  ms: ['Samakan mod amaun pasaran dengan peringkat pencetus {{source}}: {{mode}}.', 'Peringkat pencetus {{sources}} menggunakan mod berbeza. Ubah peringkat atau syarat pencetus.'],
  th: ['ใช้รูปแบบจำนวนเงินตลาดเดียวกับระดับเงื่อนไข {{source}}: {{mode}}', 'ระดับเงื่อนไข {{sources}} ใช้รูปแบบต่างกัน โปรดปรับระดับหรือเงื่อนไข'],
  vi: ['Dùng cùng chế độ số tiền thị trường với bậc kích hoạt {{source}}: {{mode}}.', 'Các bậc kích hoạt {{sources}} dùng chế độ khác nhau. Điều chỉnh bậc hoặc điều kiện kích hoạt.'],
} as const;

const requiredCopy = {
  'zh-Hans': ['触发{{source}}使用{{currency}}指定金额，请填写本商品的对应市场金额。', '填写{{currency}}金额'],
  'zh-Hant': ['觸發{{source}}使用{{currency}}指定金額，請填寫本商品的對應市場金額。', '填寫{{currency}}金額'],
  en: ['Trigger {{source}} uses a specified {{currency}} amount. Enter this item’s market amount.', 'Enter {{currency}} amount'],
  fr: ['Le palier {{source}} utilise un montant en {{currency}}. Saisissez celui de cet article.', 'Saisir le montant {{currency}}'],
  de: ['Stufe {{source}} verwendet einen Betrag in {{currency}}. Geben Sie den Marktbetrag dieses Artikels ein.', '{{currency}}-Betrag eingeben'],
  es: ['El tramo {{source}} usa un importe en {{currency}}. Introduce el importe de mercado de este artículo.', 'Introducir importe {{currency}}'],
  it: ['Il livello {{source}} usa un importo in {{currency}}. Inserisci quello di questo articolo.', 'Inserisci importo {{currency}}'],
  nl: ['Staffel {{source}} gebruikt een bedrag in {{currency}}. Vul het marktbedrag voor dit artikel in.', '{{currency}}-bedrag invullen'],
  sv: ['Nivå {{source}} använder ett belopp i {{currency}}. Ange artikelns marknadsbelopp.', 'Ange {{currency}}-belopp'],
  tr: ['{{source}} kademesi {{currency}} tutarı kullanıyor. Bu ürünün pazar tutarını girin.', '{{currency}} tutarını gir'],
  'pt-BR': ['A faixa {{source}} usa um valor em {{currency}}. Informe o valor de mercado deste item.', 'Informar valor {{currency}}'],
  ja: ['適用条件の{{source}}は{{currency}}指定金額です。この商品の市場金額を入力してください。', '{{currency}}金額を入力'],
  id: ['Tingkat {{source}} memakai nominal {{currency}}. Isi nominal pasar item ini.', 'Isi nominal {{currency}}'],
  ms: ['Peringkat {{source}} menggunakan amaun {{currency}}. Masukkan amaun pasaran item ini.', 'Masukkan amaun {{currency}}'],
  th: ['ระดับ {{source}} ใช้จำนวนเงิน {{currency}} โปรดระบุจำนวนเงินตลาดของสินค้านี้', 'ระบุจำนวนเงิน {{currency}}'],
  vi: ['Bậc {{source}} dùng số tiền {{currency}}. Nhập số tiền thị trường của sản phẩm này.', 'Nhập số tiền {{currency}}'],
} as const;

const amountRequired = {
  'zh-Hans': '请填写市场金额。', 'zh-Hant': '請填寫市場金額。', en: 'Enter the market amount.',
  fr: 'Saisissez le montant du marché.', de: 'Geben Sie den Marktbetrag ein.', es: 'Introduce el importe del mercado.',
  it: 'Inserisci l’importo per il mercato.', nl: 'Vul het marktbedrag in.', sv: 'Ange marknadsbeloppet.',
  tr: 'Pazar tutarını girin.', 'pt-BR': 'Insira o valor do mercado.', ja: '市場金額を入力してください。',
  id: 'Masukkan nominal pasar.', ms: 'Masukkan amaun pasaran.', th: 'ระบุจำนวนเงินของตลาด', vi: 'Nhập số tiền thị trường.',
};
const differentProducts = {
  'zh-Hans': '不同主商品可分别触发。', 'zh-Hant': '不同主商品可分別觸發。', en: 'Different main products can trigger these rules separately. ',
  fr: 'Des produits principaux différents peuvent déclencher ces règles séparément. ', de: 'Verschiedene Hauptprodukte können diese Regeln getrennt auslösen. ',
  es: 'Distintos productos principales pueden activar estas reglas por separado. ', it: 'Prodotti principali diversi possono attivare queste regole separatamente. ',
  nl: 'Verschillende hoofdproducten kunnen deze regels apart activeren. ', sv: 'Olika huvudprodukter kan utlösa reglerna var för sig. ',
  tr: 'Farklı ana ürünler bu kuralları ayrı ayrı tetikleyebilir. ', 'pt-BR': 'Produtos principais diferentes podem acionar estas regras separadamente. ',
  ja: '異なる主商品がそれぞれのルールを適用する場合があります。', id: 'Produk utama berbeda dapat memicu aturan ini secara terpisah. ',
  ms: 'Produk utama berbeza boleh mencetuskan peraturan ini secara berasingan. ', th: 'สินค้าหลักต่างกันอาจเรียกใช้กฎเหล่านี้แยกกัน ', vi: 'Các sản phẩm chính khác nhau có thể kích hoạt từng quy tắc riêng. ',
};
export function marketMoneyAmountRequired(locale: string): string {
  return amountRequired[APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en'];
}

export function marketMoneySaveMessage(locale: string): string {
  return copy[APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en'][3];
}

export function marketMoneyRuleLabel(rule: OfferMoneyRuleReference, locale: string, productTitles: Record<string, string> = {}): string {
  const role = rule.kind === 'tier' ? campaignText(locale, 'offerBar') : offerText(locale, rule.kind === 'bundle' ? 'bundles' : 'gifts');
  const title = rule.kind === 'tier' ? rule.label : productTitles[rule.productId!] ?? rule.productId;
  return `${role} #${rule.index + 1}${title ? `「${title}」` : ''}`;
}

export function marketMoneyIssueText(issue: MarketMoneyIssue, locale: string, productTitles: Record<string, string> = {}): string {
  const language = APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en';
  const source = issue.source;
  const name = marketMoneyRuleLabel(source, language, productTitles);
  const mode = `${campaignText(language, source.mode === 'auto_convert' ? 'autoConvert' : 'specifyAmount')}${source.mode === 'specified_amount' ? ` ${source.currencyCode}` : ''}`;
  if (issue.reason === 'bundle_market_amount_required') return requiredCopy[language][0].replace('{{source}}', name).replace('{{currency}}', source.currencyCode ?? '');
  if (issue.mixedTriggerModes && issue.triggerSources) {
    const representatives = [...new Map(issue.triggerSources.map(rule => [modeKey(rule), rule])).values()].slice(0, 2);
    return triggerCopy[language][1].replace('{{sources}}', representatives.map(rule => marketMoneyRuleLabel(rule, language, productTitles)).join(' / '));
  }
  if (issue.reason === 'bundle_trigger') return triggerCopy[language][0].replace('{{source}}', name).replace('{{mode}}', mode);
  return `${issue.reason === 'different_main_products' ? differentProducts[language] : ''}${copy[language][0].replace('{{source}}', name).replace('{{mode}}', mode)}`;
}

export function MarketMoneyFeedback({ id, issue, locale, productTitles = {}, canApply, onApply, onLocate }: {
  id: string; issue: MarketMoneyIssue | null; locale: string; productTitles?: Record<string, string>;
  canApply: boolean; onApply: () => void; onLocate: () => void;
}) {
  if (!issue) return null;
  const language = APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en';
  const text = copy[language];
  const mode = `${campaignText(language, issue.source.mode === 'auto_convert' ? 'autoConvert' : 'specifyAmount')}${issue.source.mode === 'specified_amount' ? ` ${issue.source.currencyCode}` : ''}`;
  return <div id={id} className={styles.marketMoneyHint} data-money-conflict role="note">
    <p>{marketMoneyIssueText(issue, language, productTitles)}</p>
    <div className={styles.marketMoneyActions}>
      {!issue.mixedTriggerModes && <button type="button" data-money-apply disabled={!canApply} onClick={onApply}>{issue.reason === 'bundle_market_amount_required' ? requiredCopy[language][1].replace('{{currency}}', issue.source.currencyCode ?? '') : text[1].replace('{{mode}}', mode)}</button>}
      <button type="button" data-money-source onClick={onLocate}>{text[2]}</button>
    </div>
  </div>;
}
