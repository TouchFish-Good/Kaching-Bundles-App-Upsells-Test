import { bundleCartLabel } from '../../../shared/offer-core.mjs';
import offerLocale0 from '../../../theme-app-extension/i18n/ar.json';
import offerLocale2 from '../../../theme-app-extension/i18n/bg.json';
import offerLocale4 from '../../../theme-app-extension/i18n/cs.json';
import offerLocale6 from '../../../theme-app-extension/i18n/da.json';
import offerLocale8 from '../../../theme-app-extension/i18n/de.json';
import offerLocale10 from '../../../theme-app-extension/i18n/el.json';
import offerLocale12 from '../../../theme-app-extension/i18n/en.json';
import offerLocale14 from '../../../theme-app-extension/i18n/es.json';
import offerLocale16 from '../../../theme-app-extension/i18n/et.json';
import offerLocale18 from '../../../theme-app-extension/i18n/fi.json';
import offerLocale20 from '../../../theme-app-extension/i18n/fr.json';
import offerLocale22 from '../../../theme-app-extension/i18n/hi.json';
import offerLocale24 from '../../../theme-app-extension/i18n/hr.json';
import offerLocale26 from '../../../theme-app-extension/i18n/hu.json';
import offerLocale28 from '../../../theme-app-extension/i18n/id.json';
import offerLocale30 from '../../../theme-app-extension/i18n/it.json';
import offerLocale32 from '../../../theme-app-extension/i18n/ja.json';
import offerLocale34 from '../../../theme-app-extension/i18n/ko.json';
import offerLocale36 from '../../../theme-app-extension/i18n/lt.json';
import offerLocale38 from '../../../theme-app-extension/i18n/lv.json';
import offerLocale40 from '../../../theme-app-extension/i18n/ms.json';
import offerLocale42 from '../../../theme-app-extension/i18n/nb.json';
import offerLocale44 from '../../../theme-app-extension/i18n/nl.json';
import offerLocale46 from '../../../theme-app-extension/i18n/pl.json';
import offerLocale48 from '../../../theme-app-extension/i18n/pt-br.json';
import offerLocale50 from '../../../theme-app-extension/i18n/pt-pt.json';
import offerLocale52 from '../../../theme-app-extension/i18n/ro.json';
import offerLocale54 from '../../../theme-app-extension/i18n/ru.json';
import offerLocale56 from '../../../theme-app-extension/i18n/sk.json';
import offerLocale58 from '../../../theme-app-extension/i18n/sl.json';
import offerLocale60 from '../../../theme-app-extension/i18n/sv.json';
import offerLocale62 from '../../../theme-app-extension/i18n/th.json';
import offerLocale64 from '../../../theme-app-extension/i18n/tr.json';
import offerLocale66 from '../../../theme-app-extension/i18n/vi.json';
import offerLocale68 from '../../../theme-app-extension/i18n/zh-hans-cn.json';
import offerLocale70 from '../../../theme-app-extension/i18n/zh-hant-tw.json';
import { storefrontCopy, type StorefrontTranslations } from './storefront-copy';
import { resolveStorefrontLocale } from './storefront-locales';

