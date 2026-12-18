import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

async function harness(run){
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const old=Object.fromEntries(['window','document','HTMLElement','IS_REACT_ACT_ENVIRONMENT'].map(k=>[k,globalThis[k]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.HTMLElement.prototype.attachEvent=()=>{};dom.window.HTMLElement.prototype.detachEvent=()=>{};
 const root=createRoot(document.getElementById('root'));
 try{await run({vite,render:async Component=>act(async()=>root.render(React.createElement(Component))),click:async el=>act(async()=>el.click())})}
 finally{await act(()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close()}
}

test('unified collections show type badges and counts, allow empty collections and select only the current page',()=>harness(async({vite,render,click})=>{
 const {CampaignCollectionPicker}=await vite.ssrLoadModule('/src/prototype/CampaignCollectionPicker.tsx');let saved;const urls=[];
 const fetcher=async url=>{urls.push(url);const next=new URL(url,'http://localhost').searchParams.has('page_info');return Response.json({collections:next?[{id:'c',title:'第三类',kind:'smart',productsCount:8}]:[{id:'a',title:'空分类',kind:'manual',productsCount:0},{id:'b',title:'智能分类',kind:'smart',productsCount:12}],nextPageInfo:next?null:'next'})};
 function App(){const[ids,setIds]=React.useState([]);return React.createElement(CampaignCollectionPicker,{fetcher,selectedIds:ids,onChange:next=>{saved=next;setIds(next)},locale:'zh-Hans',mode:'dialog'})}
 await render(App);await click([...document.querySelectorAll('button')].find(b=>b.textContent==='添加商品分类'));
 assert.equal(urls.some(url=>new URL(url,'http://localhost').searchParams.has('kind')),false);
 assert.deepEqual([...document.querySelectorAll('[data-selector-header] [data-column-title]')].map(e=>e.textContent),['商品分类','类型','商品数量']);
 const rows=[...document.querySelectorAll('[role="dialog"] [data-collection-row]')];assert.equal(rows[0].querySelector('input').disabled,false);assert.equal(rows[0].querySelector('[data-collection-count]').textContent,'0');
 assert.equal(rows[0].querySelector('[data-collection-empty]').textContent,'0');assert.match(rows[0].querySelector('[data-collection-empty]').className,/collectionEmptyBadge/);assert.equal(rows[1].querySelector('[data-collection-empty]'),null);assert.equal(rows[0].querySelector('[data-collection-kind]').textContent,'手动');assert.equal(rows[0].querySelector('[class*=collectionTitleWithBadge] [data-collection-kind]'),null);assert.equal(rows[1].querySelector('[data-collection-kind]').textContent,'智能');
 await click(rows[0].querySelector('input'));assert.match(document.querySelector('[data-empty-collection-selection]').textContent,/暂无商品/);const all=()=>document.querySelector('[data-select-page]');assert.equal(all().indeterminate,true);
 await click(all());assert.equal(document.querySelectorAll('[data-collection-row] input:checked').length,2);assert.equal(document.querySelector('[data-empty-collection-selection]'),null);
 await click([...document.querySelectorAll('button')].find(b=>b.textContent==='下一页'));await click(all());
 await click([...document.querySelectorAll('button')].find(b=>b.textContent==='上一页'));await click(all());
 await click([...document.querySelectorAll('button')].find(b=>b.textContent==='选择 1 项'));assert.deepEqual(saved,['c']);
}));

test('product page select-all excludes blocked rows and leaves preview selectors single-choice',()=>harness(async({vite,render,click})=>{
 const {CampaignProductPicker}=await vite.ssrLoadModule('/src/prototype/CampaignProductPicker.tsx');let saved;
 const fetcher=async()=>Response.json({products:[{id:'a',title:'A'},{id:'b',title:'B'},{id:'blocked',title:'Blocked'}],missingIds:[],nextPageInfo:null});
 function App(){const[ids,setIds]=React.useState([]);return React.createElement(CampaignProductPicker,{fetcher,selectedIds:ids,onChange:next=>{saved=next;setIds(next)},locale:'zh-Hans',mode:'dialog',excludedIds:['blocked']})}
 await render(App);await click([...document.querySelectorAll('button')].find(b=>b.textContent==='添加商品'));
 assert.equal(document.querySelector('[data-column-title]').textContent,'商品信息');await click(document.querySelector('[data-select-page]'));
 await click([...document.querySelectorAll('button')].find(b=>b.textContent==='选择 2 项'));assert.deepEqual(saved,['a','b']);
 function Single(){return React.createElement(CampaignProductPicker,{fetcher,selectedIds:[],onChange(){},locale:'zh-Hans',mode:'dialog',selectionLimit:1})}
 await render(Single);await click([...document.querySelectorAll('button')].find(b=>b.textContent==='添加商品'));assert.equal(document.querySelector('[data-select-page]'),null);
}));

test('selected collection chips show counts instead of kinds and mark only a known zero', () => harness(async ({vite, render}) => {
  const {CampaignCollectionPicker} = await vite.ssrLoadModule('/src/prototype/CampaignCollectionPicker.tsx');
  const collections = [
    {id:'zero', title:'橙子', kind:'manual', imageUrl:null, productsCount:0},
    {id:'populated', title:'有商品分类', kind:'smart', imageUrl:null, productsCount:3},
    {id:'unknown', title:'未知数量', kind:'manual', imageUrl:null},
  ];
  const fetcher = async input => {
    const url = new URL(input, 'http://localhost');
    const id = url.pathname.split('/').at(-1);
    return Response.json(id === 'collections'
      ? {collections, nextPageInfo:null}
      : {collection:collections.find(collection=>collection.id===id)});
  };
  function App() {
    return React.createElement(CampaignCollectionPicker, {
      fetcher, selectedIds:collections.map(collection=>collection.id),
      onChange(){}, locale:'zh-Hans', mode:'dialog',
    });
  }
  await render(App);
  const chips = document.querySelector('[class*="scopePickerSelected"]');
  assert.equal(chips.querySelectorAll('[data-collection-empty]').length, 1);
  const badge = chips.querySelector('[data-collection-empty]');
  assert.equal(badge.textContent, '0');
  assert.equal(chips.querySelector('[data-collection-kind]'),null);
  assert.deepEqual([...chips.querySelectorAll('[data-collection-count]')].map(el=>el.textContent), ['0','3','—']);
  assert.match(badge.closest('li').textContent, /橙子/);
  assert.ok(badge.closest('li').querySelector('button[aria-label="移除 橙子"]'));
}));


test('selected collections dialog keeps types and counts in separate columns', () => harness(async ({vite, render, click}) => {
  const {CampaignCollectionPicker} = await vite.ssrLoadModule('/src/prototype/CampaignCollectionPicker.tsx');
  const collections = Array.from({length:11}, (_,index)=>({id:String(index),title:'分类'+index,kind:index%2?'smart':'manual',imageUrl:null,productsCount:index}));
  const fetcher = async input => {
    const id = new URL(input,'http://localhost').pathname.split('/').at(-1);
    return Response.json(id==='collections'?{collections,nextPageInfo:null}:{collection:collections.find(item=>item.id===id)});
  };
  function App(){const [ids,setIds]=React.useState(collections.map(item=>item.id));return React.createElement(CampaignCollectionPicker,{fetcher,selectedIds:ids,onChange:setIds,locale:'zh-Hans',mode:'dialog'})}
  await render(App);
  await click([...document.querySelectorAll('button')].find(button=>button.textContent==='查看已选项 (11)'));
  assert.deepEqual([...document.querySelectorAll('[data-column-title]')].map(el=>el.textContent),['商品分类','类型','商品数量']);
  const row=document.querySelector('[role="dialog"] [data-collection-row]');
  assert.equal(row.querySelector('[data-collection-kind]').textContent,'手动');
  assert.equal(row.querySelector('[data-collection-count]').textContent,'0');
  assert.equal(row.querySelector('[data-collection-empty]').textContent,'0');
  assert.equal(row.querySelector('[class*=collectionTitleWithBadge] [data-collection-kind]'),null);
  await click(row.querySelector('button[aria-label="移除 分类0"]'));
  assert.equal(document.querySelector('[role="dialog"] button[aria-label="移除 分类0"]'),null);
}));
