import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

test('preview follows initial catalog, ordered selection and collection detail, rejecting stale responses',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const old=Object.fromEntries(['window','document','HTMLElement','IS_REACT_ACT_ENVIRONMENT'].map(k=>[k,globalThis[k]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const root=createRoot(document.getElementById('root'));let current,release;
 const product=id=>({id,title:id,imageUrl:null,variants:[{id:id+'v',price:17}]});
 const fetcher=async(url)=>{
  const u=new URL(url,'http://localhost');
  if(u.pathname.includes('/collections/empty/'))return Response.json({products:[]});
  if(u.pathname.includes('/collections/'))return Response.json({products:[{id:'member',title:'Summary only'}]});
  const id=u.searchParams.get('ids');
  if(id==='missing')return Response.json({products:[],missingIds:['missing']});
  if(id==='error')throw Error('network unavailable');
  if(id==='slow')return new Promise(r=>{release=()=>r(Response.json({products:[product('slow')]}))});
  return Response.json({products:[product(id||'catalog-first')]});
 };
 try{
  const {useCampaignPreviewProduct}=await vite.ssrLoadModule('/src/prototype/campaign-preview-product.ts');
  function App(props){current=useCampaignPreviewProduct({fetcher,...props});return React.createElement('span',null,current.product?.title||current.state)}
  const render=async props=>act(async()=>root.render(React.createElement(App,{scope:'Specific products',productIds:[],collectionIds:[],...props})));
  await render({});assert.equal(current.product.id,'catalog-first');
  await render({productIds:['b','a']});assert.equal(current.product.id,'b');
  await render({productIds:['slow']});assert.equal(current.product,undefined,'old product clears while the latest scope loads');
  await render({productIds:['a']});assert.equal(current.product.id,'a');
  await act(async()=>release());assert.equal(current.product.id,'a');
  await render({productIds:['missing']});assert.equal(current.product,undefined);assert.equal(current.state,'empty','missing selected product never falls back to an unrelated catalog item');
  await render({productIds:['error']});assert.equal(current.product,undefined);assert.equal(current.state,'error');
  await render({productIds:['slow']});
  await act(()=>current.chooseProduct(product('manual')));
  await act(async()=>release());assert.equal(current.product.id,'manual','late automatic lookup cannot replace an explicit preview choice');
  await render({scope:'Product collections',collectionIds:['collection','other']});assert.equal(current.product.id,'member');assert.equal(current.product.variants[0].price,17);
  await render({scope:'Product collections',collectionIds:['empty','collection']});assert.equal(current.product,undefined);assert.equal(current.state,'empty');assert.equal(current.emptyReason,'empty-collection');
  await render({scope:'Product collections',collectionIds:[]});assert.equal(current.product,undefined);assert.equal(current.emptyReason,'no-collection');
 }finally{await act(()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close()}
});