const defaults: Record<string, string[]> = {
  fr: [
    'Achetez plus et économisez', 'Choisissez une quantité, puis configurez chaque article.', 'Le palier le plus élevé s’applique à tous les articles',
    'Prix d’origine', 'Économies estimées', 'Total du lot', 'Ajouter {quantity} au panier · {price}', 'Ajout du lot...',
    'Impossible d’ajouter le lot. Vos choix ont été conservés pour réessayer.', '{quantity} articles ont été ajoutés sur {lines} lignes du panier.',
    '{item} : {quantity} sélectionné(s), {available} disponible(s).', 'Stock insuffisant pour cette quantité.', 'Épuisé', 'Couleur', 'Taille',
    'Les taxes et la remise finale sont calculées par SHOPLINE lors du paiement.',
  ],
  de: [
    'Mehr kaufen und sparen', 'Wähle eine Menge und konfiguriere dann jeden Artikel.', 'Die höchste Mengenstufe gilt für alle Artikel',
    'Originalpreis', 'Voraussichtliche Ersparnis', 'Gesamtpreis des Sets', '{quantity} zum Warenkorb hinzufügen · {price}', 'Set wird hinzugefügt...',
    'Das Set konnte nicht hinzugefügt werden. Deine Auswahl bleibt für einen erneuten Versuch erhalten.', '{quantity} Artikel wurden in {lines} Warenkorbpositionen hinzugefügt.',
    '{item}: {quantity} ausgewählt, {available} verfügbar.', 'Für diese Menge sind nicht genügend Varianten verfügbar.', 'Ausverkauft', 'Farbe', 'Größe',
    'Steuern und endgültiger Rabatt werden von SHOPLINE beim Checkout berechnet.',
  ],
  es: [
    'Compra más y ahorra', 'Elige una cantidad y configura cada artículo.', 'El nivel más alto se aplica a todos los artículos',
    'Precio original', 'Ahorro estimado', 'Total del lote', 'Añadir {quantity} al carrito · {price}', 'Añadiendo lote...',
    'No se pudo añadir el lote. Se conservaron tus selecciones para reintentarlo.', 'Se añadieron {quantity} artículos en {lines} líneas del carrito.',
    '{item}: {quantity} seleccionados, {available} disponibles.', 'No hay suficientes variantes disponibles para esta cantidad.', 'Agotado', 'Color', 'Talla',
    'SHOPLINE calcula los impuestos y el descuento final al finalizar la compra.',
  ],
  it: [
    'Acquista di più e risparmia', 'Scegli una quantità, poi configura ogni articolo.', 'Il livello più alto si applica a tutti gli articoli',
    'Prezzo originale', 'Risparmio stimato', 'Totale del bundle', 'Aggiungi {quantity} al carrello · {price}', 'Aggiunta del bundle...',
    'Impossibile aggiungere il bundle. Le selezioni sono state conservate per riprovare.', '{quantity} articoli aggiunti in {lines} righe del carrello.',
    '{item}: {quantity} selezionati, {available} disponibili.', 'Varianti disponibili insufficienti per questa quantità.', 'Esaurito', 'Colore', 'Taglia',
    'Tasse e sconto finale vengono calcolati da SHOPLINE al pagamento.',
  ],
  nl: [
    'Koop meer en bespaar', 'Kies een aantal en stel daarna elk artikel in.', 'De hoogste staffel geldt voor alle artikelen',
    'Oorspronkelijke prijs', 'Geschatte besparing', 'Bundeltotaal', 'Voeg {quantity} toe aan winkelwagen · {price}', 'Bundel wordt toegevoegd...',
    'Bundel toevoegen is mislukt. Je keuzes blijven bewaard om het opnieuw te proberen.', '{quantity} artikelen toegevoegd als {lines} winkelwagenregels.',
    '{item}: {quantity} geselecteerd, {available} beschikbaar.', 'Niet genoeg beschikbare varianten voor dit aantal.', 'Uitverkocht', 'Kleur', 'Maat',
    'SHOPLINE berekent belastingen en de definitieve korting bij het afrekenen.',
  ],
  sv: [
    'Köp fler och spara', 'Välj antal och ställ sedan in varje vara.', 'Den högsta nivån gäller för alla varor',
    'Ordinarie pris', 'Beräknad besparing', 'Paketpris', 'Lägg {quantity} i varukorgen · {price}', 'Lägger till paketet...',
    'Paketet kunde inte läggas till. Dina val har sparats så att du kan försöka igen.', '{quantity} varor lades till som {lines} rader i varukorgen.',
    '{item}: {quantity} valda, {available} tillgängliga.', 'Det finns inte tillräckligt många varianter för detta antal.', 'Slutsåld', 'Färg', 'Storlek',
    'Skatt och slutlig rabatt beräknas av SHOPLINE i kassan.',
  ],
  tr: [
    'Daha fazla al, tasarruf et', 'Bir adet seçin, ardından her ürünü yapılandırın.', 'En yüksek kademe tüm ürünlere uygulanır',
    'Orijinal fiyat', 'Tahmini tasarruf', 'Paket toplamı', '{quantity} ürünü sepete ekle · {price}', 'Paket ekleniyor...',
    'Paket eklenemedi. Tekrar denemeniz için seçimleriniz korundu.', '{quantity} ürün sepete {lines} satır olarak eklendi.',
    '{item}: {quantity} seçildi, {available} mevcut.', 'Bu adet için yeterli varyant yok.', 'Tükendi', 'Renk', 'Beden',
    'Vergiler ve son indirim ödeme sırasında SHOPLINE tarafından hesaplanır.',
  ],
  'pt-br': [
    'Compre mais e economize', 'Escolha uma quantidade e configure cada item.', 'A maior faixa se aplica a todos os itens',
    'Preço original', 'Economia estimada', 'Total do conjunto', 'Adicionar {quantity} ao carrinho · {price}', 'Adicionando conjunto...',
    'Não foi possível adicionar o conjunto. Suas escolhas foram mantidas para tentar novamente.', '{quantity} itens foram adicionados em {lines} linhas do carrinho.',
    '{item}: {quantity} selecionados, {available} disponíveis.', 'Não há variantes suficientes para essa quantidade.', 'Esgotado', 'Cor', 'Tamanho',
    'Os impostos e o desconto final são calculados pela SHOPLINE no checkout.',
  ],
  'zh-hans': [
    '多买多省', '选择购买数量，再为每件商品选择规格。', '所有商品均按最高档位享受优惠',
    '原价', '预计节省', '组合总价', '将 {quantity} 件商品加入购物车 · {price}', '正在加入购物车...',
    '无法加入购物车。已保留您的选择，请重试。', '已将 {quantity} 件商品作为 {lines} 条购物车商品加入。',
    '{item}：已选 {quantity} 件，仅剩 {available} 件。', '可用规格库存不足，无法购买此数量。', '已售罄', '颜色', '尺码',
    '税费和最终优惠金额由 SHOPLINE 在结账时计算。',
  ],
  'zh-hant': [
    '多買多省', '選擇購買數量，再為每件商品選擇規格。', '所有商品均按最高級距享有優惠',
    '原價', '預計節省', '組合總價', '將 {quantity} 件商品加入購物車 · {price}', '正在加入購物車...',
    '無法加入購物車。已保留您的選擇，請重試。', '已將 {quantity} 件商品作為 {lines} 筆購物車商品加入。',
    '{item}：已選 {quantity} 件，僅剩 {available} 件。', '可用規格庫存不足，無法購買此數量。', '已售罄', '顏色', '尺寸',
    '稅金和最終優惠金額由 SHOPLINE 在結帳時計算。',
  ],
  ar: [
    'اشترِ المزيد ووفر', 'اختر الكمية، ثم حدد خيارات كل منتج.', 'ينطبق أعلى مستوى خصم على جميع المنتجات',
    'السعر الأصلي', 'الوفورات المتوقعة', 'إجمالي الحزمة', 'أضف {quantity} إلى السلة · {price}', 'جارٍ إضافة الحزمة...',
    'تعذرت إضافة الحزمة. احتفظنا بخياراتك لتتمكن من المحاولة مرة أخرى.', 'تمت إضافة {quantity} منتجات ضمن {lines} عناصر في السلة.',
    '{item}: تم اختيار {quantity}، والمتاح {available}.', 'لا تتوفر خيارات كافية لهذه الكمية.', 'نفد المخزون', 'اللون', 'المقاس',
    'تحسب SHOPLINE الضرائب والخصم النهائي عند إتمام الشراء.',
  ],
  id: ['Beli lebih banyak dan hemat', 'Pilih jumlah, lalu atur setiap item.', 'Tingkat tertinggi berlaku untuk semua item', 'Harga asli', 'Perkiraan hemat', 'Total paket', 'Tambahkan {quantity} ke keranjang · {price}', 'Menambahkan paket...', 'Paket tidak dapat ditambahkan. Pilihan Anda disimpan untuk dicoba lagi.', '{quantity} item ditambahkan sebagai {lines} baris keranjang.', '{item}: {quantity} dipilih, {available} tersedia.', 'Varian yang tersedia tidak cukup untuk jumlah ini.', 'Habis', 'Warna', 'Ukuran', 'Pajak dan diskon akhir dihitung SHOPLINE saat checkout.'],
  ja: ['まとめ買いでお得', '数量を選び、各商品の内容を設定してください。', 'すべての商品に最高数量ティアが適用されます', '通常価格', '見積もり節約額', 'セット合計', '{quantity}個をカートに追加 · {price}', 'セットを追加中...', 'セットを追加できませんでした。選択内容は再試行のため保持されています。', '{quantity}個の商品を{lines}行のカートに追加しました。', '{item}：{quantity}個選択、在庫{available}個。', 'この数量に必要なバリエーションが不足しています。', '売り切れ', 'カラー', 'サイズ', '税金と最終割引はチェックアウト時にSHOPLINEが計算します。'],
  ms: ['Beli lebih banyak dan jimat', 'Pilih kuantiti, kemudian tetapkan setiap item.', 'Tahap tertinggi digunakan untuk semua item', 'Harga asal', 'Anggaran penjimatan', 'Jumlah pakej', 'Tambah {quantity} ke troli · {price}', 'Menambah pakej...', 'Pakej tidak dapat ditambah. Pilihan anda disimpan untuk cuba lagi.', '{quantity} item telah ditambah sebagai {lines} baris troli.', '{item}: {quantity} dipilih, {available} tersedia.', 'Varian yang tersedia tidak mencukupi untuk kuantiti ini.', 'Kehabisan stok', 'Warna', 'Saiz', 'Cukai dan diskaun akhir dikira oleh SHOPLINE semasa pembayaran.'],
  th: ['ซื้อเพิ่มประหยัดเพิ่ม', 'เลือกจำนวน แล้วกำหนดรายละเอียดของแต่ละรายการ', 'ใช้ระดับสูงสุดกับสินค้าทั้งหมด', 'ราคาเดิม', 'ยอดประหยัดโดยประมาณ', 'ราคารวมชุด', 'เพิ่ม {quantity} รายการลงรถเข็น · {price}', 'กำลังเพิ่มชุด...', 'ไม่สามารถเพิ่มชุดได้ ระบบเก็บตัวเลือกของคุณไว้ให้ลองอีกครั้ง', 'เพิ่มสินค้า {quantity} รายการเป็น {lines} รายการในรถเข็นแล้ว', '{item}: เลือก {quantity} รายการ มี {available} รายการ', 'ตัวเลือกสินค้าไม่เพียงพอสำหรับจำนวนนี้', 'สินค้าหมด', 'สี', 'ขนาด', 'SHOPLINE จะคำนวณภาษีและส่วนลดสุดท้ายเมื่อชำระเงิน'],
  vi: ['Mua nhiều, tiết kiệm hơn', 'Chọn số lượng, sau đó thiết lập từng sản phẩm.', 'Mức cao nhất áp dụng cho tất cả sản phẩm', 'Giá gốc', 'Khoản tiết kiệm ước tính', 'Tổng gói', 'Thêm {quantity} sản phẩm vào giỏ · {price}', 'Đang thêm gói...', 'Không thể thêm gói. Lựa chọn của bạn đã được giữ để thử lại.', 'Đã thêm {quantity} sản phẩm vào {lines} dòng giỏ hàng.', '{item}: đã chọn {quantity}, còn {available}.', 'Không đủ biến thể cho số lượng này.', 'Hết hàng', 'Màu sắc', 'Kích thước', 'SHOPLINE sẽ tính thuế và ưu đãi cuối cùng khi thanh toán.'],
};

