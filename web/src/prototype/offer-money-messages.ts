import { APP_LOCALES } from './admin-locale';

// Merchant-facing explanations; technical protocol errors remain unchanged.
const messages = {
  "zh-Hans": [
    "市场金额设置冲突：同一市场的非零固定金额规则须使用一致的金额模式和币种。",
    "购物车中的以下捆绑商品享受指定市场金额优惠时，本活动的优惠商品（含主商品）不可叠加{{types}}。",
    "同一市场下，金额方式需与主商品的固定金额档位保持一致，优惠金额可单独设置。自动换算按店铺金额及 SHOPLINE 汇率计算。"
  ],
  "zh-Hant": [
    "市場金額設定衝突：同一市場的非零固定金額規則須使用一致的金額模式和幣別。",
    "購物車中的以下捆綁商品享有指定市場金額優惠時，本活動的優惠商品（含主商品）不可疊加{{types}}。",
    "同一市場下，金額方式須與主商品的固定金額檔位保持一致，優惠金額可單獨設定。自動換算依商店金額及 SHOPLINE 匯率計算。"
  ],
  "en": [
    "Market amount conflict: nonzero fixed-amount rules within a market must use the same money mode and currency.",
    "When these bundled cart items receive specified market discounts, products discounted by this campaign, including the main product, cannot combine with {{types}}.",
    "Within each market, use the same money mode as the main product’s fixed-amount tiers. Discount amounts can be set separately. Automatic conversion uses store amounts and SHOPLINE exchange rates."
  ],
  "fr": [
    "Conflit de montants : sur un même marché, les règles de montant fixe non nul doivent utiliser le même mode et la même devise.",
    "Lorsque ces articles groupés du panier bénéficient de remises propres au marché, les produits remisés par cette campagne, dont le produit principal, ne se cumulent pas avec {{types}}.",
    "Sur chaque marché, utilisez le même mode de montant que les paliers à montant fixe du produit principal. Les montants des remises se règlent séparément. La conversion utilise les montants de la boutique et les taux SHOPLINE."
  ],
  "de": [
    "Konflikt bei Marktbeträgen: Feste Beträge über null müssen je Markt denselben Geldmodus und dieselbe Währung verwenden.",
    "Erhalten diese Bundle-Artikel im Warenkorb marktspezifische Rabatte, sind die durch diese Aktion rabattierten Produkte einschließlich des Hauptprodukts nicht mit {{types}} kombinierbar.",
    "Verwenden Sie je Markt denselben Geldmodus wie die Festbetragsstaffeln des Hauptprodukts. Rabattbeträge können separat eingestellt werden. Die Umrechnung nutzt Shop-Beträge und SHOPLINE-Wechselkurse."
  ],
  "es": [
    "Conflicto de importes: las reglas de importe fijo distinto de cero deben usar el mismo modo y moneda en cada mercado.",
    "Cuando estos artículos de paquete del carrito reciben descuentos específicos del mercado, los productos descontados por esta campaña, incluido el principal, no se combinan con {{types}}.",
    "En cada mercado, usa el mismo modo de importe que los tramos de importe fijo del producto principal. Los importes de descuento se configuran por separado. La conversión usa importes de la tienda y tipos de cambio SHOPLINE."
  ],
  "it": [
    "Conflitto negli importi: le regole a importo fisso diverso da zero devono usare la stessa modalità e valuta in ogni mercato.",
    "Quando questi articoli bundle nel carrello ricevono sconti specifici per mercato, i prodotti scontati da questa campagna, incluso il principale, non sono cumulabili con {{types}}.",
    "In ogni mercato, usa la stessa modalità delle fasce a importo fisso del prodotto principale. Gli importi degli sconti si impostano separatamente. La conversione usa gli importi del negozio e i tassi SHOPLINE."
  ],
  "nl": [
    "Conflict in marktbedragen: vaste bedragen boven nul moeten per markt dezelfde bedragmodus en valuta gebruiken.",
    "Als deze bundelartikelen in de winkelwagen marktspecifieke korting krijgen, combineren producten met campagnekorting, inclusief het hoofdproduct, niet met {{types}}.",
    "Gebruik per markt dezelfde bedragmodus als de vastebedragstaffels van het hoofdproduct. Kortingsbedragen kunnen apart worden ingesteld. Omrekening gebruikt winkelbedragen en SHOPLINE-wisselkoersen."
  ],
  "sv": [
    "Konflikt i marknadsbelopp: fasta belopp över noll måste ha samma beloppsläge och valuta inom varje marknad.",
    "När dessa paketartiklar i varukorgen får marknadsspecifika rabatter kombineras kampanjens rabatterade produkter, inklusive huvudprodukten, inte med {{types}}.",
    "Använd samma beloppsläge som huvudproduktens nivåer med fasta belopp på varje marknad. Rabattbelopp kan ställas in separat. Omräkning använder butikens belopp och SHOPLINE-växelkurser."
  ],
  "tr": [
    "Pazar tutarı çakışması: sıfır olmayan sabit tutar kuralları aynı pazarda aynı tutar modunu ve para birimini kullanmalıdır.",
    "Sepetteki bu paket ürünlere pazara özel indirim uygulandığında, ana ürün dahil bu kampanyadan indirim alan ürünler {{types}} ile birleştirilemez.",
    "Her pazarda ana ürünün sabit tutarlı kademeleriyle aynı tutar modunu kullanın. İndirim tutarları ayrı ayarlanabilir. Otomatik dönüşüm mağaza tutarlarını ve SHOPLINE kurlarını kullanır."
  ],
  "pt-BR": [
    "Conflito de valores: regras de valor fixo diferente de zero devem usar o mesmo modo e moeda em cada mercado.",
    "Quando estes itens de pacote no carrinho recebem descontos específicos do mercado, os produtos com desconto desta campanha, incluindo o principal, não acumulam {{types}}.",
    "Em cada mercado, use o mesmo modo de valor das faixas de valor fixo do produto principal. Os valores dos descontos podem ser definidos separadamente. A conversão usa valores da loja e taxas SHOPLINE."
  ],
  "ja": [
    "市場金額の設定が競合しています。同じ市場のゼロ以外の固定金額ルールは、方式と通貨を統一してください。",
    "カート内の以下のセット商品に市場指定金額の割引が適用される場合、本キャンペーンの割引商品（主商品を含む）は{{types}}と併用できません。",
    "同じ市場では、主商品の固定金額の段階と金額方式を統一してください。割引金額は個別に設定できます。自動換算には店舗金額とSHOPLINE為替レートを使用します。"
  ],
  "id": [
    "Konflik nominal pasar: aturan nominal tetap bukan nol dalam satu pasar harus memakai mode dan mata uang yang sama.",
    "Saat item bundel ini dalam keranjang mendapat diskon khusus pasar, produk yang didiskon kampanye ini, termasuk produk utama, tidak digabungkan dengan {{types}}.",
    "Di setiap pasar, gunakan mode nominal yang sama dengan tingkat nominal tetap produk utama. Nominal diskon dapat diatur terpisah. Konversi otomatis memakai nominal toko dan kurs SHOPLINE."
  ],
  "ms": [
    "Konflik amaun pasaran: peraturan amaun tetap bukan sifar dalam satu pasaran mesti menggunakan mod dan mata wang yang sama.",
    "Apabila item bundle ini dalam troli menerima diskaun khusus pasaran, produk yang didiskaun oleh kempen ini, termasuk produk utama, tidak digabungkan dengan {{types}}.",
    "Dalam setiap pasaran, gunakan mod amaun yang sama dengan peringkat amaun tetap produk utama. Amaun diskaun boleh ditetapkan berasingan. Penukaran automatik menggunakan amaun kedai dan kadar SHOPLINE."
  ],
  "th": [
    "การตั้งค่าจำนวนเงินขัดแย้งกัน กฎจำนวนเงินคงที่ที่ไม่ใช่ศูนย์ในตลาดเดียวกันต้องใช้รูปแบบและสกุลเงินเดียวกัน",
    "เมื่อสินค้าชุดต่อไปนี้ในรถเข็นได้รับส่วนลดจำนวนเงินเฉพาะตลาด สินค้าที่ได้รับส่วนลดจากแคมเปญนี้รวมถึงสินค้าหลักจะไม่สามารถรวมกับ{{types}}ได้",
    "ในตลาดเดียวกัน ให้ใช้รูปแบบจำนวนเงินเดียวกับระดับจำนวนเงินคงที่ของสินค้าหลัก โดยกำหนดจำนวนส่วนลดแยกกันได้ การแปลงอัตโนมัติใช้จำนวนเงินร้านค้าและอัตรา SHOPLINE"
  ],
  "vi": [
    "Xung đột số tiền thị trường: quy tắc số tiền cố định khác không trong cùng thị trường phải dùng cùng chế độ và tiền tệ.",
    "Khi các sản phẩm gói này trong giỏ nhận giảm giá riêng theo thị trường, sản phẩm được chiến dịch giảm giá, gồm sản phẩm chính, không cộng dồn với {{types}}.",
    "Trong mỗi thị trường, dùng cùng chế độ số tiền với các bậc số tiền cố định của sản phẩm chính. Số tiền giảm giá có thể đặt riêng. Quy đổi tự động dùng số tiền cửa hàng và tỷ giá SHOPLINE."
  ]
} as const;

export function offerMoneyText(locale: string, key: 'conflict' | 'notice' | 'conversion', types = ''): string {
  const index = { conflict: 0, notice: 1, conversion: 2 }[key];
  return messages[APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en'][index].replace('{{types}}', types);
}
