import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
const {sampleTranslationOffers,translationOfferModule,readTranslationPreviewData}=await vite.ssrLoadModule('/src/prototype/translation-offers-preview.ts');
test.after(()=>vite.close());
test('samples distinct products, excludes the main product, and creates free gifts and fixed-one bundles',()=>{
 const products=Array.from({length:8},(_,i)=>({id:String(i),variants:[{id:`v${i}`}]}));
 const sample=sampleTranslationOffers([...products,products[0],{id:'empty'}],()=>0,'0');
 assert.equal(sample.length,4);assert.equal(new Set(sample.map(p=>p.id)).size,4);assert.ok(!sample.some(p=>p.id==='0'));
 const gifts=translationOfferModule('gifts',sample.slice(0,2));const bundles=translationOfferModule('bundles',sample.slice(2));
 assert.ok(gifts.items.every(r=>r.discountType==='fixed_price'&&r.discountValue===0));
 assert.ok(bundles.items.every(r=>r.quantity===1&&r.discountValue===20));assert.equal(bundles.selectionMode,'multiple');
});
test('catalog rate limit waits for Retry-After and abort stops further calls',async()=>{
 let calls=0;const controller=new AbortController();
 const result=readTranslationPreviewData('/products',async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'10'}});},controller.signal);
 await new Promise(resolve=>setTimeout(resolve,30));assert.equal(calls,1);controller.abort();await assert.rejects(result,{name:'AbortError'});assert.equal(calls,1);
});
