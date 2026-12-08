const copy: Record<string, readonly [string, string, string, string]> = {
 'zh-hans':['调整板块顺序','上移','下移','拖动或使用上下方向键调整赠品、捆绑商品顺序。'],
 'zh-hant':['調整板塊順序','上移','下移','拖曳或使用上下方向鍵調整贈品、捆綁商品順序。'],
 en:['Reorder section','Move up','Move down','Drag or use the up and down arrow keys to reorder gifts and bundled products.'],
 fr:['Réorganiser la section','Monter','Descendre','Faites glisser ou utilisez les flèches haut et bas pour réorganiser les cadeaux et produits groupés.'],
 de:['Bereich verschieben','Nach oben','Nach unten','Ziehen Sie oder verwenden Sie die Pfeiltasten, um Geschenke und Bundle-Produkte anzuordnen.'],
 es:['Reordenar sección','Subir','Bajar','Arrastra o usa las flechas arriba y abajo para ordenar regalos y paquetes.'],
 it:['Riordina sezione','Sposta su','Sposta giù','Trascina o usa le frecce su e giù per riordinare omaggi e bundle.'],
 nl:['Sectie ordenen','Omhoog','Omlaag','Sleep of gebruik de pijltoetsen om cadeaus en bundels te ordenen.'],
 sv:['Ordna avsnitt','Flytta upp','Flytta ned','Dra eller använd upp- och nedpilarna för att ordna gåvor och paket.'],
 tr:['Bölümü sırala','Yukarı taşı','Aşağı taşı','Hediye ve paketleri sıralamak için sürükleyin veya yukarı ve aşağı okları kullanın.'],
 'pt-br':['Reordenar seção','Mover para cima','Mover para baixo','Arraste ou use as setas para cima e para baixo para ordenar brindes e pacotes.'],
 ja:['セクションの順序を変更','上へ移動','下へ移動','ドラッグまたは上下矢印キーでギフトとセット商品の順序を変更できます。'],
 id:['Urutkan bagian','Pindah ke atas','Pindah ke bawah','Seret atau gunakan tombol panah atas dan bawah untuk mengurutkan hadiah dan bundel.'],
 ms:['Susun bahagian','Alih ke atas','Alih ke bawah','Seret atau gunakan kekunci anak panah atas dan bawah untuk menyusun hadiah dan bundle.'],
 th:['จัดลำดับส่วน','ย้ายขึ้น','ย้ายลง','ลากหรือใช้ปุ่มลูกศรขึ้นและลงเพื่อจัดลำดับของขวัญและสินค้าชุด'],
 vi:['Sắp xếp mục','Di chuyển lên','Di chuyển xuống','Kéo hoặc dùng phím mũi tên lên và xuống để sắp xếp quà tặng và gói sản phẩm.'],
};
export function offerModuleOrderText(locale: string) {
 const [reorder, up, down, hint] = copy[locale.toLowerCase()] ?? copy.en;
 return {reorder, up, down, hint};
}
