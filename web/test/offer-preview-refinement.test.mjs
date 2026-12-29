import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
await i18n.use(initReactI18next).init({
  lng: "en",
  resources: {
    en: {
      translation: JSON.parse(
        await readFile(
          new URL("../src/locales/en.json", import.meta.url),
          "utf8",
        ),
      ),
    },
  },
  interpolation: { escapeValue: false },
});
import { test } from "node:test";
import React, { act } from "react";
import { createServer } from "vite";
import { JSDOM, VirtualConsole } from "jsdom";
import { effectiveOfferColumns, defaultOfferModule } from "../../shared/offer-core.mjs";
const rule = (id, quantity = 2) => ({
  ruleId: id,
  displayOrder: 0,
  productId: id,
  allowedVariantIds: [id + "s", id + "l"],
  quantity: 1,
  label: "Gift",
  labelPosition: "corner",
  showImage: true,
  discountType: "fixed_price",
  discountValue: 0,
  trigger: { type: "quantity", operator: "gte", quantity },
});
const moduleFor = (kind, items) => ({
  ...defaultOfferModule(kind),
  enabled: true,
  items: items.map((r, i) => ({ ...r, displayOrder: i })),
});
const products = ["a", "b", "c"].map((id) => ({
  id,
  title: "Product " + id,
  identityVerified: true,
  available: true,
  variants: ["s", "l"].map((s, i) => ({
    id: id + s,
    title: s,
    available: true,
    price: {
      amountMinor: 1000 + i * 1000,
      currencyCode: "USD",
      currencyDecimals: 2,
    },
  })),
}));
const base = {
  device: "desktop",
  accent: "#171717",
  locale: "en",
  previewOnly: true,
  compact: true,
  notify: () => {},
  tiers: [
    { tierId: "t2", quantity: 2, label: "Two", discountPercent: 0 },
    {
      tierId: "t4",
      quantity: 4,
      label: "Four",
      discountPercent: 0,
      recommended: true,
    },
  ],
  config: {
    allowMixed: true,
    showSelectors: false,
    selectorStyle: "Dropdown",
    imageTileSize: 48,
    imageTileRadius: 6,
    showImageColorValue: true,
    widgetFontSize: 14,
    showStock: false,
    showPricing: true,
  },
};
async function harness(run) {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
  });
  const jsdomErrors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => jsdomErrors.push(error.message));
  virtualConsole.sendTo(console);
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost",
    virtualConsole,
  });
  const keys = [
    "window",
    "document",
    "HTMLElement",
    "ResizeObserver",
    "IS_REACT_ACT_ENVIRONMENT",
  ];
  const old = Object.fromEntries(keys.map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  // ReactDOM detects input-event support at import time; install the DOM first.
  const { createRoot } = await import("react-dom/client");
  const { Simulate } = await import("react-dom/test-utils");
  const root = createRoot(document.getElementById("root"));
  try {
    await run({
      vite,
      root,
      render: async (C, p) => act(() => root.render(React.createElement(C, p))),
      click: async (el) => act(() => el.click()),
      change: async (el, value) =>
        act(() => {
          const proto =
            el.tagName === "SELECT"
              ? window.HTMLSelectElement.prototype
              : el.tagName === "TEXTAREA"
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
          if (el.tagName === "SELECT")
            el.dispatchEvent(new window.Event("change", { bubbles: true }));
          else Simulate.change(el, { target: { value } });
        }),
    });
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, old);
    dom.window.close();
    await vite.close();
    assert.deepEqual(jsdomErrors, [], "unexpected jsdom exceptions must fail the DOM harness");
  }
}

function previewProps(module,kind){return {device:'desktop',locale:'en',translations:{},tiers:base.tiers,onUnlock:()=>{},mainTotal:1000,mainReady:true,currencyCode:'USD',selection:{safe:true,quoteReady:true,discounted:0,mainQualifies:true,select:()=>{},selectVariant:()=>{},groups:[{kind,module,cards:module.items.map(r=>({rule:r,product:products.find(p=>p.id===r.productId),included:true,eligible:true,ready:true,selected:[products[0].variants[0]],options:products[0].variants,count:r.quantity,original:r.quantity*1000,savings:r.quantity*1000,potentialSavings:r.quantity*1000,checked:true,selectable:true}))}]}};}
test('gift cards and receipts omit savings amounts even with legacy display flags',()=>harness(async({vite,render})=>{
 const{OfferPreview:StorefrontWidget,OfferReceipt}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');const gifts=moduleFor('gifts',[{...rule('a'),quantity:2}]);const props={...previewProps(gifts,'gifts')};
 await render(StorefrontWidget,props);const card=()=>document.querySelector('[data-rule-id="a"]');assert.ok(card().querySelector('[class*="price"]')===null,'gifts must hide prices');assert.ok(card().querySelector('del')===null);assert.equal(Boolean(card().querySelector('[data-offer-savings]')),false);assert.doesNotMatch(card().textContent,/×/);await render(OfferReceipt,{selection:props.selection,locale:'en',currencyCode:'USD'});assert.doesNotMatch(document.querySelector('[data-offer-receipt]').textContent,/×/);assert.equal(Boolean(document.querySelector('[data-offer-receipt-amount]')),false);assert.ok(document.querySelector('[data-offer-receipt-kind="gifts"]'));
 await render(StorefrontWidget,previewProps({...gifts,display:{...gifts.display,showSavings:false},items:gifts.items.map(r=>({...r,showSavings:false}))},'gifts'));assert.equal(Boolean(card().querySelector('[data-offer-savings]')),false);
}));
test('device-specific price and selected border values reach preview',()=>harness(async({vite,render})=>{
 const{OfferPreview:StorefrontWidget,OfferReceipt}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');const bundles=moduleFor('bundles',[rule('a')]);bundles.style.desktop={...bundles.style.desktop,card:{radiusPx:19},colors:{price:'#112233',comparePrice:'#223344',savings:'#334455',variant:'#445566',selectedBorder:'#556677'},typography:{price:{sizePx:21,weight:700},variant:{sizePx:17,weight:500}}};await render(StorefrontWidget,{...previewProps(bundles,'bundles')});const group=document.querySelector('[data-offer-kind="bundles"]');for(const[name,value]of Object.entries({'card-radius':'19px','price-color':'#112233','compare-price-color':'#223344','savings-color':'#334455','variant-color':'#445566','selected-border':'#556677','price-size':'21px','price-weight':'700','variant-size':'17px'}))assert.equal(group.style.getPropertyValue('--offer-'+name),value,name);
}));
test('eligible offer cards use the configurable qualified background and expose it in the style editor',()=>harness(async({vite,render,change})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 const bundles=moduleFor('bundles',[rule('a')]);bundles.style.desktop.colors={eligibleBackground:'#123456'};
 await render(OfferPreview,{...previewProps(bundles,'bundles')});
 const card=document.querySelector('[data-offer-kind="bundles"] article');
 assert.equal(card.dataset.eligible,'true');
 assert.equal(document.querySelector('[data-offer-kind="bundles"]').style.getPropertyValue('--offer-eligible-background'),'#123456');
 let current=bundles.style.desktop;
 await render(OfferStyleEditor,{kind:'bundles',locale:'en',value:current,onChange:next=>{current=next;}});
 const field=[...document.querySelectorAll('[class*="styleColorField"]')].find(element=>element.textContent.includes('Eligible card background'));
 assert.ok(field);
 await change(field.querySelector('input[aria-label$="hex"]'),'#abcdef');
 assert.equal(current.colors.eligibleBackground,'#ABCDEF');
}));
test('offer color controls keep only the last opened picker expanded',()=>harness(async({vite,render,click})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 await render(OfferStyleEditor,{kind:'bundles',locale:'en',value:moduleFor('bundles',[]).style.desktop,onChange(){}});
 const first=document.querySelector('summary[aria-label="Eligible card background color"]');
 const second=document.querySelector('summary[aria-label="Product title color"]');
 assert.ok(first);assert.ok(second);
 await click(first);assert.equal(first.closest('details').hasAttribute('open'),true);
 await click(second);assert.equal(first.closest('details').hasAttribute('open'),false);assert.equal(second.closest('details').hasAttribute('open'),true);
}));

