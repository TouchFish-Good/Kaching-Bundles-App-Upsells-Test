import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import {defaultOfferModule} from '../../shared/offer-core.mjs';

test('gift, bundle and tier deletion use the native Bridge modal and only confirm removes data',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});const names=['window','document','HTMLElement','ResizeObserver','IS_REACT_ACT_ENVIRONMENT','bridgeTestApp'];const old=Object.fromEntries(names.map(n=>[n,globalThis[n]]));
 const handlers=new Map(),sent=[];globalThis.bridgeTestApp={dispatch:(action,payload)=>sent.push({action,payload}),propsActionSubscribe:(action,callback)=>handlers.set(action,callback),propsActionUnsubscribe:action=>handlers.delete(action)};
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,ResizeObserver:class{observe(){}disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},plugins:[{name:'test-native-bridge',enforce:'pre',resolveId(source,importer){if(source.endsWith('hooks/useAppBridge'))return '\0bridge-test-app';if(source==='./embedded-context'&&importer?.endsWith('admin-feedback.ts'))return '\0bridge-test-context';},load(id){if(id==='\0bridge-test-app')return 'export const useAppBridge=()=>globalThis.bridgeTestApp;';if(id==='\0bridge-test-context')return 'export const isEmbeddedContext=()=>true;';}}]});
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root'));const settle=()=>act(()=>new Promise(r=>setTimeout(r,20)));
 try{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');const {TierDeleteDialog}=await vite.ssrLoadModule('/src/prototype/TierDeleteDialog.tsx');
 for(const kind of ['gifts','bundles']){
  let current;const fetcher=async()=>Response.json({products:[{id:'p',title:'Product A',variants:[{id:'v',title:'Default',price:10,available:true}]}],missingIds:[]});
  function Form(){const[value,setValue]=React.useState({...defaultOfferModule(kind),items:[{ruleId:'r',productId:'p',displayOrder:0,allowedVariantIds:['v'],quantity:1,label:'',showImage:true,labelPosition:'corner',discountType:'fixed_price',discountValue:0,trigger:{type:'tiers',tierIds:['t']}}]});current=value;return React.createElement(OfferModulePanel,{kind,value,onChange:setValue,fetcher,locale:'en',tiers:[{tierId:'t',quantity:2}],onDraftError(){},currencyCode:'USD'});}
  await act(()=>root.render(React.createElement(Form,{key:kind})));await act(()=>document.querySelector('[aria-expanded]').click());await settle();await act(()=>document.querySelector('[data-offer-remove]').click());await settle();
  assert.equal(document.querySelector('[role="dialog"]'),null,'embedded deletion must not render a local modal');const opened=sent.filter(s=>s.payload?.payLoad?.type==='danger').at(-1);assert.ok(opened);assert.equal(opened.payload.payLoad.type,'danger');assert.match(opened.payload.payLoad.content,/Product A/);assert.equal(current.items.length,1);
  await act(()=>handlers.get('modalclose')());assert.equal(current.items.length,1);await act(()=>document.querySelector('[data-offer-remove]').click());await settle();await act(()=>handlers.get('modalsave')());assert.equal(current.items.length,0);assert.equal(handlers.size,0);
 }
 let confirmed=0,canceled=0;
 await act(()=>root.render(React.createElement(TierDeleteDialog,{title:'Delete tier',body:'Delete Two?',cancelLabel:'Cancel',confirmLabel:'Confirm',onCancel:()=>canceled++,onConfirm:()=>confirmed++,returnFocus:null})));await settle();assert.equal(document.querySelector('[role="dialog"]'),null);assert.equal(sent.filter(s=>s.payload?.payLoad?.type==='danger').at(-1).payload.payLoad.title,'Delete tier');await act(()=>handlers.get('modalsave')());assert.equal(confirmed,1);assert.equal(canceled,0);
 }finally{await act(()=>root.unmount());await vite.close();dom.window.close();Object.assign(globalThis,old);}
});
