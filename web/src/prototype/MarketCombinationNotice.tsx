import { campaignText } from './campaign-editor-messages';
import type { CombinationType, SpecifiedMarketCombinationRow } from './combination-policy';
import styles from '../pages/quantity-breaks.module.css';

// [product title, markets, actual specified-market discount limitation]
const copy: Record<string, readonly [string, string, string]> = {
  en: ['Product title', 'Markets', 'Because the following bundled products have specified market amounts configured, they cannot combine with store product, order or shipping discounts in those markets.'],
  'zh-hans': ['商品标题', '市场', '由于以下捆绑商品已配置指定市场金额，其在指定市场范围内不可与主站商品折扣、订单折扣及运费折扣叠加生效。'],
  'zh-hant': ['商品標題', '市場', '由於以下捆綁商品已配置指定市場金額，其在指定市場範圍內不可與主站商品折扣、訂單折扣及運費折扣疊加生效。'],
  fr: ['Titre du produit', 'Marchés', 'Lorsque ces produits groupés bénéficient de remises propres au marché, les lignes remisées par Function ne se cumulent pas avec ces remises : {{types}}.'],
  de: ['Produkttitel', 'Märkte', 'Bei marktspezifischen Rabatten für diese Bundle-Produkte sind die durch Function rabattierten Positionen nicht mit diesen Rabatten kombinierbar: {{types}}.'],
  es: ['Título del producto', 'Mercados', 'Cuando estos productos de paquete reciben descuentos específicos del mercado, las líneas descontadas por Function no se combinan con estos descuentos: {{types}}.'],
  it: ['Titolo del prodotto', 'Mercati', 'Quando questi prodotti bundle ricevono sconti specifici per mercato, le righe scontate da Function non sono cumulabili con questi sconti: {{types}}.'],
  nl: ['Producttitel', 'Markten', 'Bij marktspecifieke kortingen voor deze bundelproducten combineren de door Function afgeprijsde regels niet met deze kortingen: {{types}}.'],
  sv: ['Produkttitel', 'Marknader', 'När dessa paketprodukter får marknadsspecifika rabatter kombineras Function-rabatterade rader inte med dessa rabatter: {{types}}.'],
  tr: ['Ürün başlığı', 'Pazarlar', 'Bu paket ürünlere pazara özel indirim uygulandığında Function indirimli satırlar şu indirimlerle birleştirilmez: {{types}}.'],
  'pt-br': ['Título do produto', 'Mercados', 'Quando estes produtos do pacote recebem descontos específicos do mercado, as linhas com desconto Function não acumulam estes descontos: {{types}}.'],
  ja: ['商品名', '市場', '以下のセット商品に市場指定金額の割引が適用される場合、Function割引対象行は次の割引と併用できません：{{types}}。'],
  id: ['Judul produk', 'Pasar', 'Saat produk bundel ini mendapat diskon khusus pasar, baris diskon Function tidak digabungkan dengan diskon berikut: {{types}}.'],
  ms: ['Tajuk produk', 'Pasaran', 'Apabila produk bundle ini menerima diskaun khusus pasaran, baris diskaun Function tidak digabungkan dengan diskaun berikut: {{types}}.'],
  th: ['ชื่อสินค้า', 'ตลาด', 'เมื่อสินค้าชุดเหล่านี้ได้รับส่วนลดเฉพาะตลาด รายการที่ได้รับส่วนลด Function จะไม่รวมกับส่วนลดต่อไปนี้: {{types}}'],
  vi: ['Tên sản phẩm', 'Thị trường', 'Khi các sản phẩm gói này nhận giảm giá riêng theo thị trường, các dòng được Function giảm giá không cộng dồn với các giảm giá sau: {{types}}.'],
};

const tierNames: Record<string, string> = {"en": "Tier name", "zh-hans": "档位名称", "zh-hant": "檔位名稱", "fr": "Nom du palier", "de": "Staffelname", "es": "Nombre del tramo", "it": "Nome della fascia", "nl": "Staffelnaam", "sv": "Nivånamn", "tr": "Kademe adı", "pt-br": "Nome da faixa", "ja": "段階名", "id": "Nama tingkatan", "ms": "Nama peringkat", "th": "ชื่อระดับ", "vi": "Tên bậc"};

export function MarketCombinationNotice({ locale, rows, types, bundles = false }: { locale: string; rows: SpecifiedMarketCombinationRow[]; types: CombinationType[]; bundles?: boolean }) {
  if (!rows.length || !types.length) return null;
  const [title, markets, message] = copy[locale.toLowerCase()] ?? copy.en;
  const separator = /^(zh|ja)/i.test(locale) ? '、' : ', ';
  const names = types.map(type => campaignText(locale, type === 'product' ? 'otherProductDiscounts' : type === 'order' ? 'orderDiscounts' : 'shippingDiscounts')).join(separator);
  return <div className={styles.marketNotice} data-market-notice={bundles ? 'bundles' : 'tiers'}>
    <p>{bundles ? message.replace('{{types}}', names) : campaignText(locale, 'marketCombinationNotice', { types: names })}</p>
    <table><thead><tr><th>{bundles ? title : tierNames[locale.toLowerCase()] ?? tierNames.en}</th><th>{markets}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.tierId}><td>{row.label}</td><td>{row.marketNames.join(separator)}</td></tr>)}</tbody>
    </table>
  </div>;
}