test('offer image size and radius follow the display image setting',()=>harness(async({vite,render})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 const value=moduleFor('gifts',[]).style.desktop;
 await render(OfferStyleEditor,{kind:'gifts',locale:'en',value,onChange(){},showImage:false});
 assert.equal([...document.querySelectorAll('label')].some(label=>label.textContent.includes('Image size')),false);
 assert.equal([...document.querySelectorAll('label')].some(label=>label.textContent.includes('Image radius')),false);
 await render(OfferStyleEditor,{kind:'gifts',locale:'en',value,onChange(){},showImage:true});
 assert.equal([...document.querySelectorAll('label')].some(label=>label.textContent.includes('Image size')),true);
 assert.equal([...document.querySelectorAll('label')].some(label=>label.textContent.includes('Image radius')),true);
}));
test('gift and bundle color controls follow their configured presentation order',()=>harness(async({vite,render})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 const labels=()=>[...document.querySelectorAll('[class*="styleColorField"] summary')].map(element=>element.getAttribute('aria-label'));
 await render(OfferStyleEditor,{kind:'gifts',locale:'en',value:moduleFor('gifts',[]).style.desktop,onChange(){}});
 assert.deepEqual(labels(),['Section title color','Product title color','Badge background color','Badge text color','Variant value color','Card border color','Selected card border color','Eligible card background color','Locked background color','Locked icon color']);
 await render(OfferStyleEditor,{kind:'bundles',locale:'en',value:moduleFor('bundles',[]).style.desktop,onChange(){}});
 assert.deepEqual(labels(),['Section title color','Product title color','Badge background color','Badge text color','Sale price color','Savings price color','Original price color','Card border color','Selected card border color','Eligible card background color','Locked background color','Locked icon color']);
}));
test('carousel arrows sit beside card track and hide at boundaries',()=>harness(async({vite,render})=>{
 const{OfferPreview:StorefrontWidget,OfferReceipt}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');const gifts=moduleFor('gifts',[rule('a'),rule('b'),rule('c')]);gifts.style.desktop={...gifts.style.desktop,layout:{...gifts.style.desktop.layout,mode:'carousel'}};await render(StorefrontWidget,{...previewProps(gifts,'gifts')});const group=document.querySelector('[data-offer-kind="gifts"]'),track=group.querySelector('[role="region"]'),previous=group.querySelector('button[aria-label^="Previous"]'),next=group.querySelector('button[aria-label^="Next"]');assert.equal(previous.hidden,true);assert.equal(next.hidden,true);assert.equal(previous.closest('[class*="groupHeading"]'),null);assert.equal(previous.parentElement.parentElement,track.parentElement);Object.defineProperties(track,{clientWidth:{value:200,configurable:true},scrollWidth:{value:600,configurable:true}});track.scrollLeft=0;await act(()=>track.dispatchEvent(new window.Event('scroll',{bubbles:true})));assert.equal(previous.hidden,true);assert.equal(next.hidden,false);track.scrollLeft=400;await act(()=>track.dispatchEvent(new window.Event('scroll',{bubbles:true})));assert.equal(previous.hidden,false);assert.equal(next.hidden,true);
}));

test('effective columns select horizontal offer structure only when one card fits',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const kind of ['gifts','bundles']){
  const module=moduleFor(kind,[rule('a')]);module.style.desktop.layout={...module.style.desktop.layout,columns:3,cardLayout:'horizontal'};
  for(const width of [400,180]){
   window.HTMLElement.prototype.getBoundingClientRect=()=>({width,height:200,left:0,right:width,top:0,bottom:200});
   await render(OfferPreview,{...previewProps(module,kind),key:kind+width});
   const group=document.querySelector('[data-offer-kind]'),card=group.querySelector('article');
   assert.equal(group.dataset.columns,width===400?'3':'1');
   assert.equal(card.dataset.offerOrientation,width===400?'vertical':'horizontal');
   if(kind==='bundles'){
    const prices=card.querySelector('[data-offer-price-row]');assert.ok(prices);
    assert.ok(prices.querySelector('[data-offer-discounted]'));
    assert.ok(prices.querySelector('[data-offer-savings]'));
    assert.equal(prices.lastElementChild.tagName,'DEL');
    if(width===400)assert.equal(card.querySelector('input[type="checkbox"]').dataset.visuallyHidden,'true');
    else {assert.equal(Boolean(card.querySelector('input[type="checkbox"]')),false);assert.equal(card.getAttribute('role'),'checkbox');}
   }
  }
 }
}));
test('multi-column bundle card toggles with pointer and keyboard but leaves select native',()=>harness(async({vite,render,click,change})=>{
 const{OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:400,height:200,left:0,right:400,top:0,bottom:200});
 const module=moduleFor('bundles',[rule('a')]);module.style.desktop.layout={...module.style.desktop.layout,columns:3,cardLayout:'horizontal'};
 const props=previewProps(module,'bundles');let selections=0,variantChanges=0;
 function Form(){const[checked,setChecked]=React.useState(false);const selection={...props.selection,select:(_module,_rule,value)=>{selections++;setChecked(value)},selectVariant:()=>{variantChanges++},groups:props.selection.groups.map(group=>({...group,cards:group.cards.map(card=>({...card,checked,included:checked}))}))};return React.createElement(OfferPreview,{...props,selection});}
 await render(Form,{});const card=()=>document.querySelector('article');
 await click(card());assert.equal(card().dataset.included,'true');assert.equal(selections,1);assert.equal(card().hasAttribute('data-selection-focused'),false);assert.ok(document.activeElement===card().querySelector('input[type="checkbox"]'));
 await click(card().querySelector('select'));assert.equal(selections,1);
 await change(card().querySelector('select'),'al');assert.equal(variantChanges,1);assert.equal(selections,1);
 const checkbox=()=>card().querySelector('input[type="checkbox"]');
 await act(()=>checkbox().dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true})));assert.equal(card().dataset.included,'false');assert.equal(selections,2);
 await click(checkbox());assert.equal(card().dataset.included,'true');assert.equal(selections,3);
 await act(()=>card().querySelector('select').dispatchEvent(new window.KeyboardEvent('keydown',{key:' ',bubbles:true})));assert.equal(selections,3);
 assert.equal(card().getAttribute('role'),'group');
}));

test('multi-column simulated choices retain selection feedback without quote and respect locked disabled cards',()=>harness(async({vite,render,click})=>{
 const{OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:400,height:200,left:0,right:400,top:0,bottom:200});
 const module=moduleFor('bundles',[rule('a')]);module.style.desktop.layout={...module.style.desktop.layout,columns:3,cardLayout:'horizontal'};const props=previewProps(module,'bundles');let selections=0;
 function Form({locked=false,disabled=false}){const[checked,setChecked]=React.useState(false);return React.createElement(OfferPreview,{...props,selection:{...props.selection,select:(_m,_r,v)=>{selections++;setChecked(v)},groups:props.selection.groups.map(g=>({...g,cards:g.cards.map(c=>({...c,ready:false,included:false,checked,eligible:!locked,selectable:!disabled}))}))}});}
 await render(Form,{});let card=document.querySelector('article');await click(card);card=document.querySelector('article');assert.equal(card.dataset.checked,'true');assert.equal(card.dataset.included,'false');assert.match(card.className,/included/);assert.equal(selections,1);
 for(const mode of [{locked:true},{disabled:true}]){await render(Form,{...mode,key:JSON.stringify(mode)});await click(document.querySelector('article'));assert.equal(selections,1);assert.equal(document.querySelector('article input').disabled,true);}
}));

