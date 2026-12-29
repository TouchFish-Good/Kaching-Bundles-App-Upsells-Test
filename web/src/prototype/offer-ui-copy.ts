// New controls share the existing campaign style translations where possible.
const copy = {
  en: { soldOut: 'Sold out', viewVariants: 'View selected variants', custom: 'Custom', from: 'and higher', only: 'only', unknownPrice: 'Price unavailable', unknownStock: 'Availability unavailable', unsupportedMarket: 'Price preview is unavailable for this market', failed: 'Could not load product information', carousel: 'Carousel', bar: 'Bar' },
  'zh-Hans': { soldOut: '缺货', viewVariants: '查看已选择的款式', custom: '自定义', from: '及以上', only: '仅此档位', unknownPrice: '无法获取价格', unknownStock: '无法获取可售状态', unsupportedMarket: '当前市场暂不支持价格预览', failed: '商品信息加载失败', carousel: '轮播', bar: '档位' },
  'zh-Hant': { soldOut: '缺貨', viewVariants: '查看已選擇的款式', custom: '自訂', from: '及以上', only: '僅此級距', unknownPrice: '無法取得價格', unknownStock: '無法取得可售狀態', unsupportedMarket: '目前市場暫不支援價格預覽', failed: '商品資訊載入失敗', carousel: '輪播', bar: '級距' },
  "fr": { soldOut: 'Épuisé',"viewVariants": "Voir les variantes sélectionnées", "custom": "Personnalisé", "from": "et au-delà", "only": "uniquement", "unknownPrice": "Prix indisponible", "unknownStock": "Disponibilité inconnue", "unsupportedMarket": "Aperçu des prix indisponible pour ce marché", "failed": "Impossible de charger les informations produit", "carousel": "Carrousel", "bar": "Palier"},
  "de": { soldOut: 'Ausverkauft',"viewVariants": "Ausgewählte Varianten anzeigen", "custom": "Benutzerdefiniert", "from": "und höher", "only": "nur", "unknownPrice": "Preis nicht verfügbar", "unknownStock": "Verfügbarkeit unbekannt", "unsupportedMarket": "Preisvorschau für diesen Markt nicht verfügbar", "failed": "Produktinformationen konnten nicht geladen werden", "carousel": "Karussell", "bar": "Stufe"},
  "es": { soldOut: 'Agotado',"viewVariants": "Ver variantes seleccionadas", "custom": "Personalizado", "from": "y superiores", "only": "solamente", "unknownPrice": "Precio no disponible", "unknownStock": "Disponibilidad desconocida", "unsupportedMarket": "Vista previa de precios no disponible para este mercado", "failed": "No se pudo cargar la información del producto", "carousel": "Carrusel", "bar": "Nivel"},
  "it": { soldOut: 'Esaurito',"viewVariants": "Visualizza varianti selezionate", "custom": "Personalizzato", "from": "e superiori", "only": "soltanto", "unknownPrice": "Prezzo non disponibile", "unknownStock": "Disponibilità sconosciuta", "unsupportedMarket": "Anteprima prezzi non disponibile per questo mercato", "failed": "Impossibile caricare le informazioni sul prodotto", "carousel": "Carosello", "bar": "Livello"},
  "nl": { soldOut: 'Uitverkocht',"viewVariants": "Geselecteerde varianten bekijken", "custom": "Aangepast", "from": "en hoger", "only": "alleen", "unknownPrice": "Prijs niet beschikbaar", "unknownStock": "Beschikbaarheid onbekend", "unsupportedMarket": "Prijsvoorbeeld niet beschikbaar voor deze markt", "failed": "Productinformatie kon niet worden geladen", "carousel": "Carrousel", "bar": "Niveau"},
  "sv": { soldOut: 'Slutsåld',"viewVariants": "Visa valda varianter", "custom": "Anpassat", "from": "och högre", "only": "endast", "unknownPrice": "Priset är inte tillgängligt", "unknownStock": "Tillgänglighet okänd", "unsupportedMarket": "Prisförhandsvisning saknas för denna marknad", "failed": "Kunde inte läsa in produktinformationen", "carousel": "Karusell", "bar": "Nivå"},
  "tr": { soldOut: 'Tükendi',"viewVariants": "Seçilen varyantları görüntüle", "custom": "Özel", "from": "ve üzeri", "only": "yalnızca", "unknownPrice": "Fiyat mevcut değil", "unknownStock": "Stok durumu bilinmiyor", "unsupportedMarket": "Bu pazar için fiyat önizlemesi mevcut değil", "failed": "Ürün bilgileri yüklenemedi", "carousel": "Karusel", "bar": "Kademe"},
  "pt-br": { soldOut: 'Esgotado',"viewVariants": "Ver variantes selecionadas", "custom": "Personalizado", "from": "e superiores", "only": "somente", "unknownPrice": "Preço indisponível", "unknownStock": "Disponibilidade desconhecida", "unsupportedMarket": "Prévia de preços indisponível para este mercado", "failed": "Não foi possível carregar as informações do produto", "carousel": "Carrossel", "bar": "Faixa"},
  "id": { soldOut: 'Habis',"viewVariants": "Lihat varian yang dipilih", "custom": "Kustom", "from": "dan lebih tinggi", "only": "saja", "unknownPrice": "Harga tidak tersedia", "unknownStock": "Ketersediaan tidak diketahui", "unsupportedMarket": "Pratinjau harga tidak tersedia untuk pasar ini", "failed": "Informasi produk tidak dapat dimuat", "carousel": "Karusel", "bar": "Tingkat"},
  "ms": { soldOut: 'Kehabisan stok',"viewVariants": "Lihat varian yang dipilih", "custom": "Tersuai", "from": "dan ke atas", "only": "sahaja", "unknownPrice": "Harga tidak tersedia", "unknownStock": "Ketersediaan tidak diketahui", "unsupportedMarket": "Pratonton harga tidak tersedia untuk pasaran ini", "failed": "Maklumat produk tidak dapat dimuatkan", "carousel": "Karusel", "bar": "Tahap"},
  "th": { soldOut: 'สินค้าหมด',"viewVariants": "ดูตัวเลือกสินค้าที่เลือก", "custom": "กำหนดเอง", "from": "ขึ้นไป", "only": "เท่านั้น", "unknownPrice": "ไม่สามารถรับราคาได้", "unknownStock": "ไม่ทราบสถานะสินค้า", "unsupportedMarket": "ไม่รองรับตัวอย่างราคาในตลาดนี้", "failed": "ไม่สามารถโหลดข้อมูลสินค้าได้", "carousel": "ภาพหมุน", "bar": "ระดับ"},
  "vi": { soldOut: 'Hết hàng',"viewVariants": "Xem các biến thể đã chọn", "custom": "Tùy chỉnh", "from": "trở lên", "only": "chỉ", "unknownPrice": "Không có giá", "unknownStock": "Chưa rõ tình trạng hàng", "unsupportedMarket": "Không có bản xem trước giá cho thị trường này", "failed": "Không thể tải thông tin sản phẩm", "carousel": "Băng chuyền", "bar": "Bậc"},
  ja: { soldOut: '売り切れ', viewVariants: '選択したバリエーションを表示', custom: 'カスタム', from: '以上', only: 'のみ', unknownPrice: '価格を取得できません', unknownStock: '販売状況を取得できません', unsupportedMarket: 'このマーケットでは価格をプレビューできません', failed: '商品情報を読み込めません', carousel: 'カルーセル', bar: '段階' },
};
const productTitles: Record<string, string> = {
  en: 'Product title', fr: 'Titre du produit', de: 'Produkttitel', es: 'Título del producto', it: 'Titolo del prodotto', nl: 'Producttitel', sv: 'Produkttitel', tr: 'Ürün başlığı', 'pt-br': 'Título do produto',
  'zh-hans': '商品标题', 'zh-hant': '商品標題', ja: '商品タイトル', id: 'Judul produk', ms: 'Tajuk produk', th: 'ชื่อสินค้า', vi: 'Tiêu đề sản phẩm',
};
export function offerUiText(locale: string, key: keyof typeof copy.en | 'productTitle'): string {
  const language = locale.toLowerCase();
  if (key === 'productTitle') return productTitles[language] ?? productTitles[language === 'zh-tw' ? 'zh-hant' : language.startsWith('zh') ? 'zh-hans' : language.split('-')[0]] ?? productTitles.en;
  const normalized = (language.startsWith('zh-hant') || language === 'zh-tw' ? 'zh-Hant' : language.startsWith('zh') ? 'zh-Hans' : language.startsWith('pt') ? 'pt-br' : language.split('-')[0]) as keyof typeof copy;
  return (copy[normalized] ?? copy.en)[key];
}