const runtimeDefaults: Record<string, Record<string, string>> = {
  fr: { 'widget.calculated_at_checkout': 'Calculé au paiement', 'widget.choose_option': 'Choisissez une option', 'widget.item_option': 'Article {index} : {option}', 'widget.tier_items': '{quantity} articles', 'widget.cart_uncertain': 'Nous n’avons pas pu confirmer votre panier. Vérifiez-le avant de réessayer.' },
  de: { 'widget.calculated_at_checkout': 'Wird beim Checkout berechnet', 'widget.choose_option': 'Option auswählen', 'widget.item_option': 'Artikel {index}: {option}', 'widget.tier_items': '{quantity} Artikel', 'widget.cart_uncertain': 'Der Warenkorb konnte nicht bestätigt werden. Prüfe ihn vor dem nächsten Versuch.' },
  es: { 'widget.calculated_at_checkout': 'Se calcula al pagar', 'widget.choose_option': 'Elige una opción', 'widget.item_option': 'Artículo {index}: {option}', 'widget.tier_items': '{quantity} artículos', 'widget.cart_uncertain': 'No se pudo confirmar el carrito. Revísalo antes de intentarlo de nuevo.' },
  it: { 'widget.calculated_at_checkout': 'Calcolato al pagamento', 'widget.choose_option': 'Scegli un’opzione', 'widget.item_option': 'Articolo {index}: {option}', 'widget.tier_items': '{quantity} articoli', 'widget.cart_uncertain': 'Non abbiamo potuto confermare il carrello. Controllalo prima di riprovare.' },
  nl: { 'widget.calculated_at_checkout': 'Berekend bij afrekenen', 'widget.choose_option': 'Kies een optie', 'widget.item_option': 'Artikel {index}: {option}', 'widget.tier_items': '{quantity} artikelen', 'widget.cart_uncertain': 'We konden je winkelwagen niet bevestigen. Controleer hem voordat je opnieuw probeert.' },
  sv: { 'widget.calculated_at_checkout': 'Beräknas i kassan', 'widget.choose_option': 'Välj ett alternativ', 'widget.item_option': 'Artikel {index}: {option}', 'widget.tier_items': '{quantity} artiklar', 'widget.cart_uncertain': 'Vi kunde inte bekräfta din varukorg. Kontrollera den innan du försöker igen.' },
  tr: { 'widget.calculated_at_checkout': 'Ödemede hesaplanır', 'widget.choose_option': 'Bir seçenek belirleyin', 'widget.item_option': 'Ürün {index}: {option}', 'widget.tier_items': '{quantity} ürün', 'widget.cart_uncertain': 'Sepetiniz doğrulanamadı. Yeniden denemeden önce kontrol edin.' },
  'pt-br': { 'widget.calculated_at_checkout': 'Calculado no checkout', 'widget.choose_option': 'Escolha uma opção', 'widget.item_option': 'Produto {index}: {option}', 'widget.tier_items': '{quantity} itens', 'widget.cart_uncertain': 'Não foi possível confirmar seu carrinho. Verifique-o antes de tentar novamente.' },
  'zh-hans': { 'widget.calculated_at_checkout': '结账时计算', 'widget.choose_option': '请选择规格', 'widget.item_option': '第 {index} 件：{option}', 'widget.tier_items': '{quantity} 件商品', 'widget.cart_uncertain': '购物车状态暂未确认，请检查购物车后重试。' },
  'zh-hant': { 'widget.calculated_at_checkout': '結帳時計算', 'widget.choose_option': '請選擇規格', 'widget.item_option': '第 {index} 件：{option}', 'widget.tier_items': '{quantity} 件商品', 'widget.cart_uncertain': '購物車狀態暫未確認，請檢查購物車後再試。' },
  ar: { 'widget.calculated_at_checkout': 'يُحسب عند الدفع', 'widget.choose_option': 'اختر خيارًا', 'widget.item_option': 'العنصر {index}: {option}', 'widget.tier_items': '{quantity} عناصر', 'widget.cart_uncertain': 'تعذر تأكيد سلة التسوق. تحقق منها قبل المحاولة مرة أخرى.' },
  id: { 'widget.calculated_at_checkout': 'Dihitung saat checkout', 'widget.choose_option': 'Pilih opsi', 'widget.item_option': 'Produk {index}: {option}', 'widget.tier_items': '{quantity} item', 'widget.cart_uncertain': 'Keranjang tidak dapat dikonfirmasi. Periksa sebelum mencoba lagi.' },
  ja: { 'widget.calculated_at_checkout': 'チェックアウト時に計算', 'widget.choose_option': 'オプションを選択', 'widget.item_option': '商品{index}：{option}', 'widget.tier_items': '{quantity}個', 'widget.cart_uncertain': 'カートを確認できませんでした。再試行前に確認してください。' },
  ms: { 'widget.calculated_at_checkout': 'Dikira semasa pembayaran', 'widget.choose_option': 'Pilih pilihan', 'widget.item_option': 'Produk {index}: {option}', 'widget.tier_items': '{quantity} item', 'widget.cart_uncertain': 'Troli tidak dapat disahkan. Semak sebelum cuba lagi.' },
  th: { 'widget.calculated_at_checkout': 'คำนวณเมื่อชำระเงิน', 'widget.choose_option': 'เลือกตัวเลือก', 'widget.item_option': 'รายการที่ {index}: {option}', 'widget.tier_items': '{quantity} รายการ', 'widget.cart_uncertain': 'ยืนยันรถเข็นไม่ได้ โปรดตรวจสอบก่อนลองอีกครั้ง' },
  vi: { 'widget.calculated_at_checkout': 'Tính khi thanh toán', 'widget.choose_option': 'Chọn tùy chọn', 'widget.item_option': 'Sản phẩm {index}: {option}', 'widget.tier_items': '{quantity} sản phẩm', 'widget.cart_uncertain': 'Không thể xác nhận giỏ hàng. Hãy kiểm tra trước khi thử lại.' },
};