test('single-column bundle keeps selectors with title opposite image',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const classes=(await vite.ssrLoadModule('/src/prototype/offers.module.css')).default;
 const css=await readFile(new URL('../src/prototype/offers.module.css',import.meta.url),'utf8');
 const sheet=document.createElement('style');sheet.textContent=css.replace(/\.([A-Za-z_][A-Za-z0-9_-]*)/g,(match,key)=>classes[key]?'.'+classes[key]:match);document.head.append(sheet);
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:320,height:200,left:0,right:320,top:0,bottom:200});
 const module=moduleFor('bundles',[rule('a')]);module.style.desktop.layout={...module.style.desktop.layout,columns:1};
 await render(OfferPreview,previewProps(module,'bundles'));
 const card=document.querySelector('article'),style=element=>window.getComputedStyle(element);
 const description=card.querySelector('[class*="productDescription"]');
 assert.equal(style(description).gridColumn,'2');
 assert.ok(description.contains(card.querySelector('[data-offer-price-row]')));
 assert.ok(card.querySelector('[class*="productDescription"]').contains(card.querySelector('select')));
 assert.equal(style(card.querySelector('[class*="imageBlank"]')).gridColumn,'1');
}));

test('zero savings omit complete Save text in cards and gift receipt while preserving bundle price',()=>harness(async({vite,render,click})=>{
 const {OfferPreview,OfferReceipt}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const kind of ['gifts','bundles']){const module=moduleFor(kind,[rule('a')]);module.style.desktop.layout.columns=1;const props=previewProps(module,kind);const card=props.selection.groups[0].cards[0];card.savings=0;card.potentialSavings=0;let selections=0;props.selection.select=()=>selections++;
 await render(OfferPreview,{...props,key:kind});assert.equal(Boolean(document.querySelector('[data-offer-savings]')),false);if(kind==='bundles'){await click(document.querySelector('article'));assert.equal(selections,1);assert.equal(Boolean(document.querySelector('input[type="checkbox"]')),false);}
 await render(OfferReceipt,{selection:props.selection,locale:'en',currencyCode:'USD'});assert.doesNotMatch(document.querySelector('[data-offer-receipt]').textContent,/Save/);assert.equal(!!document.querySelector('[data-offer-receipt-amount]'),kind==='bundles');}
}));

test('module display overrides legacy flags and variant image falls back to product image',()=>harness(async({vite,render})=>{const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');const module=moduleFor('gifts',[{...rule('a'),showImage:false}]);module.display={showImage:true,labelPosition:'below_title',showSavings:false};const props=previewProps(module,'gifts'),card=props.selection.groups[0].cards[0];card.product={...card.product,imageUrl:'/product.png'};card.selected=[{...card.selected[0],imageUrl:'/variant.png'}];await render(OfferPreview,props);assert.equal(document.querySelector('article img').getAttribute('src'),'/variant.png');assert.equal(Boolean(document.querySelector('[data-offer-savings]')),false);assert.ok(document.querySelector('[class*="productDescription"] [class*="inlineBadge"]'));card.selected=[{...card.selected[0],imageUrl:null}];await render(OfferPreview,{...props});assert.equal(document.querySelector('article img').getAttribute('src'),'/product.png');module.display.showImage=false;await render(OfferPreview,{...props});assert.equal(document.querySelector('article img'),null);}));

test('editing one offer card skips React render of unchanged cards and keeps latest selection callback',()=>harness(async({vite,render,click})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const module=moduleFor('bundles',[rule('a'),rule('b')]);module.style.desktop.layout.columns=1;
 const props=previewProps(module,'bundles');let titleReads=0,oldCalls=0,newCalls=0;
 const tracked=props.selection.groups[0].cards[0],snapshot={...tracked.product};
 tracked.product={...snapshot,toJSON:()=>snapshot,get title(){titleReads++;return snapshot.title;}};
 props.selection.select=()=>oldCalls++;
 await render(OfferPreview,props);const before=titleReads;
 const nextModule={...module,items:module.items.map(r=>r.ruleId==='b'?{...r,label:'Changed'}:r)};
 const nextSelection={...props.selection,select:()=>newCalls++,groups:[{kind:'bundles',module:nextModule,cards:props.selection.groups[0].cards.map(c=>c.rule.ruleId==='b'?{...c,rule:nextModule.items[1]}:c)}]};
 await render(OfferPreview,{...props,selection:nextSelection});assert.equal(titleReads,before,'unchanged card component must not execute again');
 await click(document.querySelector('[data-rule-id="a"]'));assert.equal(newCalls,1);assert.equal(oldCalls,0,'memo must dispatch through current callback');
}));

test('empty offer title translations remove the complete heading while keeping cards',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const kind of ['gifts','bundles']) {
  const props=previewProps(moduleFor(kind,[rule('a')]),kind);
  await render(OfferPreview,props);assert.ok(document.querySelector('[class*="groupHeading"]'));
  for(const title of ['', '   ']) {
   await render(OfferPreview,{...props,translations:{[`widget.${kind}.title`]:title}});
   assert.equal(document.querySelector('[class*="groupHeading"]'),null);
   assert.ok(document.querySelector('[data-rule-id="a"]'));
  }
 }
}));

test('offer receipts follow translations while legacy lock copy stays hidden',()=>harness(async({vite,render})=>{
 const {OfferPreview,OfferReceipt}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const kind of ['gifts','bundles']) {
  const props=previewProps(moduleFor(kind,[rule('a')]),kind);
  await render(OfferReceipt,{selection:props.selection,locale:'en',currencyCode:'USD',translations:{[`widget.${kind}.cart_label`]:'My accessory'}});
  assert.match(document.querySelector('[data-offer-receipt]').textContent,/My accessory/);
  await render(OfferReceipt,{selection:props.selection,locale:'en',currencyCode:'USD',translations:{[`widget.${kind}.cart_label`]:''}});
  assert.doesNotMatch(document.querySelector('[data-offer-receipt]').textContent,/My accessory|Gifts|Bundled products/);
  props.selection.groups[0].cards[0].eligible=false;
  await render(OfferPreview,{...props,translations:{'widget.offer_locked':'Locked55'}});
  assert.equal(document.querySelector('[data-offer-lock]').textContent,'');
  await render(OfferPreview,{...props,translations:{'widget.offer_locked':'   '}});
  assert.equal(document.querySelector('[data-offer-lock]').textContent,'');
  assert.ok(document.querySelector('[data-offer-lock] svg'));
 }
}));

