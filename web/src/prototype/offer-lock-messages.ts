import type { AdminLocale } from './admin-locale';
const keys = ['background','text','icon','blur','hide','showInfo','opaque','exists'] as const;
const messages: Record<AdminLocale, readonly string[]> = {
 en: ['Locked background','Locked text','Locked icon','Background blur','Hide products until unlocked','Show locked product information','An opaque background hides the blur effect.','Already added'],
 'zh-Hans': ['未达条件背景色','未达条件字体色','未达条件图标颜色','背景模糊程度','解锁前隐藏商品','显示锁定时的商品信息','背景完全不透明时，模糊效果不可见。','已存在'],
 'zh-Hant': ['未達條件背景色','未達條件字體色','未達條件圖示顏色','背景模糊程度','解鎖前隱藏商品','顯示鎖定時的商品資訊','背景完全不透明時，模糊效果不可見。','已存在'],
 ja: ['ロック時の背景色','ロック時の文字色','ロック時のアイコン色','背景のぼかし','解除前の商品を非表示','ロックされた商品情報を表示','不透明な背景ではぼかしは見えません。','追加済み'],
 fr: ['Fond verrouillé','Texte verrouillé','Icône verrouillée','Flou du fond','Masquer avant déverrouillage','Afficher les informations du produit verrouillé','Un fond opaque masque le flou.','Déjà ajouté'],
 de: ['Gesperrter Hintergrund','Gesperrter Text','Gesperrtes Symbol','Hintergrundunschärfe','Produkte bis zur Freigabe ausblenden','Gesperrte Produktinformationen anzeigen','Ein undurchsichtiger Hintergrund verdeckt die Unschärfe.','Bereits hinzugefügt'],
 es: ['Fondo bloqueado','Texto bloqueado','Icono bloqueado','Desenfoque del fondo','Ocultar productos hasta desbloquear','Mostrar información del producto bloqueado','Un fondo opaco oculta el desenfoque.','Ya añadido'],
 it: ['Sfondo bloccato','Testo bloccato','Icona bloccata','Sfocatura sfondo','Nascondi prodotti fino allo sblocco','Mostra informazioni prodotto bloccato','Uno sfondo opaco nasconde la sfocatura.','Già aggiunto'],
 nl: ['Vergrendelde achtergrond','Vergrendelde tekst','Vergrendeld pictogram','Achtergrondvervaging','Verberg producten tot ontgrendeling','Toon vergrendelde productinformatie','Een ondoorzichtige achtergrond verbergt de vervaging.','Al toegevoegd'],
 sv: ['Låst bakgrund','Låst text','Låst ikon','Bakgrundsoskärpa','Dölj produkter tills de låses upp','Visa låst produktinformation','En ogenomskinlig bakgrund döljer oskärpan.','Redan tillagd'],
 tr: ['Kilitli arka plan','Kilitli metin','Kilitli simge','Arka plan bulanıklığı','Kilit açılana kadar ürünleri gizle','Kilitli ürün bilgilerini göster','Opak arka plan bulanıklığı gizler.','Zaten eklendi'],
 'pt-BR': ['Fundo bloqueado','Texto bloqueado','Ícone bloqueado','Desfoque do fundo','Ocultar produtos até desbloquear','Mostrar informações do produto bloqueado','Um fundo opaco oculta o desfoque.','Já adicionado'],
 ms: ['Latar terkunci','Teks terkunci','Ikon terkunci','Kabur latar','Sembunyikan produk sehingga dibuka','Tunjukkan maklumat produk terkunci','Latar legap menyembunyikan kesan kabur.','Sudah ditambah'],
 th: ['พื้นหลังเมื่อล็อก','ข้อความเมื่อล็อก','ไอคอนเมื่อล็อก','ความเบลอพื้นหลัง','ซ่อนสินค้าจนกว่าจะปลดล็อก','แสดงข้อมูลสินค้าที่ล็อก','พื้นหลังทึบจะบดบังเอฟเฟกต์เบลอ','เพิ่มแล้ว'],
 id: ['Latar terkunci','Teks terkunci','Ikon terkunci','Keburaman latar','Sembunyikan produk hingga terbuka','Tampilkan informasi produk terkunci','Latar buram menutupi efek kabur.','Sudah ditambahkan'],
 vi: ['Nền khi khóa','Chữ khi khóa','Biểu tượng khi khóa','Độ mờ nền','Ẩn sản phẩm đến khi mở khóa','Hiện thông tin sản phẩm bị khóa','Nền không trong suốt che hiệu ứng mờ.','Đã thêm'],
};
export function offerLockText(locale: string, key: typeof keys[number]) { return (messages[locale as AdminLocale] ?? messages.en)[keys.indexOf(key)]; }
