import type { OfferMoneyConflict, OfferMoneyRuleReference } from '../../../shared/offer-money-conflicts.mjs';
import { APP_LOCALES } from './admin-locale';
import { CampaignApiError } from './campaign-api';
import { campaignText } from './campaign-editor-messages';
import { offerText } from './offer-messages';
import { offerValidationMessage } from './offer-validation-messages';

const corrections = {
  'zh-Hans': '请统一此市场的金额模式和币种。', 'zh-Hant': '請統一此市場的金額模式和幣別。',
  en: 'Use the same money mode and currency in this market.', fr: 'Utilisez le même mode de montant et la même devise sur ce marché.',
  de: 'Verwenden Sie in diesem Markt denselben Geldmodus und dieselbe Währung.', es: 'Usa el mismo modo de importe y moneda en este mercado.',
  it: 'Usa la stessa modalità e valuta in questo mercato.', nl: 'Gebruik dezelfde bedragmodus en valuta in deze markt.',
  sv: 'Använd samma beloppsläge och valuta på denna marknad.', tr: 'Bu pazarda aynı tutar modunu ve para birimini kullanın.',
  'pt-BR': 'Use o mesmo modo de valor e moeda neste mercado.', ja: 'この市場の金額方式と通貨を統一してください。',
  ms: 'Gunakan mod amaun dan mata wang yang sama dalam pasaran ini.', id: 'Gunakan mode nominal dan mata uang yang sama di pasar ini.',
  th: 'ใช้รูปแบบจำนวนเงินและสกุลเงินเดียวกันในตลาดนี้', vi: 'Dùng cùng chế độ số tiền và tiền tệ trong thị trường này.',
};

function validConflicts(value: unknown): value is OfferMoneyConflict[] {
  return Array.isArray(value) && value.length > 0 && value.every(c => c && typeof c.marketId === 'string' && Array.isArray(c.rules) && c.rules.length > 1 && c.rules.every((r: OfferMoneyRuleReference) =>
    r && ['tier', 'gift', 'bundle'].includes(r.kind) && typeof r.id === 'string' && Number.isSafeInteger(r.index) && r.index >= 0 &&
    (r.mode === 'auto_convert' || r.mode === 'specified_amount' && typeof r.currencyCode === 'string') &&
    (r.kind === 'tier' || typeof r.productId === 'string')));
}

/** Resolve labels only after a structured validation failure; never retry a write. */
export async function campaignSaveErrorMessage(error: unknown, locale: string, fetcher: typeof fetch): Promise<string> {
  const fallback = offerValidationMessage(error instanceof Error ? error.message : String(error), locale);
  if (!(error instanceof CampaignApiError) || !validConflicts(error.moneyConflicts)) return fallback;
  const conflicts = error.moneyConflicts;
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
  return conflicts.map(conflict => {
    const entries = conflict.rules.map(rule => {
      const role = rule.kind === 'tier' ? campaignText(language, 'offerBar') : offerText(language, rule.kind === 'bundle' ? 'bundles' : 'gifts');
      const title = rule.kind === 'tier' ? rule.label : products.get(rule.productId!) ?? rule.productId;
      const mode = campaignText(language, rule.mode === 'auto_convert' ? 'autoConvert' : 'specifyAmount');
      return `${role} #${rule.index + 1}${title ? `「${title}」` : ''}（${mode}${rule.mode === 'specified_amount' ? ` ${rule.currencyCode}` : ''}）`;
    }).join(chinese ? '；' : '; ');
    return `${markets.get(conflict.marketId) ?? conflict.marketId}${chinese ? '：' : ': '}${entries}${chinese ? '。' : '. '}${corrections[language]}`;
  }).join('\n');
}