test('mixed translation preview responses hide sold out cards and retain the available product',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
 const gifts=moduleFor('gifts',[rule('a'),rule('c')]),bundles=moduleFor('bundles',[rule('b')]);
 const sold=id=>({...products.find(p=>p.id===id),availability:'sold_out',available:false,variants:products.find(p=>p.id===id).variants.map(v=>({...v,availability:'sold_out',available:false}))});
 function Form(){
  const selection=useOfferSelection({gifts,bundles,preview:{gifts:{state:'ready',products:[sold('a'),sold('c')]},bundles:{state:'ready',products:[products[1]]}},tiers:base.tiers,mainProductId:'main',mainQuantity:2,currencyCode:'USD'});
  return React.createElement(OfferPreview,{selection,device:'desktop',locale:'en',translations:{},tiers:base.tiers,onUnlock(){},mainTotal:1000,mainReady:true,currencyCode:'USD'});
 }
 await render(Form,{});
 assert.equal(document.querySelectorAll('[data-offer-kind="gifts"] article').length,0);
 assert.equal(document.querySelectorAll('[data-offer-kind="bundles"] article').length,1);
 assert.match(document.querySelector('[data-offer-kind="bundles"] article').textContent,/Product b/);
}));

test('market previews allow selection and apply specified or trusted fixed conversion without a simulated summary',()=>harness(async({vite,render,click})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
 const priced={...products[0],availability:'available',variants:products[0].variants.map(v=>({...v,availability:'available',price:{amountMinor:2000,currencyCode:'EUR',currencyDecimals:2}}))};
 let latest;
 function Form({discountType,discountValue,override,pricingContext}) {
  const bundles=moduleFor('bundles',[{...rule('a'),discountType,discountValue,marketOverrides:override?{eu:override}:undefined}]);
  latest=useOfferSelection({bundles,preview:{state:'ready',products:[priced]},tiers:base.tiers,mainProductId:'main',mainQuantity:2,currencyCode:'EUR',marketId:'eu',pricingContext});
  return React.createElement(OfferPreview,{selection:latest,device:'desktop',locale:'en',translations:{},tiers:base.tiers,onUnlock(){},mainTotal:1000,mainReady:true,currencyCode:'EUR'});
 }
 const context={primary:false,shopCurrencyCode:'USD',autoExchangeRate:false,exchangeRate:2};
 await render(Form,{discountType:'percentage',discountValue:2000,override:{mode:'auto_convert'},pricingContext:context});
 await click(document.querySelector('article'));
 assert.equal(latest.groups[0].cards[0].checked,true);assert.equal(latest.savings,400);assert.equal(document.querySelector('[data-offer-summary]'),null);
 await render(Form,{discountType:'fixed_amount',discountValue:100,pricingContext:context});assert.equal(latest.savings,200);
 await render(Form,{discountType:'fixed_amount',discountValue:100,override:{mode:'specified_amount',currencyCode:'EUR',amountMinor:300},pricingContext:context});assert.equal(latest.savings,300);
 await render(Form,{discountType:'fixed_amount',discountValue:100,pricingContext:{...context,autoExchangeRate:true}});assert.equal(latest.groups[0].cards[0].ready,false);assert.equal(latest.groups[0].cards[0].checked,true);
}));

test('gift receipts ignore legacy savings styles and bundle lines retain sale plus original',()=>harness(async({vite,render})=>{
 const {OfferReceipt}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const gifts=moduleFor('gifts',[rule('a')]);
 gifts.style.desktop={...gifts.style.desktop,colors:{receiptSavings:'#123456',savings:'#abcdef'},typography:{receiptSavings:{sizePx:19,weight:800}}};
 gifts.style.mobile={...gifts.style.mobile,colors:{receiptSavings:'#654321'},typography:{receiptSavings:{sizePx:15,weight:500}}};
 const props=previewProps(gifts,'gifts');
 for(const device of ['desktop','mobile']){
  await render(OfferReceipt,{...props,device});
  const amount=document.querySelector('[data-offer-receipt-amount]');
  assert.equal(Boolean(amount),false);
  assert.ok(document.querySelector('[data-offer-receipt-kind="gifts"]'));
 }
 const bundle=previewProps(moduleFor('bundles',[rule('a')]),'bundles');
 bundle.selection.groups[0].module.style.desktop.colors={price:'#123456',comparePrice:'#654321',receiptSavings:'#abcdef'};
 bundle.selection.groups[0].cards[0].savings=250;
 await render(OfferReceipt,bundle);
 assert.equal(document.querySelector('[data-offer-receipt-sale]').textContent,'$7.50');
 assert.equal(document.querySelector('[data-offer-receipt-sale]').style.color,'rgb(18, 52, 86)');
 assert.equal(document.querySelector('[data-offer-receipt-original]').textContent,'$10.00');
 assert.equal(document.querySelector('[data-offer-receipt-original]').style.color,'rgb(101, 67, 33)');
 bundle.selection.groups[0].cards[0].savings=0;await render(OfferReceipt,bundle);
 assert.equal(document.querySelector('[data-offer-receipt-original]'),null);
}));

test('gift styles omit obsolete savings controls and bundle receipt reuses price controls regardless of cart visibility',()=>harness(async({vite,render})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 const value=moduleFor('gifts',[]).style.desktop;
 const props={kind:'gifts',locale:'en',value,onChange(){}};
 await render(OfferStyleEditor,props);
 assert.equal(Boolean(document.querySelector('[data-offer-font="receiptSavings"]')),false);
 assert.equal(Boolean(document.querySelector('[data-offer-font="savings"]')),false);
 assert.equal(document.querySelector('[aria-label="Estimated savings amount color"]'),null);
 await render(OfferStyleEditor,{...props,kind:'bundles',showCartVariantDetails:false});
 assert.equal(document.querySelector('[aria-label="Cart details savings amount color"]'),null);
 assert.ok(document.querySelector('[data-offer-font="savings"]'));
 await render(OfferStyleEditor,{...props,kind:'bundles',showCartVariantDetails:true});
 assert.ok(!document.querySelector('[aria-label="Cart details savings amount color"]'));
 assert.ok(document.querySelector('[aria-label="Sale price color"]'));
 assert.ok(document.querySelector('[aria-label="Original price color"]'));
}));
test('locked styles preserve transparent colors and hidden locked cards reappear when eligible',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const kind of ['gifts','bundles']){
  const m=moduleFor(kind,[rule('a')]);m.style.desktop.colors={lockedBackground:'#12345600',lockedText:'#abcdef',lockedIcon:'#fedcba'};m.style.desktop.lock={blurPx:17};
  const p=previewProps(m,kind);p.selection.groups[0].cards[0].eligible=false;
  await render(OfferPreview,p);const section=document.querySelector('[data-offer-kind]');
  assert.equal(section.style.getPropertyValue('--offer-locked-background'),'#12345600');assert.equal(section.style.getPropertyValue('--offer-lock-filter'),'blur(17px)');
  assert.match(document.querySelector('[data-offer-lock] svg path:last-child').getAttribute('d'),/M24 30/);
  m.display.showLockedProductInfo=true;await render(OfferPreview,p);assert.equal(document.querySelector('[data-offer-kind]').style.getPropertyValue('--offer-lock-filter'),'none');
  m.display.hideUntilUnlocked=true;await render(OfferPreview,p);assert.equal(document.querySelector('article').style.display,'none');
  p.selection.groups[0].cards[0].eligible=true;await render(OfferPreview,p);assert.equal(document.querySelector('article').style.display,'');
 }
}));
test('style display controls retain carousel and leave lock visibility and blur in settings',()=>harness(async({vite,render,click})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');let value=moduleFor('gifts',[]).style.desktop;value.lock={blurPx:12};
 const props=()=>({kind:'gifts',locale:'en',value,onChange:v=>value=v});
 await render(OfferStyleEditor,props());const controls=document.querySelector('[data-offer-display-controls]');assert.equal(controls.querySelectorAll('[role="switch"]').length,0);assert.equal(controls.children.length,1);assert.equal(controls.querySelector('[data-offer-carousel]').type,'checkbox');assert.equal(document.querySelector('[data-offer-show-locked-info], [data-offer-hide-locked], [data-offer-lock-blur]'),null);
 await click(document.querySelector('[data-offer-carousel]'));assert.equal(value.layout.mode,'carousel');assert.equal(value.lock.blurPx,12);
 value.layout.cardLayout='tiered';await render(OfferStyleEditor,props());assert.equal(document.querySelector('[data-offer-display-controls]'),null);assert.equal(value.lock.blurPx,12);
}));
test('retained stale preview metadata cannot authorize an offer quote',()=>harness(async({vite,render})=>{
 const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');let selection;
 const gifts=moduleFor('gifts',[rule('a')]);function Probe(){selection=useOfferSelection({gifts,preview:{state:'loading',products:[{...products[0],stale:true}]},tiers:base.tiers,mainProductId:'main',mainQuantity:2,currencyCode:'USD'});return null;}
 await render(Probe,{});assert.equal(selection.groups[0].cards[0].product.title,'Product a');assert.equal(selection.groups[0].cards[0].ready,false);assert.equal(selection.groups[0].cards[0].savings,0);assert.equal(selection.quoteReady,false);
}));