const refinementCopy: Record<string, readonly string[]> = {
 en: ['Show savings amount', 'On border (top center)', 'On top-right border', 'Below product title'],
 'zh-hans': ['显示优惠金额', '边框居中', '右上角边框上', '商品标题下面'],
 'zh-hant': ['顯示優惠金額', '邊框上（邊框正中間）', '右上角邊框上', '商品標題下方'],
 fr: ['Afficher le montant économisé', 'Sur la bordure (en haut au centre)', 'Sur la bordure en haut à droite', 'Sous le titre du produit'],
 de: ['Ersparnis anzeigen', 'Auf dem Rand (oben mittig)', 'Am oberen rechten Rand', 'Unter dem Produkttitel'],
 es: ['Mostrar importe ahorrado', 'En el borde (arriba centrado)', 'En el borde superior derecho', 'Debajo del título del producto'],
 it: ['Mostra importo risparmiato', 'Sul bordo (in alto al centro)', 'Sul bordo in alto a destra', 'Sotto il titolo del prodotto'],
 nl: ['Bespaard bedrag tonen', 'Op de rand (boven in het midden)', 'Op de rand rechtsboven', 'Onder de producttitel'],
 sv: ['Visa sparat belopp', 'På kanten (överst i mitten)', 'På kanten uppe till höger', 'Under produkttiteln'],
 tr: ['Tasarruf tutarını göster', 'Kenarlıkta (üst orta)', 'Sağ üst kenarlıkta', 'Ürün başlığının altında'],
 'pt-br': ['Mostrar valor economizado', 'Na borda (centro superior)', 'Na borda superior direita', 'Abaixo do título do produto'],
 ja: ['割引額を表示', '枠線上（上部中央）', '右上の枠線上', '商品タイトルの下'],
 id: ['Tampilkan jumlah penghematan', 'Pada bingkai (atas tengah)', 'Pada bingkai kanan atas', 'Di bawah judul produk'],
 ms: ['Tunjukkan jumlah penjimatan', 'Pada bingkai (atas tengah)', 'Pada bingkai kanan atas', 'Di bawah tajuk produk'],
 th: ['แสดงจำนวนเงินที่ประหยัด', 'บนขอบ (ตรงกลางด้านบน)', 'บนขอบมุมขวาบน', 'ใต้ชื่อสินค้า'],
 vi: ['Hiển thị số tiền tiết kiệm', 'Trên viền (giữa phía trên)', 'Trên viền góc trên bên phải', 'Bên dưới tiêu đề sản phẩm'],
};
export function offerRefinementText(locale: string, key: 'showSavings' | 'giftBorder' | 'bundleCorner' | 'belowTitle'): string {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 return (refinementCopy[language] ?? refinementCopy.en)[['showSavings', 'giftBorder', 'bundleCorner', 'belowTitle'].indexOf(key)];
}

