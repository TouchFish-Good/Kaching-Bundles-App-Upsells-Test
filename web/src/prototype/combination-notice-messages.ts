// [source heading, own tier source, all markets, zero-discount notice, market restriction]
const messages: Record<string, readonly string[]> = {
  'zh-hans': ['来源', '当前档位优惠配置', '全部市场', '以下捆绑商品无本活动优惠，可参与主站{{types}}。', '以下档位触发指定市场金额优惠时，优惠商品不可叠加{{types}}。'],
  'zh-hant': ['來源', '目前檔位優惠設定', '全部市場', '以下捆綁商品無本活動優惠，可參與主站{{types}}。', '以下檔位觸發指定市場金額優惠時，優惠商品不可疊加{{types}}。'],
  en: ['Source', 'Current tier discount settings', 'All markets', 'These bundles receive no campaign discount and may qualify for store {{types}}.', 'When these tiers trigger specified market discounts, discounted items cannot combine with {{types}}.'],
  fr: ['Origine', 'Remise du palier actuel', 'Tous les marchés', 'Ces articles groupés sans remise de campagne peuvent bénéficier des {{types}} de la boutique.', 'Lorsque ces paliers déclenchent des montants par marché, les articles remisés ne se cumulent pas avec {{types}}.'],
  de: ['Quelle', 'Rabatteinstellungen dieser Stufe', 'Alle Märkte', 'Diese Bundle-Produkte erhalten keinen Aktionsrabatt und können für Shop-{{types}} infrage kommen.', 'Lösen diese Stufen marktspezifische Rabatte aus, sind rabattierte Artikel nicht mit {{types}} kombinierbar.'],
  es: ['Origen', 'Descuento del tramo actual', 'Todos los mercados', 'Estos paquetes no reciben descuento de campaña y pueden optar a {{types}} de la tienda.', 'Cuando estos tramos activan importes de mercado, los artículos descontados no se combinan con {{types}}.'],
  it: ['Origine', 'Sconto del livello attuale', 'Tutti i mercati', 'Questi bundle senza sconto della campagna possono beneficiare di {{types}} del negozio.', 'Quando questi livelli attivano importi per mercato, gli articoli scontati non si cumulano con {{types}}.'],
  nl: ['Bron', 'Korting van de huidige staffel', 'Alle markten', 'Deze bundels krijgen geen campagnekorting en kunnen in aanmerking komen voor winkelkortingen: {{types}}.', 'Bij marktspecifieke kortingen van deze staffels combineren afgeprijsde artikelen niet met {{types}}.'],
  sv: ['Källa', 'Rabattinställningar för aktuell nivå', 'Alla marknader', 'Dessa paket får ingen kampanjrabatt och kan kvalificera för butikens {{types}}.', 'När nivåerna aktiverar marknadsspecifika rabatter kombineras rabatterade artiklar inte med {{types}}.'],
  tr: ['Kaynak', 'Geçerli kademe indirim ayarları', 'Tüm pazarlar', 'Bu paketler kampanya indirimi almaz ve mağazanın {{types}} indirimlerine uygun olabilir.', 'Bu kademeler pazar tutarı indirimi uyguladığında indirimli ürünler {{types}} ile birleştirilemez.'],
  'pt-br': ['Origem', 'Desconto da faixa atual', 'Todos os mercados', 'Estes pacotes não recebem desconto da campanha e podem participar de {{types}} da loja.', 'Quando estas faixas ativam valores por mercado, os itens com desconto não acumulam {{types}}.'],
  ja: ['適用元', '現在の段階の割引設定', 'すべての市場', '以下のセット商品には本キャンペーンの割引がなく、ストアの{{types}}の対象となる場合があります。', '以下の段階で市場指定金額の割引が適用されると、割引商品は{{types}}と併用できません。'],
  id: ['Sumber', 'Pengaturan diskon tingkat ini', 'Semua pasar', 'Bundel ini tidak mendapat diskon kampanye dan dapat memenuhi syarat {{types}} toko.', 'Saat tingkat ini memicu diskon nominal pasar, item diskon tidak digabungkan dengan {{types}}.'],
  ms: ['Sumber', 'Tetapan diskaun peringkat ini', 'Semua pasaran', 'Bundle ini tiada diskaun kempen dan boleh layak untuk {{types}} kedai.', 'Apabila peringkat ini mencetuskan diskaun amaun pasaran, item berdiskaun tidak digabungkan dengan {{types}}.'],
  th: ['แหล่งที่มา', 'การตั้งค่าส่วนลดระดับปัจจุบัน', 'ทุกตลาด', 'สินค้าชุดเหล่านี้ไม่มีส่วนลดแคมเปญ และอาจเข้าร่วม{{types}}ของร้านค้าได้', 'เมื่อระดับเหล่านี้ใช้ส่วนลดจำนวนเงินเฉพาะตลาด สินค้าลดราคาจะใช้ร่วมกับ{{types}}ไม่ได้'],
  vi: ['Nguồn', 'Cài đặt giảm giá bậc hiện tại', 'Tất cả thị trường', 'Các gói này không có giảm giá chiến dịch và có thể đủ điều kiện nhận {{types}} của cửa hàng.', 'Khi các bậc này kích hoạt giảm giá theo thị trường, sản phẩm giảm giá không cộng dồn với {{types}}.'],
};
export function combinationNoticeText(locale: string, key: 'source' | 'tier' | 'all' | 'zero' | 'restricted', types = '') {
  return (messages[locale.toLowerCase()] ?? messages.en)[{ source: 0, tier: 1, all: 2, zero: 3, restricted: 4 }[key]].replace('{{types}}', types);
}