test('all offer sliders keep title and value in a single heading',()=>harness(async({vite,render})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');for(const kind of ['gifts','bundles']){await render(OfferStyleEditor,{kind,locale:'en',value:moduleFor(kind,[]).style.desktop,onChange(){}});for(const range of document.querySelector('fieldset').querySelectorAll('input[type="range"]')){const label=range.closest('label');assert.ok(label.firstElementChild.querySelector('output'),range.getAttribute('aria-label'));assert.equal(label.firstElementChild.tagName,'SPAN');}}
}));
test('gift typography stays on one equal-width row for three or four controls',()=>harness(async({vite,render})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 const gifts=moduleFor('gifts',[]);
 await render(OfferStyleEditor,{kind:'gifts',locale:'en',value:gifts.style.desktop,onChange(){}});
 const grid=()=>document.querySelector('[class*="styleTypeGrid"]');
 assert.equal(grid().style.gridTemplateColumns,'repeat(4, minmax(0, 1fr))');
 gifts.style.desktop.layout.cardLayout='tiered';
 await render(OfferStyleEditor,{kind:'gifts',locale:'en',value:gifts.style.desktop,onChange(){}});
 assert.equal(grid().style.gridTemplateColumns,'repeat(3, minmax(0, 1fr))');
}));
test('hide-until-unlocked collapses the entire empty group and restores its heading with an eligible card',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');for(const kind of ['gifts','bundles']){
 const m=moduleFor(kind,[rule('a'),rule('b')]);m.display.hideUntilUnlocked=true;const p=previewProps(m,kind);p.selection.groups[0].cards.forEach(c=>c.eligible=false);await render(OfferPreview,p);const section=()=>document.querySelector('[data-offer-kind]');assert.equal(section().hidden,true);assert.equal(section().style.display,'none');
 p.selection.groups[0].cards[1].eligible=true;await render(OfferPreview,p);assert.equal(section().hidden,false);assert.notEqual(section().style.display,'none');
 p.selection.groups[0].cards=[];await render(OfferPreview,p);assert.equal(section().hidden,true);m.display.hideUntilUnlocked=false;await render(OfferPreview,p);assert.equal(section().hidden,false);
 }
}));

test('one bundle switches between its base and supplemental market price with the active fixed tier',()=>harness(async({vite,render,click})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
 const priced={...products[0],availability:'available',variants:products[0].variants.map(v=>({...v,availability:'available',price:{amountMinor:2000,currencyCode:'EUR',currencyDecimals:2}}))};
 const tiers=[{tierId:'auto',quantity:2,label:'Auto',discountType:'fixed_price',discountValue:1000},{tierId:'market',quantity:3,label:'Market',discountType:'fixed_amount',discountValue:100,marketOverrides:{eu:{mode:'specified_amount',currencyCode:'EUR',amountMinor:200}}}];
 const bundles=moduleFor('bundles',[{...rule('a'),label:'{saving_amount} / {discount_value}',discountType:'fixed_price',discountValue:500,marketOverrides:{eu:{mode:'specified_amount',currencyCode:'EUR',amountMinor:1200}}}]);
 let latest;
 function Form({quantity,discountType='fixed_price'}) {
  latest=useOfferSelection({bundles:{...bundles,items:bundles.items.map(rule=>({...rule,discountType}))},preview:{state:'ready',products:[priced]},tiers,mainProductId:'main',mainQuantity:quantity,currencyCode:'EUR',marketId:'eu',pricingContext:{primary:false,shopCurrencyCode:'USD',autoExchangeRate:false,exchangeRate:2}});
  return React.createElement(OfferPreview,{selection:latest,device:'desktop',locale:'en',translations:{},tiers,onUnlock(){},mainTotal:1000,mainReady:true,currencyCode:'EUR'});
 }
 await render(Form,{quantity:2});await click(document.querySelector('article'));
 assert.equal(latest.savings,1000,'base USD 5 becomes EUR 10 using the verified fixed rate');
 assert.equal(document.querySelector('[class*="badge_"]').textContent,'€10.00 / €10.00');
 await render(Form,{quantity:3});assert.equal(latest.savings,800,'EUR 12 supplement applies only to the market tier');
 assert.equal(document.querySelector('[class*="badge_"]').textContent,'€8.00 / €12.00');
 await render(Form,{quantity:2});assert.equal(latest.savings,1000);
 await render(Form,{quantity:3,discountType:'fixed_amount'});assert.equal(latest.savings,1200,'the market reduction is independent from the main discount');
 await render(Form,{quantity:2,discountType:'fixed_amount'});assert.equal(latest.savings,1000,'automatic tier uses the converted base reduction');
 assert.equal(bundles.items[0].marketOverrides.eu.amountMinor,1200);
}));

test('gift badge price variables update with preview data and keep translated tokens literal',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 const gifts=moduleFor('gifts',[{...rule('a'),label:'{discount_text} {original_price} / {price}'}]);
 const props=previewProps(gifts,'gifts');
 props.selection.groups[0].cards[0].selected=[{...products[0].variants[0],compareAtPrice:{amountMinor:1500,currencyCode:'USD',currencyDecimals:2}}];
 props.translations={'widget.gifts.discount_text':'优惠 {price}'};
 await render(OfferPreview,props);
 const badge=()=>document.querySelector('[class*="badge_"]');
 assert.equal(badge().textContent,'优惠 {price} $15.00 / $10.00');
 assert.deepEqual([...badge().querySelectorAll('del')].map(node=>node.textContent),['$15.00','$10.00']);
 const next={...props,selection:{...props.selection,groups:[{...props.selection.groups[0],cards:props.selection.groups[0].cards.map(card=>({...card,original:2000,savings:2000,selected:[{...products[0].variants[1],compareAtPrice:{amountMinor:3000,currencyCode:'USD',currencyDecimals:2}}]}))}]}};
 await render(OfferPreview,next);
 assert.equal(badge().textContent,'优惠 {price} $30.00 / $20.00');
 assert.deepEqual([...badge().querySelectorAll('del')].map(node=>node.textContent),['$30.00','$20.00']);
 next.selection.groups[0].cards[0]={...next.selection.groups[0].cards[0],ready:false};
 await render(OfferPreview,{...next,selection:{...next.selection}});
 assert.equal(badge(),null);
}));