const priceTitles: Record<string, readonly [string, string]> = {
 en: ['Sale price', 'Original price'], 'zh-hans': ['折扣价', '原价'], 'zh-hant': ['折扣價', '原價'],
 fr: ['Prix réduit', 'Prix initial'], de: ['Angebotspreis', 'Originalpreis'], es: ['Precio rebajado', 'Precio original'],
 it: ['Prezzo scontato', 'Prezzo originale'], nl: ['Aanbiedingsprijs', 'Oorspronkelijke prijs'], sv: ['Rabattpris', 'Ordinarie pris'],
 tr: ['İndirimli fiyat', 'Orijinal fiyat'], 'pt-br': ['Preço promocional', 'Preço original'], ja: ['割引価格', '通常価格'],
 id: ['Harga diskon', 'Harga asli'], ms: ['Harga diskaun', 'Harga asal'], th: ['ราคาลด', 'ราคาเดิม'], vi: ['Giá giảm', 'Giá gốc'],
};
export function offerPriceTitle(locale: string, original = false): string {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 return (priceTitles[language] ?? priceTitles.en)[original ? 1 : 0];
}

const badgeRadiusTitles: Record<string, string> = {
 en: 'Badge radius', 'zh-hans': '标签圆角', 'zh-hant': '標籤圓角',
 fr: 'Arrondi du badge', de: 'Badge-Radius', es: 'Radio de la etiqueta', it: 'Raggio etichetta',
 nl: 'Labelradius', sv: 'Etikettradie', tr: 'Etiket yarıçapı', 'pt-br': 'Raio da etiqueta',
 ja: 'ラベルの角丸', id: 'Radius label', ms: 'Jejari label', th: 'รัศมีป้ายกำกับ', vi: 'Bo góc nhãn',
};
export function offerBadgeRadiusTitle(locale: string): string {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 return badgeRadiusTitles[language] ?? badgeRadiusTitles.en;
}

