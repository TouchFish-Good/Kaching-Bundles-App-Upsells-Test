import { offerMoneyText } from './offer-money-messages';
import type { AdminLocale } from './admin-locale';
import { offerText } from './offer-messages';

const keys = ['empty','variants','trigger','quantity','discount','style','product','invalid'] as const;
type Copy = readonly [string,string,string,string,string,string,string,string];
const messages: Record<AdminLocale, Copy> = {
 'zh-Hans': ['请至少添加一个商品，或关闭此模块。','请为此商品至少选择一个有效规格。','请重新选择有效的触发档位；原档位可能已被删除。','请输入有效的商品数量（正整数）。','请检查此商品的优惠金额和市场设置。','请检查布局、颜色、字号和模糊程度是否在允许范围内。','请重新选择有效的商品，并移除重复的商品配置。','商品配置不完整或无效，请检查后重试。'],
 'zh-Hant': ['請至少新增一個商品，或關閉此模組。','請為此商品至少選擇一個有效規格。','請重新選擇有效的觸發檔位；原檔位可能已被刪除。','請輸入有效的商品數量（正整數）。','請檢查此商品的優惠金額和市場設定。','請檢查版面、顏色、字級和模糊程度是否在允許範圍內。','請重新選擇有效商品，並移除重複的商品設定。','商品設定不完整或無效，請檢查後重試。'],
 en: ['Add at least one product, or turn off this module.','Select at least one valid variant for this product.','Select valid trigger tiers again; a previous tier may have been deleted.','Enter a valid product quantity (a positive whole number).','Check the discount and market amounts for this product.','Check that layout, colors, font sizes and blur are within the allowed ranges.','Select a valid product again and remove duplicate product entries.','The product configuration is incomplete or invalid. Check it and try again.'],
 fr: ['Ajoutez au moins un produit ou désactivez ce module.','Sélectionnez au moins une variante valide pour ce produit.','Sélectionnez à nouveau des paliers valides ; un ancien palier a peut-être été supprimé.','Saisissez une quantité valide (un entier positif).','Vérifiez la remise et les montants par marché pour ce produit.','Vérifiez les plages autorisées pour la disposition, les couleurs, les polices et le flou.','Sélectionnez à nouveau un produit valide et supprimez les doublons.','La configuration est incomplète ou invalide. Vérifiez-la et réessayez.'],
 de: ['Fügen Sie mindestens ein Produkt hinzu oder deaktivieren Sie dieses Modul.','Wählen Sie mindestens eine gültige Variante für dieses Produkt.','Wählen Sie die Auslösestufen erneut; eine frühere Stufe wurde möglicherweise gelöscht.','Geben Sie eine gültige Menge ein (eine positive ganze Zahl).','Prüfen Sie Rabatt und Marktbeträge für dieses Produkt.','Prüfen Sie die zulässigen Bereiche für Layout, Farben, Schriftgrößen und Unschärfe.','Wählen Sie ein gültiges Produkt erneut und entfernen Sie doppelte Einträge.','Die Konfiguration ist unvollständig oder ungültig. Prüfen Sie sie und versuchen Sie es erneut.'],
 es: ['Añade al menos un producto o desactiva este módulo.','Selecciona al menos una variante válida para este producto.','Selecciona de nuevo niveles válidos; puede que se haya eliminado un nivel anterior.','Introduce una cantidad válida (un número entero positivo).','Revisa el descuento y los importes por mercado de este producto.','Revisa los rangos permitidos del diseño, colores, fuentes y desenfoque.','Selecciona de nuevo un producto válido y elimina los duplicados.','La configuración está incompleta o no es válida. Revísala e inténtalo de nuevo.'],
 it: ['Aggiungi almeno un prodotto oppure disattiva questo modulo.','Seleziona almeno una variante valida per questo prodotto.','Seleziona di nuovo livelli validi; un livello precedente potrebbe essere stato eliminato.','Inserisci una quantità valida (un numero intero positivo).','Controlla sconto e importi per mercato di questo prodotto.','Controlla gli intervalli consentiti per layout, colori, caratteri e sfocatura.','Seleziona di nuovo un prodotto valido ed elimina i duplicati.','La configurazione è incompleta o non valida. Controllala e riprova.'],
 nl: ['Voeg minimaal één product toe of schakel deze module uit.','Selecteer minimaal één geldige variant voor dit product.','Selecteer opnieuw geldige activeringsniveaus; een eerder niveau is mogelijk verwijderd.','Voer een geldig aantal in (een positief geheel getal).','Controleer de korting en marktbedragen voor dit product.','Controleer de toegestane waarden voor indeling, kleuren, lettergroottes en vervaging.','Selecteer opnieuw een geldig product en verwijder dubbele vermeldingen.','De configuratie is onvolledig of ongeldig. Controleer deze en probeer het opnieuw.'],
 sv: ['Lägg till minst en produkt eller stäng av modulen.','Välj minst en giltig variant för produkten.','Välj giltiga utlösningsnivåer igen; en tidigare nivå kan ha tagits bort.','Ange ett giltigt antal (ett positivt heltal).','Kontrollera rabatt och marknadsbelopp för produkten.','Kontrollera tillåtna värden för layout, färger, teckenstorlekar och oskärpa.','Välj en giltig produkt igen och ta bort dubbletter.','Konfigurationen är ofullständig eller ogiltig. Kontrollera den och försök igen.'],
 tr: ['En az bir ürün ekleyin veya bu modülü kapatın.','Bu ürün için en az bir geçerli varyant seçin.','Geçerli tetikleme kademelerini yeniden seçin; önceki bir kademe silinmiş olabilir.','Geçerli bir ürün adedi girin (pozitif tam sayı).','Bu ürünün indirim ve pazar tutarlarını kontrol edin.','Düzen, renk, yazı boyutu ve bulanıklık için izin verilen aralıkları kontrol edin.','Geçerli bir ürünü yeniden seçin ve yinelenen kayıtları kaldırın.','Yapılandırma eksik veya geçersiz. Kontrol edip tekrar deneyin.'],
 'pt-BR': ['Adicione pelo menos um produto ou desative este módulo.','Selecione pelo menos uma variante válida para este produto.','Selecione novamente níveis válidos; um nível anterior pode ter sido excluído.','Insira uma quantidade válida (um número inteiro positivo).','Confira o desconto e os valores por mercado deste produto.','Confira os limites de layout, cores, tamanhos de fonte e desfoque.','Selecione novamente um produto válido e remova duplicatas.','A configuração está incompleta ou inválida. Confira e tente novamente.'],
 ms: ['Tambah sekurang-kurangnya satu produk atau matikan modul ini.','Pilih sekurang-kurangnya satu varian sah untuk produk ini.','Pilih semula peringkat pencetus yang sah; peringkat lama mungkin telah dipadam.','Masukkan kuantiti yang sah (nombor bulat positif).','Semak diskaun dan amaun pasaran produk ini.','Semak julat susun atur, warna, saiz fon dan kabur yang dibenarkan.','Pilih semula produk yang sah dan buang entri pendua.','Konfigurasi tidak lengkap atau tidak sah. Semak dan cuba lagi.'],
 th: ['เพิ่มสินค้าอย่างน้อยหนึ่งรายการ หรือปิดโมดูลนี้','เลือกตัวเลือกสินค้าที่ถูกต้องอย่างน้อยหนึ่งรายการ','เลือกระดับเงื่อนไขที่ถูกต้องอีกครั้ง ระดับเดิมอาจถูกลบแล้ว','ระบุจำนวนสินค้าที่ถูกต้องเป็นจำนวนเต็มบวก','ตรวจสอบส่วนลดและจำนวนเงินตามตลาดของสินค้านี้','ตรวจสอบช่วงค่าที่อนุญาตของเลย์เอาต์ สี ขนาดตัวอักษร และความเบลอ','เลือกสินค้าที่ถูกต้องอีกครั้งและลบรายการที่ซ้ำ','การตั้งค่าไม่ครบถ้วนหรือไม่ถูกต้อง โปรดตรวจสอบแล้วลองอีกครั้ง'],
 id: ['Tambahkan minimal satu produk atau nonaktifkan modul ini.','Pilih minimal satu varian yang valid untuk produk ini.','Pilih ulang tingkat pemicu yang valid; tingkat sebelumnya mungkin telah dihapus.','Masukkan jumlah yang valid (bilangan bulat positif).','Periksa diskon dan nominal pasar untuk produk ini.','Periksa rentang tata letak, warna, ukuran huruf, dan keburaman yang diizinkan.','Pilih ulang produk yang valid dan hapus entri duplikat.','Konfigurasi tidak lengkap atau tidak valid. Periksa dan coba lagi.'],
 vi: ['Thêm ít nhất một sản phẩm hoặc tắt mô-đun này.','Chọn ít nhất một biến thể hợp lệ cho sản phẩm này.','Chọn lại các mức kích hoạt hợp lệ; mức cũ có thể đã bị xóa.','Nhập số lượng hợp lệ (số nguyên dương).','Kiểm tra giảm giá và số tiền theo thị trường của sản phẩm này.','Kiểm tra phạm vi cho phép của bố cục, màu sắc, cỡ chữ và độ mờ.','Chọn lại sản phẩm hợp lệ và xóa các mục trùng lặp.','Cấu hình chưa đầy đủ hoặc không hợp lệ. Kiểm tra và thử lại.'],
 ja: ['商品を1つ以上追加するか、このモジュールをオフにしてください。','この商品の有効なバリエーションを1つ以上選択してください。','有効な適用段階を選び直してください。以前の段階が削除された可能性があります。','有効な商品数量（正の整数）を入力してください。','この商品の割引と市場別金額を確認してください。','レイアウト、色、文字サイズ、ぼかしが許容範囲内か確認してください。','有効な商品を選び直し、重複する商品設定を削除してください。','設定が不完全または無効です。確認して再試行してください。'],
};

