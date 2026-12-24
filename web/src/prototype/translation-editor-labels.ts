import type { StorefrontCopyKey } from './storefront-copy';

type LabelMap = Partial<Record<StorefrontCopyKey, string>>;

const labels: Record<string, LabelMap> = {
  en: {
    'widget.title': 'Region title · Multi-item discounts', 'widget.gifts.title': 'Region title · Free gifts', 'widget.bundles.title': 'Region title · Bundled products',
    'widget.tier_discount_text': 'Tier · Discount text', 'widget.gifts.discount_text': 'Gift · Discount text', 'widget.bundles.discount_text': 'Bundle · Discount text', 'widget.tier_savings_badge': 'Tier savings badge',
    'widget.gifts.cart_label': 'Gift · Product title: {product_title}, Variant: {variant_name}', 'widget.bundles.cart_label': 'Bundle · Product title: {product_title}, Variant: {variant_name}',
    'widget.original': 'Original price', 'widget.savings': 'Estimated savings amount', 'widget.total': 'Discounted total', 'widget.calculated_at_checkout': 'Fallback text when amount calculation fails',
    'widget.add_to_cart': 'Button text', 'widget.cart_failure': 'Add-to-cart failure message', 'widget.cart_success': 'Product quantity: {quantity} · Cart line count: {lines}', 'widget.cart_uncertain': 'Unknown cart result message',
    'widget.tier_items': 'Tier item quantity: {quantity}', 'widget.no_stock': 'Selection unavailable message', 'widget.sold_out': 'Sold out', 'widget.choose_option': 'Choose tier variant',
  },
  fr: {
    'widget.title': 'Titre de section · Remises multi-articles', 'widget.gifts.title': 'Titre de section · Cadeaux', 'widget.bundles.title': 'Titre de section · Produits groupés',
    'widget.tier_discount_text': 'Palier · Texte de remise', 'widget.gifts.discount_text': 'Cadeau · Texte de remise', 'widget.bundles.discount_text': 'Groupe · Texte de remise', 'widget.tier_savings_badge': 'Badge d’économie du palier',
    'widget.gifts.cart_label': 'Cadeau · Titre : {product_title}, Variante : {variant_name}', 'widget.bundles.cart_label': 'Groupe · Titre : {product_title}, Variante : {variant_name}',
    'widget.original': 'Prix d’origine', 'widget.savings': 'Montant des économies estimées', 'widget.total': 'Total remisé', 'widget.calculated_at_checkout': 'Texte de remplacement si le montant échoue',
    'widget.add_to_cart': 'Texte du bouton', 'widget.cart_failure': 'Message d’échec de l’ajout', 'widget.cart_success': 'Quantité : {quantity} · Lignes du panier : {lines}', 'widget.cart_uncertain': 'Message de résultat du panier inconnu',
    'widget.tier_items': 'Quantité du palier : {quantity}', 'widget.no_stock': 'Message de sélection indisponible', 'widget.sold_out': 'Épuisé', 'widget.choose_option': 'Choisir la variante du palier',
  },
  de: {
    'widget.title': 'Bereichtitel · Mengenrabatte', 'widget.gifts.title': 'Bereichtitel · Gratisgeschenke', 'widget.bundles.title': 'Bereichtitel · Gebündelte Produkte',
    'widget.tier_discount_text': 'Staffel · Rabatttext', 'widget.gifts.discount_text': 'Geschenk · Rabatttext', 'widget.bundles.discount_text': 'Bundle · Rabatttext', 'widget.tier_savings_badge': 'Sparbadge der Staffel',
    'widget.gifts.cart_label': 'Geschenk · Produkttitel: {product_title}, Variante: {variant_name}', 'widget.bundles.cart_label': 'Bundle · Produkttitel: {product_title}, Variante: {variant_name}',
    'widget.original': 'Originalpreis', 'widget.savings': 'Geschätzter Sparbetrag', 'widget.total': 'Rabattierte Summe', 'widget.calculated_at_checkout': 'Ersatztext bei fehlender Betragsberechnung',
    'widget.add_to_cart': 'Buttontext', 'widget.cart_failure': 'Fehlermeldung beim Hinzufügen', 'widget.cart_success': 'Produktmenge: {quantity} · Warenkorbzeilen: {lines}', 'widget.cart_uncertain': 'Meldung für unbekanntes Warenkorbergebnis',
    'widget.tier_items': 'Artikelmenge der Staffel: {quantity}', 'widget.no_stock': 'Meldung für nicht verfügbare Auswahl', 'widget.sold_out': 'Ausverkauft', 'widget.choose_option': 'Staffelvariante auswählen',
  },
  es: {
    'widget.title': 'Título de sección · Descuentos por cantidad', 'widget.gifts.title': 'Título de sección · Regalos', 'widget.bundles.title': 'Título de sección · Productos agrupados',
    'widget.tier_discount_text': 'Nivel · Texto del descuento', 'widget.gifts.discount_text': 'Regalo · Texto del descuento', 'widget.bundles.discount_text': 'Pack · Texto del descuento', 'widget.tier_savings_badge': 'Etiqueta de ahorro del nivel',
    'widget.gifts.cart_label': 'Regalo · Título: {product_title}, Variante: {variant_name}', 'widget.bundles.cart_label': 'Pack · Título: {product_title}, Variante: {variant_name}',
    'widget.original': 'Precio original', 'widget.savings': 'Importe del ahorro estimado', 'widget.total': 'Total con descuento', 'widget.calculated_at_checkout': 'Texto alternativo si no se calcula el importe',
    'widget.add_to_cart': 'Texto del botón', 'widget.cart_failure': 'Mensaje de error al añadir', 'widget.cart_success': 'Cantidad: {quantity} · Líneas del carrito: {lines}', 'widget.cart_uncertain': 'Mensaje de resultado desconocido del carrito',
    'widget.tier_items': 'Cantidad del nivel: {quantity}', 'widget.no_stock': 'Mensaje de selección no disponible', 'widget.sold_out': 'Agotado', 'widget.choose_option': 'Elegir variante del nivel',
  },
  it: {
    'widget.title': 'Titolo sezione · Sconti quantità', 'widget.gifts.title': 'Titolo sezione · Regali', 'widget.bundles.title': 'Titolo sezione · Prodotti raggruppati',
    'widget.tier_discount_text': 'Livello · Testo sconto', 'widget.gifts.discount_text': 'Regalo · Testo sconto', 'widget.bundles.discount_text': 'Bundle · Testo sconto', 'widget.tier_savings_badge': 'Badge risparmio livello',
    'widget.gifts.cart_label': 'Regalo · Titolo: {product_title}, Variante: {variant_name}', 'widget.bundles.cart_label': 'Bundle · Titolo: {product_title}, Variante: {variant_name}',
    'widget.original': 'Prezzo originale', 'widget.savings': 'Importo risparmio stimato', 'widget.total': 'Totale scontato', 'widget.calculated_at_checkout': 'Testo alternativo se il calcolo dell’importo fallisce',
    'widget.add_to_cart': 'Testo del pulsante', 'widget.cart_failure': 'Messaggio di errore aggiunta', 'widget.cart_success': 'Quantità: {quantity} · Righe carrello: {lines}', 'widget.cart_uncertain': 'Messaggio per risultato carrello sconosciuto',
    'widget.tier_items': 'Quantità del livello: {quantity}', 'widget.no_stock': 'Messaggio selezione non disponibile', 'widget.sold_out': 'Esaurito', 'widget.choose_option': 'Scegli variante del livello',
  },
  nl: {
    'widget.title': 'Sectietitel · Staffelkorting', 'widget.gifts.title': 'Sectietitel · Gratis cadeaus', 'widget.bundles.title': 'Sectietitel · Gebundelde producten',
    'widget.tier_discount_text': 'Staffel · Kortingstekst', 'widget.gifts.discount_text': 'Cadeau · Kortingstekst', 'widget.bundles.discount_text': 'Bundel · Kortingstekst', 'widget.tier_savings_badge': 'Besparingslabel van de staffel',
    'widget.gifts.cart_label': 'Cadeau · Producttitel: {product_title}, Variant: {variant_name}', 'widget.bundles.cart_label': 'Bundel · Producttitel: {product_title}, Variant: {variant_name}',
    'widget.original': 'Oorspronkelijke prijs', 'widget.savings': 'Geschat besparingsbedrag', 'widget.total': 'Totaal met korting', 'widget.calculated_at_checkout': 'Vervangende tekst als bedragberekening mislukt',
    'widget.add_to_cart': 'Knoptekst', 'widget.cart_failure': 'Melding bij mislukte toevoeging', 'widget.cart_success': 'Aantal: {quantity} · Winkelwagenregels: {lines}', 'widget.cart_uncertain': 'Melding voor onbekend winkelwagenresultaat',
    'widget.tier_items': 'Aantal in staffel: {quantity}', 'widget.no_stock': 'Melding voor niet-beschikbare keuze', 'widget.sold_out': 'Uitverkocht', 'widget.choose_option': 'Staffelvariant kiezen',
  },
  sv: {
    'widget.title': 'Sektionsrubrik · Mängdrabatter', 'widget.gifts.title': 'Sektionsrubrik · Gratis gåvor', 'widget.bundles.title': 'Sektionsrubrik · Paketerade produkter',
    'widget.tier_discount_text': 'Nivå · Rabatttext', 'widget.gifts.discount_text': 'Gåva · Rabatttext', 'widget.bundles.discount_text': 'Paket · Rabatttext', 'widget.tier_savings_badge': 'Sparmärke för nivå',
    'widget.gifts.cart_label': 'Gåva · Produkttitel: {product_title}, Variant: {variant_name}', 'widget.bundles.cart_label': 'Paket · Produkttitel: {product_title}, Variant: {variant_name}',
    'widget.original': 'Ordinarie pris', 'widget.savings': 'Beräknat sparbelopp', 'widget.total': 'Rabatterad totalsumma', 'widget.calculated_at_checkout': 'Ersättningstext när beloppet inte kan beräknas',
    'widget.add_to_cart': 'Knapptext', 'widget.cart_failure': 'Felmeddelande vid tillägg', 'widget.cart_success': 'Antal: {quantity} · Varukorgsrader: {lines}', 'widget.cart_uncertain': 'Meddelande för okänt varukorgsresultat',
    'widget.tier_items': 'Antal på nivå: {quantity}', 'widget.no_stock': 'Meddelande om otillgängligt val', 'widget.sold_out': 'Slut i lager', 'widget.choose_option': 'Välj nivåvariant',
  },
  tr: {
    'widget.title': 'Bölüm başlığı · Adet indirimleri', 'widget.gifts.title': 'Bölüm başlığı · Ücretsiz hediyeler', 'widget.bundles.title': 'Bölüm başlığı · Birleşik ürünler',
    'widget.tier_discount_text': 'Kademe · İndirim metni', 'widget.gifts.discount_text': 'Hediye · İndirim metni', 'widget.bundles.discount_text': 'Paket · İndirim metni', 'widget.tier_savings_badge': 'Kademe tasarruf etiketi',
    'widget.gifts.cart_label': 'Hediye · Ürün adı: {product_title}, Varyant: {variant_name}', 'widget.bundles.cart_label': 'Paket · Ürün adı: {product_title}, Varyant: {variant_name}',
    'widget.original': 'Orijinal fiyat', 'widget.savings': 'Tahmini tasarruf tutarı', 'widget.total': 'İndirimli toplam', 'widget.calculated_at_checkout': 'Tutar hesaplanamazsa gösterilecek metin',
    'widget.add_to_cart': 'Düğme metni', 'widget.cart_failure': 'Sepete ekleme hata mesajı', 'widget.cart_success': 'Ürün adedi: {quantity} · Sepet satırı: {lines}', 'widget.cart_uncertain': 'Bilinmeyen sepet sonucu mesajı',
    'widget.tier_items': 'Kademe ürün adedi: {quantity}', 'widget.no_stock': 'Kullanılamayan seçim mesajı', 'widget.sold_out': 'Tükendi', 'widget.choose_option': 'Kademe varyantını seçin',
  },
  'pt-BR': {
    'widget.title': 'Título da seção · Descontos por quantidade', 'widget.gifts.title': 'Título da seção · Brindes', 'widget.bundles.title': 'Título da seção · Produtos agrupados',
    'widget.tier_discount_text': 'Faixa · Texto do desconto', 'widget.gifts.discount_text': 'Brinde · Texto do desconto', 'widget.bundles.discount_text': 'Conjunto · Texto do desconto', 'widget.tier_savings_badge': 'Selo de economia da faixa',
    'widget.gifts.cart_label': 'Brinde · Título: {product_title}, Variante: {variant_name}', 'widget.bundles.cart_label': 'Conjunto · Título: {product_title}, Variante: {variant_name}',
    'widget.original': 'Preço original', 'widget.savings': 'Valor da economia estimada', 'widget.total': 'Total com desconto', 'widget.calculated_at_checkout': 'Texto alternativo quando o cálculo do valor falha',
    'widget.add_to_cart': 'Texto do botão', 'widget.cart_failure': 'Mensagem de falha ao adicionar', 'widget.cart_success': 'Quantidade: {quantity} · Linhas do carrinho: {lines}', 'widget.cart_uncertain': 'Mensagem de resultado desconhecido do carrinho',
    'widget.tier_items': 'Quantidade da faixa: {quantity}', 'widget.no_stock': 'Mensagem de seleção indisponível', 'widget.sold_out': 'Esgotado', 'widget.choose_option': 'Escolher variante da faixa',
  },
  'zh-Hans': {
    'widget.title': '区域标题 · 多件折扣', 'widget.gifts.title': '区域标题 · 赠品', 'widget.bundles.title': '区域标题 · 捆绑商品',
    'widget.tier_discount_text': '档位 · 优惠文案', 'widget.gifts.discount_text': '赠品 · 优惠文案', 'widget.bundles.discount_text': '捆绑商品 · 优惠文案', 'widget.tier_savings_badge': '档位优惠标签',
    'widget.gifts.cart_label': '赠品 · 商品标题：{product_title}、商品规格：{variant_name}', 'widget.bundles.cart_label': '捆绑商品 · 商品标题：{product_title}、商品规格：{variant_name}',
    'widget.original': '原价', 'widget.savings': '预计节省金额', 'widget.total': '折扣总价', 'widget.calculated_at_checkout': '金额计算失败时，代替金额显示',
    'widget.add_to_cart': '按钮文案', 'widget.cart_failure': '加购失败提示，展示在加购按钮下方', 'widget.cart_success': '商品数量：{quantity}  购物车商品行数量：{lines}', 'widget.cart_uncertain': '购物车操作结果未知时，按钮下方提示买家先检查购物车再重试',
    'widget.tier_items': '档位商品数量：{quantity}', 'widget.no_stock': '发现选择无效、规格不可售、库存不足时，按钮下方展示提示', 'widget.sold_out': '缺货', 'widget.choose_option': '请选择档位规格',
  },
  'zh-Hant': {
    'widget.title': '區域標題 · 多件折扣', 'widget.gifts.title': '區域標題 · 贈品', 'widget.bundles.title': '區域標題 · 捆綁商品',
    'widget.tier_discount_text': '級距 · 優惠文案', 'widget.gifts.discount_text': '贈品 · 優惠文案', 'widget.bundles.discount_text': '捆綁商品 · 優惠文案', 'widget.tier_savings_badge': '級距優惠標籤',
    'widget.gifts.cart_label': '贈品 · 商品標題：{product_title}、商品規格：{variant_name}', 'widget.bundles.cart_label': '捆綁商品 · 商品標題：{product_title}、商品規格：{variant_name}',
    'widget.original': '原價', 'widget.savings': '預計節省金額', 'widget.total': '折扣總價', 'widget.calculated_at_checkout': '金額計算失敗時，替代金額顯示',
    'widget.add_to_cart': '按鈕文案', 'widget.cart_failure': '加入購物車失敗提示，顯示在按鈕下方', 'widget.cart_success': '商品數量：{quantity}  購物車商品行數量：{lines}', 'widget.cart_uncertain': '購物車結果未知時，提示買家先檢查購物車再重試',
    'widget.tier_items': '級距商品數量：{quantity}', 'widget.no_stock': '發現選擇無效、規格不可售或庫存不足時，按鈕下方顯示提示', 'widget.sold_out': '缺貨', 'widget.choose_option': '請選擇級距規格',
  },
  ms: {
    'widget.title': 'Tajuk bahagian · Diskaun kuantiti', 'widget.gifts.title': 'Tajuk bahagian · Hadiah percuma', 'widget.bundles.title': 'Tajuk bahagian · Produk gabungan',
    'widget.tier_discount_text': 'Tahap · Teks diskaun', 'widget.gifts.discount_text': 'Hadiah · Teks diskaun', 'widget.bundles.discount_text': 'Pakej · Teks diskaun', 'widget.tier_savings_badge': 'Lencana penjimatan tahap',
    'widget.gifts.cart_label': 'Hadiah · Tajuk produk: {product_title}, Varian: {variant_name}', 'widget.bundles.cart_label': 'Pakej · Tajuk produk: {product_title}, Varian: {variant_name}',
    'widget.original': 'Harga asal', 'widget.savings': 'Jumlah penjimatan anggaran', 'widget.total': 'Jumlah selepas diskaun', 'widget.calculated_at_checkout': 'Teks ganti apabila pengiraan jumlah gagal',
    'widget.add_to_cart': 'Teks butang', 'widget.cart_failure': 'Mesej gagal menambah ke troli', 'widget.cart_success': 'Kuantiti produk: {quantity} · Baris troli: {lines}', 'widget.cart_uncertain': 'Mesej keputusan troli tidak diketahui',
    'widget.tier_items': 'Kuantiti tahap: {quantity}', 'widget.no_stock': 'Mesej pilihan tidak tersedia', 'widget.sold_out': 'Kehabisan stok', 'widget.choose_option': 'Pilih varian tahap',
  },
  th: {
    'widget.title': 'ชื่อส่วน · ส่วนลดตามจำนวน', 'widget.gifts.title': 'ชื่อส่วน · ของแถม', 'widget.bundles.title': 'ชื่อส่วน · สินค้าแบบชุด',
    'widget.tier_discount_text': 'ระดับ · ข้อความส่วนลด', 'widget.gifts.discount_text': 'ของแถม · ข้อความส่วนลด', 'widget.bundles.discount_text': 'ชุด · ข้อความส่วนลด', 'widget.tier_savings_badge': 'ป้ายประหยัดของระดับ',
    'widget.gifts.cart_label': 'ของแถม · ชื่อสินค้า: {product_title}, ตัวเลือก: {variant_name}', 'widget.bundles.cart_label': 'ชุด · ชื่อสินค้า: {product_title}, ตัวเลือก: {variant_name}',
    'widget.original': 'ราคาเดิม', 'widget.savings': 'จำนวนเงินที่คาดว่าจะประหยัด', 'widget.total': 'ยอดรวมหลังลด', 'widget.calculated_at_checkout': 'ข้อความแทนเมื่อคำนวณจำนวนเงินไม่ได้',
    'widget.add_to_cart': 'ข้อความปุ่ม', 'widget.cart_failure': 'ข้อความเพิ่มลงรถเข็นไม่สำเร็จ', 'widget.cart_success': 'จำนวนสินค้า: {quantity} · แถวรถเข็น: {lines}', 'widget.cart_uncertain': 'ข้อความผลลัพธ์รถเข็นที่ไม่ทราบแน่ชัด',
    'widget.tier_items': 'จำนวนสินค้าในระดับ: {quantity}', 'widget.no_stock': 'ข้อความตัวเลือกใช้ไม่ได้', 'widget.sold_out': 'สินค้าหมด', 'widget.choose_option': 'เลือกตัวเลือกระดับ',
  },
  id: {
    'widget.title': 'Judul bagian · Diskon jumlah', 'widget.gifts.title': 'Judul bagian · Hadiah gratis', 'widget.bundles.title': 'Judul bagian · Produk bundel',
    'widget.tier_discount_text': 'Tingkat · Teks diskon', 'widget.gifts.discount_text': 'Hadiah · Teks diskon', 'widget.bundles.discount_text': 'Bundel · Teks diskon', 'widget.tier_savings_badge': 'Lencana hemat tingkat',
    'widget.gifts.cart_label': 'Hadiah · Judul produk: {product_title}, Varian: {variant_name}', 'widget.bundles.cart_label': 'Bundel · Judul produk: {product_title}, Varian: {variant_name}',
    'widget.original': 'Harga asli', 'widget.savings': 'Jumlah perkiraan hemat', 'widget.total': 'Total setelah diskon', 'widget.calculated_at_checkout': 'Teks pengganti saat perhitungan jumlah gagal',
    'widget.add_to_cart': 'Teks tombol', 'widget.cart_failure': 'Pesan gagal menambahkan ke keranjang', 'widget.cart_success': 'Jumlah produk: {quantity} · Baris keranjang: {lines}', 'widget.cart_uncertain': 'Pesan hasil keranjang tidak diketahui',
    'widget.tier_items': 'Jumlah item tingkat: {quantity}', 'widget.no_stock': 'Pesan pilihan tidak tersedia', 'widget.sold_out': 'Habis', 'widget.choose_option': 'Pilih varian tingkat',
  },
  vi: {
    'widget.title': 'Tiêu đề khu vực · Giảm giá theo số lượng', 'widget.gifts.title': 'Tiêu đề khu vực · Quà tặng', 'widget.bundles.title': 'Tiêu đề khu vực · Sản phẩm gộp',
    'widget.tier_discount_text': 'Bậc · Nội dung giảm giá', 'widget.gifts.discount_text': 'Quà tặng · Nội dung giảm giá', 'widget.bundles.discount_text': 'Gói · Nội dung giảm giá', 'widget.tier_savings_badge': 'Nhãn tiết kiệm của bậc',
    'widget.gifts.cart_label': 'Quà tặng · Tên sản phẩm: {product_title}, Mẫu mã: {variant_name}', 'widget.bundles.cart_label': 'Gói · Tên sản phẩm: {product_title}, Mẫu mã: {variant_name}',
    'widget.original': 'Giá gốc', 'widget.savings': 'Số tiền tiết kiệm ước tính', 'widget.total': 'Tổng sau giảm giá', 'widget.calculated_at_checkout': 'Văn bản thay thế khi không tính được số tiền',
    'widget.add_to_cart': 'Nội dung nút', 'widget.cart_failure': 'Thông báo thêm vào giỏ thất bại', 'widget.cart_success': 'Số lượng sản phẩm: {quantity} · Dòng giỏ hàng: {lines}', 'widget.cart_uncertain': 'Thông báo kết quả giỏ hàng chưa rõ',
    'widget.tier_items': 'Số lượng sản phẩm ở bậc: {quantity}', 'widget.no_stock': 'Thông báo lựa chọn không khả dụng', 'widget.sold_out': 'Hết hàng', 'widget.choose_option': 'Chọn mẫu mã của bậc',
  },
  ja: {
    'widget.title': 'セクションタイトル · まとめ買い割引', 'widget.gifts.title': 'セクションタイトル · 無料ギフト', 'widget.bundles.title': 'セクションタイトル · セット商品',
    'widget.tier_discount_text': '段階 · 割引文言', 'widget.gifts.discount_text': 'ギフト · 割引文言', 'widget.bundles.discount_text': 'セット · 割引文言', 'widget.tier_savings_badge': '段階のお得ラベル',
    'widget.gifts.cart_label': 'ギフト · 商品名：{product_title}、バリエーション：{variant_name}', 'widget.bundles.cart_label': 'セット · 商品名：{product_title}、バリエーション：{variant_name}',
    'widget.original': '通常価格', 'widget.savings': '見積もり節約額', 'widget.total': '割引後合計', 'widget.calculated_at_checkout': '金額を計算できない場合の代替文言',
    'widget.add_to_cart': 'ボタン文言', 'widget.cart_failure': 'カート追加失敗メッセージ', 'widget.cart_success': '商品数：{quantity} · カート行数：{lines}', 'widget.cart_uncertain': 'カート結果不明メッセージ',
    'widget.tier_items': '段階の商品数：{quantity}', 'widget.no_stock': '選択できない場合のメッセージ', 'widget.sold_out': '売り切れ', 'widget.choose_option': '段階のバリエーションを選択',
  },
};

export function translationEditorLabel(locale: string, key: StorefrontCopyKey, fallback: string): string {
  const normalized = locale.toLowerCase();
  return labels[locale]?.[key] ?? labels[normalized]?.[key] ?? labels[normalized.split('-')[0]]?.[key] ?? labels.en[key] ?? fallback;
}