const eligibleBackgroundTitles: Record<string, string> = {
  en: 'Eligible card background', 'zh-hans': '已达条件卡片背景色', 'zh-hant': '已達條件卡片背景色',
  fr: 'Arrière-plan de carte éligible', de: 'Hintergrund berechtigter Karten', es: 'Fondo de tarjeta elegible',
  it: 'Sfondo della scheda idonea', nl: 'Achtergrond van geschikte kaart', sv: 'Bakgrund för berättigat kort',
  tr: 'Koşulu sağlayan kart arka planı', 'pt-br': 'Fundo do cartão elegível', ja: '条件達成カードの背景',
  id: 'Latar kartu yang memenuhi syarat', ms: 'Latar kad yang layak', th: 'พื้นหลังการ์ดที่ตรงตามเงื่อนไข', vi: 'Nền thẻ đủ điều kiện',
};
export function offerEligibleBackgroundTitle(locale: string): string {
  const lower = locale.toLowerCase();
  const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
  return eligibleBackgroundTitles[language] ?? eligibleBackgroundTitles.en;
}


const receiptSavingsTitles: Record<string, string> = {
 en: 'Cart details savings amount', 'zh-hans': '购物车明细优惠金额', 'zh-hant': '購物車明細優惠金額',
 fr: 'Économies dans le détail du panier', de: 'Ersparnis in den Warenkorbdetails', es: 'Ahorro en el detalle del carrito',
 it: 'Risparmio nei dettagli del carrello', nl: 'Besparing in de winkelwagendetails', sv: 'Besparing i varukorgsdetaljer',
 tr: 'Sepet ayrıntılarındaki tasarruf', 'pt-br': 'Economia nos detalhes do carrinho', ja: 'カート明細の割引額',
 id: 'Penghematan di rincian keranjang', ms: 'Penjimatan dalam butiran troli', th: 'ยอดประหยัดในรายละเอียดตะกร้า', vi: 'Tiền tiết kiệm trong chi tiết giỏ hàng',
};
export function offerReceiptSavingsTitle(locale: string): string {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 return receiptSavingsTitles[language] ?? receiptSavingsTitles.en;
}

const tierLayoutLabels: Record<string, string> = {
  en: 'Gifts within tiers', 'zh-hans': '档位内赠品', 'zh-hant': '級距內贈品', fr: 'Cadeaux dans les paliers', de: 'Geschenke in Mengenstufen', es: 'Regalos en los niveles', it: 'Omaggi nei livelli', nl: 'Cadeaus binnen niveaus', sv: 'Gåvor i nivåer', tr: 'Kademelerde hediyeler', 'pt-br': 'Brindes nos níveis', ja: '段階内の特典', id: 'Hadiah dalam tingkat', ms: 'Hadiah dalam tahap', th: 'ของขวัญในระดับ', vi: 'Quà tặng trong mức',
};
export function offerTierLayoutText(locale: string): string {
  const lower=locale.toLowerCase();
  const key=lower.startsWith('zh-hant') || lower==='zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
  return tierLayoutLabels[key] ?? tierLayoutLabels.en;
}

