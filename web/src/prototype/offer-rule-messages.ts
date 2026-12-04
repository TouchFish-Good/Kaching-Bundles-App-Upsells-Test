import type { AdminLocale } from './admin-locale';
const messages: Record<AdminLocale, readonly [string, string, string, string]> = {
 en: ['Change product', 'Remove “{title}” as a gift?', 'Remove “{title}” as a bundled product?', 'Confirm'],
 fr: ['Changer de produit', 'Supprimer « {title} » des cadeaux ?', 'Supprimer « {title} » des produits groupés ?', 'Confirmer'],
 de: ['Produkt ändern', '„{title}“ als Geschenk entfernen?', '„{title}“ als Bundle-Produkt entfernen?', 'Bestätigen'],
 es: ['Cambiar producto', '¿Eliminar «{title}» como regalo?', '¿Eliminar «{title}» como producto del paquete?', 'Confirmar'],
 it: ['Cambia prodotto', 'Rimuovere «{title}» come regalo?', 'Rimuovere «{title}» dal bundle?', 'Conferma'],
 nl: ['Product wijzigen', '‘{title}’ als cadeau verwijderen?', '‘{title}’ als bundelproduct verwijderen?', 'Bevestigen'],
 sv: ['Byt produkt', 'Ta bort ”{title}” som gåva?', 'Ta bort ”{title}” som paketprodukt?', 'Bekräfta'],
 tr: ['Ürünü değiştir', '“{title}” hediye olarak kaldırılsın mı?', '“{title}” paket ürünü olarak kaldırılsın mı?', 'Onayla'],
 'pt-BR': ['Trocar produto', 'Remover “{title}” como brinde?', 'Remover “{title}” como produto do pacote?', 'Confirmar'],
 'zh-Hans': ['更换商品', '确定是否删除“{title}”这个赠品？', '确定是否删除“{title}”这个捆绑商品？', '确认'],
 'zh-Hant': ['更換商品', '確定是否刪除「{title}」這個贈品？', '確定是否刪除「{title}」這個捆綁商品？', '確認'],
 ms: ['Tukar produk', 'Alih keluar “{title}” sebagai hadiah?', 'Alih keluar “{title}” sebagai produk pakej?', 'Sahkan'],
 th: ['เปลี่ยนสินค้า', 'ลบ “{title}” ออกจากสินค้าของขวัญหรือไม่?', 'ลบ “{title}” ออกจากสินค้าชุดหรือไม่?', 'ยืนยัน'],
 id: ['Ganti produk', 'Hapus “{title}” sebagai hadiah?', 'Hapus “{title}” sebagai produk bundel?', 'Konfirmasi'],
 vi: ['Đổi sản phẩm', 'Xóa “{title}” khỏi quà tặng?', 'Xóa “{title}” khỏi sản phẩm theo gói?', 'Xác nhận'],
 ja: ['商品を変更', '「{title}」をギフトから削除しますか？', '「{title}」をバンドル商品から削除しますか？', '確認'],
};
export function offerRuleText(locale: string, key: 'replace' | 'removeGift' | 'removeBundle' | 'confirm', title = ''): string {
 return (messages[locale as AdminLocale] ?? messages.en)[{replace:0,removeGift:1,removeBundle:2,confirm:3}[key]].replace('{title}',title);
}