const engagementDefaults: Record<string, Record<string, string>> = {
  en: { 'widget.countdown_label': 'Offer ends in {time}', 'widget.scratch_card_title': 'Scratch more special offers', 'widget.scratch_card_hint': 'Scratch to reveal', 'widget.scratch_card_revealed': 'Offer revealed' },
  'zh-hans': { 'widget.countdown_label': '优惠倒计时：{time}', 'widget.scratch_card_title': '刮开查看优惠', 'widget.scratch_card_hint': '刮开即可揭示', 'widget.scratch_card_revealed': '优惠已揭示' },
  'zh-hant': { 'widget.countdown_label': '優惠倒數：{time}', 'widget.scratch_card_title': '刮開查看優惠', 'widget.scratch_card_hint': '刮開即可揭示', 'widget.scratch_card_revealed': '優惠已揭示' },
  ja: { 'widget.countdown_label': 'オファー終了まで {time}', 'widget.scratch_card_title': 'スクラッチして特典を表示', 'widget.scratch_card_hint': '削って表示', 'widget.scratch_card_revealed': '特典が表示されました' },
  ko: { 'widget.countdown_label': '혜택 종료까지 {time}', 'widget.scratch_card_title': '긁어서 특별 혜택 확인', 'widget.scratch_card_hint': '긁어서 확인하세요', 'widget.scratch_card_revealed': '혜택이 공개되었습니다' },
  fr: { 'widget.countdown_label': 'L’offre se termine dans {time}', 'widget.scratch_card_title': 'Grattez pour découvrir d’autres offres', 'widget.scratch_card_hint': 'Grattez pour révéler', 'widget.scratch_card_revealed': 'Offre révélée' },
  de: { 'widget.countdown_label': 'Angebot endet in {time}', 'widget.scratch_card_title': 'Freirubbeln und weitere Angebote entdecken', 'widget.scratch_card_hint': 'Freirubbeln zum Aufdecken', 'widget.scratch_card_revealed': 'Angebot aufgedeckt' },
  es: { 'widget.countdown_label': 'La oferta termina en {time}', 'widget.scratch_card_title': 'Rasca para descubrir más ofertas', 'widget.scratch_card_hint': 'Rasca para revelar', 'widget.scratch_card_revealed': 'Oferta revelada' },
  it: { 'widget.countdown_label': 'L’offerta termina tra {time}', 'widget.scratch_card_title': 'Gratta per scoprire altre offerte', 'widget.scratch_card_hint': 'Gratta per rivelare', 'widget.scratch_card_revealed': 'Offerta rivelata' },
  'pt-br': { 'widget.countdown_label': 'A oferta termina em {time}', 'widget.scratch_card_title': 'Raspe para descobrir mais ofertas', 'widget.scratch_card_hint': 'Raspe para revelar', 'widget.scratch_card_revealed': 'Oferta revelada' },
  ar: { 'widget.countdown_label': 'ينتهي العرض خلال {time}', 'widget.scratch_card_title': 'اكشف المزيد من العروض', 'widget.scratch_card_hint': 'اكشط للكشف', 'widget.scratch_card_revealed': 'تم كشف العرض' },
  bg: { 'widget.countdown_label': 'Офертата приключва след {time}', 'widget.scratch_card_title': 'Изтрийте, за да откриете още оферти', 'widget.scratch_card_hint': 'Изтрийте, за да разкриете', 'widget.scratch_card_revealed': 'Офертата е разкрита' },
  cs: { 'widget.countdown_label': 'Nabídka končí za {time}', 'widget.scratch_card_title': 'Setřete a objevte další nabídky', 'widget.scratch_card_hint': 'Setřete pro odhalení', 'widget.scratch_card_revealed': 'Nabídka odhalena' },
  da: { 'widget.countdown_label': 'Tilbuddet slutter om {time}', 'widget.scratch_card_title': 'Skrab for at se flere tilbud', 'widget.scratch_card_hint': 'Skrab for at afsløre', 'widget.scratch_card_revealed': 'Tilbud afsløret' },
  el: { 'widget.countdown_label': 'Η προσφορά λήγει σε {time}', 'widget.scratch_card_title': 'Ξύστε για περισσότερες προσφορές', 'widget.scratch_card_hint': 'Ξύστε για αποκάλυψη', 'widget.scratch_card_revealed': 'Η προσφορά αποκαλύφθηκε' },
  et: { 'widget.countdown_label': 'Pakkumine lõpeb {time} pärast', 'widget.scratch_card_title': 'Kraabi, et näha rohkem pakkumisi', 'widget.scratch_card_hint': 'Kraabi avamiseks', 'widget.scratch_card_revealed': 'Pakkumine avatud' },
  fi: { 'widget.countdown_label': 'Tarjous päättyy {time} pärast', 'widget.scratch_card_title': 'Raaputa nähdäksesi lisää tarjouksia', 'widget.scratch_card_hint': 'Raaputa paljastaaksesi', 'widget.scratch_card_revealed': 'Tarjous paljastettu' },
  hi: { 'widget.countdown_label': 'ऑफ़र {time} में समाप्त होगा', 'widget.scratch_card_title': 'और ऑफ़र देखने के लिए स्क्रैच करें', 'widget.scratch_card_hint': 'देखने के लिए स्क्रैच करें', 'widget.scratch_card_revealed': 'ऑफ़र दिखाई दे रहा है' },
  hr: { 'widget.countdown_label': 'Ponuda završava za {time}', 'widget.scratch_card_title': 'Ogrebite za još ponuda', 'widget.scratch_card_hint': 'Ogrebite za otkrivanje', 'widget.scratch_card_revealed': 'Ponuda otkrivena' },
  hu: { 'widget.countdown_label': 'Az ajánlat lejár: {time}', 'widget.scratch_card_title': 'Kapard le további ajánlatokért', 'widget.scratch_card_hint': 'Kapard le a felfedéshez', 'widget.scratch_card_revealed': 'Ajánlat felfedve' },
  id: { 'widget.countdown_label': 'Penawaran berakhir dalam {time}', 'widget.scratch_card_title': 'Gosok untuk melihat penawaran lain', 'widget.scratch_card_hint': 'Gosok untuk membuka', 'widget.scratch_card_revealed': 'Penawaran terbuka' },
  lt: { 'widget.countdown_label': 'Pasiūlymas baigsis po {time}', 'widget.scratch_card_title': 'Nutrinkite ir atraskite daugiau pasiūlymų', 'widget.scratch_card_hint': 'Nutrinkite, kad atskleistumėte', 'widget.scratch_card_revealed': 'Pasiūlymas atskleistas' },
  lv: { 'widget.countdown_label': 'Piedāvājums beigsies pēc {time}', 'widget.scratch_card_title': 'Nokasiet, lai atklātu citus piedāvājumus', 'widget.scratch_card_hint': 'Nokasiet, lai atklātu', 'widget.scratch_card_revealed': 'Piedāvājums atklāts' },
  ms: { 'widget.countdown_label': 'Tawaran tamat dalam {time}', 'widget.scratch_card_title': 'Gosok untuk lihat lebih banyak tawaran', 'widget.scratch_card_hint': 'Gosok untuk dedahkan', 'widget.scratch_card_revealed': 'Tawaran didedahkan' },
  nb: { 'widget.countdown_label': 'Tilbudet utløper om {time}', 'widget.scratch_card_title': 'Skrap for å se flere tilbud', 'widget.scratch_card_hint': 'Skrap for å avdekke', 'widget.scratch_card_revealed': 'Tilbud avdekket' },
  nl: { 'widget.countdown_label': 'Aanbieding eindigt over {time}', 'widget.scratch_card_title': 'Kras voor meer speciale aanbiedingen', 'widget.scratch_card_hint': 'Kras om te onthullen', 'widget.scratch_card_revealed': 'Aanbieding onthuld' },
  pl: { 'widget.countdown_label': 'Oferta kończy się za {time}', 'widget.scratch_card_title': 'Zdrap, aby odkryć więcej ofert', 'widget.scratch_card_hint': 'Zdrap, aby odkryć', 'widget.scratch_card_revealed': 'Oferta odkryta' },
  'pt-pt': { 'widget.countdown_label': 'A oferta termina em {time}', 'widget.scratch_card_title': 'Raspe para descobrir mais ofertas', 'widget.scratch_card_hint': 'Raspe para revelar', 'widget.scratch_card_revealed': 'Oferta revelada' },
  ro: { 'widget.countdown_label': 'Oferta se încheie în {time}', 'widget.scratch_card_title': 'Răzuiește pentru mai multe oferte', 'widget.scratch_card_hint': 'Răzuiește pentru a dezvălui', 'widget.scratch_card_revealed': 'Oferta a fost dezvăluită' },
  ru: { 'widget.countdown_label': 'Предложение закончится через {time}', 'widget.scratch_card_title': 'Сотрите, чтобы открыть новые предложения', 'widget.scratch_card_hint': 'Сотрите, чтобы открыть', 'widget.scratch_card_revealed': 'Предложение открыто' },
  sk: { 'widget.countdown_label': 'Ponuka končí o {time}', 'widget.scratch_card_title': 'Zotrite a objavte ďalšie ponuky', 'widget.scratch_card_hint': 'Zotrite pre odhalenie', 'widget.scratch_card_revealed': 'Ponuka odhalená' },
  sl: { 'widget.countdown_label': 'Ponudba se konča čez {time}', 'widget.scratch_card_title': 'Spraskajte za več ponudb', 'widget.scratch_card_hint': 'Spraskajte za razkritje', 'widget.scratch_card_revealed': 'Ponudba razkrita' },
  sv: { 'widget.countdown_label': 'Erbjudandet slutar om {time}', 'widget.scratch_card_title': 'Skrapa för fler specialerbjudanden', 'widget.scratch_card_hint': 'Skrapa för att avslöja', 'widget.scratch_card_revealed': 'Erbjudandet avslöjat' },
  th: { 'widget.countdown_label': 'ข้อเสนอสิ้นสุดใน {time}', 'widget.scratch_card_title': 'ขูดเพื่อดูข้อเสนอพิเศษเพิ่มเติม', 'widget.scratch_card_hint': 'ขูดเพื่อเปิดเผย', 'widget.scratch_card_revealed': 'เปิดเผยข้อเสนอแล้ว' },
  tr: { 'widget.countdown_label': 'Teklif {time} içinde sona eriyor', 'widget.scratch_card_title': 'Daha fazla teklif için kazıyın', 'widget.scratch_card_hint': 'Ortaya çıkarmak için kazıyın', 'widget.scratch_card_revealed': 'Teklif ortaya çıktı' },
  vi: { 'widget.countdown_label': 'Ưu đãi kết thúc sau {time}', 'widget.scratch_card_title': 'Cào để khám phá thêm ưu đãi', 'widget.scratch_card_hint': 'Cào để mở', 'widget.scratch_card_revealed': 'Đã mở ưu đãi' },
};

