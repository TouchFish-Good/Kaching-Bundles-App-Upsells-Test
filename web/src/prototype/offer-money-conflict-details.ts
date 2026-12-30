import { offerIssueMessage } from './campaign-batch-feedback';
import { collectionScopeText } from './collection-scope-feedback';
import type { OfferMoneyConflict, OfferMoneyRuleReference } from '../../../shared/offer-money-conflicts.mjs';
import { APP_LOCALES } from './admin-locale';
import { CampaignApiError } from './campaign-api';
import { campaignText } from './campaign-editor-messages';
import { offerText } from './offer-messages';
import { offerValidationMessage } from './offer-validation-messages';
import { getMarketMoneyIssue, marketMoneyIssueText, marketMoneyRuleLabel } from './MarketMoneyFeedback';

const corrections = {
  'zh-Hans': '同时生效的优惠需使用相同金额方式和币种。', 'zh-Hant': '同時生效的優惠須使用相同金額方式和幣別。',
  en: 'Discounts that can apply together must use the same money mode and currency.', fr: 'Les remises pouvant s’appliquer ensemble doivent utiliser le même mode et la même devise.',
  de: 'Gemeinsam mögliche Rabatte müssen denselben Geldmodus und dieselbe Währung verwenden.', es: 'Los descuentos que puedan aplicarse juntos deben usar el mismo modo y moneda.',
  it: 'Gli sconti applicabili insieme devono usare la stessa modalità e valuta.', nl: 'Kortingen die samen kunnen gelden, moeten dezelfde bedragmodus en valuta gebruiken.',
  sv: 'Rabatter som kan gälla samtidigt måste ha samma beloppsläge och valuta.', tr: 'Birlikte uygulanabilen indirimler aynı tutar modunu ve para birimini kullanmalıdır.',
  'pt-BR': 'Descontos que possam ser aplicados juntos devem usar o mesmo modo e moeda.', ja: '同時に適用される可能性がある割引は金額方式と通貨を統一してください。',
  ms: 'Diskaun yang boleh digunakan bersama mesti menggunakan mod amaun dan mata wang yang sama.', id: 'Diskon yang dapat berlaku bersama harus memakai mode nominal dan mata uang yang sama.',
  th: 'ส่วนลดที่อาจใช้พร้อมกันต้องใช้รูปแบบจำนวนเงินและสกุลเงินเดียวกัน', vi: 'Các giảm giá có thể áp dụng cùng nhau phải dùng cùng chế độ số tiền và tiền tệ.',
};

const otherRules = {
  'zh-Hans': '其余金额规则使用{{mode}}。', 'zh-Hant': '其餘金額規則使用{{mode}}。',
  en: 'Other monetary rules use {{mode}}.', fr: 'Les autres règles de montant utilisent {{mode}}.',
  de: 'Die übrigen Betragsregeln verwenden {{mode}}.', es: 'Las demás reglas de importe usan {{mode}}.',
  it: 'Le altre regole di importo usano {{mode}}.', nl: 'De overige bedragregels gebruiken {{mode}}.',
  sv: 'Övriga beloppsregler använder {{mode}}.', tr: 'Diğer tutar kuralları {{mode}} kullanır.',
  'pt-BR': 'As demais regras de valor usam {{mode}}.', ja: 'その他の金額ルールは{{mode}}を使用しています。',
  ms: 'Peraturan amaun lain menggunakan {{mode}}.', id: 'Aturan nominal lainnya memakai {{mode}}.',
  th: 'กฎจำนวนเงินอื่นใช้ {{mode}}', vi: 'Các quy tắc số tiền còn lại dùng {{mode}}.',
};

// Summarize a uniquely largest mode group once, retaining the exact identities
// of every differing rule. A tie keeps both sides explicit without choosing one.
function summarizeConflict(conflict: OfferMoneyConflict): OfferMoneyConflict & { remaining?: OfferMoneyRuleReference } {
  const groups = new Map<string, OfferMoneyRuleReference[]>();
  for (const rule of conflict.rules) {
    const key = rule.mode === 'auto_convert' ? 'auto' : `specified:${rule.currencyCode}`;
    groups.set(key, [...(groups.get(key) ?? []), rule]);
  }
  const ranked = [...groups.values()].sort((a, b) => b.length - a.length);
  if (ranked.length < 2 || ranked[0].length === ranked[1].length) return conflict;
  const summarized = new Set(ranked[0]);
  return { ...conflict, rules: conflict.rules.filter(rule => !summarized.has(rule)), remaining: ranked[0][0] };
}

