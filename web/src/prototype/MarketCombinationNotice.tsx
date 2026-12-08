import { combinationNoticeText } from './combination-notice-messages';
import { offerText } from './offer-messages';
import { campaignText } from './campaign-editor-messages';
import type { CombinationType, SpecifiedMarketCombinationRow } from './combination-policy';
import styles from '../pages/quantity-breaks.module.css';

// [product title, markets]
const copy: Record<string, readonly [string, string]> = {
  en: ['Product title', 'Markets'],
  'zh-hans': ['商品标题', '市场'],
  'zh-hant': ['商品標題', '市場'],
  fr: ['Titre du produit', 'Marchés'],
  de: ['Produkttitel', 'Märkte'],
  es: ['Título del producto', 'Mercados'],
  it: ['Titolo del prodotto', 'Mercati'],
  nl: ['Producttitel', 'Markten'],
  sv: ['Produkttitel', 'Marknader'],
  tr: ['Ürün başlığı', 'Pazarlar'],
  'pt-br': ['Título do produto', 'Mercados'],
  ja: ['商品名', '市場'],
  id: ['Judul produk', 'Pasar'],
  ms: ['Tajuk produk', 'Pasaran'],
  th: ['ชื่อสินค้า', 'ตลาด'],
  vi: ['Tên sản phẩm', 'Thị trường'],
};

const tierNames: Record<string, string> = {"en": "Tier name", "zh-hans": "档位名称", "zh-hant": "檔位名稱", "fr": "Nom du palier", "de": "Staffelname", "es": "Nombre del tramo", "it": "Nome della fascia", "nl": "Staffelnaam", "sv": "Nivånamn", "tr": "Kademe adı", "pt-br": "Nome da faixa", "ja": "段階名", "id": "Nama tingkatan", "ms": "Nama peringkat", "th": "ชื่อระดับ", "vi": "Tên bậc"};

export function MarketCombinationNotice({ locale, rows, types, bundles = false }: { locale: string; rows: SpecifiedMarketCombinationRow[]; types: CombinationType[]; bundles?: boolean }) {
  if (!rows.length || !types.length) return null;
  const [title, markets] = copy[locale.toLowerCase()] ?? copy.en;
  const separator = /^(zh|ja)/i.test(locale) ? '、' : ', ';
  const typeNames = types.map(type => campaignText(locale, type === 'product' ? 'otherProductDiscounts' : type === 'order' ? 'orderDiscounts' : 'shippingDiscounts'));
  const names = /^zh/i.test(locale) && typeNames.length > 1 ? `${typeNames.slice(0, -1).join('、')}及${typeNames.at(-1)}` : typeNames.join(separator);
  const sourceText = (sources: NonNullable<SpecifiedMarketCombinationRow['sources']>) => {
    const own = sources.some(source => source.kind === 'tier');
    const numbers = sources.flatMap(source => source.kind === 'bundle' ? [`#${source.index + 1}`] : []);
    return [...(own ? [combinationNoticeText(locale, 'tier')] : []), ...(numbers.length ? [`${offerText(locale, 'bundles')}${/^zh/i.test(locale) ? '：' : ': '}${numbers.join(separator)}`] : [])].join(separator);
  };
  return <div className={styles.marketNotice} data-market-notice={bundles ? 'bundles' : 'tiers'}>
    <p>{combinationNoticeText(locale, bundles ? 'zero' : 'restricted', names)}</p>
    <table><thead><tr><th scope="col">{bundles ? title : tierNames[locale.toLowerCase()] ?? tierNames.en}</th><th scope="col">{markets}</th>{!bundles && <th scope="col">{combinationNoticeText(locale, 'source')}</th>}</tr></thead>
      <tbody>{rows.map(row => <tr key={`${row.tierId}:${row.marketNames.join(',')}`}><td>{row.label}</td><td>{row.allMarkets ? combinationNoticeText(locale, 'all') : row.marketNames.join(separator)}</td>{!bundles && <td title={row.marketSources?.map(entry => `${entry.marketName}: ${sourceText(entry.sources)}`).join('\n')}>{sourceText(row.sources ?? [{ kind: 'tier' }])}</td>}</tr>)}</tbody>
    </table>
  </div>;
}