const freeGift: Record<AdminLocale, string> = {
 'zh-Hans': '赠品价格必须为 0，请检查赠品及其市场价格设置。', 'zh-Hant': '贈品價格必須為 0，請檢查贈品及其市場價格設定。',
 en: 'Gifts must be free. Set the gift price to 0 in every market.', fr: 'Les cadeaux doivent être gratuits. Définissez leur prix à 0 sur chaque marché.',
 de: 'Geschenke müssen kostenlos sein. Setzen Sie den Preis in jedem Markt auf 0.', es: 'Los regalos deben ser gratuitos. Establece su precio en 0 en cada mercado.',
 it: 'Gli omaggi devono essere gratuiti. Imposta il prezzo a 0 in ogni mercato.', nl: 'Cadeaus moeten gratis zijn. Stel de prijs in elke markt in op 0.',
 sv: 'Gåvor måste vara gratis. Sätt priset till 0 på varje marknad.', tr: 'Hediyeler ücretsiz olmalıdır. Her pazarda fiyatı 0 olarak ayarlayın.',
 'pt-BR': 'Brindes devem ser gratuitos. Defina o preço como 0 em cada mercado.', ms: 'Hadiah mesti percuma. Tetapkan harga kepada 0 di setiap pasaran.',
 th: 'ของขวัญต้องเป็นสินค้าฟรี กำหนดราคาเป็น 0 ในทุกตลาด', id: 'Hadiah harus gratis. Tetapkan harga 0 di setiap pasar.',
 vi: 'Quà tặng phải miễn phí. Đặt giá bằng 0 ở mọi thị trường.', ja: 'ギフトは無料である必要があります。すべての市場で価格を0に設定してください。',
};

