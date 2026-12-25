import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import {findOfferMoneyConflicts} from '../../shared/offer-money-conflicts.mjs';
import {defaultOfferModule} from '../../shared/offer-core.mjs';

test('live money feedback identifies only a simultaneously eligible source for each conflicting field',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {getMarketMoneyIssue}=await vite.ssrLoadModule('/src/prototype/MarketMoneyFeedback.tsx');
  const campaign={tiers:[{tierId:'t',label:'Ritual',discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:200}}}],bundles:{enabled:true,items:[{ruleId:'a',productId:'p',discountType:'fixed_amount',discountValue:100},{ruleId:'b',productId:'q',discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:300}}}]}};
  const conflicts=findOfferMoneyConflicts(campaign);
  assert.equal(getMarketMoneyIssue(conflicts,'bundle','a','us').source.id,'t');
  assert.equal(getMarketMoneyIssue(conflicts,'tier','t','us'),null);
  assert.equal(getMarketMoneyIssue(conflicts,'bundle','b','us'),null);
  assert.equal(getMarketMoneyIssue(conflicts,'bundle','a','jp'),null);
  campaign.bundles.enabled=false;assert.deepEqual(findOfferMoneyConflicts(campaign),[]);
 }finally{await vite.close();}
});

test('bundle market feedback changes only this market mode, requires its own amount and locates the source',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const names=['window','document','HTMLElement','ResizeObserver','IS_REACT_ACT_ENVIRONMENT'];const old=Object.fromEntries(names.map(n=>[n,globalThis[n]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,ResizeObserver:class{observe(){}disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 window.requestAnimationFrame=cb=>{cb();return 0};window.cancelAnimationFrame=()=>{};
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const {createRoot}=await import('react-dom/client');const {Simulate}=await import('react-dom/test-utils');const root=createRoot(document.getElementById('root'));
 try{
  const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  const tier={tierId:'t',label:'Ritual',quantity:2,discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',amountMinor:200,currencyCode:'USD'}}};
  const market={id:'us',name:'United States',currencyCode:'USD',enabled:true,specifiedAmountSupported:true,regionCodes:['US'],regionCurrencyCodes:['USD'],primary:true,defaultLocale:'en',autoExchangeRate:true,exchangeRate:1};
  const fetcher=async()=>Response.json({products:[{id:'p',title:'Product A',variants:[{id:'v',title:'Default',price:10,available:true,options:[]}],optionNames:[]}],missingIds:[]});
  let current,draftError='',located;
  function Form(){const[value,setValue]=React.useState({...defaultOfferModule('bundles'),enabled:true,items:[{ruleId:'a',productId:'p',displayOrder:0,label:'',labelPosition:'corner',showImage:true,allowedVariantIds:['v'],quantity:1,discountType:'fixed_amount',discountValue:100,marketOverrides:{jp:{mode:'specified_amount',currencyCode:'JPY',amountMinor:30}},trigger:{type:'quantity',operator:'gte',quantity:2}}]});current=value;
   return React.createElement(OfferModulePanel,{kind:'bundles',value,onChange:setValue,tiers:[tier],locale:'zh-Hans',fetcher,currencyCode:'USD',markets:{state:'ready',data:{markets:[market],shopCurrencyCode:'USD'}},onDraftError:e=>{draftError=e},moneyConflicts:findOfferMoneyConflicts({tiers:[tier],bundles:value}),onLocateMoneyRule:(ref,id)=>{located={ref,id}}});
  }
  await act(async()=>root.render(React.createElement(Form)));
  await act(()=>document.querySelector('[aria-expanded]').click());
  const hint=document.querySelector('[data-money-conflict]');assert.ok(hint);assert.match(hint.textContent,/Ritual/);assert.match(hint.textContent,/请填写/);
  const select=document.querySelector('[data-offer-market="us"] select');assert.equal(select.getAttribute('aria-describedby'),hint.id);
  await act(()=>hint.querySelector('[data-money-source]').click());assert.equal(located.ref.id,'t');assert.equal(located.id,'us');
  await act(()=>hint.querySelector('[data-money-apply]').click());
  assert.equal(current.items[0].marketOverrides.us.mode,'specified_amount');assert.equal(current.items[0].marketOverrides.us.amountMinor,0);assert.equal(current.items[0].discountValue,100);
  assert.deepEqual(current.items[0].marketOverrides.jp,{mode:'specified_amount',currencyCode:'JPY',amountMinor:30});assert.ok(draftError,'a new market amount must be entered');
  const amount=document.querySelector('[data-offer-market="us"] input');assert.equal(amount.value,'');assert.equal(amount.getAttribute('aria-invalid'),'true');
  await act(()=>Simulate.change(amount,{target:{value:'3.50'}}));
  assert.equal(current.items[0].marketOverrides.us.amountMinor,350);assert.equal(draftError,'');assert.equal(document.querySelector('[data-money-conflict]'),null);
 }finally{await act(()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close();}
});

test('editor blocks a conflicting save locally and source links open and focus the exact market in both panels',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/quantity-breaks/editor/c'});
 const names=['window','document','HTMLElement','ResizeObserver','IS_REACT_ACT_ENVIRONMENT'];const old=Object.fromEntries(names.map(n=>[n,globalThis[n]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,ResizeObserver:class{observe(){}unobserve(){}disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 window.requestAnimationFrame=cb=>{cb();return 0};window.cancelAnimationFrame=()=>{};window.HTMLElement.prototype.attachEvent=()=>{};window.HTMLElement.prototype.detachEvent=()=>{};
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const {createRoot}=await import('react-dom/client');const {Simulate}=await import('react-dom/test-utils');const root=createRoot(document.getElementById('root'));
 try{
  const {CampaignEditor}=await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');
  const {marketMoneyRowId}=await vite.ssrLoadModule('/src/prototype/MarketMoneyFeedback.tsx');
  const {createInstance}=await import('i18next');const {I18nextProvider}=await import('react-i18next');const i18n=createInstance();await i18n.init({lng:'zh-Hans',resources:{'zh-Hans':{translation:{saveDraft:'保存草稿'}}}});
  const market={id:'us',name:'United States',currencyCode:'USD',enabled:true,specifiedAmountSupported:true,regionCodes:['US'],regionCurrencyCodes:['USD'],primary:true,defaultLocale:'en',autoExchangeRate:true,exchangeRate:1};
  const product=id=>({id,title:id==='main'?'Main product':id==='other'?'Other main product':'Bundle product',imageUrl:null,optionNames:[],variants:[{id:id==='main'?'main-v':'v',title:'Default',price:10,available:true,options:[]}]});
  const urls=[],messages=[];let saves=0,savedDraft;
  const fetcher=async url=>{urls.push(url);if(url.includes('/markets'))return Response.json({shopCurrencyCode:'USD',markets:[market]});if(url.includes('/products'))return Response.json({products:[product('main'),product('p'),product('other')],missingIds:[]});return Response.json({version:2,revision:'draft-1',locale:'en',marketId:'us',currencyCode:'USD',products:[],translations:{},state:'clear',conflicts:[]});};
  const campaign={id:'c',name:'Campaign',discountName:'Discount',products:'1 selected product',scope:{kind:'products',productIds:['main'],excludedProductIds:[]},status:'Active',updated:'now',schedule:'',startsAt:'2026-01-01T00:00:00.000Z',neverExpires:true,tiers:[{tierId:'t',label:'Ritual',quantity:2,discountPercent:0,discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:200}}},{tierId:'t3',label:'Three',quantity:3,discountPercent:0,discountType:'fixed_amount',discountValue:100}],bundles:{...defaultOfferModule('bundles'),enabled:true,items:[{ruleId:'a',productId:'p',displayOrder:0,label:'',labelPosition:'corner',showImage:true,allowedVariantIds:['v'],quantity:1,discountType:'fixed_amount',discountValue:100,trigger:{type:'tiers',tierIds:['t']}}]}};
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(CampaignEditor,{campaign,campaigns:[],onCancel(){},onSave:async draft=>{saves++;savedDraft=draft},notify:m=>messages.push(m),fetcher}))));
  const coverageCount=()=>urls.filter(url=>url.includes('/coverage')).length;
  const initialChecks=coverageCount();
  assert.equal(initialChecks,1,'opening an existing campaign checks coverage automatically');
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(saves,0);assert.ok(messages.some(m=>m.includes('市场金额')),messages.join('|'));
  assert.equal(coverageCount(),initialChecks,'local validation stops the save before another coverage request');
  let bundleRow=document.getElementById(marketMoneyRowId('bundle','a','us'));assert.ok(bundleRow);
  assert.equal(document.activeElement,bundleRow.querySelector('select'),'only the bundle market is marked as a compatibility error');
  await act(()=>bundleRow.querySelector('[data-money-source]').click());
  const tierRow=document.getElementById(marketMoneyRowId('tier','t','us'));assert.ok(tierRow);
  assert.equal(tierRow.closest('details').open,true);assert.equal(document.activeElement,tierRow.querySelector('select'));
  assert.equal(tierRow.querySelector('[data-money-conflict]'),null);
  await act(()=>document.getElementById('offer-bundles-style-tab').click());
  assert.equal(document.getElementById('offer-bundles-style-tab').getAttribute('aria-selected'),'true');
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(document.getElementById('offer-bundles-settings-tab').getAttribute('aria-selected'),'true');
  bundleRow=document.getElementById(marketMoneyRowId('bundle','a','us'));
  await act(()=>bundleRow.querySelector('[data-money-apply]').click());
  assert.equal(bundleRow.querySelector('input').value,'','never copy the tier amount');
  await act(()=>Simulate.change(bundleRow.querySelector('input'),{target:{value:'3.00'}}));
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(saves,1);assert.equal(savedDraft.tiers[0].discountValue,100);assert.equal(savedDraft.bundles.items[0].discountValue,100);
  assert.equal(savedDraft.bundles.items[0].marketOverrides.us.amountMinor,300);
  assert.equal(document.querySelector('[data-money-conflict]'),null);
  await act(()=>Simulate.change(tierRow.querySelector('select'),{target:{value:'auto_convert'}}));
  await act(()=>Simulate.change(tierRow.querySelector('select'),{target:{value:'specified_amount'}}));
  tierRow.closest('details').open=false;
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(tierRow.closest('details').open,true);assert.equal(document.activeElement,tierRow.querySelector('input'));assert.equal(saves,1);
  await act(()=>Simulate.change(tierRow.querySelector('input'),{target:{value:'2.00'}}));
  await act(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='添加商品').click());
  const dialog=document.querySelector('[role="dialog"]');assert.ok(dialog);
  await act(()=>[...dialog.querySelectorAll('label')].find(label=>label.textContent==='Other main product').querySelector('input').click());
  await act(()=>[...dialog.querySelectorAll('button')].find(b=>b.textContent==='选择 2 项').click());
  assert.equal(document.querySelector('[data-money-conflict]'),null,'unrelated main tiers do not produce hints or constrain this bundle');
  await act(()=>document.querySelector('button[aria-label="移除 Other main product"]').click());
  const trigger=document.querySelector('#offer-bundles-panel [data-offer-trigger]');
  await act(()=>Simulate.change(trigger,{target:{value:'from:t'}}));
  bundleRow=document.getElementById(marketMoneyRowId('bundle','a','us'));
  assert.equal(bundleRow.querySelector('[data-money-conflict]'),null,'stored US price supports the US tier while the other tier uses the base price');
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(saves,2);assert.equal(savedDraft.bundles.items[0].marketOverrides.us.amountMinor,300);
  await act(()=>Simulate.change(trigger,{target:{value:'only:t3'}}));
  assert.equal(bundleRow.querySelector('[data-money-conflict]'),null);
  assert.equal(bundleRow.querySelector('select').value,'specified_amount','unused supplemental market prices are retained');

 }finally{await act(()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close();}
});
