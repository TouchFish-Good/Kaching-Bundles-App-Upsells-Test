import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'vite';

test('offer validation explains corrective actions in all admin languages without exposing schema paths',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});try{
 const {APP_LOCALES}=await vite.ssrLoadModule('/src/prototype/admin-locale.ts');
 const {offerValidationMessage}=await vite.ssrLoadModule('/src/prototype/offer-validation-messages.ts');
 assert.equal(offerValidationMessage('bundles.items must not be empty when enabled.','zh-Hans'),'捆绑商品：请至少添加一个商品，或关闭此模块。');
 for(const locale of APP_LOCALES)for(const raw of ['Unsafe mixed currency/money modes in gift/bundle publication.','gifts.items must not be empty when enabled.','bundles.items[2].allowedVariantIds must contain unique nonempty string IDs.','gifts.items[0].trigger contains invalid tier IDs.','bundles.items[1].quantity must be a positive safe integer.','gifts.items[0] gifts must be free (fixed_price 0).','bundles.style.desktop.lock.blurPx must be 0–20px.','gifts.items[0].productId must be a nonempty string ID.','Unknown bundles.display.example.']){const result=offerValidationMessage(raw,locale);assert.ok(result);assert.doesNotMatch(result,/Unsafe mixed|\.items|\.style|\.display|tierIds|allowedVariantIds|fixed_price/);}
 assert.match(offerValidationMessage('gifts.items[2].trigger is unreachable from configured tiers.','zh-Hans'),/#3.*触发档位/);
 assert.match(offerValidationMessage('Unsafe mixed currency/money modes in gift/bundle publication.','zh-Hans'), /同一市场.*金额模式/);
 assert.equal(offerValidationMessage('Market is unavailable','zh-Hans'),'Market is unavailable');assert.equal(offerValidationMessage('','en'),'');
 assert.equal(offerValidationMessage('bundles.items must not be empty when enabled.','unknown'),offerValidationMessage('bundles.items must not be empty when enabled.','en'));
 }finally{await vite.close();}
});
