import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formatOfferReceiptName } from '../../shared/offer-core.mjs';
const require = createRequire(import.meta.url);
const cjs = require('../../shared/offer-core.cjs');
for (const [name, format] of [['ESM',formatOfferReceiptName],['CJS',cjs.formatOfferReceiptName]]) {
 test(`${name} receipt templates keep emoji ordering and literal variant text`,()=>{
   assert.equal(format('🎁 {variant_name}','Shirt','RED / XL'),'🎁 RED / XL');
   assert.equal(format('{variant_name} 🎁','Shirt','RED / XL'),'RED / XL 🎁');
   assert.equal(format('{variant_name} / {variant_name}','Shirt','$& <b>'),'$& <b> / $& <b>');
   assert.equal(format('🎁 {product_title} {variant_name}', 'Shirt', 'RED'), '🎁 Shirt RED');
   assert.equal(format('{variant_name} {product_title}', 'Shirt', 'RED'), 'RED Shirt');
   assert.equal(format('{product_title} {variant_name}', '{variant_name}', 'S'), '{variant_name} S');
   assert.equal(format('Gift','Shirt','RED'),'Gift');
   assert.equal(format('','Shirt','RED'),'');
   assert.equal(format('{variant_name} 🎁','','RED'),'RED 🎁');
 });
}


test('receipt templates round trip SQL with both, either or neither variable', async () => {
 const { createServer } = await import('vite');
 const { sqliteD1 } = await import('./helpers/sqlite-d1.mjs');
 const vite = await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const db = sqliteD1();
 try {
  const { D1TranslationRepository } = await vite.ssrLoadModule('/worker/src/db/translations.ts');
  await db.prepare('CREATE TABLE quantity_breaks_translations (shop_handle TEXT, locale TEXT, copy_json TEXT, updated_at TEXT, PRIMARY KEY (shop_handle, locale))').run();
  const repository = new D1TranslationRepository(db);
  for (const text of ['🎁 {product_title} {variant_name}', '{variant_name} {product_title} 🎁', '{product_title}', '{variant_name}', '🎁 Gift', '']) {
   const copy = {'widget.gifts.cart_label':text,'widget.bundles.cart_label':text,'widget.bundles.discount_text':text};
   await repository.write('test-shop','en',copy,await repository.read('test-shop','en'));
   assert.deepEqual(await repository.read('test-shop','en'),copy);
   assert.deepEqual(await repository.read('other-shop','en'),{});
  }
 } finally {db.close();await vite.close();}
});