test('offer preview hides dropdowns until the gift qualifies or bundle is selected',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const kind of ['gifts','bundles']){
  const module=moduleFor(kind,[rule('a')]);const props=previewProps(module,kind);
  props.selection.groups[0].cards=props.selection.groups[0].cards.map(card=>({...card,eligible:kind==='bundles',checked:false,included:false}));
  await render(OfferPreview,props);assert.equal(document.querySelectorAll('article select').length,0);
  const next={...props,selection:{...props.selection,groups:[{...props.selection.groups[0],cards:props.selection.groups[0].cards.map(card=>({...card,eligible:true,checked:true,included:true}))}]}};
  await render(OfferPreview,next);assert.equal(document.querySelectorAll('article select').length,1);
 }
}));

test('locked gift overlay carries the resolved badge without a duplicate in the product information',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const tiered of [false,true])for(const showInfo of [false,true]){
  const gifts=moduleFor('gifts',[{...rule('a'),label:'{discount_text} {price}'}]);gifts.display={...gifts.display,labelPosition:'below_title',showLockedProductInfo:showInfo};
  if(tiered)gifts.style.desktop.layout.cardLayout='tiered';
  const props={...previewProps(gifts,'gifts'),tierQuantity:tiered?4:undefined};props.translations={'widget.gifts.discount_text':'优惠'};
  props.selection.groups[0].cards=props.selection.groups[0].cards.map(card=>({...card,eligible:false,included:false}));
  await render(OfferPreview,props);
  const lock=document.querySelector('[data-offer-lock]');assert.ok(lock);
  assert.equal(lock.querySelector('[data-offer-lock-badge]')?.textContent,'优惠 $10.00');
  assert.equal(lock.querySelector('[data-offer-lock-badge] del')?.textContent,'$10.00');
  assert.equal(lock.querySelector('[data-offer-lock-text]'),null);
  assert.equal(document.querySelectorAll('article [data-offer-lock-badge]').length,1);
  assert.equal([...document.querySelectorAll('article [class*="inlineBadge"]')].filter(el=>!el.closest('[data-offer-lock]')).length,0);
 }
}));

test('bundle label variables use the resolved discount value independently from savings',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const [type,value,resolved,savings,want] of [['percentage',1000,1000,100,'优惠 $1.00 / 10%'],['fixed_amount',200,300,300,'优惠 $3.00 / $3.00'],['fixed_price',200,300,700,'优惠 $7.00 / $3.00']]){
  const module=moduleFor('bundles',[{...rule('a'),discountType:type,discountValue:value,label:'{discount_text} {saving_amount} / {discount_value}'}]);const props=previewProps(module,'bundles');props.translations={'widget.bundles.discount_text':'优惠'};Object.assign(props.selection.groups[0].cards[0],{discountValue:resolved,savings,potentialSavings:savings});
  await render(OfferPreview,props);assert.equal(document.querySelector('[class*="badge_"]').textContent,want);
 }
}));

test('single-column preview bundle card remains keyboard selectable without a nested checkbox',()=>harness(async({vite,render,click})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');window.HTMLElement.prototype.getBoundingClientRect=()=>({width:180,height:200,left:0,right:180,top:0,bottom:200});const module=moduleFor('bundles',[rule('a')]);module.style.desktop.layout.columns=1;const props=previewProps(module,'bundles');
 function Form(){const [checked,setChecked]=React.useState(false);return React.createElement(OfferPreview,{...props,selection:{...props.selection,select:(_m,_r,v)=>setChecked(v),groups:props.selection.groups.map(g=>({...g,cards:g.cards.map(c=>({...c,checked,included:checked}))}))}});}
 await render(Form,{});const card=()=>document.querySelector('article');assert.equal(Boolean(card().querySelector('input[type="checkbox"]')),false);await act(()=>card().dispatchEvent(new window.KeyboardEvent('keydown',{key:' ',bubbles:true})));assert.equal(card().getAttribute('aria-checked'),'true');await act(()=>card().querySelector('select').dispatchEvent(new window.KeyboardEvent('keydown',{key:' ',bubbles:true})));assert.equal(card().getAttribute('aria-checked'),'true');await click(card());assert.equal(card().getAttribute('aria-checked'),'false');
}));

test('single-column bundle content puts prices after the label and before variant controls',()=>harness(async({vite,render})=>{
 const {OfferPreview}=await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
 for(const labelPosition of ['corner','below_title'])for(const single of [false,true]){
  const bundles=moduleFor('bundles',[rule('a')]);bundles.display.labelPosition=labelPosition;
  bundles.style.desktop.layout={...bundles.style.desktop.layout,cardLayout:'stacked',columns:1};
  if(single)bundles.items[0].allowedVariantIds=['as'];
  const props=previewProps(bundles,'bundles');props.selection.groups[0].cards[0].savings=500;
  if(single) props.selection.groups[0].cards[0].options=[products[0].variants[0]];
  await render(OfferPreview,props);
  const card=document.querySelector('[data-rule-id="a"]'),row=card.querySelector('[data-offer-price-row]');
  const content=card.querySelector('strong').parentElement;
  assert.equal(row.parentElement,content);
  assert.equal(content.firstElementChild.tagName,'STRONG');
  assert.equal(row.previousElementSibling.textContent,labelPosition==='corner'?'Product a':'Gift');
  assert.ok(row.nextElementSibling.matches(single?'[data-offer-variant-value]':'label'));
  assert.equal(Boolean(card.querySelector(':scope > [class*="badge"]')),labelPosition==='corner');
 }
}));

test('reordered module receipts follow cards and empty sold-out groups disappear', () => harness(async ({vite,render,click}) => {
  const {StorefrontWidget} = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const gifts = {...moduleFor('gifts',[rule('a')]), displayOrder:1};
  const bundles = {...moduleFor('bundles',[rule('b')]), displayOrder:0};
  const props = {...base,gifts,bundles,offerPreview:{state:'ready',products},offerCurrencyCode:'USD'};
  await render(StorefrontWidget,props);
  await click(document.querySelector('[data-rule-id="b"] input') ?? document.querySelector('[data-rule-id="b"]'));
  assert.deepEqual([...document.querySelectorAll('[data-offer-receipt-kind]')].map(el=>el.dataset.offerReceiptKind),['bundles','gifts']);
  await render(StorefrontWidget,{...props,offerPreview:{state:'ready',products:products.map(p=>({...p,variants:p.variants.map(v=>({...v,available:false,availability:'sold_out'}))}))}});
  assert.equal(document.querySelectorAll('[data-offer-kind]').length,0);
}));

test('non-primary batches merge by catalog position and retry only temporarily missing variants', () => harness(async ({vite,render}) => {
  const {useOfferPreview} = await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');
  const ids = Array.from({length:16}, (_,i)=>String(999-i));
  const gifts = moduleFor('gifts',[{...rule('a'),allowedVariantIds:ids}]);
  let state;
  const batches=[];
  const fetcher = async (_,opts) => {
    const body = JSON.parse(opts.body);
    const requested = body.selection[0].variantIds;
    batches.push(requested);
    const variants = requested.map(id => {
      const failed = id === '997' && batches.filter(batch=>batch.includes(id)).length === 1;
      return {id, catalogPosition:ids.indexOf(id), available:!failed, availability:'available',
        price:failed ? null : {amountMinor:100,currencyCode:'CAD',currencyDecimals:2},
        unavailableReason:failed ? 'price_unavailable' : undefined};
    });
    return Response.json({...body,version:2,products:[{id:'a',available:true,identityVerified:true,variants}]});
  };
  function Probe(){state=useOfferPreview(gifts,undefined,{locale:'en',marketId:'ca',primary:false,countryCode:'CA',currencyCode:'CAD'},fetcher);return null;}
  await render(Probe,{});
  assert.ok(batches.every(batch=>batch.length <= 6));
  assert.deepEqual(state.products[0].variants.map(v=>v.id),ids);
  await act(async()=>new Promise(resolve=>setTimeout(resolve,1150)));
  assert.deepEqual(batches.at(-1),['997']);
  assert.equal(batches.flat().length,17);
  assert.ok(state.products[0].variants.every(v=>v.price));
}));

