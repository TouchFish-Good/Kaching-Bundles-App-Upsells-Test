import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import {defaultOfferModule} from '../../shared/offer-core.mjs';

test('module menu and keyboard swap only the two panels and retain each panel tab and enabled state',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const keys=['window','document','HTMLElement','ResizeObserver','IS_REACT_ACT_ENVIRONMENT'];const old=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,ResizeObserver:class{observe(){}unobserve(){}disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 window.requestAnimationFrame=fn=>{fn();return 0};window.cancelAnimationFrame=()=>{};
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root'));
 const fetcher=async()=>Response.json({products:[],missingIds:[]});let current;
 try{
  const {OfferModuleSorter}=await vite.ssrLoadModule('/src/prototype/OfferModuleSorter.tsx');
  const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  function Form(){const [modules,setModules]=React.useState({gifts:defaultOfferModule('gifts'),bundles:defaultOfferModule('bundles')});current=modules;
   return React.createElement('div',null,React.createElement('div',{'data-fixed':'settings'},'Settings'),React.createElement(OfferModuleSorter,{...modules,locale:'zh-Hans',onChange:order=>setModules(value=>({...value,gifts:{...value.gifts,displayOrder:order.indexOf('gifts')},bundles:{...value.bundles,displayOrder:order.indexOf('bundles')}}))},(kind,sortControl)=>React.createElement(OfferModulePanel,{kind,sortControl,value:modules[kind],locale:'zh-Hans',fetcher,currencyCode:'USD',tiers:[],onDraftError(){},onChange:value=>setModules(prev=>({...prev,[kind]:value}))})),React.createElement('div',{'data-fixed':'tiers'},'Tiers'));
  }
  await act(async()=>root.render(React.createElement(Form)));
  const order=()=>[...document.querySelectorAll('[data-offer-panel]')].map(el=>el.dataset.offerPanel);
  assert.deepEqual(order(),['gifts','bundles']);
  await act(async()=>document.querySelector('[data-offer-panel="gifts"] [aria-controls="offer-config-gifts"]').click());
  await act(async()=>document.getElementById('offer-gifts-style-tab').click());
  await act(async()=>document.querySelector('[data-offer-module-handle="gifts"]').click());
  const items=[...document.querySelectorAll('[role="menuitem"]')];assert.equal(items[0].disabled,true);assert.equal(items[1].disabled,false);
  await act(async()=>items[1].click());assert.deepEqual(order(),['bundles','gifts']);
  assert.equal(document.getElementById('offer-gifts-style-tab').getAttribute('aria-selected'),'true');
  assert.equal(current.gifts.enabled,false);assert.equal(current.gifts.displayOrder,1);assert.equal(current.bundles.displayOrder,0);
  assert.equal(document.querySelector('[data-fixed]').dataset.fixed,'settings');
  const handle=document.querySelector('[data-offer-module-handle="gifts"]');
  await act(async()=>handle.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true})));
  assert.deepEqual(order(),['gifts','bundles']);assert.equal(document.activeElement,handle);
 }finally{await act(async()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close()}
});
