import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
const {sampleTranslationOffers,translationOfferModule,readTranslationPreviewData}=await vite.ssrLoadModule('/src/prototype/translation-offers-preview.ts');
test.after(()=>vite.close());
test('samples distinct products, excludes the main product, and creates free gifts and fixed-one bundles',()=>{
 const products=Array.from({length:8},(_,i)=>({id:String(i),variants:[{id:`v${i}`,available:true}]}));
 const sample=sampleTranslationOffers([...products,products[0],{id:'empty'}],()=>0,'0');
 assert.equal(sample.length,4);assert.equal(new Set(sample.map(p=>p.id)).size,4);assert.ok(!sample.some(p=>p.id==='0'));
 const gifts=translationOfferModule('gifts',sample.slice(0,2));const bundles=translationOfferModule('bundles',sample.slice(2));
 assert.ok(gifts.items.every(r=>r.discountType==='fixed_price'&&r.discountValue===0));
 assert.ok(bundles.items.every(r=>r.quantity===1&&r.discountValue===2000));assert.equal(bundles.selectionMode,'multiple');
});
test('catalog rate limit waits for Retry-After and abort stops further calls',async()=>{
 let calls=0;const controller=new AbortController();
 const result=readTranslationPreviewData('/products',async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'10'}});},controller.signal);
 await new Promise(resolve=>setTimeout(resolve,30));assert.equal(calls,1);controller.abort();await assert.rejects(result,{name:'AbortError'});assert.equal(calls,1);
});

test('samples reject fully sold out products and rules omit their unavailable variants',()=>{
 const products=[{id:'sold',variants:[{id:'s',available:false}]},{id:'mixed',variants:[{id:'m1',available:false},{id:'m2',available:true,price:0}]},{id:'untracked',variants:[{id:'u',inventory:0,inventoryTracker:false,available:true}]}];
 const sample=sampleTranslationOffers(products,()=>0);
 assert.deepEqual(new Set(sample.map(p=>p.id)),new Set(['mixed','untracked']));
 for(const kind of ['gifts','bundles']) assert.deepEqual(translationOfferModule(kind,sample).items.find(r=>r.productId==='mixed').allowedVariantIds,['m2']);
});

test('translation uses catalog currency even if first country differs, and shares two examples',async()=>{
 const {translationMarketContext,splitTranslationOffers}=await vite.ssrLoadModule('/src/prototype/translation-offers-preview.ts');
 const market={id:'m',primary:true,enabled:true,regionCodes:['JP','CA'],countryCurrencies:{JP:'JPY',CA:'CAD'}};
 const ctx=translationMarketContext({shopCurrencyCode:'CAD',markets:[market]});
 assert.equal(ctx.currencyCode,'CAD');
 assert.equal(ctx.countryCode,'CA');
 assert.equal(translationMarketContext({shopCurrencyCode:'CAD',markets:[{...market,regionCodes:['JP']}]}).countryCode,undefined);
 const samples=['main','g','b'].map(id=>({id}));
 assert.deepEqual(splitTranslationOffers(samples,'main'),{gifts:[samples[1]],bundles:[samples[2]]});
});