test('temporary module request failure offers an independent retry', () => harness(async ({vite,render,click}) => {
  const {useOfferPreview} = await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');
  const {StorefrontWidget} = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  let calls = 0;
  const gifts = moduleFor('gifts',[rule('a')]);
  const fetcher=async(_,opts)=>++calls===1 ? new Response('{}',{status:503}) : Response.json({...JSON.parse(opts.body),version:2,products});
  function Probe(){
    const preview=useOfferPreview(gifts,undefined,{locale:'en'},fetcher);
    return React.createElement(StorefrontWidget,{...base,gifts,offerCurrencyCode:'USD',offerPreview:preview});
  }
  await render(Probe,{});
  const retry=document.querySelector('[data-offer-retry="gifts"]');
  assert.ok(retry);
  await click(retry);
  assert.equal(calls,2);
  assert.equal(document.querySelector('[data-offer-retry]'),null);
  assert.equal(document.querySelector('[data-rule-id="a"]').dataset.included,'true');
}));

test('missing prices stop after two retries and never poll sold-out or unsupported variants', () => harness(async ({vite,render}) => {
  const {useOfferPreview} = await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');
  const gifts = moduleFor('gifts',[{...rule('a'),allowedVariantIds:['retry','sold','unsupported']}]);
  const requests = [], timers = [];
  let state;
  const fetcher = async (_,opts) => {
    const body = JSON.parse(opts.body);
    const ids = body.selection[0].variantIds;
    requests.push(ids);
    const variants = ids.map(id => ({
      id, available:false, availability:id === 'sold' ? 'sold_out' : 'available', price:null,
      unavailableReason:id === 'unsupported' ? 'unsupported_currency' : 'price_unavailable',
    }));
    return Response.json({...body, version:2, products:[{id:'a',identityVerified:true,available:false,variants}]});
  };
  function Probe(){state=useOfferPreview(gifts,undefined,{locale:'en'},fetcher);return null;}
  const timeout = globalThis.setTimeout;
  globalThis.setTimeout = (callback,delay,...args) => delay >= 1000
    ? (timers.push({callback,delay}),{fake:true}) : timeout(callback,delay,...args);
  try {
    await render(Probe,{});
    for (const delay of [1000,2000]) {
      const next = timers.shift();
      assert.equal(next.delay,delay);
      await act(async () => next.callback());
    }
    assert.deepEqual(requests,[['retry','sold','unsupported'],['retry'],['retry']]);
    assert.equal(timers.length,0);
    assert.equal(state.state,'unavailable');
    assert.equal(typeof state.retry,'function');
  } finally { globalThis.setTimeout = timeout; }
}));

test('gift preview respects per-SKU limits and omits incomplete fixed gifts',()=>harness(async({vite,render})=>{
  const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
  const product={...products[0],variants:products[0].variants.map(v=>({...v,inventoryLimit:1}))};
  let selection;
  function Probe({quantity}){
    const gifts=moduleFor('gifts',[{...rule('a'),quantity}]);
    selection=useOfferSelection({gifts,preview:{state:'ready',products:[product]},tiers:base.tiers,mainProductId:'main',mainQuantity:2,currencyCode:'USD'});
    return null;
  }
  await render(Probe,{quantity:2});
  assert.deepEqual(selection.groups[0].cards[0].selected.map(v=>v.id),['as','al']);
  await render(Probe,{quantity:3});
  assert.equal(selection.lines.length,0);
}));

test('preview reserves gift inventory even with bundles first and ignores deleted variants in a fresh catalog',()=>harness(async({vite,render})=>{
  const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
  const gifts={...moduleFor('gifts',[rule('a')]),displayOrder:1};
  const bundles={...moduleFor('bundles',[{...rule('a'),ruleId:'bundle'}]),displayOrder:0};
  let selection;
  function Probe({count}){
    const product={...products[0],variants:products[0].variants.slice(0,count).map(v=>({...v,inventoryLimit:1}))};
    selection=useOfferSelection({gifts,bundles,preview:{state:'ready',products:[product]},tiers:base.tiers,mainProductId:'main',mainQuantity:2,currencyCode:'USD'});
    return null;
  }
  await render(Probe,{count:2});
  assert.equal(selection.groups[0].kind,'bundles');
  assert.deepEqual(selection.groups[0].cards[0].options.map(v=>v.id),['al']);
  await render(Probe,{count:1});
  assert.deepEqual(selection.groups.map(g=>g.kind),['gifts']);
  gifts.items[0].quantity=2;
  await render(Probe,{count:1});
  assert.deepEqual(selection.groups.map(g=>g.kind),['bundles']);
}));

test('only a completed verified preview can hide all removed variants',()=>harness(async({vite,render})=>{
  const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
  const gifts=moduleFor('gifts',[rule('a')]);
  let selection;
  function Probe({state}){
    const product={...products[0],available:false,variants:[]};
    selection=useOfferSelection({gifts,preview:{state,products:[product]},tiers:base.tiers,mainProductId:'main',mainQuantity:2,currencyCode:'USD'});
    return null;
  }
  await render(Probe,{state:'loading'});
  assert.equal(selection.groups.length,1);
  await render(Probe,{state:'ready'});
  assert.equal(selection.groups.length,0);
}));

test('JPY offers remain priced while main slots are empty, and a failed bundle does not remove gift details',()=>harness(async({vite,render,click})=>{
  const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const gifts=moduleFor('gifts',[rule('a')]);
  const bundles=moduleFor('bundles',[{...rule('b'),discountType:'percentage',discountValue:1000}]);
  const quoted=products.map(p=>({...p,variants:p.variants.map(v=>({...v,availability:'available',price:{amountMinor:1500,currencyCode:'JPY',currencyDecimals:0}}))}));
  const {defaultCampaignWidgetConfig}=await vite.ssrLoadModule('/src/prototype/widget-config.ts');
  const campaignConfig=defaultCampaignWidgetConfig();
  campaignConfig.variants.defaultSelection='none';
  campaignConfig.showCartVariantDetails=true;
  const props={...base,gifts,bundles,offerPreview:{state:'ready',products:quoted},
    previewPricing:{state:'loading'},previewMarketId:'jp',offerCurrencyCode:'JPY',
    campaignConfig,config:{...base.config,showSelectors:true}};
  await render(StorefrontWidget,props);
  assert.equal(document.querySelector('[data-offer-discounted]')?.textContent,'¥1,350');
  const input=document.querySelector('[data-rule-id="b"] input');
  await click(input ?? document.querySelector('[data-rule-id="b"]'));
  const broken=quoted.map(p=>p.id==='b'?{...p,variants:p.variants.map(v=>({...v,price:null,available:false}))}:p);
  await render(StorefrontWidget,{...props,offerPreview:{state:'ready',products:broken}});
  assert.ok(document.querySelector('[data-offer-receipt-kind="gifts"]'));
  assert.equal(document.querySelector('[data-offer-receipt-kind="bundles"]'),null);
}));

test('bundle default prefers a priced available variant, retaining explicit choices',()=>harness(async({vite,render})=>{
  const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
  const bundles=moduleFor('bundles',[rule('a')]);
  const product={...products[0],variants:[{...products[0].variants[0],available:false,availability:'available',price:null},products[0].variants[1]]};
  let state;
  function Probe(){
    state=useOfferSelection({bundles,preview:{state:'ready',products:[product]},tiers:base.tiers,mainQuantity:2,currencyCode:'USD'});
    return null;
  }
  await render(Probe,{});
  assert.equal(state.groups[0].cards[0].selected[0].id,'al');
  await act(()=>state.selectVariant('bundles','a',0,'as'));
  assert.equal(state.groups[0].cards[0].selected[0].id,'as');
  assert.equal(state.groups[0].cards[0].ready,false);
}));

