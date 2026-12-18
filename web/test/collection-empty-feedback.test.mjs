import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import {createInstance} from 'i18next';
import {I18nextProvider} from 'react-i18next';

test('empty collections distinguish preview, draft, activation, mixed membership and failed lookup',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const keys=['window','document','HTMLElement','ResizeObserver','IS_REACT_ACT_ENVIRONMENT'];const old=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,ResizeObserver:class{observe(){}unobserve(){}disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 window.requestAnimationFrame=cb=>{cb();return 0};window.HTMLElement.prototype.attachEvent=()=>{};window.HTMLElement.prototype.detachEvent=()=>{};
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const {createRoot}=await import('react-dom/client');const {Simulate}=await import('react-dom/test-utils');const root=createRoot(document.getElementById('root'));
 const i18n=createInstance();await i18n.init({lng:'zh-Hans',resources:{'zh-Hans':{translation:{saveDraft:'保存草稿'}}}});
 try{
  const {CampaignEditor}=await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');
  const messages=[],saves=[];
  const fetcher=async url=>{
   if(url.endsWith('/markets'))return Response.json({shopCurrencyCode:'CNY',markets:[]});
   if(url.includes('/collections/')&&url.includes('/products')){if(url.includes('/failed/'))throw Error('offline');return Response.json({products:url.includes('/populated/')?[{id:'p',title:'商品'}]:[],nextPageInfo:null})}
   if(url.split('?')[0].endsWith('/collections'))return Response.json({collections:[{id:'empty',title:'空分类',kind:'manual',productsCount:0}],nextPageInfo:null});
   if(url.includes('/collections/'))return Response.json({collection:{id:'empty',title:'空分类',kind:'manual',productsCount:0}});
   if(url.includes('/products?ids='))return Response.json({products:[{id:'p',title:'商品',variants:[{id:'pv',price:10,inventory:1,available:true,options:[]}]}],missingIds:[]});
   return Response.json({products:[],translations:{},state:'clear',conflicts:[]});};
  const render=async(ids,key,isNew=false)=>act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(CampaignEditor,{key,campaign:isNew?null:{id:'c',name:'活动',discountName:'优惠',status:'Draft',scope:{kind:'collections',collectionIds:ids,excludedProductIds:[]},startsAt:'2026-01-01T00:00:00.000Z',neverExpires:true,tiers:[{tierId:'t',quantity:2,label:'两件',discountType:'percentage',discountValue:10}]},campaigns:[],fetcher,onCancel(){},onSave:async(...args)=>saves.push(args),notify:m=>messages.push(m)}))));
  await render(['empty'],'empty');assert.match(document.querySelector('[data-preview-product-title]').textContent,/已选分类暂无商品/);
  await act(async()=>Simulate.submit(document.querySelector('form')));assert.equal(saves.length,0);assert.match(messages.at(-1),/所选分类暂无商品，无法启用活动/);
  await render(['empty','populated'],'mixed');await act(async()=>Simulate.submit(document.querySelector('form')));assert.equal(saves.length,1);assert.equal(saves[0][2].emptyCollectionScope,false);assert.equal(document.querySelector('[data-preview-product-title]').textContent,'商品');
  await render(['failed'],'failed');await act(async()=>Simulate.submit(document.querySelector('form')));assert.equal(saves.length,1);assert.doesNotMatch(messages.at(-1),/暂无商品/);
  await render([],'none');assert.match(document.querySelector('[data-preview-product-title]').textContent,/请选择商品分类/);
  await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='检查商品覆盖范围').click());assert.equal(messages.at(-1),'请选择商品分类。');
  await render([],'new',true);
  await act(async()=>{Simulate.change(document.getElementById('campaign-name'),{target:{value:'新活动'}});Simulate.change(document.getElementById('campaign-discount-name'),{target:{value:'优惠'}});Simulate.change(document.getElementById('schedule-starts-at'),{target:{value:'2026-12-09T12:00'}});Simulate.change(document.querySelector('input[value="Product collections"]')??document.querySelectorAll('input[name="campaign-scope"]')[1]);});
  await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='添加商品分类').click());
  await act(async()=>document.querySelector('[data-collection-row] input').click());
  await act(async()=>[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='选择 1 项').click());
  await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='保存草稿').click());
  assert.equal(saves.length,2,JSON.stringify(messages));assert.equal(saves[1][1],'draft');assert.deepEqual(saves[1][2],{emptyCollectionScope:true});
 }finally{await act(async()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close()}
});