function validConflicts(value: unknown): value is OfferMoneyConflict[] {
  return Array.isArray(value) && value.length > 0 && value.every(c => c && typeof c.marketId === 'string' && Array.isArray(c.rules) && c.rules.length > 1 && c.rules.every((r: OfferMoneyRuleReference) =>
    r && ['tier', 'gift', 'bundle'].includes(r.kind) && typeof r.id === 'string' && Number.isSafeInteger(r.index) && r.index >= 0 &&
    (r.mode === 'auto_convert' || r.mode === 'specified_amount' && typeof r.currencyCode === 'string') &&
    (r.kind === 'tier' || typeof r.productId === 'string')));
}

/** Resolve labels only after a structured validation failure; never retry a write. */
export async function campaignSaveErrorMessage(error: unknown, locale: string, fetcher: typeof fetch): Promise<string> {
  if (error instanceof CampaignApiError && error.offerIssue) return offerIssueMessage(locale, error.offerIssue);
  if (error instanceof Error && /Collection membership verification found no current products\./i.test(error.message)) return collectionScopeText(locale, 'activateBlocked');
  const fallback = offerValidationMessage(error instanceof Error ? error.message : String(error), locale);
  if (!(error instanceof CampaignApiError) || !validConflicts(error.moneyConflicts)) return fallback;
  // One actionable pair per market keeps save failures short. The editor shows
  // every affected field; older grouped responses retain their compact summary.
  const seenMarkets = new Set<string>();
  const conflicts = error.moneyConflicts.flatMap(conflict => {
    if (conflict.reason && seenMarkets.has(conflict.marketId)) return [];
    seenMarkets.add(conflict.marketId);
    return [conflict.reason ? { ...conflict, remaining: undefined } : summarizeConflict(conflict)];
  });
  const productIds = [...new Set(conflicts.flatMap(c => c.rules.flatMap(r => r.productId ? [r.productId] : [])))];
  const products = new Map<string, string>();
  const markets = new Map<string, string>();
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 4000);
  const requests: Promise<void>[] = [];
  async function read(url: string): Promise<Record<string, unknown>> {
    const response = await fetcher(url, { credentials: 'same-origin', signal: controller.signal });
    if (!response.ok) throw new Error('Names unavailable');
    return response.json();
  }
  requests.push(read('/api/quantity-breaks/markets').then(body => {
    if (Array.isArray(body.markets)) for (const m of body.markets) if (m && typeof m.id === 'string' && typeof m.name === 'string') markets.set(m.id, m.name);
  }));
  // Keep each selected-product lookup bounded.
  for (let i = 0; i < productIds.length; i += 50) {
    requests.push(read(`/api/quantity-breaks/products?ids=${encodeURIComponent(productIds.slice(i, i + 50).join(','))}`).then(body => {
      if (Array.isArray(body.products)) for (const p of body.products) if (p && typeof p.id === 'string' && typeof p.title === 'string') products.set(p.id, p.title);
    }));
  }
  try { await Promise.allSettled(requests); } finally { clearTimeout(deadline); }
  const language = APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en';
  const chinese = language.startsWith('zh');
  const modeLabel = (rule: OfferMoneyRuleReference) => `${campaignText(language, rule.mode === 'auto_convert' ? 'autoConvert' : 'specifyAmount')}${rule.mode === 'specified_amount' ? ` ${rule.currencyCode}` : ''}`;
  return conflicts.map(conflict => {
    if (conflict.reason === 'bundle_trigger' || conflict.reason === 'bundle_market_amount_required') {
      const bundle = conflict.rules.find(rule => rule.kind === 'bundle');
      const issue = bundle && getMarketMoneyIssue([conflict], 'bundle', bundle.id, conflict.marketId);
      if (bundle && issue) {
        const titles = Object.fromEntries(products);
        return `${markets.get(conflict.marketId) ?? conflict.marketId}${chinese ? '：' : ': '}${marketMoneyRuleLabel(bundle, language, titles)}${chinese ? '：' : ': '}${marketMoneyIssueText(issue, language, titles)}`;
      }
    }
    const entries = conflict.rules.map(rule => {
      const role = rule.kind === 'tier' ? campaignText(language, 'offerBar') : offerText(language, rule.kind === 'bundle' ? 'bundles' : 'gifts');
      const title = rule.kind === 'tier' ? rule.label : products.get(rule.productId!) ?? rule.productId;
      return `${role} #${rule.index + 1}${title ? `「${title}」` : ''}（${modeLabel(rule)}）`;
    }).join(chinese ? '；' : '; ');
    const remaining = conflict.remaining ? otherRules[language].replace('{{mode}}', modeLabel(conflict.remaining)) : '';
    return `${markets.get(conflict.marketId) ?? conflict.marketId}${chinese ? '：' : ': '}${entries}${chinese ? '。' : '. '}${remaining}${remaining && !chinese ? ' ' : ''}${corrections[language]}`;
  }).join('\n');
}