test('original option images prefer the first actual sibling image before the product fallback',()=>harness(async({vite,render,click})=>{
  const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const campaignProduct={id:'main',title:'Shirt',imageUrl:'/main.jpg',optionNames:['Color','Size'],variants:['Blue S','Blue L','Red S','Red L','Grey S'].map((v,i)=>({
    id:String(i),price:10,inventory:50,available:true,imageUrl:[0,1,3].includes(i)?'/'+i+'.jpg':null,
    options:v.split(' ').map((value,i)=>({name:i?'Size':'Color',value}))
  }))};
  await render(StorefrontWidget,{...base,campaignProduct,offerCurrencyCode:'EUR',config:{...base.config,showSelectors:true,selectorStyle:'Original variant images'}});
  const image=label=>document.querySelector('button[aria-label="'+label+'"] img')?.getAttribute('src');
  assert.equal(image('Red'),'/3.jpg');
  assert.equal(image('Grey'),'/main.jpg');
  await click(document.querySelector('button[aria-label="L"]'));
  assert.equal(image('Blue'),'/0.jpg');
}));

test('switching markets retains only unpriced metadata and revisiting restores exact session quotes',()=>harness(async({vite,render})=>{
  const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');
  const gifts=moduleFor('gifts',[rule('a')]);
  let state,release;
  const calls=[];
  const fetcher=async(_,opts)=>{
    const body=JSON.parse(opts.body);
    calls.push(body.marketId);
    if(body.marketId==='second')await new Promise(r=>release=r);
    return Response.json({...body,locale:'en',version:2,products:[products[0]]});
  };
  function Probe({marketId,sessionKey='a'}){
    state=useOfferPreview(gifts,undefined,{marketId,sessionKey,locale:'en'},fetcher);
    return null;
  }
  await render(Probe,{marketId:'first'});
  await render(Probe,{marketId:'second'});
  assert.equal(state.products[0]?.title,products[0].title);
  assert.equal(state.products[0]?.variants[0].price,null);
  assert.equal(state.products[0]?.stale,true);
  await act(async()=>release());
  await render(Probe,{marketId:'first'});
  assert.deepEqual(calls,['first','second']);
  assert.ok(state.products[0].variants[0].price);
  await render(Probe,{marketId:'first',sessionKey:'b'});
  assert.equal(calls.length,3);
}));

test('fixed amount tag never relabels the base amount while another market loads',()=>harness(async({vite,render})=>{
  const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const tier={...base.tiers[0],discountType:'fixed_price',discountValue:1000,tag:'TAG {discount_value}',marketOverrides:{jp:{mode:'specified_amount',currencyCode:'JPY',amountMinor:12}}};
  await render(StorefrontWidget,{...base,tiers:[tier],previewMarketId:'jp',offerCurrencyCode:'JPY',previewPricing:{state:'loading',shopCurrencyCode:'USD'}});
  assert.doesNotMatch(document.body.textContent,/TAG ¥1,000/);
}));

test('legacy Intl supports real currency precision without allowing fabricated codes',()=>harness(async({vite})=>{
  const {trustedOfferVariant}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
  const saved=Intl.supportedValuesOf;
  try {
    Intl.supportedValuesOf=undefined;
    const quote=(currencyCode,currencyDecimals)=>trustedOfferVariant({available:true,price:{currencyCode,currencyDecimals,amountMinor:123}});
    assert.equal(quote('KWD',3),true);
    assert.equal(quote('JPY',0),true);
    assert.equal(quote('JPY',2),false);
    assert.equal(quote('ZZZ',2),false);
  } finally {Intl.supportedValuesOf=saved;}
}));

test('first price wave covers multiple large products before their remaining variants',()=>harness(async({vite,render})=>{
  const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');
  const gifts=moduleFor('gifts',['a','b'].map(id=>({...rule(id),allowedVariantIds:Array.from({length:9},(_,i)=>id+i)})));
  const calls=[];
  const fetcher=async(_,opts)=>{
    const body=JSON.parse(opts.body);calls.push(body.selection);
    return Response.json({...body,version:2,products:[]});
  };
  function Probe(){useOfferPreview(gifts,undefined,{locale:'en',marketId:'ca',primary:false,countryCode:'CA',currencyCode:'CAD'},fetcher);return null;}
  await render(Probe,{});
  assert.deepEqual(calls[0].map(x=>x.variantIds),[['a0'],['b0']]);
  const ids=calls.flat().flatMap(s=>s.variantIds);
  assert.equal(ids.length,18);assert.equal(new Set(ids).size,18);
}));

test('loading another country keeps a late selected option visible without borrowing another SKU price',()=>harness(async({vite,render})=>{
  const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');
  const {useOfferSelection}=await vite.ssrLoadModule('/src/prototype/offer-selection.ts');
  const ids=Array.from({length:7},(_,i)=>'a'+i);
  const bundles=moduleFor('bundles',[{...rule('a'),allowedVariantIds:ids}]);
  let state,release;
  const fetcher=async(_,opts)=>{
    const body=JSON.parse(opts.body);
    const requested=body.selection[0].variantIds;
    if(body.marketId==='second' && requested.includes('a6'))await new Promise(r=>release=r);
    const variants=requested.map(id=>({...products[0].variants[0],id,catalogPosition:ids.indexOf(id)}));
    return Response.json({...body,version:2,products:[{...products[0],variants}]});
  };
  function Probe({marketId}){
    const preview=useOfferPreview(undefined,bundles,{locale:'en',marketId,sessionKey:'s',primary:false,currencyCode:'USD'},fetcher);
    state=useOfferSelection({bundles,preview,tiers:base.tiers,mainQuantity:2,currencyCode:'USD'});
    return null;
  }
  const card=()=>state.groups[0].cards[0];
  await render(Probe,{marketId:'first'});
  await act(()=>state.selectVariant('bundles','a',0,'a6'));
  await render(Probe,{marketId:'second'});
  assert.equal(card().selected[0]?.id,'a6');
  assert.equal(card().selected[0]?.price,null);
  assert.equal(card().ready,false);
  await act(async()=>release());
  assert.equal(card().selected[0].id,'a6');
  assert.equal(card().ready,true);
}));

test('gift preview falls back per unit for missing, zero and incompatible compare-at values', () => harness(async ({ vite, render }) => {
  const { OfferPreview } = await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
  const gifts = moduleFor('gifts', [{...rule('a'), quantity: 2, label: '{original_price} {price}'}]);
  const money = (amountMinor, currencyCode = 'USD', currencyDecimals = 2) => ({ amountMinor, currencyCode, currencyDecimals });
  for (const compareAtPrice of [money(0), null, money(500), money(3000, 'EUR'), money(3000, 'USD', 3)]) {
    const props = previewProps(gifts, 'gifts');
    const card = props.selection.groups[0].cards[0];
    card.selected = [
      {...products[0].variants[0], compareAtPrice: money(1500)},
      {...products[0].variants[1], compareAtPrice},
    ];
    card.original = 3000;
    await render(OfferPreview, props);
    const badge = document.querySelector('[class*="badge_"]');
    assert.deepEqual([...badge.querySelectorAll('del')].map(n => n.textContent), ['$35.00', '$30.00']);
  }
}));