const giftLabelTitles: Record<string, readonly [string, string, string]> = {
 en: ['Original price', 'Sale price', 'Discount text'],
 'zh-hans': ['原价', '售价', '优惠文案'], 'zh-hant': ['原價', '售價', '優惠文案'],
 fr: ['Prix initial', 'Prix de vente', 'Texte de remise'], de: ['Originalpreis', 'Verkaufspreis', 'Rabatttext'],
 es: ['Precio original', 'Precio de venta', 'Texto de descuento'], it: ['Prezzo originale', 'Prezzo di vendita', 'Testo sconto'],
 nl: ['Oorspronkelijke prijs', 'Verkoopprijs', 'Kortingslabel'], sv: ['Ordinarie pris', 'Försäljningspris', 'Rabatttext'],
 tr: ['Orijinal fiyat', 'Satış fiyatı', 'İndirim metni'], 'pt-br': ['Preço original', 'Preço de venda', 'Texto de desconto'],
 ja: ['通常価格', '販売価格', '割引テキスト'], id: ['Harga asli', 'Harga jual', 'Teks diskon'],
 ms: ['Harga asal', 'Harga jualan', 'Teks diskaun'], th: ['ราคาเดิม', 'ราคาขาย', 'ข้อความส่วนลด'],
 vi: ['Giá gốc', 'Giá bán', 'Nội dung ưu đãi'],
};
export function offerGiftLabelVariables(locale: string) {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 const titles = giftLabelTitles[language] ?? giftLabelTitles.en;
 return ['{original_price}', '{price}', '{discount_text}'].map((token, index) => ({token, title: titles[index]}));
}

const bundleLabelTitles: Record<string, readonly [string, string]> = {
 en: ['Savings amount', 'Discount value'], 'zh-hans': ['优惠金额', '折扣值'], 'zh-hant': ['優惠金額', '折扣值'],
 fr: ['Montant économisé', 'Valeur de réduction'], de: ['Ersparnis', 'Rabattwert'], es: ['Importe ahorrado', 'Valor del descuento'],
 it: ['Importo risparmiato', 'Valore dello sconto'], nl: ['Bespaard bedrag', 'Kortingswaarde'], sv: ['Sparat belopp', 'Rabattvärde'],
 tr: ['Tasarruf tutarı', 'İndirim değeri'], 'pt-br': ['Valor economizado', 'Valor do desconto'], ja: ['割引額', '割引設定値'],
 id: ['Jumlah penghematan', 'Nilai diskon'], ms: ['Jumlah penjimatan', 'Nilai diskaun'], th: ['จำนวนเงินที่ประหยัด', 'ค่าส่วนลด'], vi: ['Số tiền tiết kiệm', 'Giá trị giảm giá'],
};
export function offerBundleLabelVariables(locale: string) {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 const titles = bundleLabelTitles[language] ?? bundleLabelTitles.en;
 return [offerGiftLabelVariables(locale)[2], ...['{saving_amount}', '{discount_value}'].map((token, index) => ({token, title: titles[index]}))];
}

const bundleDiscountTypeTitles: Record<string, string> = {
 en: 'Discount type', 'zh-hans': '优惠类型', 'zh-hant': '優惠類型', fr: 'Type de réduction',
 de: 'Rabattart', es: 'Tipo de descuento', it: 'Tipo di sconto', nl: 'Kortingstype',
 sv: 'Rabattyp', tr: 'İndirim türü', 'pt-br': 'Tipo de desconto', ja: '割引タイプ',
 id: 'Jenis diskon', ms: 'Jenis diskaun', th: 'ประเภทส่วนลด', vi: 'Loại giảm giá',
};

export function offerBundleDiscountTypeTitle(locale: string): string {
 const lower = locale.toLowerCase();
 const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
 return bundleDiscountTypeTitles[language] ?? bundleDiscountTypeTitles.en;
}