/** Keep technical validation stable in the protocol; translate only at merchant-facing boundaries. */
export function offerValidationMessage(error: string, locale: string): string {
 if (error === 'Unsafe mixed currency/money modes in gift/bundle publication.') return offerMoneyText(locale, 'conflict');
 const match = /^(?:Unknown )?(gifts|bundles)(?=[. ]|$)/.exec(error);
 if (!match) return error;
 const module = match[1] as 'gifts' | 'bundles';
 const key: typeof keys[number] = /\.items must not be empty/.test(error) ? 'empty'
   : /allowedVariantIds/.test(error) ? 'variants'
   : /\.trigger/.test(error) ? 'trigger'
   : /\.quantity\b/.test(error) ? 'quantity'
   : /discount|marketOverrides|must be free/.test(error) ? 'discount'
   : /\.style\b/.test(error) ? 'style'
   : /productId|ruleId|displayOrder/.test(error) ? 'product' : 'invalid';
 const index = /\.items\[(\d+)\]/.exec(error);
 const prefix = offerText(locale, module) + (index ? ` #${Number(index[1]) + 1}` : '');
 const detail = /must be free/.test(error) ? freeGift[locale as AdminLocale] ?? freeGift.en : (messages[locale as AdminLocale] ?? messages.en)[keys.indexOf(key)];
 return `${prefix}${locale.startsWith('zh') ? '：' : ': '}${detail}`;
}