const tierSavingsBadgeDefaults: Record<string, string> = {
  fr: 'Économisez {saving_amount}', de: 'Spare {saving_amount}', es: 'Ahorra {saving_amount}', it: 'Risparmia {saving_amount}',
  nl: 'Bespaar {saving_amount}', sv: 'Spara {saving_amount}', tr: '{saving_amount} tasarruf edin', 'pt-br': 'Economize {saving_amount}',
  'zh-hans': '节省 {saving_amount}', 'zh-hant': '節省 {saving_amount}', ar: 'وفّر {saving_amount}', id: 'Hemat {saving_amount}',
  ja: '{saving_amount} お得', ms: 'Jimat {saving_amount}', th: 'ประหยัด {saving_amount}', vi: 'Tiết kiệm {saving_amount}',
  bg: 'Спестете {saving_amount}', cs: 'Ušetřete {saving_amount}', da: 'Spar {saving_amount}', el: 'Εξοικονομήστε {saving_amount}',
  et: 'Säästke {saving_amount}', fi: 'Säästä {saving_amount}', hi: '{saving_amount} बचाएं', hr: 'Uštedite {saving_amount}',
  hu: 'Takarítson meg {saving_amount}', ko: '{saving_amount} 절약', lt: 'Sutaupykite {saving_amount}', lv: 'Ietaupiet {saving_amount}',
  nb: 'Spar {saving_amount}', pl: 'Oszczędź {saving_amount}', 'pt-pt': 'Poupe {saving_amount}', ro: 'Economisiți {saving_amount}',
  ru: 'Сэкономьте {saving_amount}', sk: 'Ušetrite {saving_amount}', sl: 'Prihranite {saving_amount}',
};