// Keep help in the app language while the preview uses the buyer's locale.
const previewHelp: Record<string, { variant: string; conversion: string; price: string }> = {
  "en": {"variant": "Add {variant_name} to show the selected variant.", "conversion": "The fixed discount cannot be converted for this market.", "price": "The selected variant has no price for this country."},
  "zh-hans": {"variant": "加入 {variant_name} 才会显示所选规格。", "conversion": "当前市场无法换算固定优惠金额。", "price": "所选款式在当前国家或地区暂无可用价格。"},
  "zh-hant": {"variant": "加入 {variant_name} 才會顯示所選規格。", "conversion": "目前市場無法換算固定優惠金額。", "price": "所選款式在目前國家或地區暫無可用價格。"},
  "ja": {"variant": "選択したバリエーションを表示するには {variant_name} を追加してください。", "conversion": "このマーケットでは定額割引を換算できません。", "price": "選択したバリエーションには、この国・地域の価格がありません。"},
  "de": {"variant": "Füge {variant_name} hinzu, um die gewählte Variante anzuzeigen.", "conversion": "Der feste Rabatt lässt sich für diesen Markt nicht umrechnen.", "price": "Für diese Variante liegt kein Preis für dieses Land vor."},
  "es": {"variant": "Añade {variant_name} para mostrar la variante elegida.", "conversion": "No se puede convertir el descuento fijo para este mercado.", "price": "La variante elegida no tiene precio en este país."},
  "fr": {"variant": "Ajoutez {variant_name} pour afficher la variante choisie.", "conversion": "Impossible de convertir la remise fixe pour ce marché.", "price": "Aucun prix pour cette variante dans ce pays."},
  "it": {"variant": "Aggiungi {variant_name} per mostrare la variante selezionata.", "conversion": "Impossibile convertire lo sconto fisso per questo mercato.", "price": "Nessun prezzo per questa variante in questo paese."},
  "nl": {"variant": "Voeg {variant_name} toe om de gekozen variant te tonen.", "conversion": "De vaste korting kan voor deze markt niet worden omgerekend.", "price": "Deze variant heeft geen prijs voor dit land."},
  "pt-br": {"variant": "Adicione {variant_name} para mostrar a variante escolhida.", "conversion": "Não foi possível converter o desconto fixo para este mercado.", "price": "A variante escolhida não tem preço neste país."},
  "sv": {"variant": "Lägg till {variant_name} för att visa vald variant.", "conversion": "Den fasta rabatten kan inte räknas om för den här marknaden.", "price": "Vald variant saknar pris för det här landet."},
  "tr": {"variant": "Seçilen varyantı göstermek için {variant_name} ekleyin.", "conversion": "Bu pazar için sabit indirim dönüştürülemiyor.", "price": "Seçilen varyantın bu ülke için fiyatı yok."},
  "vi": {"variant": "Thêm {variant_name} để hiển thị phân loại đã chọn.", "conversion": "Không thể quy đổi mức giảm cố định cho thị trường này.", "price": "Phân loại đã chọn chưa có giá tại quốc gia này."},
  "th": {"variant": "เพิ่ม {variant_name} เพื่อแสดงตัวเลือกที่เลือกไว้", "conversion": "ไม่สามารถแปลงส่วนลดคงที่สำหรับตลาดนี้ได้", "price": "ตัวเลือกที่เลือกไม่มีราคาสำหรับประเทศนี้"},
  "ms": {"variant": "Tambah {variant_name} untuk memaparkan varian yang dipilih.", "conversion": "Diskaun tetap tidak dapat ditukar untuk pasaran ini.", "price": "Varian yang dipilih tiada harga untuk negara ini."},
  "id": {"variant": "Tambahkan {variant_name} untuk menampilkan varian yang dipilih.", "conversion": "Diskon tetap tidak dapat dikonversi untuk pasar ini.", "price": "Varian yang dipilih tidak memiliki harga untuk negara ini."},
};
export function offerPreviewHelp(locale: string, key: keyof typeof previewHelp.en) {
  const lower = locale.toLowerCase();
  const language = lower.startsWith('zh-hant') || lower === 'zh-tw' ? 'zh-hant' : lower.startsWith('zh') ? 'zh-hans' : lower.startsWith('pt') ? 'pt-br' : lower.split('-')[0];
  return (previewHelp[language] ?? previewHelp.en)[key];
}
