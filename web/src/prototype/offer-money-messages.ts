import { APP_LOCALES } from './admin-locale';
import { offerText } from './offer-messages';

// Merchant-facing explanations; technical protocol errors remain unchanged.
const messages = {
  "zh-Hans": [
    "市场金额设置冲突：同一市场中，可同时生效的非零固定金额优惠须使用相同金额模式和币种。",
    "购物车中的以下捆绑商品享受指定市场金额优惠时，本活动的优惠商品（含主商品）不可叠加{{types}}。",
    "{{discount}}跟随生效档位的市场设置。档位指定市场金额时，请填写本商品的对应市场金额；其余按店铺金额换算。",
    "市场金额设置",
    "不单独设置",
    "设置市场金额"
  ],
  "zh-Hant": [
    "市場金額設定衝突：同一市場中，可同時生效的非零固定金額優惠須使用相同金額模式和幣別。",
    "購物車中的以下捆綁商品享有指定市場金額優惠時，本活動的優惠商品（含主商品）不可疊加{{types}}。",
    "{{discount}}跟隨生效檔位的市場設定。檔位指定市場金額時，請填寫本商品的對應市場金額；其餘依商店金額換算。",
    "市場金額設定",
    "不另行設定",
    "設定市場金額"
  ],
  "en": [
    "Market amount conflict: nonzero fixed discounts that can apply together in a market must use the same money mode and currency.",
    "When these bundled cart items receive specified market discounts, products discounted by this campaign, including the main product, cannot combine with {{types}}.",
    "{{discount}} follows the active tier’s market settings. Enter this item’s market amount when the tier specifies one; other tiers use the store amount.",
    "Market amount settings",
    "No separate amount",
    "Set market amount"
  ],
  "fr": [
    "Conflit de montants : les remises fixes non nulles pouvant s’appliquer ensemble sur un marché doivent utiliser le même mode et la même devise.",
    "Lorsque ces articles groupés du panier bénéficient de remises propres au marché, les produits remisés par cette campagne, dont le produit principal, ne se cumulent pas avec {{types}}.",
    "{{discount}} suit le marché du palier actif. Saisissez le montant de cet article si le palier en précise un ; sinon, le montant boutique est utilisé.",
    "Montants par marché",
    "Aucun montant distinct",
    "Définir le montant"
  ],
  "de": [
    "Konflikt bei Marktbeträgen: Gemeinsam mögliche feste Rabatte über null müssen je Markt denselben Geldmodus und dieselbe Währung verwenden.",
    "Erhalten diese Bundle-Artikel im Warenkorb marktspezifische Rabatte, sind die durch diese Aktion rabattierten Produkte einschließlich des Hauptprodukts nicht mit {{types}} kombinierbar.",
    "{{discount}} folgt den Markteinstellungen der aktiven Stufe. Geben Sie bei einer marktspezifischen Stufe den Betrag dieses Artikels ein; sonst gilt der Shop-Betrag.",
    "Marktbetrag einstellen",
    "Kein separater Betrag",
    "Marktbetrag festlegen"
  ],
  "es": [
    "Conflicto de importes: los descuentos fijos distintos de cero que puedan aplicarse juntos en un mercado deben usar el mismo modo y moneda.",
    "Cuando estos artículos de paquete del carrito reciben descuentos específicos del mercado, los productos descontados por esta campaña, incluido el principal, no se combinan con {{types}}.",
    "{{discount}} sigue el mercado del tramo activo. Introduce el importe de este artículo si el tramo especifica uno; los demás usan el importe de la tienda.",
    "Importe por mercado",
    "Sin importe separado",
    "Fijar importe"
  ],
  "it": [
    "Conflitto negli importi: gli sconti fissi non nulli applicabili insieme in un mercato devono usare la stessa modalità e valuta.",
    "Quando questi articoli bundle nel carrello ricevono sconti specifici per mercato, i prodotti scontati da questa campagna, incluso il principale, non sono cumulabili con {{types}}.",
    "{{discount}} segue il mercato del livello attivo. Inserisci l’importo di questo articolo se il livello lo specifica; altrimenti si usa quello del negozio.",
    "Importi per mercato",
    "Nessun importo separato",
    "Imposta importo"
  ],
  "nl": [
    "Conflict in marktbedragen: vaste kortingen boven nul die samen kunnen gelden, moeten per markt dezelfde bedragmodus en valuta gebruiken.",
    "Als deze bundelartikelen in de winkelwagen marktspecifieke korting krijgen, combineren producten met campagnekorting, inclusief het hoofdproduct, niet met {{types}}.",
    "{{discount}} volgt de marktinstellingen van de actieve staffel. Vul het artikelbedrag in als de staffel een marktbedrag gebruikt; anders geldt het winkelbedrag.",
    "Marktbedrag instellen",
    "Geen apart bedrag",
    "Marktbedrag instellen"
  ],
  "sv": [
    "Konflikt i marknadsbelopp: fasta rabatter över noll som kan gälla samtidigt måste ha samma beloppsläge och valuta inom marknaden.",
    "När dessa paketartiklar i varukorgen får marknadsspecifika rabatter kombineras kampanjens rabatterade produkter, inklusive huvudprodukten, inte med {{types}}.",
    "{{discount}} följer den aktiva nivåns marknadsinställningar. Ange artikelns marknadsbelopp när nivån kräver det; annars används butikens belopp.",
    "Marknadsbelopp",
    "Inget separat belopp",
    "Ange marknadsbelopp"
  ],
  "tr": [
    "Pazar tutarı çakışması: bir pazarda birlikte uygulanabilen sıfır olmayan sabit indirimler aynı tutar modunu ve para birimini kullanmalıdır.",
    "Sepetteki bu paket ürünlere pazara özel indirim uygulandığında, ana ürün dahil bu kampanyadan indirim alan ürünler {{types}} ile birleştirilemez.",
    "{{discount}}, etkin kademenin pazar ayarlarını izler. Kademe pazar tutarı kullanıyorsa bu ürünün tutarını girin; diğer kademeler mağaza tutarını kullanır.",
    "Pazar tutarı ayarları",
    "Ayrı tutar yok",
    "Pazar tutarı belirle"
  ],
  "pt-BR": [
    "Conflito de valores: descontos fixos diferentes de zero que possam ser aplicados juntos no mercado devem usar o mesmo modo e moeda.",
    "Quando estes itens de pacote no carrinho recebem descontos específicos do mercado, os produtos com desconto desta campanha, incluindo o principal, não acumulam {{types}}.",
    "{{discount}} segue o mercado da faixa ativa. Informe o valor deste item quando a faixa especificar um valor por mercado; as demais usam o valor da loja.",
    "Valores por mercado",
    "Sem valor separado",
    "Definir valor"
  ],
  "ja": [
    "市場金額の設定が競合しています。同じ市場で同時に適用される可能性があるゼロ以外の固定金額割引は、方式と通貨を統一してください。",
    "カート内の以下のセット商品に市場指定金額の割引が適用される場合、本キャンペーンの割引商品（主商品を含む）は{{types}}と併用できません。",
    "{{discount}}は適用中の段階の市場設定に従います。段階に市場金額がある場合は、この商品の市場金額を入力してください。それ以外は店舗金額を使用します。",
    "市場金額の設定",
    "個別に設定しない",
    "市場金額を設定"
  ],
  "id": [
    "Konflik nominal pasar: diskon tetap bukan nol yang dapat berlaku bersama dalam satu pasar harus memakai mode dan mata uang yang sama.",
    "Saat item bundel ini dalam keranjang mendapat diskon khusus pasar, produk yang didiskon kampanye ini, termasuk produk utama, tidak digabungkan dengan {{types}}.",
    "{{discount}} mengikuti pasar tingkat aktif. Isi nominal item ini jika tingkat menetapkan nominal pasar; tingkat lain memakai nominal toko.",
    "Pengaturan nominal pasar",
    "Tanpa nominal terpisah",
    "Atur nominal pasar"
  ],
  "ms": [
    "Konflik amaun pasaran: diskaun tetap bukan sifar yang boleh digunakan bersama dalam satu pasaran mesti menggunakan mod dan mata wang yang sama.",
    "Apabila item bundle ini dalam troli menerima diskaun khusus pasaran, produk yang didiskaun oleh kempen ini, termasuk produk utama, tidak digabungkan dengan {{types}}.",
    "{{discount}} mengikut tetapan pasaran peringkat aktif. Masukkan amaun item ini jika peringkat menetapkan amaun pasaran; selainnya menggunakan amaun kedai.",
    "Tetapan amaun pasaran",
    "Tiada amaun berasingan",
    "Tetapkan amaun pasaran"
  ],
  "th": [
    "การตั้งค่าจำนวนเงินขัดแย้งกัน ส่วนลดจำนวนเงินคงที่ที่ไม่ใช่ศูนย์ซึ่งอาจใช้พร้อมกันในตลาดเดียวกันต้องใช้รูปแบบและสกุลเงินเดียวกัน",
    "เมื่อสินค้าชุดต่อไปนี้ในรถเข็นได้รับส่วนลดจำนวนเงินเฉพาะตลาด สินค้าที่ได้รับส่วนลดจากแคมเปญนี้รวมถึงสินค้าหลักจะไม่สามารถรวมกับ{{types}}ได้",
    "{{discount}} จะใช้การตั้งค่าตลาดของระดับที่มีผล หากระดับกำหนดจำนวนเงินตลาด ให้ระบุจำนวนเงินของสินค้านี้ มิฉะนั้นจะใช้จำนวนเงินร้านค้า",
    "ตั้งค่าจำนวนเงินตลาด",
    "ไม่ตั้งค่าแยก",
    "กำหนดจำนวนเงินตลาด"
  ],
  "vi": [
    "Xung đột số tiền thị trường: các giảm giá cố định khác không có thể áp dụng cùng nhau trong một thị trường phải dùng cùng chế độ và tiền tệ.",
    "Khi các sản phẩm gói này trong giỏ nhận giảm giá riêng theo thị trường, sản phẩm được chiến dịch giảm giá, gồm sản phẩm chính, không cộng dồn với {{types}}.",
    "{{discount}} theo thị trường của bậc đang áp dụng. Nhập số tiền của sản phẩm này nếu bậc chỉ định số tiền thị trường; các bậc khác dùng số tiền cửa hàng.",
    "Cài đặt số tiền thị trường",
    "Không đặt riêng",
    "Đặt số tiền thị trường"
  ]
} as const;

export function offerMoneyText(locale: string, key: 'conflict' | 'notice' | 'conversion' | 'setting' | 'noMarketAmount' | 'setMarketAmount', types = '', discountType: 'fixed_price' | 'fixed_amount' = 'fixed_price'): string {
  const index = { conflict: 0, notice: 1, conversion: 2, setting: 3, noMarketAmount: 4, setMarketAmount: 5 }[key];
  return messages[APP_LOCALES.find(code => code.toLowerCase() === locale.toLowerCase()) ?? 'en'][index].replace('{{types}}', types).replace('{{discount}}', offerText(locale, discountType));
}