const checkoutNoteDefaults: Record<string, string> = {
  bg: 'Данъците и крайната отстъпка се изчисляват от SHOPLINE при плащане.',
  cs: 'Daně a konečnou slevu vypočítá SHOPLINE při placení.',
  da: 'Skatter og den endelige rabat beregnes af SHOPLINE ved betaling.',
  el: 'Οι φόροι και η τελική έκπτωση υπολογίζονται από το SHOPLINE κατά την ολοκλήρωση της αγοράς.',
  et: 'Maksud ja lõpliku allahindluse arvutab SHOPLINE kassas.',
  fi: 'SHOPLINE laskee verot ja lopullisen alennuksen kassalla.',
  hi: 'कर और अंतिम छूट का हिसाब SHOPLINE चेकआउट पर करता है।',
  hr: 'Poreze i konačni popust SHOPLINE izračunava pri naplati.',
  hu: 'Az adókat és a végső kedvezményt a SHOPLINE a pénztárnál számítja ki.',
  ko: '세금 및 최종 할인은 결제 시 SHOPLINE에서 계산됩니다.',
  lt: 'Mokesčius ir galutinę nuolaidą atsiskaitymo metu apskaičiuoja SHOPLINE.',
  lv: 'Nodokļus un galīgo atlaidi norēķinoties aprēķina SHOPLINE.',
  nb: 'Skatter og endelig rabatt beregnes av SHOPLINE i kassen.',
  pl: 'Podatki i ostateczny rabat są obliczane przez SHOPLINE przy realizacji zamówienia.',
  'pt-pt': 'Os impostos e o desconto final são calculados pela SHOPLINE no checkout.',
  ro: 'Taxele și reducerea finală sunt calculate de SHOPLINE la finalizarea comenzii.',
  ru: 'Налоги и окончательная скидка рассчитываются SHOPLINE при оформлении заказа.',
  sk: 'Dane a konečnú zľavu vypočíta SHOPLINE pri pokladni.',
  sl: 'Davke in končni popust SHOPLINE izračuna ob zaključku nakupa.',
};

