import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import {findOfferMoneyConflicts} from '../../shared/offer-money-conflicts.mjs';
import {defaultOfferModule} from '../../shared/offer-core.mjs';

test('live money feedback selects a concrete differing source without flagging the common mode',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {getMarketMoneyIssue}=await vite.ssrLoadModule('/src/prototype/MarketMoneyFeedback.tsx');
  const campaign={tiers:[{tierId:'t',label:'Ritual',discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:200}}}],bundles:{enabled:true,items:[{ruleId:'a',productId:'p',discountType:'fixed_amount',discountValue:100},{ruleId:'b',productId:'q',discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:300}}}]}};
  const conflicts=findOfferMoneyConflicts(campaign);
  assert.equal(getMarketMoneyIssue(conflicts,'bundle','a','us').source.id,'t');
  assert.equal(getMarketMoneyIssue(conflicts,'tier','t','us'),null);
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
  const hint=document.querySelector('[data-money-conflict]');assert.ok(hint);assert.match(hint.textContent,/Ritual/);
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
  const product=id=>({id,title:id==='main'?'Main product':'Bundle product',imageUrl:null,optionNames:[],variants:[{id:id==='main'?'main-v':'v',title:'Default',price:10,available:true,options:[]}]});
  const urls=[],messages=[];let saves=0,savedDraft;
  const fetcher=async url=>{urls.push(url);if(url.includes('/markets'))return Response.json({shopCurrencyCode:'USD',markets:[market]});if(url.includes('/products'))return Response.json({products:[product('main'),product('p')],missingIds:[]});return Response.json({version:2,revision:'draft-1',locale:'en',marketId:'us',currencyCode:'USD',products:[],translations:{},state:'clear',conflicts:[]});};
  const campaign={id:'c',name:'Campaign',discountName:'Discount',products:'1 selected product',scope:{kind:'products',productIds:['main'],excludedProductIds:[]},status:'Active',updated:'now',schedule:'',startsAt:'2026-01-01T00:00:00.000Z',neverExpires:true,tiers:[{tierId:'t',label:'Ritual',quantity:2,discountPercent:0,discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:200}}}],bundles:{...defaultOfferModule('bundles'),enabled:true,items:[{ruleId:'a',productId:'p',displayOrder:0,label:'',labelPosition:'corner',showImage:true,allowedVariantIds:['v'],quantity:1,discountType:'fixed_amount',discountValue:100,trigger:{type:'quantity',operator:'gte',quantity:2}}]}};
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(CampaignEditor,{campaign,campaigns:[],onCancel(){},onSave:async draft=>{saves++;savedDraft=draft},notify:m=>messages.push(m),fetcher}))));
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(saves,0);assert.ok(messages.some(m=>m.includes('市场金额')),messages.join('|'));assert.equal(urls.some(url=>url.includes('/coverage')),false);
  const tierRow=document.getElementById(marketMoneyRowId('tier','t','us'));assert.ok(tierRow);assert.equal(tierRow.closest('details').open,true);assert.equal(document.activeElement,tierRow.querySelector('select'));
  await act(()=>tierRow.querySelector('[data-money-source]').click());
  const bundleRow=document.getElementById(marketMoneyRowId('bundle','a','us'));assert.ok(bundleRow);assert.equal(document.activeElement,bundleRow.querySelector('select'));assert.equal(document.querySelector('#offer-bundles-panel [aria-expanded]').getAttribute('aria-expanded'),'true');
  await act(()=>document.getElementById('offer-bundles-style-tab').click());
  assert.equal(document.getElementById('offer-bundles-style-tab').getAttribute('aria-selected'),'true','a consumed navigation must not trap the user in Settings');
  await act(()=>tierRow.querySelector('[data-money-source]').click());
  const reopened=document.getElementById(marketMoneyRowId('bundle','a','us'));
  await act(()=>reopened.querySelector('[data-money-source]').click());assert.equal(document.activeElement,tierRow.querySelector('select'));
  await act(()=>tierRow.querySelector('[data-money-apply]').click());
  assert.equal(tierRow.querySelector('select').value,'auto_convert');
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(saves,1);assert.equal(savedDraft.tiers[0].discountValue,100);assert.equal(savedDraft.bundles.items[0].discountValue,100);
  await act(()=>Simulate.change(tierRow.querySelector('select'),{target:{value:'specified_amount'}}));
  tierRow.closest('details').open=false;
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(tierRow.closest('details').open,true);assert.equal(document.activeElement,tierRow.querySelector('input'));assert.equal(saves,1);
  await act(()=>Simulate.change(tierRow.querySelector('input'),{target:{value:'2.00'}}));
  const bundleHint=document.getElementById(marketMoneyRowId('bundle','a','us')).querySelector('[data-money-apply]');
  await act(()=>bundleHint.click());
  await act(()=>document.getElementById('offer-bundles-style-tab').click());
  await act(()=>Simulate.submit(document.querySelector('form')));
  assert.equal(document.getElementById('offer-bundles-settings-tab').getAttribute('aria-selected'),'true');
  const blankAmount=document.getElementById(marketMoneyRowId('bundle','a','us')).querySelector('input');
  assert.equal(document.activeElement,blankAmount);assert.equal(blankAmount.value,'');assert.equal(saves,1);

 }finally{await act(()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close();}
});
