import type { StorefrontCopyKey } from './storefront-copy';

type LabelMap = Partial<Record<StorefrontCopyKey, string>>;

const labels: Record<string, LabelMap> = {
  en: {
    'widget.title': 'Multi-item discounts', 'widget.gifts.title': 'Free gifts', 'widget.bundles.title': 'Bundled products',
    'widget.tier_discount_text': 'Tier · Discount text', 'widget.gifts.discount_text': 'Gift · Discount text', 'widget.bundles.discount_text': 'Bundle · Discount text', 'widget.tier_savings_badge': 'Tier savings badge',
    'widget.gifts.cart_label': 'Gift\nProduct title: {product_title}  Variant: {variant_name}', 'widget.bundles.cart_label': 'Bundle\nProduct title: {product_title}  Variant: {variant_name}',
    'widget.original': 'Original price', 'widget.savings': 'Estimated savings amount', 'widget.total': 'Discounted total', 'widget.calculated_at_checkout': 'Fallback text when amount calculation fails',
    'widget.add_to_cart': 'Button text', 'widget.cart_failure': 'Add-to-cart failure message', 'widget.cart_success': 'Product quantity: {quantity} · Cart line count: {lines}', 'widget.cart_uncertain': 'Unknown cart result message',
    'widget.select_options_progress': 'Selection progress on the button\nSelected items: {selected_quantity}  Tier quantity: {quantity}',
    'widget.tier_items': 'Tier item quantity: {quantity}', 'widget.no_stock': 'Selection unavailable message', 'widget.sold_out': 'Sold out\nSelected sold-out variants appear on the add-to-cart button; enabled cart details also mark them.', 'widget.choose_option': 'Choose tier variant',
  },
  fr: {
    'widget.title': 'Remises multi-articles', 'widget.gifts.title': 'Cadeaux', 'widget.bundles.title': 'Produits groupés',
    'widget.tier_discount_text': 'Palier · Texte de remise', 'widget.gifts.discount_text': 'Cadeau · Texte de remise', 'widget.bundles.discount_text': 'Groupe · Texte de remise', 'widget.tier_savings_badge': 'Badge d’économie du palier',
    'widget.gifts.cart_label': 'Cadeau\nTitre : {product_title}  Variante : {variant_name}', 'widget.bundles.cart_label': 'Groupe\nTitre : {product_title}  Variante : {variant_name}',
    'widget.original': 'Prix d’origine', 'widget.savings': 'Montant des économies estimées', 'widget.total': 'Total remisé', 'widget.calculated_at_checkout': 'Texte de remplacement si le montant échoue',
    'widget.add_to_cart': 'Texte du bouton', 'widget.cart_failure': 'Message d’échec de l’ajout', 'widget.cart_success': 'Quantité : {quantity} · Lignes du panier : {lines}', 'widget.cart_uncertain': 'Message de résultat du panier inconnu',
    'widget.select_options_progress': 'Progression de la sélection sur le bouton\nArticles sélectionnés: {selected_quantity}  Quantité du palier: {quantity}',
    'widget.tier_items': 'Quantité du palier : {quantity}', 'widget.no_stock': 'Message de sélection indisponible', 'widget.sold_out': 'Épuisé\nUne variante épuisée apparaît sur le bouton d’ajout et dans les détails du panier activés.', 'widget.choose_option': 'Choisir la variante du palier',
  },
  de: {
    'widget.title': 'Mengenrabatte', 'widget.gifts.title': 'Gratisgeschenke', 'widget.bundles.title': 'Gebündelte Produkte',
    'widget.tier_discount_text': 'Staffel · Rabatttext', 'widget.gifts.discount_text': 'Geschenk · Rabatttext', 'widget.bundles.discount_text': 'Bundle · Rabatttext', 'widget.tier_savings_badge': 'Sparbadge der Staffel',
    'widget.gifts.cart_label': 'Geschenk\nProdukttitel: {product_title}  Variante: {variant_name}', 'widget.bundles.cart_label': 'Bundle\nProdukttitel: {product_title}  Variante: {variant_name}',
    'widget.original': 'Originalpreis', 'widget.savings': 'Geschätzter Sparbetrag', 'widget.total': 'Rabattierte Summe', 'widget.calculated_at_checkout': 'Ersatztext bei fehlender Betragsberechnung',
    'widget.add_to_cart': 'Buttontext', 'widget.cart_failure': 'Fehlermeldung beim Hinzufügen', 'widget.cart_success': 'Produktmenge: {quantity} · Warenkorbzeilen: {lines}', 'widget.cart_uncertain': 'Meldung für unbekanntes Warenkorbergebnis',
    'widget.select_options_progress': 'Auswahlfortschritt auf der Schaltfläche\nAusgewählt: {selected_quantity}  Menge der Stufe: {quantity}',
    'widget.tier_items': 'Artikelmenge der Staffel: {quantity}', 'widget.no_stock': 'Meldung für nicht verfügbare Auswahl', 'widget.sold_out': 'Ausverkauft\nAusverkaufte Varianten werden am Hinzufügen-Button und in aktivierten Warenkorbdetails markiert.', 'widget.choose_option': 'Staffelvariante auswählen',
  },
  es: {
    'widget.title': 'Descuentos por cantidad', 'widget.gifts.title': 'Regalos', 'widget.bundles.title': 'Productos agrupados',
    'widget.tier_discount_text': 'Nivel · Texto del descuento', 'widget.gifts.discount_text': 'Regalo · Texto del descuento', 'widget.bundles.discount_text': 'Pack · Texto del descuento', 'widget.tier_savings_badge': 'Etiqueta de ahorro del nivel',
    'widget.gifts.cart_label': 'Regalo\nTítulo: {product_title}  Variante: {variant_name}', 'widget.bundles.cart_label': 'Pack\nTítulo: {product_title}  Variante: {variant_name}',
    'widget.original': 'Precio original', 'widget.savings': 'Importe del ahorro estimado', 'widget.total': 'Total con descuento', 'widget.calculated_at_checkout': 'Texto alternativo si no se calcula el importe',
    'widget.add_to_cart': 'Texto del botón', 'widget.cart_failure': 'Mensaje de error al añadir', 'widget.cart_success': 'Cantidad: {quantity} · Líneas del carrito: {lines}', 'widget.cart_uncertain': 'Mensaje de resultado desconocido del carrito',
    'widget.select_options_progress': 'Progreso de selección en el botón\nArtículos seleccionados: {selected_quantity}  Cantidad del nivel: {quantity}',
    'widget.tier_items': 'Cantidad del nivel: {quantity}', 'widget.no_stock': 'Mensaje de selección no disponible', 'widget.sold_out': 'Agotado\nLas variantes agotadas se muestran en el botón de añadir y en los detalles del carrito activados.', 'widget.choose_option': 'Elegir variante del nivel',
  },
  it: {
    'widget.title': 'Sconti quantità', 'widget.gifts.title': 'Regali', 'widget.bundles.title': 'Prodotti raggruppati',
    'widget.tier_discount_text': 'Livello · Testo sconto', 'widget.gifts.discount_text': 'Regalo · Testo sconto', 'widget.bundles.discount_text': 'Bundle · Testo sconto', 'widget.tier_savings_badge': 'Badge risparmio livello',
    'widget.gifts.cart_label': 'Regalo\nTitolo: {product_title}  Variante: {variant_name}', 'widget.bundles.cart_label': 'Bundle\nTitolo: {product_title}  Variante: {variant_name}',
    'widget.original': 'Prezzo originale', 'widget.savings': 'Importo risparmio stimato', 'widget.total': 'Totale scontato', 'widget.calculated_at_checkout': 'Testo alternativo se il calcolo dell’importo fallisce',
    'widget.add_to_cart': 'Testo del pulsante', 'widget.cart_failure': 'Messaggio di errore aggiunta', 'widget.cart_success': 'Quantità: {quantity} · Righe carrello: {lines}', 'widget.cart_uncertain': 'Messaggio per risultato carrello sconosciuto',
    'widget.select_options_progress': 'Avanzamento della selezione sul pulsante\nArticoli selezionati: {selected_quantity}  Quantità del livello: {quantity}',
    'widget.tier_items': 'Quantità del livello: {quantity}', 'widget.no_stock': 'Messaggio selezione non disponibile', 'widget.sold_out': 'Esaurito\nLe varianti esaurite sono indicate sul pulsante di aggiunta e nei dettagli del carrello attivi.', 'widget.choose_option': 'Scegli variante del livello',
  },
  nl: {
    'widget.title': 'Staffelkorting', 'widget.gifts.title': 'Gratis cadeaus', 'widget.bundles.title': 'Gebundelde producten',
    'widget.tier_discount_text': 'Staffel · Kortingstekst', 'widget.gifts.discount_text': 'Cadeau · Kortingstekst', 'widget.bundles.discount_text': 'Bundel · Kortingstekst', 'widget.tier_savings_badge': 'Besparingslabel van de staffel',
    'widget.gifts.cart_label': 'Cadeau\nProducttitel: {product_title}  Variant: {variant_name}', 'widget.bundles.cart_label': 'Bundel\nProducttitel: {product_title}  Variant: {variant_name}',
    'widget.original': 'Oorspronkelijke prijs', 'widget.savings': 'Geschat besparingsbedrag', 'widget.total': 'Totaal met korting', 'widget.calculated_at_checkout': 'Vervangende tekst als bedragberekening mislukt',
    'widget.add_to_cart': 'Knoptekst', 'widget.cart_failure': 'Melding bij mislukte toevoeging', 'widget.cart_success': 'Aantal: {quantity} · Winkelwagenregels: {lines}', 'widget.cart_uncertain': 'Melding voor onbekend winkelwagenresultaat',
    'widget.select_options_progress': 'Selectievoortgang op de knop\nGeselecteerde artikelen: {selected_quantity}  Aantal in de staffel: {quantity}',
    'widget.tier_items': 'Aantal in staffel: {quantity}', 'widget.no_stock': 'Melding voor niet-beschikbare keuze', 'widget.sold_out': 'Uitverkocht\nUitverkochte varianten verschijnen op de toevoegknop en in ingeschakelde winkelwagendetails.', 'widget.choose_option': 'Staffelvariant kiezen',
  },
  sv: {
    'widget.title': 'Mängdrabatter', 'widget.gifts.title': 'Gratis gåvor', 'widget.bundles.title': 'Paketerade produkter',
    'widget.tier_discount_text': 'Nivå · Rabatttext', 'widget.gifts.discount_text': 'Gåva · Rabatttext', 'widget.bundles.discount_text': 'Paket · Rabatttext', 'widget.tier_savings_badge': 'Sparmärke för nivå',
    'widget.gifts.cart_label': 'Gåva\nProdukttitel: {product_title}  Variant: {variant_name}', 'widget.bundles.cart_label': 'Paket\nProdukttitel: {product_title}  Variant: {variant_name}',
    'widget.original': 'Ordinarie pris', 'widget.savings': 'Beräknat sparbelopp', 'widget.total': 'Rabatterad totalsumma', 'widget.calculated_at_checkout': 'Ersättningstext när beloppet inte kan beräknas',
    'widget.add_to_cart': 'Knapptext', 'widget.cart_failure': 'Felmeddelande vid tillägg', 'widget.cart_success': 'Antal: {quantity} · Varukorgsrader: {lines}', 'widget.cart_uncertain': 'Meddelande för okänt varukorgsresultat',
    'widget.select_options_progress': 'Valstatus på knappen\nValda artiklar: {selected_quantity}  Antal i nivån: {quantity}',
    'widget.tier_items': 'Antal på nivå: {quantity}', 'widget.no_stock': 'Meddelande om otillgängligt val', 'widget.sold_out': 'Slut i lager\nSlut i lager-varianter visas på lägg till-knappen och i aktiverade varukorgsdetaljer.', 'widget.choose_option': 'Välj nivåvariant',
  },
  tr: {
    'widget.title': 'Adet indirimleri', 'widget.gifts.title': 'Ücretsiz hediyeler', 'widget.bundles.title': 'Birleşik ürünler',
    'widget.tier_discount_text': 'Kademe · İndirim metni', 'widget.gifts.discount_text': 'Hediye · İndirim metni', 'widget.bundles.discount_text': 'Paket · İndirim metni', 'widget.tier_savings_badge': 'Kademe tasarruf etiketi',
    'widget.gifts.cart_label': 'Hediye\nÜrün adı: {product_title}  Varyant: {variant_name}', 'widget.bundles.cart_label': 'Paket\nÜrün adı: {product_title}  Varyant: {variant_name}',
    'widget.original': 'Orijinal fiyat', 'widget.savings': 'Tahmini tasarruf tutarı', 'widget.total': 'İndirimli toplam', 'widget.calculated_at_checkout': 'Tutar hesaplanamazsa gösterilecek metin',
    'widget.add_to_cart': 'Düğme metni', 'widget.cart_failure': 'Sepete ekleme hata mesajı', 'widget.cart_success': 'Ürün adedi: {quantity} · Sepet satırı: {lines}', 'widget.cart_uncertain': 'Bilinmeyen sepet sonucu mesajı',
    'widget.select_options_progress': 'Düğmede seçim ilerlemesi\nSeçilen ürünler: {selected_quantity}  Kademe adedi: {quantity}',
    'widget.tier_items': 'Kademe ürün adedi: {quantity}', 'widget.no_stock': 'Kullanılamayan seçim mesajı', 'widget.sold_out': 'Tükendi\nTükenen varyantlar sepete ekleme düğmesinde ve etkin sepet ayrıntılarında gösterilir.', 'widget.choose_option': 'Kademe varyantını seçin',
  },
  'pt-BR': {
    'widget.title': 'Descontos por quantidade', 'widget.gifts.title': 'Brindes', 'widget.bundles.title': 'Produtos agrupados',
    'widget.tier_discount_text': 'Faixa · Texto do desconto', 'widget.gifts.discount_text': 'Brinde · Texto do desconto', 'widget.bundles.discount_text': 'Conjunto · Texto do desconto', 'widget.tier_savings_badge': 'Selo de economia da faixa',
    'widget.gifts.cart_label': 'Brinde\nTítulo: {product_title}  Variante: {variant_name}', 'widget.bundles.cart_label': 'Conjunto\nTítulo: {product_title}  Variante: {variant_name}',
    'widget.original': 'Preço original', 'widget.savings': 'Valor da economia estimada', 'widget.total': 'Total com desconto', 'widget.calculated_at_checkout': 'Texto alternativo quando o cálculo do valor falha',
    'widget.add_to_cart': 'Texto do botão', 'widget.cart_failure': 'Mensagem de falha ao adicionar', 'widget.cart_success': 'Quantidade: {quantity} · Linhas do carrinho: {lines}', 'widget.cart_uncertain': 'Mensagem de resultado desconhecido do carrinho',
    'widget.select_options_progress': 'Progresso da seleção no botão\nItens selecionados: {selected_quantity}  Quantidade da faixa: {quantity}',
    'widget.tier_items': 'Quantidade da faixa: {quantity}', 'widget.no_stock': 'Mensagem de seleção indisponível', 'widget.sold_out': 'Esgotado\nVariantes esgotadas aparecem no botão de adicionar e nos detalhes ativos do carrinho.', 'widget.choose_option': 'Escolher variante da faixa',
  },
  'zh-Hans': {
    'widget.title': '多件折扣', 'widget.gifts.title': '赠品', 'widget.bundles.title': '捆绑商品',
    'widget.tier_discount_text': '档位 · 优惠文案', 'widget.gifts.discount_text': '赠品 · 优惠文案', 'widget.bundles.discount_text': '捆绑商品 · 优惠文案', 'widget.tier_savings_badge': '档位优惠标签',
    'widget.gifts.cart_label': '赠品\n商品标题：{product_title}          商品规格：{variant_name}', 'widget.bundles.cart_label': '捆绑商品\n商品标题：{product_title}、商品规格：{variant_name}',
    'widget.original': '原价', 'widget.savings': '预计节省金额', 'widget.total': '折扣总价', 'widget.calculated_at_checkout': '金额计算失败时，代替金额显示',
    'widget.add_to_cart': '按钮文案', 'widget.cart_failure': '加购失败提示，展示在加购按钮下方', 'widget.cart_success': '商品数量：{quantity}  购物车商品行数量：{lines}', 'widget.cart_uncertain': '购物车操作结果未知时，按钮下方提示买家先检查购物车再重试',
    'widget.select_options_progress': '规格未选齐时的按钮文案\n已选商品数量：{selected_quantity}  档位商品数量：{quantity}',
    'widget.tier_items': '档位商品数量：{quantity}', 'widget.no_stock': '发现选择无效、规格不可售、库存不足时，按钮下方展示提示', 'widget.sold_out': '缺货\n所选款式缺货时显示在加购按钮上；开启购物车规格明细时也标注在对应明细中。', 'widget.choose_option': '请选择档位规格',
  },
  'zh-Hant': {
    'widget.title': '多件折扣', 'widget.gifts.title': '贈品', 'widget.bundles.title': '捆綁商品',
    'widget.tier_discount_text': '級距 · 優惠文案', 'widget.gifts.discount_text': '贈品 · 優惠文案', 'widget.bundles.discount_text': '捆綁商品 · 優惠文案', 'widget.tier_savings_badge': '級距優惠標籤',
    'widget.gifts.cart_label': '贈品\n商品標題：{product_title}          商品規格：{variant_name}', 'widget.bundles.cart_label': '捆綁商品\n商品標題：{product_title}、商品規格：{variant_name}',
    'widget.original': '原價', 'widget.savings': '預計節省金額', 'widget.total': '折扣總價', 'widget.calculated_at_checkout': '金額計算失敗時，替代金額顯示',
    'widget.add_to_cart': '按鈕文案', 'widget.cart_failure': '加入購物車失敗提示，顯示在按鈕下方', 'widget.cart_success': '商品數量：{quantity}  購物車商品行數量：{lines}', 'widget.cart_uncertain': '購物車結果未知時，提示買家先檢查購物車再重試',
    'widget.select_options_progress': '規格尚未選齊時的按鈕文案\n已選商品數量：{selected_quantity}  級距商品數量：{quantity}',
    'widget.tier_items': '級距商品數量：{quantity}', 'widget.no_stock': '發現選擇無效、規格不可售或庫存不足時，按鈕下方顯示提示', 'widget.sold_out': '缺貨\n所選款式缺貨時顯示在加入購物車按鈕上；開啟購物車規格明細時也標註在對應明細中。', 'widget.choose_option': '請選擇級距規格',
  },
  ms: {
    'widget.title': 'Diskaun kuantiti', 'widget.gifts.title': 'Hadiah percuma', 'widget.bundles.title': 'Produk gabungan',
    'widget.tier_discount_text': 'Tahap · Teks diskaun', 'widget.gifts.discount_text': 'Hadiah · Teks diskaun', 'widget.bundles.discount_text': 'Pakej · Teks diskaun', 'widget.tier_savings_badge': 'Lencana penjimatan tahap',
    'widget.gifts.cart_label': 'Hadiah\nTajuk produk: {product_title}  Varian: {variant_name}', 'widget.bundles.cart_label': 'Pakej\nTajuk produk: {product_title}  Varian: {variant_name}',
    'widget.original': 'Harga asal', 'widget.savings': 'Jumlah penjimatan anggaran', 'widget.total': 'Jumlah selepas diskaun', 'widget.calculated_at_checkout': 'Teks ganti apabila pengiraan jumlah gagal',
    'widget.add_to_cart': 'Teks butang', 'widget.cart_failure': 'Mesej gagal menambah ke troli', 'widget.cart_success': 'Kuantiti produk: {quantity} · Baris troli: {lines}', 'widget.cart_uncertain': 'Mesej keputusan troli tidak diketahui',
    'widget.select_options_progress': 'Kemajuan pilihan pada butang\nItem dipilih: {selected_quantity}  Kuantiti peringkat: {quantity}',
    'widget.tier_items': 'Kuantiti tahap: {quantity}', 'widget.no_stock': 'Mesej pilihan tidak tersedia', 'widget.sold_out': 'Kehabisan stok\nVarian kehabisan stok ditunjukkan pada butang tambah dan butiran troli yang diaktifkan.', 'widget.choose_option': 'Pilih varian tahap',
  },
  th: {
    'widget.title': 'ส่วนลดตามจำนวน', 'widget.gifts.title': 'ของแถม', 'widget.bundles.title': 'สินค้าแบบชุด',
    'widget.tier_discount_text': 'ระดับ · ข้อความส่วนลด', 'widget.gifts.discount_text': 'ของแถม · ข้อความส่วนลด', 'widget.bundles.discount_text': 'ชุด · ข้อความส่วนลด', 'widget.tier_savings_badge': 'ป้ายประหยัดของระดับ',
    'widget.gifts.cart_label': 'ของแถม\nชื่อสินค้า: {product_title}  ตัวเลือก: {variant_name}', 'widget.bundles.cart_label': 'ชุด\nชื่อสินค้า: {product_title}  ตัวเลือก: {variant_name}',
    'widget.original': 'ราคาเดิม', 'widget.savings': 'จำนวนเงินที่คาดว่าจะประหยัด', 'widget.total': 'ยอดรวมหลังลด', 'widget.calculated_at_checkout': 'ข้อความแทนเมื่อคำนวณจำนวนเงินไม่ได้',
    'widget.add_to_cart': 'ข้อความปุ่ม', 'widget.cart_failure': 'ข้อความเพิ่มลงรถเข็นไม่สำเร็จ', 'widget.cart_success': 'จำนวนสินค้า: {quantity} · แถวรถเข็น: {lines}', 'widget.cart_uncertain': 'ข้อความผลลัพธ์รถเข็นที่ไม่ทราบแน่ชัด',
    'widget.select_options_progress': 'ความคืบหน้าการเลือกบนปุ่ม\nจำนวนที่เลือก: {selected_quantity}  จำนวนตามระดับ: {quantity}',
    'widget.tier_items': 'จำนวนสินค้าในระดับ: {quantity}', 'widget.no_stock': 'ข้อความตัวเลือกใช้ไม่ได้', 'widget.sold_out': 'สินค้าหมด\nตัวเลือกที่สินค้าหมดจะแสดงบนปุ่มเพิ่มลงรถเข็นและรายละเอียดรถเข็นที่เปิดใช้.', 'widget.choose_option': 'เลือกตัวเลือกระดับ',
  },
  id: {
    'widget.title': 'Diskon jumlah', 'widget.gifts.title': 'Hadiah gratis', 'widget.bundles.title': 'Produk bundel',
    'widget.tier_discount_text': 'Tingkat · Teks diskon', 'widget.gifts.discount_text': 'Hadiah · Teks diskon', 'widget.bundles.discount_text': 'Bundel · Teks diskon', 'widget.tier_savings_badge': 'Lencana hemat tingkat',
    'widget.gifts.cart_label': 'Hadiah\nJudul produk: {product_title}  Varian: {variant_name}', 'widget.bundles.cart_label': 'Bundel\nJudul produk: {product_title}  Varian: {variant_name}',
    'widget.original': 'Harga asli', 'widget.savings': 'Jumlah perkiraan hemat', 'widget.total': 'Total setelah diskon', 'widget.calculated_at_checkout': 'Teks pengganti saat perhitungan jumlah gagal',
    'widget.add_to_cart': 'Teks tombol', 'widget.cart_failure': 'Pesan gagal menambahkan ke keranjang', 'widget.cart_success': 'Jumlah produk: {quantity} · Baris keranjang: {lines}', 'widget.cart_uncertain': 'Pesan hasil keranjang tidak diketahui',
    'widget.select_options_progress': 'Progres pemilihan pada tombol\nProduk terpilih: {selected_quantity}  Jumlah tingkat: {quantity}',
    'widget.tier_items': 'Jumlah item tingkat: {quantity}', 'widget.no_stock': 'Pesan pilihan tidak tersedia', 'widget.sold_out': 'Habis\nVarian yang habis ditampilkan pada tombol tambah dan detail keranjang yang diaktifkan.', 'widget.choose_option': 'Pilih varian tingkat',
  },
  vi: {
    'widget.title': 'Giảm giá theo số lượng', 'widget.gifts.title': 'Quà tặng', 'widget.bundles.title': 'Sản phẩm gộp',
    'widget.tier_discount_text': 'Bậc · Nội dung giảm giá', 'widget.gifts.discount_text': 'Quà tặng · Nội dung giảm giá', 'widget.bundles.discount_text': 'Gói · Nội dung giảm giá', 'widget.tier_savings_badge': 'Nhãn tiết kiệm của bậc',
    'widget.gifts.cart_label': 'Quà tặng\nTên sản phẩm: {product_title}  Mẫu mã: {variant_name}', 'widget.bundles.cart_label': 'Gói\nTên sản phẩm: {product_title}  Mẫu mã: {variant_name}',
    'widget.original': 'Giá gốc', 'widget.savings': 'Số tiền tiết kiệm ước tính', 'widget.total': 'Tổng sau giảm giá', 'widget.calculated_at_checkout': 'Văn bản thay thế khi không tính được số tiền',
    'widget.add_to_cart': 'Nội dung nút', 'widget.cart_failure': 'Thông báo thêm vào giỏ thất bại', 'widget.cart_success': 'Số lượng sản phẩm: {quantity} · Dòng giỏ hàng: {lines}', 'widget.cart_uncertain': 'Thông báo kết quả giỏ hàng chưa rõ',
    'widget.select_options_progress': 'Tiến độ chọn trên nút\nSố sản phẩm đã chọn: {selected_quantity}  Số lượng theo bậc: {quantity}',
    'widget.tier_items': 'Số lượng sản phẩm ở bậc: {quantity}', 'widget.no_stock': 'Thông báo lựa chọn không khả dụng', 'widget.sold_out': 'Hết hàng\nMẫu mã hết hàng hiển thị trên nút thêm vào giỏ và chi tiết giỏ hàng đã bật.', 'widget.choose_option': 'Chọn mẫu mã của bậc',
  },
  ja: {
    'widget.title': 'まとめ買い割引', 'widget.gifts.title': '無料ギフト', 'widget.bundles.title': 'セット商品',
    'widget.tier_discount_text': '段階 · 割引文言', 'widget.gifts.discount_text': 'ギフト · 割引文言', 'widget.bundles.discount_text': 'セット · 割引文言', 'widget.tier_savings_badge': '段階のお得ラベル',
    'widget.gifts.cart_label': 'ギフト\n商品名：{product_title}  バリエーション：{variant_name}', 'widget.bundles.cart_label': 'セット\n商品名：{product_title}  バリエーション：{variant_name}',
    'widget.original': '通常価格', 'widget.savings': '見積もり節約額', 'widget.total': '割引後合計', 'widget.calculated_at_checkout': '金額を計算できない場合の代替文言',
    'widget.add_to_cart': 'ボタン文言', 'widget.cart_failure': 'カート追加失敗メッセージ', 'widget.cart_success': '商品数：{quantity} · カート行数：{lines}', 'widget.cart_uncertain': 'カート結果不明メッセージ',
    'widget.select_options_progress': '選択が完了するまでのボタン文言\n選択済みの点数：{selected_quantity}  段階の点数：{quantity}',
    'widget.tier_items': '段階の商品数：{quantity}', 'widget.no_stock': '選択できない場合のメッセージ', 'widget.sold_out': '売り切れ\n売り切れのバリエーションは追加ボタンと有効なカート詳細に表示されます。', 'widget.choose_option': '段階のバリエーションを選択',
  },
};

export function translationEditorLabel(locale: string, key: StorefrontCopyKey, fallback: string): string {
  const normalized = locale.toLowerCase();
  return labels[locale]?.[key] ?? labels[normalized]?.[key] ?? labels[normalized.split('-')[0]]?.[key] ?? labels.en[key] ?? fallback;
}

export function translationEditorLabelLines(locale: string, key: StorefrontCopyKey, fallback: string): string[] {
  return translationEditorLabel(locale, key, fallback).split('\n');
}