const themeWidgetDefaults = {'ar':offerLocale0,'bg':offerLocale2,'cs':offerLocale4,'da':offerLocale6,'de':offerLocale8,'el':offerLocale10,'en':offerLocale12,'es':offerLocale14,'et':offerLocale16,'fi':offerLocale18,'fr':offerLocale20,'hi':offerLocale22,'hr':offerLocale24,'hu':offerLocale26,'id':offerLocale28,'it':offerLocale30,'ja':offerLocale32,'ko':offerLocale34,'lt':offerLocale36,'lv':offerLocale38,'ms':offerLocale40,'nb':offerLocale42,'nl':offerLocale44,'pl':offerLocale46,'pt-br':offerLocale48,'pt-pt':offerLocale50,'ro':offerLocale52,'ru':offerLocale54,'sk':offerLocale56,'sl':offerLocale58,'sv':offerLocale60,'th':offerLocale62,'tr':offerLocale64,'vi':offerLocale66,'zh-hans':offerLocale68,'zh-hant':offerLocale70};

const defaultCopyOrder = [
  'widget.title', 'widget.description', 'widget.tier_rule', 'widget.original', 'widget.savings', 'widget.total',
  'widget.add_to_cart', 'widget.adding', 'widget.cart_failure', 'widget.cart_success', 'widget.stock_shortage',
  'widget.no_stock', 'widget.sold_out', 'widget.color', 'widget.size', 'widget.checkout_note',
];

function baseLocale(locale: string): string {
  const code = resolveStorefrontLocale(locale);
  if (code === 'zh-Hant') return 'zh-hant';
  if (code === 'zh-Hans') return 'zh-hans';
  if (code === 'pt-BR') return 'pt-br';
  return code.toLowerCase();
}

export function selectionButtonDefaults(locale: string) {
  const code = baseLocale(locale);
  const widget = themeWidgetDefaults[code as keyof typeof themeWidgetDefaults].app_block.widget;
  const prompt = code === 'en' ? 'Select options' : widget.choose_option;
  return {
    progress: code === 'ja' || code.startsWith('zh-')
      ? `${prompt}（{selected_quantity}/{quantity}）`
      : `${prompt} ({selected_quantity}/{quantity})`,
    quantityOnly: code === 'en' ? 'Add {quantity} to cart' : widget.add_to_cart_quantity,
  };
}

export function initialTranslationDraft(locale: string, saved: StorefrontTranslations): StorefrontTranslations {
  const localized = defaults[baseLocale(locale)];
  const resolvedLocale = baseLocale(locale);
  const themeWidget = themeWidgetDefaults[resolvedLocale as keyof typeof themeWidgetDefaults]?.app_block.widget as Record<string, string> | undefined;
  const localizedTierBadge = themeWidget?.tier_savings_badge ?? tierSavingsBadgeDefaults[resolvedLocale] ?? 'Save {saving_amount}';
  const extras: Partial<Record<string,string>> = {
    'widget.select_options_progress': selectionButtonDefaults(locale).progress,
    'widget.bundles.discount_text': themeWidget?.bundle_discount_text ?? 'Save',
    'widget.gifts.discount_text': themeWidget?.gift_discount_text ?? 'FREE',
    'widget.tier_discount_text': (themeWidget?.tier_discount_text ?? themeWidget?.bundle_discount_text ?? localizedTierBadge.replace(/\s*\{saving_amount\}/, '').trim()) || 'Save',
    'widget.gifts.cart_label': '🎁 {product_title} {variant_name}',
    'widget.bundles.cart_label': bundleCartLabel(resolvedLocale),
    'widget.tier_savings_badge': tierSavingsBadgeDefaults[resolvedLocale] ?? 'Save {saving_amount}',
    'widget.checkout_note': checkoutNoteDefaults[resolvedLocale],
    ...(engagementDefaults[resolvedLocale] ?? engagementDefaults.en),
    ...(runtimeDefaults[resolvedLocale] ?? {}),
  };
  const initial = Object.fromEntries(storefrontCopy.map((entry) => [
    entry.key,
    themeWidget?.[entry.key.replace('widget.', '')] ?? extras[entry.key] ?? localized?.[defaultCopyOrder.indexOf(entry.key)] ?? entry.source,
  ])) as StorefrontTranslations;
  return { ...initial, ...saved };
}
