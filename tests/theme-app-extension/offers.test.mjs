import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setupOffers,offerCampaign,offerMarkup,digest,rule,changeOfferSelection } from './helpers/offer-fixture.mjs';
import { renderOs21,os21Context } from './helpers/os21-fixture.mjs';

test('native block negotiates v2 and includes cumulative immutable gifts, with multiple cancelable bundles', async () => {
  const h=setupOffers(); await h.theme.mountBlock(h.block);
  assert.equal(new URL(h.calls[0].url).searchParams.get('clientFeatures'),'gift-bundles-v1');
  assert.equal(h.block.querySelectorAll('[data-offer-role="gift"][data-included="true"]').length,2);
  assert.equal(h.block.querySelectorAll('[data-offer-role="gift"] input[type="checkbox"]').length,0);
  assert.equal(h.block.querySelector('[data-check-cart]'),null,'no extra cart-check control is rendered');
  changeOfferSelection(h,'c');
  changeOfferSelection(h,'d');
  assert.equal(h.block.querySelectorAll('[data-offer-role="bundle"][data-included="true"]').length,2);
  assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$60.00');
  h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();
  assert.equal(h.block.querySelectorAll('[data-offer-role="gift"][data-included="true"]').length,1);
  assert.equal(h.calls.length,1,'no accessory network transport');
});
test('native accessory nodes cannot contaminate main variants; missing price and foreign digest preserve main add', async () => {
  for (const change of [s=>s.replace('data-digest="'+digest+'"','data-digest="'+'b'.repeat(64)+'"'), s=>s.replaceAll('data-price="2000"','data-price=""').replaceAll('data-price="4000"','data-price=""')]) {
    const h=setupOffers({markup:change(offerMarkup())});
    assert.equal(h.theme.readCatalog(h.block).variants.length,1);
    await h.theme.mountBlock(h.block);
    assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
    assert.equal(h.block.querySelectorAll('[data-offer-role="gift"][data-included="true"]').length,0);
  }
});
test('variant slots and selected bundle rules survive resize and revised matching campaign', async () => {
  const h=setupOffers(); await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  const select=h.block.querySelector('[data-offer-rule="c"] select'); Array.from(select.options).forEach(option=>option.selected=option.value==='v-c-2'); select.dispatchEvent(new h.window.Event('change'));
  h.resize();
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="c"] select').value,'v-c-2');
  const next=offerCampaign(); next.revision=4; next.bundles.items.reverse();
  await h.theme.mountBlock(h.block,async()=>({ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:next})}));
  assert.equal(h.block.querySelector('[data-offer-rule="c"] select').value,'v-c-2');
});
test('huge gift remains unavailable while valid historical bundle quantity becomes one', async () => {
  const campaign=offerCampaign(); campaign.gifts.items[0].quantity=4294967296;campaign.bundles.items[0].quantity=4294967296;
  const h=setupOffers({campaign}); await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'false');
  changeOfferSelection(h,'c');
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="c"] input[type="number"]'),null);
  assert.equal(h.block.querySelectorAll('[data-offer-rule="c"] select').length,1);
  assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
});
test('legacy and disabled offers do not request accessory scripts/catalog or add accessory UI', async () => {
  const campaign=offerCampaign(); campaign.gifts.enabled=false; campaign.bundles.enabled=false;
  const h=setupOffers({campaign,response:{campaign}}); await h.theme.mountBlock(h.block);
  assert.equal(h.calls.length,1); assert.equal(h.block.querySelector('[data-offer-role]'),null);
});
test('composite cart submits one flat hidden-property batch and confirms by exact role identity only', async () => {
  const h=setupOffers(); await h.theme.mountBlock(h.block);
  const items=h.theme.buildCompositeItems([{id:'v-main',quantity:4}], [{id:'v-a',quantity:1,role:'gift',ruleId:'a',productId:'p-a',handle:'p-a'}], {campaignId:'offers',productId:'main',productHandle:'main-handle',context:'ctx'});
  assert.equal(items.length,2);
  for (const item of items) for (const p of item.properties) {
    assert.equal(p.type,'text');assert.equal(p.roleVisibility,p.name==='Gift Source'?'merchant':'none');
    assert.equal(Object.hasOwn(p,'show'),false,'mutually exclusive visibility inputs must not be sent together');
  }
  let posts=0,reads=0;
  const result=await h.theme.addComposite(items,async(url,init)=>{assert.equal(url,'/cart/add');posts++; const body=JSON.parse(init.body);assert.equal(body.items.length,2);assert.equal(body.items[0].item_components,undefined); throw Error('timeout');},async()=>{reads++; return {items:reads===1 ? [] : [{id:'v-main',quantity:4,properties:items[0].properties},{id:'v-a',quantity:1,properties:null}]};});
  assert.equal(posts,1);assert.equal(reads,2);assert.equal(result.status,'uncertain');
});
test('composite add accepts equivalent hidden visibility defaults in the platform response',async()=>{
  const {theme}=setupOffers();
  const items=theme.buildCompositeItems([{id:'main-v',quantity:2}],[{id:'gift-v',quantity:1,role:'gift',ruleId:'a',productId:'gift-p'}],{campaignId:'offers',productId:'main',context:'ctx'});
  let posts=0;
  const result=await theme.addComposite(items,async(url,init)=>{
    assert.equal(url,'/cart/add');posts++;
    const sent=JSON.parse(init.body).items;
    for(const item of sent)for(const p of item.properties)assert.equal(Object.hasOwn(p,'show'),false);
    return {ok:true,json:async()=>({items:sent.map(item=>({...item,properties:item.properties.map(p=>({...p,show:false}))}))})};
  },async()=>({items:[]}));
  assert.equal(result.status,'added');assert.equal(posts,1);
});
test('visibility normalization rejects differently visible or invalid cart lines',async()=>{
  const {theme}=setupOffers();
  const items=theme.buildCompositeItems([{id:'main-v',quantity:1}],[{id:'gift-v',quantity:1,role:'gift',ruleId:'a',productId:'gift-p'}],{campaignId:'offers',productId:'main',context:'ctx'});
  for(const roleVisibility of ['customer','merchant','all','invalid']){
    const visible=items.map(item=>({...item,properties:item.properties.map(p=>({...p,roleVisibility}))}));
    let reads=0;
    const result=await theme.addComposite(items,async()=>({ok:true,json:async()=>({items:visible})}),async()=>({items:++reads===1?[]:visible}));
    assert.equal(result.status,'uncertain',roleVisibility);
  }
});

test('v2 capability, native context, exact digest/whitelist and explicit availability are required independently', async () => {
  for (const mutate of [
    c=>c.offerCapability.functionVerified=false,
    c=>c.catalogSource='https://foreign.invalid/products',
    c=>c.catalogIndex.namespace='foreign',
    c=>c.gifts.items[0].allowedVariantIds=['forged'],
  ]) {
    const campaign=offerCampaign(),markup=offerMarkup(campaign);mutate(campaign);
    const h=setupOffers({campaign,markup});await h.theme.mountBlock(h.block);
    assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'false');
    assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);assert.equal(h.calls.length,1);
  }
  for (const markup of [offerMarkup().replace('data-offer-native-catalog data-currency="USD"','data-offer-native-catalog data-currency="JPY"'),offerMarkup().replaceAll('data-available="true"','data-available="unknown"').replace('data-price="1000" data-available="unknown"','data-price="1000" data-available="true"')]) {
    const h=setupOffers({markup});await h.theme.mountBlock(h.block);
    assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'false');assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
  }
});
test('exact native money distinguishes SLine hundredths from Handlebars currency subunits',()=>{
  const {theme}=setupOffers();
  for(const [value,currency,version,expected] of [['1999','USD','3',1999],['12300','JPY','3',123],['123','JPY','2.1',123],['123.5','JPY','3',null],['','USD','3',null],['900719925474099312345','USD','3',null],['0','USD','3',0],['10','ZZZ','3',null]]) assert.equal(theme.nativePriceMinor(value,currency,version),expected);
});
test('OS2.1 native template preloads lower scheduled candidates, filters product scope, deduplicates and bounds 20 handles',()=>{
  const context=structuredClone(os21Context),lookups=[];
  context.all_products=new Proxy({}, {get(_,handle){lookups.push(handle);return {id:handle,handle,title:handle,variants:[{id:`v-${handle}`,title:'S',price:1200,available:true}]};}});
  const entry=(campaignId,scope,handles)=>({campaignId,digest,scope,startsAt:'2099-01-01T00:00:00Z',products:handles.map(handle=>({id:handle,handle,variantIds:[`v-${handle}`]}))});
  context.shop.metafields={qb_test_offers:{catalog_v1:{value:{version:1,entries:[
    entry('irrelevant',{kind:'products',productIds:['other']},['irrelevant']),
    entry('lower',{kind:'all'},['lower','shared']),
    entry('future',{kind:'products',productIds:[context.product.id]},['higher','shared']),
    entry('excluded',{kind:'all',excludedProductIds:[context.product.id]},['excluded']),
    entry('many',{kind:'collections',collectionIds:['unknown-complete-membership']},Array.from({length:25},(_,i)=>`extra-${i}`)),
  ]}}}};
  const {block}=setupOffers({markup:renderOs21(context)});
  assert.equal(lookups[0],'higher');assert.equal(lookups.filter(id=>id==='shared').length,1);assert.equal(lookups.length,20);
  assert.equal(lookups.includes('irrelevant'),false);assert.equal(lookups.includes('excluded'),false);
  assert.ok(block.querySelector('[data-offer-entry="lower"]'),'future higher priority cannot suppress lower preload');
  assert.equal(block.querySelectorAll('[data-offer-product]').length,20);
});
test('OS2.1 rendered index resolves a native gift through nested scopes and mounts its title and price',async()=>{
  const context=structuredClone(os21Context),campaign=offerCampaign();
  context.product.id='main';campaign.gifts.items=[{...rule('a'),label:'{price}'}];campaign.bundles.enabled=false;
  context.all_products={'gift-handle':{id:'p-a',handle:'gift-handle',title:'Native gift T-shirt',featured_image:'//cdn.example.com/gift.jpg',variants:[
    {id:'v-a',title:'S',price:2000,available:true},
    {id:'v-a-2',title:'L',price:4000,available:false},
  ]}};
  context.shop.metafields={qb_test_offers:{catalog_v1:{value:{version:1,entries:[{
    campaignId:'offers',digest,scope:{kind:'products',productIds:['main'],excludedProductIds:['p-a']},
    products:[{id:'p-a',handle:'gift-handle',variantIds:['v-a','v-a-2']}],
  }]}}}};
  const h=setupOffers({campaign,markup:renderOs21(context)});
  assert.equal(h.block.querySelector('[data-offer-product="p-a"]')?.dataset.title,'Native gift T-shirt');
  await h.theme.mountBlock(h.block);
  const card=h.block.querySelector('[data-offer-rule="a"]');
  assert.equal(card?.dataset.included,'true');
  assert.equal(card.querySelector('.qb-offer-title').textContent,'Native gift T-shirt');
  assert.equal(card.querySelector('img')?.getAttribute('src'),'https://cdn.example.com/gift.jpg');
  assert.match(card.textContent,/\$20\.00/);
  assert.doesNotMatch(card.textContent,/Unavailable/);
  assert.equal(card.querySelectorAll('select').length,0,'sold out variant is not selectable');
  assert.equal(card.querySelector('[data-offer-variant-value]').textContent,'S');
});
test('timeout can confirm complete exact composite identities, and never retries a POST',async()=>{
  const {theme}=setupOffers();const items=theme.buildCompositeItems([{id:'main-v',quantity:4}],[{id:'gift-v',quantity:1,role:'gift',ruleId:'a',productId:'gift-p'}],{campaignId:'offers',productId:'main',context:'ctx'});
  let reads=0,posts=0;
  const result=await theme.addComposite(items,async()=>{posts++;throw Error('timeout');},async()=>({items:++reads===1?[]:items.map((item,i)=>({...item,key:`actual-${i}`}))}));
  assert.equal(result.status,'added');assert.equal(result.cartResponse.items[1].key,'actual-1');assert.equal(posts,1);assert.equal(reads,2);
});
test('theme events use actual accessory product/handle and exact property line key',async()=>{
  const {theme}=setupOffers();const items=theme.buildCompositeItems([{id:'main-v',quantity:2}],[{id:'gift-v',quantity:1,role:'gift',ruleId:'a',productId:'gift-p',handle:'gift-handle'}],{campaignId:'offers',productId:'main',productHandle:'main-handle',context:'ctx'});
  const events=[];const host={themeEventCenter:{dispatch:e=>events.push(e)},ThemeEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}}};
  await theme.notifyThemeCartUpdated(items,{productId:'main',productHandle:'main-handle',cartResponse:{items:[{id:'gift-v',key:'normal-gift',properties:null},...items.map((item,i)=>({...item,key:`actual-${i}`}))]}},host);
  const gift=events.find(e=>e.type==='variant:added'&&e.detail.variantId==='gift-v');
  assert.equal(gift.detail.productId,'gift-p');assert.equal(gift.detail.productHandle,'gift-handle');assert.equal(gift.detail.lineItemKey,'actual-1');
});
test('single bundles preserve empty, canceled, ineligible and unavailable intentional choices without paid substitution',async()=>{
  const campaign=offerCampaign();campaign.bundles.selectionMode='single';campaign.bundles.items[1].discountValue=7500;campaign.bundles.items[0].trigger.quantity=3;
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  const included=()=>Array.from(h.block.querySelectorAll('[data-offer-role="bundle"][data-included="true"]'),n=>n.dataset.offerRule);
  assert.deepEqual(included(),[],'initial mount cannot opt into a paid item');
  changeOfferSelection(h,'c');
  assert.deepEqual(included(),['c'],'larger saving on unchosen d cannot replace c');
  h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();
  assert.deepEqual(included(),[],'eligible but unchosen d cannot replace now-ineligible c');
  h.block.querySelector('[data-tier-id="t4"] .qb-tier-header').click();
  assert.deepEqual(included(),['c'],'chosen rule survives temporary ineligibility');
  const unavailable=structuredClone(campaign);unavailable.revision++;unavailable.marketId="local";unavailable.bundles.items[0].marketOverrides={local:{mode:"specified_amount",currencyCode:"JPY",amountMinor:1}};
  await h.theme.mountBlock(h.block,async()=>({ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:unavailable})}));

  assert.deepEqual(included(),[],'unavailable c cannot substitute ready d');h.resize();assert.deepEqual(included(),[]);
  const next=structuredClone(campaign);next.revision++;next.bundles.items=next.bundles.items.filter(r=>r.ruleId!=='c');
  await h.theme.mountBlock(h.block,async()=>({ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:next})}));
  assert.deepEqual(included(),[],'deleted chosen rule leaves empty selection');
  changeOfferSelection(h,'d');assert.deepEqual(included(),['d']);
  changeOfferSelection(h,'d');h.resize();assert.deepEqual(included(),[]);
});
test('single bundle monetary fallback considers only anomalous explicitly selected rules',async()=>{
  const campaign=offerCampaign();campaign.bundles.items[1].discountValue=7500;
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');changeOfferSelection(h,'d');
  const next=structuredClone(campaign);next.revision++;next.bundles.selectionMode='single';
  await h.theme.mountBlock(h.block,async()=>({ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:next})}));
  assert.equal(h.block.querySelector('[data-offer-rule="d"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'false');
});
test('current main product is filtered from offers while other gifts and bundles still qualify',async()=>{
 for(const missingNative of [false,true]) {
  const campaign=offerCampaign();
  const h=setupOffers({campaign,markup:offerMarkup(campaign).replace('data-product-id="main"','data-product-id="p-a"').replace(missingNative?'data-offer-product="p-a"':'NO-MATCH','data-offer-product="absent"')});await h.theme.mountBlock(h.block);
  assert.ok(!h.block.querySelector('[data-offer-rule="a"]'));
  assert.equal(h.block.querySelector('[data-offer-rule="b"]').dataset.included,'true');
  changeOfferSelection(h,'c');assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  assert.ok(h.block.querySelectorAll('.qb-offer-receipt').length>0);
 }
});
test('disabled retained accessory config does not exclude its Product from main qualification',async()=>{
  const campaign=offerCampaign();campaign.gifts.enabled=false;
  const h=setupOffers({campaign,markup:offerMarkup(campaign).replace('data-product-id="main"','data-product-id="p-a"')});await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$50.00');
});
const flushCart=()=>new Promise(resolve=>setImmediate(resolve));
test('unresolved composite transaction survives render, forced click, lifecycle, revision and read-only checks',async()=>{
  let posts=0,reads=0,confirmed=false,posted;
  const campaign=offerCampaign();
  const fetcher=async(url,init)=>{
    if(url==='/cart/add'){posts++;posted=JSON.parse(init.body).items;throw Error('ambiguous write');}
    if(url==='/api/carts/ajax-cart'){reads++;return {ok:true,json:async()=>({items:confirmed?posted:[]})};}
    return {ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign})};
  };
  const h=setupOffers({fetcher}),lifecycle={};await h.theme.mountBlock(h.block,fetcher,lifecycle);
  h.block.querySelector('[data-add-bundle]').click();await flushCart();
  assert.equal(posts,1);assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false,'existing action can perform a read-only check');
  h.resize();assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
  h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
  const forceClick=()=>{const b=h.block.querySelector('[data-add-bundle]');b.disabled=false;b.dispatchEvent(new h.window.Event('click'));};
  forceClick();await flushCart();assert.equal(posts,1,'handler checks persistent lock');
  lifecycle.disposed=true;lifecycle.cleanup();h.block.remove();h.document.append(h.block);lifecycle.disposed=false;lifecycle.resume();
  assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
  campaign.revision++;campaign.gifts.enabled=false;campaign.bundles.enabled=false;await h.theme.mountBlock(h.block,fetcher);
  assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false,'disabled-offer revision retains a read-only action for the original transaction');
  assert.match(h.block.querySelector('.qb-status').textContent,/confirm/);
  assert.equal(h.block.querySelector('[data-check-cart]'),null,'no standalone check cart button');
  const check=h.block.querySelector('[data-add-bundle]');assert.match(check.textContent,/Check cart/);
  check.click();await flushCart();assert.match(h.block.querySelector('.qb-status').textContent,/confirm/,'empty cart snapshot is not proof write failed');
  assert.equal(posts,1);assert.equal(reads,4);
  confirmed=true;h.block.querySelector('[data-add-bundle]').click();await flushCart();
  assert.equal(posts,1,'resolution never reissues POST');assert.equal(reads,5);
  assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false,'exact confirmed transaction clears lock');
  assert.doesNotMatch(h.block.querySelector('[data-add-bundle]').textContent,/Check cart/);
});
test('pending composite write is locked across remount before ambiguous response arrives',async()=>{
  let posts=0,rejectPost;
  const campaign=offerCampaign();
  const fetcher=async(url,init)=>{
    if(url==='/cart/add'){posts++;return new Promise((_,reject)=>rejectPost=reject);}
    if(url==='/api/carts/ajax-cart')return {ok:true,json:async()=>({items:[]})};
    return {ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign})};
  };
  const h=setupOffers({fetcher});await h.theme.mountBlock(h.block,fetcher);h.block.querySelector('[data-add-bundle]').click();await flushCart();
  campaign.revision++;await h.theme.mountBlock(h.block,fetcher);
  assert.equal(h.block.querySelector('[data-add-bundle]').disabled,true);
  h.block.querySelector('[data-add-bundle]').dispatchEvent(new h.window.Event('click'));assert.equal(posts,1);
  rejectPost(Error('timeout'));await flushCart();
  assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
  assert.equal(h.block.querySelector('[data-check-cart]'),null);
});
test('stale locale response is discarded and independent simultaneous blocks deduplicate negotiation',async()=>{
  let resolve,calls=0;const promise=new Promise(r=>resolve=r);
  const h=setupOffers({fetcher:()=>{calls++;return promise;}});
  const second=h.block.cloneNode(true);h.document.append(second);
  const a=h.theme.mountBlock(h.block),b=h.theme.mountBlock(second);
  h.block.dataset.locale='fr';
  resolve({ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:offerCampaign()})});await Promise.all([a,b]);
  assert.equal(calls,1);assert.equal(h.block.hidden,true);assert.equal(second.hidden,false);
});
test('revision resets only removed invalid rule slots and retains valid shopper choices',async()=>{
  const h=setupOffers();await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  const next=offerCampaign();next.revision++;next.bundles.items[0].allowedVariantIds=['v-c-2'];
  await h.theme.mountBlock(h.block,async()=>({ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:next})}));
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="c"] select'),null);
  assert.equal(h.block.querySelector('[data-offer-rule="c"] [data-offer-variant-value]').textContent,'L');
});
test('unsafe aggregate accessories are visibly unavailable and huge main tier cannot allocate or silently change quantity',async()=>{
  const campaign=offerCampaign(),h=setupOffers({campaign,markup:offerMarkup(campaign).replaceAll('data-price="2000"','data-price="5000000000000000"')});
  await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelectorAll('[data-offer-role="gift"][data-included="true"]').length,0);
  assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$40.00');
  const huge=offerCampaign();huge.tiers[2].quantity=4294967296;
  const h2=setupOffers({campaign:huge});await h2.theme.mountBlock(h2.block);
  assert.ok(h2.block.querySelector('[data-tier-id="t4"]'));
  assert.equal(h2.block.querySelector('[data-add-bundle]').disabled,true);
  assert.ok(h2.block.querySelector('[data-add-bundle]').textContent.includes('4294967296'));
});
test('a hanging composite POST reaches an uncertain result after its deadline with read-only confirmation',async()=>{
  const timers=[];const {theme}=setupOffers({timers:{setTimeout(fn){timers.push(fn);return fn;},clearTimeout(fn){const index=timers.indexOf(fn);if(index>=0)timers.splice(index,1);}}});
  const items=theme.buildCompositeItems([{id:'main-v',quantity:1}],[],{campaignId:'offers',productId:'main',context:'ctx'});
  let posts=0,reads=0;
  const pending=theme.addComposite(items,()=>{posts++;return new Promise(()=>{});},async()=>{reads++;return {items:[]};});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(timers.length,1,'a POST deadline is armed');timers.shift()();
  const result=await pending;assert.equal(result.status,'uncertain');assert.equal(posts,1);assert.equal(reads,2);
});
test('native checkboxes expose localized Product identity and gift status is absent in French',async()=>{
  const markup=offerMarkup().replaceAll('data-locale="en"','data-locale="fr"').replace('<div data-offer-native-catalog','<span data-qb-copy="widget.offer_included" hidden>Inclus</span><span data-qb-copy="widget.offer_select" hidden>Sélectionner</span><div data-offer-native-catalog');
  const h=setupOffers({markup});await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelector('[data-offer-rule="c"] [data-offer-select]').getAttribute('aria-label'),'Product c');
  changeOfferSelection(h,'c');
  assert.equal(h.block.querySelector('[data-offer-rule="c"] [data-offer-select]').checked,true);
  assert.doesNotMatch(h.block.querySelector('[data-offer-module="gifts"]').textContent,/Inclus|Included/);
  const receipt=h.block.querySelectorAll('.qb-offer-receipt');
  assert.equal(receipt.length,3);assert.doesNotMatch(Array.from(receipt,row=>row.textContent).join(' '),/gift:|bundle:/);
  assert.equal(receipt[0].dataset.offerRole,'gift');assert.equal(receipt[2].dataset.offerRole,'bundle');
});

test('native fixed-one checkboxes include locked and disabled cards without duplicate toggle controls',async()=>{
 const campaign=offerCampaign();campaign.bundles.items[0].quantity=3;campaign.bundles.items[0].trigger.quantity=5;campaign.tiers.push({tierId:'t6',quantity:6,discountType:'none'});
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const card=()=>h.block.querySelector('[data-offer-rule="c"]'),input=()=>card().querySelector('[data-offer-select]');
 assert.equal(input()?.type,'checkbox');assert.equal(input().checked,false);assert.equal(input().disabled,true);assert.match(input().getAttribute('aria-label'),/Product c/);assert.ok(card().querySelector('.qb-offer-lock'));assert.equal(card().querySelector('input[type="number"]'),null);assert.equal(card().querySelectorAll('select').length,0);
 card().querySelector('.qb-offer-lock').click();assert.equal(card().dataset.included,'true');assert.equal(card().querySelectorAll('select').length,1);
 input().checked=false;input().dispatchEvent(new h.window.Event('change'));assert.equal(card().dataset.included,'false');
 assert.doesNotMatch(h.block.querySelector('[data-offer-module="gifts"]').textContent,/Included/);
 const unavailable=setupOffers({markup:offerMarkup().replaceAll('data-available="true"','data-available="unknown"')});await unavailable.theme.mountBlock(unavailable.block);assert.equal(unavailable.block.querySelector('[data-offer-select]').disabled,true);
});

test('self-filtered accessory product keeps its main tier savings',async()=>{
 const campaign=offerCampaign();campaign.gifts.items[0].productId='main';campaign.tiers.forEach(t=>{t.discountType='percentage';t.discountValue=5000;});const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 assert.equal(h.block.querySelector('[data-tier-id="t2"] .qb-tier-price').textContent,'$10.00');assert.ok(!h.block.querySelector('[data-offer-rule="a"]'));
});
test('theme carousel nested select arrows stay native and buttons track scroll boundaries',async()=>{
 const campaign=offerCampaign();campaign.bundles.style.desktop.layout.mode='carousel';const h=setupOffers({campaign});await h.theme.mountBlock(h.block);changeOfferSelection(h,'c');
 const section=h.block.querySelector('[data-offer-module="bundles"]'),grid=section.querySelector('.qb-offer-grid');
 const select=grid.querySelector('select'),event=new h.window.Event('keydown',{bubbles:true,cancelable:true});Object.defineProperty(event,'key',{value:'ArrowRight'});select.dispatchEvent(event);assert.equal(event.defaultPrevented,false);
 Object.defineProperties(grid,{clientWidth:{value:300},scrollWidth:{value:900},scrollLeft:{value:0,writable:true}});grid.dispatchEvent(new h.window.Event('scroll'));const buttons=section.querySelectorAll('.qb-offer-nav button');assert.equal(buttons[0].disabled,true);assert.equal(buttons[1].disabled,false);
 grid.scrollLeft=600;grid.dispatchEvent(new h.window.Event('scroll'));assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);
});

test('native bundle cards show the Product title once and label the checkbox accessibly',async()=>{
 const h=setupOffers();await h.theme.mountBlock(h.block);
 const card=h.block.querySelector('[data-offer-rule="c"]');
 assert.equal(card.textContent.split('Product c').length-1,1);
 assert.equal(card.querySelector('.qb-offer-product .qb-offer-title')?.textContent,'Product c');
 assert.equal(card.querySelector('[data-offer-select]').getAttribute('aria-label'),'Product c');
 assert.equal(!!card.querySelector('select'),false);
 assert.equal(card.querySelector('[data-offer-select]').checked,false);
 changeOfferSelection(h,'c');assert.ok(h.block.querySelector('[data-offer-rule="c"] select').classList.contains('qb-select'));
});

test('native filters confirmed soldout variants and defaults to the first available allowed variant',async()=>{
 const h=setupOffers({markup:offerMarkup().replace('data-offer-variant="v-c" data-title="S" data-price="2000" data-available="true"','data-offer-variant="v-c" data-title="S" data-price="2000" data-available="false"')});
 await h.theme.mountBlock(h.block);changeOfferSelection(h,'c');
 const card=h.block.querySelector('[data-offer-rule="c"]');
 assert.equal(card.querySelector('[data-offer-variant-value]').textContent,'L');
 assert.equal(card.querySelector('select'),null);
 assert.equal(card.dataset.included,'true');
 h.block.querySelector('[data-add-bundle]').click();await flushCart();
 const items=JSON.parse(h.calls.find(call=>call.url==='/cart/add').init.body).items;
 assert.deepEqual(items.filter(item=>item.id.startsWith('v-c')).map(item=>item.id),['v-c-2']);
});

test('native saved variant becoming soldout falls back while preserving an explicit bundle selection',async()=>{
 const h=setupOffers();await h.theme.mountBlock(h.block);changeOfferSelection(h,'c');
 h.setNativeAvailability('p-c','v-c',false);
 const next=offerCampaign();next.revision++;
 await h.theme.mountBlock(h.block,async(url,init)=>{
   h.calls.push({url,init});
   return {ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign:next})};
 });
 const card=h.block.querySelector('[data-offer-rule="c"]');
 assert.equal(card.querySelector('select'),null);
 assert.equal(card.querySelector('[data-offer-variant-value]').textContent,'L');
 assert.equal(card.dataset.included,'true');
 h.block.querySelector('[data-add-bundle]').click();await flushCart();
 const items=JSON.parse(h.calls.find(call=>call.url==='/cart/add').init.body).items;
 assert.deepEqual(items.filter(item=>item.id.startsWith('v-c')).map(item=>item.id),['v-c-2']);
});

test('native hides only wholly confirmed soldout Products and retains unknown or unpriced Products unavailable',async()=>{
 for(const status of ['false','unknown','missing-price']) {
   const h=setupOffers();
   for(const node of h.block.querySelectorAll('[data-offer-product="p-c"] [data-offer-variant]')) {
     if(status==='missing-price')node.dataset.price='';else node.dataset.available=status;
   }
   await h.theme.mountBlock(h.block);
   const card=h.block.querySelector('[data-offer-rule="c"]');
   if(status==='false'){assert.equal(!!card,false);continue;}
   assert.ok(card);assert.equal(card.dataset.included,'false');assert.equal(card.querySelector('[data-offer-select]').disabled,true);
   assert.ok(card.querySelector('.qb-offer-state'));assert.equal(card.querySelector('.qb-offer-prices'),null);
   h.block.querySelector('[data-add-bundle]').click();await flushCart();
   const post=h.calls.find(c=>c.url==='/cart/add');
   assert.ok(post);assert.equal(JSON.parse(post.init.body).items.some(i=>i.id==='v-c'||i.id==='v-c-2'),false);
 }
});

test('native module typography colors badges and layout remain independent from carousel mode',async()=>{
 const campaign=offerCampaign(),style=campaign.bundles.style.desktop;
 style.layout.cardLayout='list';style.layout.mode='carousel';
 style.typography={sectionTitle:{sizePx:21,weight:700},title:{sizePx:18,weight:500},badge:{sizePx:13,weight:800}};
 style.colors={sectionTitle:'#112233',title:'#223344',text:'#334455',background:'#ddeeff',badgeText:'#ffffff',badgeBackground:'#556677'};
 campaign.bundles.items[0].label='Recommended';campaign.bundles.items[1].label='Save more';campaign.bundles.display={...campaign.bundles.display,labelPosition:'below_title'};
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const section=h.block.querySelector('[data-offer-module="bundles"]'),grid=section?.querySelector('.qb-offer-grid');
 assert.ok(grid);assert.equal(grid.dataset.cardLayout,'list');assert.ok(grid.classList.contains('qb-offer-carousel'));assert.equal(grid.style.getPropertyValue('--qb-offer-columns'),'1');
 for(const [name,value] of [['section-title-size','21px'],['section-title-weight','700'],['title-size','18px'],['title-weight','500'],['badge-size','13px'],['badge-weight','800'],['section-title-color','#112233'],['title-color','#223344'],['text','#334455'],['background','#ddeeff'],['badge-text','#ffffff'],['badge-background','#556677']])assert.equal(section.style.getPropertyValue('--qb-offer-'+name),value,name);
 assert.equal(section.querySelectorAll('.qb-offer-label-below.qb-badge').length,2);
 const below=section.querySelector('[data-offer-rule="d"]');assert.ok(below.textContent.indexOf('Save more')>below.textContent.indexOf('Product d'));
 h.resize();assert.equal(h.block.querySelector('[data-offer-module="bundles"] .qb-offer-grid').dataset.cardLayout,'stacked');
});

test('native legacy columns infer card layout and narrow width lowers columns without changing layout mode',async()=>{
 for(const [columns,layout] of [[1,'stacked'],[2,'grid'],[3,'horizontal']]) {
  const campaign=offerCampaign();campaign.bundles.style.desktop.layout.columns=columns;
  const h=setupOffers({campaign});h.block.getBoundingClientRect=()=>({width:180});await h.theme.mountBlock(h.block);
  const grid=h.block.querySelector('[data-offer-module="bundles"] .qb-offer-grid');assert.equal(grid.dataset.cardLayout,layout);assert.equal(grid.style.getPropertyValue('--qb-offer-columns'),'1');assert.equal(grid.classList.contains('qb-offer-carousel'),false);
 }
});

test('partial pricing defaults to a priced SKU and ignores an invalid change without losing the dropdown', async () => {
  const markup = offerMarkup().replace('data-price="2000" data-available="true"></span><span data-offer-variant="v-c-2"', 'data-price="" data-available="true"></span><span data-offer-variant="v-c-2"');
  const h = setupOffers({markup});
  await h.theme.mountBlock(h.block);
  changeOfferSelection(h, 'c');
  const card = () => h.block.querySelector('[data-offer-rule="c"]');
  assert.equal(card().dataset.included, 'true');
  const select = card().querySelector('select');
  assert.equal(select.querySelector('[value="v-c"]').disabled, true);
  assert.equal(select.querySelector('[value="v-c-2"]').selected, true);
  Object.defineProperty(select, 'value', { value: 'v-c' });
  select.dispatchEvent(new h.window.Event('change', { bubbles: true }));
  assert.ok(card().querySelector('select'));
  assert.equal(card().dataset.included, 'true');
});

test('explicit auto conversion works in the same currency or at zero, never assumes a foreign rate', async () => {
  for (const [shop, value, included] of [['USD',500,true],['CAD',0,true],['CAD',500,false]]) {
    const campaign = offerCampaign();
    campaign.marketId = 'm';
    Object.assign(campaign.bundles.items[0], {discountType:'fixed_price', discountValue:value, marketOverrides:{m:{mode:'auto_convert'}}});
    const h = setupOffers({campaign, markup:offerMarkup(campaign).replaceAll('data-shop-currency="USD"', 'data-shop-currency="'+shop+'"')});
    await h.theme.mountBlock(h.block);
    changeOfferSelection(h,'c');
    assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,String(included));
    if (included) assert.ok(h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"]').textContent.includes(value?'$5.00':'$0.00'));
  }
});

test('OS2.1 image errors fall back to the main image, then to the option name', async () => {
  const context = structuredClone(os21Context);
  context.product.featured_image = '/main.jpg';
  const campaign = offerCampaign();
  campaign.widget = {variants:{selectorStyle:'image',showImageColorValue:false}};
  const h = setupOffers({campaign,markup:renderOs21(context)});
  await h.theme.mountBlock(h.block);
  const tile = h.block.querySelector('.qb-value-image');
  const fail = () => tile.querySelector('img').dispatchEvent(new h.window.Event('error'));
  fail();
  assert.equal(tile.querySelector('img').getAttribute('src'),'/main.jpg');
  fail();
  assert.equal(tile.textContent,'Black');
  assert.equal(tile.querySelector('img'), null);
});

test('OS2.1 empty featured image can use the first image media preview', async () => {
  const context = structuredClone(os21Context);
  context.product.media = [{media_type:'image',preview_image:'/media.jpg'}];
  context.product.variants[0].image = '';
  const campaign = offerCampaign();
  campaign.widget = {variants:{selectorStyle:'image',showImageColorValue:false}};
  const h = setupOffers({campaign,markup:renderOs21(context)});
  await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelector('.qb-value-image img')?.getAttribute('src'),'/media.jpg');
});

test('OS2.1 reuses one native Product for independent gift and bundle cards, filtering both only on its own page',async()=>{
 for(const ownPage of [false,true]){
  const context=structuredClone(os21Context),campaign=offerCampaign();
  context.product.id=ownPage?'p-a':'main';campaign.gifts.items=[rule('a')];
  campaign.bundles.items=[{...rule('c'),productId:'p-a',allowedVariantIds:['v-a','v-a-2'],discountType:'percentage',discountValue:5000}];
  context.all_products={'shared-accessory':{id:'p-a',handle:'shared-accessory',title:'Shared accessory',variants:[{id:'v-a',title:'S',price:2000,available:true},{id:'v-a-2',title:'L',price:4000,available:true}]}};
  context.shop.metafields={qb_test_offers:{catalog_v1:{value:{version:1,entries:[{campaignId:'offers',digest,scope:{kind:'products',productIds:['main','p-a'],excludedProductIds:[]},products:[{id:'p-a',handle:'shared-accessory',variantIds:['v-a','v-a-2']}]}]}}}};
  const h=setupOffers({campaign,markup:renderOs21(context)});
  assert.equal(h.block.querySelectorAll('[data-offer-product="p-a"]').length,1);
  await h.theme.mountBlock(h.block);
  if(ownPage){assert.equal(h.block.querySelectorAll('[data-offer-rule]').length,0);continue;}
  assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'false');
  changeOfferSelection(h,'c');assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'true');
  assert.equal(h.block.querySelectorAll('.qb-offer-receipt').length,2);
 }
});

test('overlapping Product cards use independent gift and bundle thresholds without hiding either',async()=>{
 const campaign=offerCampaign();campaign.gifts.items=[rule('a',2)];
 campaign.bundles.items=[{...rule('c',4),productId:'p-a',allowedVariantIds:['v-a','v-a-2'],discountType:'percentage',discountValue:5000}];
 const h=setupOffers({campaign,markup:offerMarkup()});await h.theme.mountBlock(h.block);
 h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();
 assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'true');
 assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'false');
 assert.ok(h.block.querySelector('[data-offer-rule="c"] [data-offer-select]').disabled);
 h.block.querySelector('[data-tier-id="t4"] .qb-tier-header').click();changeOfferSelection(h,'c');
 assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'true');
 assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
});

test('explicit storefront catalog omissions hide cards without hiding healthy accessories', async()=>{
 const h=setupOffers({markup:offerMarkup().replace(/<div data-offer-product="p-a"[\s\S]*?<\/div>/,'<i data-offer-unpublished="p-a" data-handle="p-a"></i>')});
 await h.theme.mountBlock(h.block);
 assert.ok(!h.block.querySelector('[data-offer-rule="a"]'));
 assert.ok(h.block.querySelector('[data-offer-rule="c"]'));
});

test('OS2.1 emits a missing-product sentinel and hides unpublished single-variant cards',async()=>{
 const context=structuredClone(os21Context),campaign=offerCampaign();context.product.id='main';
 campaign.gifts.items=[{...rule('a'),allowedVariantIds:['v-a']}];campaign.bundles.enabled=false;context.all_products={};
 context.shop.metafields={qb_test_offers:{catalog_v1:{value:{version:1,entries:[{campaignId:'offers',digest,scope:{kind:'products',productIds:['main'],excludedProductIds:[]},products:[{id:'p-a',handle:'draft-product',variantIds:['v-a']}]}]}}}};
 const h=setupOffers({campaign,markup:renderOs21(context)});
 assert.equal(h.block.querySelector('[data-offer-unpublished="p-a"]')?.dataset.handle,'draft-product');
 await h.theme.mountBlock(h.block);
 assert.ok(!h.block.querySelector('[data-offer-rule="a"]'));
 assert.ok(!h.block.textContent.includes('Unavailable'));
});

test('gift and bundle card borders project independently for each device',async()=>{
 const campaign=offerCampaign();
 for(const kind of ['gifts','bundles']){campaign[kind].style.desktop.colors={border:'#123456',selectedBorder:'#abcdef'};campaign[kind].style.mobile.colors={border:'#654321',selectedBorder:'#fedcba'};}
 for(const mobile of [false,true]){
 const h=setupOffers({campaign,mobile});await h.theme.mountBlock(h.block);
 for(const section of h.block.querySelectorAll('[data-offer-module]')){
 assert.equal(section.style.getPropertyValue('--qb-offer-border-color'),mobile?'#654321':'#123456');
 assert.equal(section.style.getPropertyValue('--qb-offer-selectedBorder-color'),mobile?'#fedcba':'#abcdef');
 assert.ok(section.querySelector('.qb-offer-heading'));
 }
 }
});

test('tier gift layout projects each tier without multiplying the active quote or cart lines', async()=>{
 const campaign=offerCampaign();campaign.gifts.style.desktop.layout.cardLayout='tiered';
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const tier=id=>h.block.querySelector(`[data-tier-id="${id}"]`);
 assert.equal(h.block.querySelectorAll('.qb-tier [data-tier-gifts]').length,2);
 assert.equal(tier('t2').querySelector('[data-offer-rule="a"]').dataset.locked,'false');
 assert.ok(!tier('t2').querySelector('[data-offer-rule="b"]'),'b does not apply to tier 2');
 assert.equal(tier('t4').querySelector('[data-offer-rule="b"]').dataset.locked,'false');
 assert.equal(h.block.querySelector('.qb-tiers + .qb-offers [data-offer-module="gifts"]').hidden,true);
 tier('t2').querySelector('.qb-tier-header').click();
 assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,1);
 assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$20.00');
 tier('t4').querySelector('[data-offer-rule="b"] .qb-offer-lock').click();
 assert.ok(tier('t4').classList.contains('qb-tier-selected'));
 assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,2);
 assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$40.00');
 const select=tier('t2').querySelector('[data-offer-rule="a"] select');
 Array.from(select.options).forEach(option=>option.selected=option.value==='v-a-2');select.dispatchEvent(new h.window.Event('change',{bubbles:true}));
 assert.ok(tier('t2').classList.contains('qb-tier-selected'));
 assert.equal(tier('t4').querySelector('[data-offer-rule="a"] select').value,'v-a-2');
 h.resize();assert.equal(h.block.querySelectorAll('[data-tier-gifts]').length,0);
 assert.equal(h.block.querySelector('.qb-tiers + .qb-offers [data-offer-module="gifts"]').hidden,false);
});

test('OS2.1 native gift tier layout uses minor-unit prices and a single selected-tier receipt',async()=>{
 const context=structuredClone(os21Context),campaign=offerCampaign();context.product.id='main';campaign.bundles.enabled=false;
 campaign.gifts.items=[{...rule('a',2),label:'{price}'}];campaign.gifts.style.desktop.layout.cardLayout='tiered';campaign.gifts.style.mobile.layout.cardLayout='tiered';
 context.all_products={'gift-handle':{id:'p-a',handle:'gift-handle',title:'Native gift',featured_image:'//cdn.example.com/gift.jpg',variants:[{id:'v-a',title:'S',price:2000,available:true},{id:'v-a-2',title:'L',price:4000,available:true}]}};
 context.shop.metafields={qb_test_offers:{catalog_v1:{value:{version:1,entries:[{campaignId:'offers',digest,scope:{kind:'products',productIds:['main'],excludedProductIds:[]},products:[{id:'p-a',handle:'gift-handle',variantIds:['v-a','v-a-2']}]}]}}}};
 const h=setupOffers({campaign,markup:renderOs21(context)});await h.theme.mountBlock(h.block);
 assert.equal(h.block.querySelectorAll('.qb-tier [data-tier-gifts]').length,2);
 assert.ok(!h.block.querySelector('[data-tier-id="t2"] [data-tier-gift-prices]'));
 assert.match(h.block.querySelector('[data-tier-id="t2"] [data-offer-rule="a"]').textContent,/\$20\.00/);
 const receipt=h.block.querySelector('.qb-offer-receipt[data-offer-role="gift"]');
 assert.match(receipt.textContent,/Native gift S/);
 assert.doesNotMatch(receipt.textContent,/\$|Save/);
 assert.equal(receipt.querySelector('.qb-product-prices'),null);
 assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,1);
 h.block.querySelector('[data-tier-id="t1"] .qb-tier-header').click();assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,0);
 assert.ok(!h.block.querySelector('[data-tier-id="t1"] [data-tier-gifts]'));
 h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();assert.ok(h.block.querySelector('[data-tier-id="t2"]').classList.contains('qb-tier-selected'));
 h.resize();assert.equal(h.block.querySelectorAll('.qb-tier [data-tier-gifts]').length,2);
 assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,1);
});

test('tier gift section is omitted when none of that tier gifts qualify or remain visible',async()=>{
 const campaign=offerCampaign();campaign.gifts.style.desktop.layout.cardLayout='tiered';
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 assert.ok(!h.block.querySelector('[data-tier-id="t1"] [data-tier-gifts]'),'tier without eligible gifts has no section');
 assert.ok(h.block.querySelector('[data-tier-id="t2"] [data-tier-gifts]'));
 const soldOut=offerMarkup(campaign).replaceAll('data-available="true"','data-available="false"');
 const noStock=setupOffers({campaign,markup:soldOut});await noStock.theme.mountBlock(noStock.block);
 assert.ok(!noStock.block.querySelector('[data-tier-gifts]'),'all filtered gifts leave no section');
});

test('tier gifts only show on applicable tier IDs and unlock the clicked tier',async()=>{
 const campaign=offerCampaign();campaign.gifts.style.desktop.layout.cardLayout='tiered';
 campaign.tiers.forEach(t=>{t.recommended=t.quantity===1;});
 campaign.gifts.items=[{...rule('a'),trigger:{type:'tiers',tierIds:['t2','t4']}},{...rule('b'),trigger:{type:'tiers',tierIds:['t1']}}];
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const row=(tier,id)=>h.block.querySelector(`[data-tier-id="${tier}"] [data-tier-gifts] [data-offer-rule="${id}"]`);
 assert.ok(!row('t1','a'),'inapplicable rows do not become locked placeholders');assert.ok(!row('t2','b'));assert.ok(!row('t4','b'));
 assert.equal(row('t2','a')?.dataset.locked,'true');assert.equal(row('t4','a')?.dataset.locked,'true');
 row('t4','a').querySelector('.qb-offer-lock').click();assert.ok(h.block.querySelector('[data-tier-id="t4"]').classList.contains('qb-tier-selected'));
 assert.equal(row('t2','a').dataset.locked,'false');assert.equal(row('t1','b').dataset.locked,'true');
 assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,1);
 row('t1','b').querySelector('.qb-offer-lock').click();assert.ok(h.block.querySelector('[data-tier-id="t1"]').classList.contains('qb-tier-selected'));
});

test('tier gift styling uses eligible and locked colors on each device without gift price markup',async()=>{
 const campaign=offerCampaign();campaign.gifts.display={...campaign.gifts.display,showLockedProductInfo:true};
 for(const [device,eligible,locked]of [['desktop','#d7f4d2','#ffc9cf'],['mobile','#c7e7ff','#ffe6b3']]){campaign.gifts.style[device].layout.cardLayout='tiered';campaign.gifts.style[device].colors={eligibleBackground:eligible,lockedBackground:locked};}
 for(const mobile of [false,true]){
 const h=setupOffers({campaign,mobile});await h.theme.mountBlock(h.block);h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();
 assert.ok(!h.block.querySelector('[data-tier-gifts] [data-tier-gift-prices]'),'tier gifts omit sale and original prices');
 const section=h.block.querySelector('[data-tier-id="t4"] [data-tier-gifts]');
 assert.equal(section.style.getPropertyValue('--qb-offer-eligible-background'),mobile?'#c7e7ff':'#d7f4d2');
 assert.equal(section.style.getPropertyValue('--qb-offer-lockedBackground'),mobile?'#ffe6b3':'#ffc9cf');
 assert.equal(section.dataset.showLockedInfo,'true');assert.equal(section.style.getPropertyValue('--qb-offer-lock-filter'),'none');
 assert.equal(h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]').length,1);
 }
});

test('tier gift labels always follow product titles and retain configured blur',async()=>{
 const campaign=offerCampaign();campaign.gifts.style.desktop.layout.cardLayout='tiered';campaign.gifts.display={...campaign.gifts.display,labelPosition:'corner',showLockedProductInfo:false};campaign.gifts.items[0].label='Gift badge';campaign.gifts.style.desktop.lock={blurPx:9};
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const card=h.block.querySelector('[data-tier-gifts] [data-offer-rule="a"]'),title=card.querySelector('.qb-offer-title');
 assert.equal(title.nextElementSibling?.textContent,'Gift badge');assert.ok(card.querySelector('.qb-offer-label-below'));assert.ok(!card.querySelector('.qb-offer-label'));
 assert.equal(card.closest('[data-tier-gifts]').style.getPropertyValue('--qb-offer-lock-filter'),'blur(9px)');
});

for (const version of ['2.1','3.0']) test(`OS${version} displays the sole in-stock specification on both gift and bundle cards`, async () => {
  const h=setupOffers();
  h.block.dataset.themeVersion=version;
  for(const id of ['a','c']) {
    h.block.querySelector(`[data-offer-variant="v-${id}"]`).dataset.available='false';
    Object.assign(h.block.querySelector(`[data-offer-variant="v-${id}-2"]`).dataset,{title:'Default Title',option1:'Blue',option2:'L'});
  }
  await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  for(const id of ['a','c']) {
    const card=h.block.querySelector(`[data-offer-rule="${id}"]`);
    assert.equal(card.dataset.included,'true');
    assert.equal(card.querySelectorAll('select').length,0);
    assert.equal(card.querySelector('[data-offer-variant-value]').textContent,'Blue / L');
  }
});

test('accessory unit limits split gifts and omit insufficient fixed quantities without blocking main',async()=>{
  for(const count of [2,3]){
    const campaign=offerCampaign();
    campaign.gifts.items[0].quantity=count;
    const markup=offerMarkup(campaign).replaceAll('data-offer-variant=', 'data-inventory-tracker="true" data-inventory-policy="deny" data-inventory-quantity="1" data-offer-variant=');
    const h=setupOffers({campaign,markup});
    await h.theme.mountBlock(h.block);
    const slots=Array.from(h.block.querySelectorAll('[data-offer-rule="a"] select'));
    assert.deepEqual(slots.map(s=>s.value),count===2?['v-a','v-a-2']:[]);
    assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
  }
});

test('a selected bundle shares this add request’s SKU limit with the main tier',async()=>{
  const markup=offerMarkup().replace('data-variant-id="v-main"','data-variant-id="v-c" data-inventory-tracker="true" data-inventory-policy="deny" data-inventory-quantity="4"');
  const h=setupOffers({markup});
  await h.theme.mountBlock(h.block);
  const button=h.block.querySelector('[data-add-bundle]');
  assert.equal(button.disabled,false);
  changeOfferSelection(h,'c');
  assert.ok(button.disabled);
  changeOfferSelection(h,'c');
  assert.equal(button.disabled,false);
});

test('OS2.1 uses inventory_management for main units and gift quantities while respecting continue and unmanaged stock', async () => {
  for (const [management, policy, limited] of [[true,'deny',true], ['shopline','deny',true], [false,'deny',false], [true,'continue',false]]) {
    const context=structuredClone(os21Context), campaign=offerCampaign();
    const stock={inventory_management:management,inventory_policy:policy,inventory_quantity:1};
    context.product.id='main';
    Object.assign(context.product.variants[0],stock);
    campaign.gifts.items=[{...rule('a',2,2),allowedVariantIds:['v-a']}];
    campaign.bundles.enabled=false;
    context.all_products={gift:{id:'p-a',handle:'gift',title:'Gift',variants:[{...stock,id:'v-a',price:100,available:true,title:'S'}]}};
    context.shop.metafields={qb_test_offers:{catalog_v1:{value:{version:1,entries:[{campaignId:'offers',digest,scope:{kind:'products',productIds:['main']},products:[{id:'p-a',handle:'gift',variantIds:['v-a']}]}]}}}};
    const h=setupOffers({campaign,markup:renderOs21(context)});
    await h.theme.mountBlock(h.block);
    assert.equal(!!h.block.querySelector('[data-add-bundle]').disabled,limited);
    assert.equal(!!h.block.querySelector('[data-offer-rule="a"]'),!limited);
  }
});

test('gifts reserve stock before bundles regardless of layout or order, releasing it on tier change', async () => {
  for(const tiered of [false,true]) for(const spare of [false,true]){
    const campaign=offerCampaign(), markup=offerMarkup(campaign);
    campaign.offerModuleOrder=['bundles','gifts'];
    campaign.gifts.items=[rule('a',4)];
    if(tiered)campaign.gifts.style.desktop.layout.cardLayout='tiered';
    campaign.bundles.items=[{...campaign.bundles.items[0],productId:'p-a',allowedVariantIds:['v-a','v-a-2']}];
    const h=setupOffers({campaign,markup});
    for(const v of h.block.querySelectorAll('[data-offer-product="p-a"] [data-offer-variant]')){
      Object.assign(v.dataset,{inventoryTracker:'true',inventoryPolicy:'deny',inventoryQuantity:'1'});
      if(!spare && v.dataset.offerVariant==='v-a-2')v.dataset.available='false';
    }
    await h.theme.mountBlock(h.block);
    const card=()=>h.block.querySelector('[data-offer-rule="c"]');
    assert.equal(!!card(),spare);
    if(spare){
      if(!tiered)assert.equal(h.block.querySelector('[data-offer-module]').dataset.offerModule,'bundles');
      changeOfferSelection(h,'c');
      assert.equal(card().querySelector('[data-offer-variant-value]')?.textContent,'L');
      assert.equal(card().dataset.included,'true');
      assert.equal(h.block.querySelector('[data-add-bundle]').disabled,false);
    }
    h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();
    assert.ok(card());
  }
});

test('a removed SKU cannot keep an insufficient gift or sold-out bundle visible', async () => {
  const campaign=offerCampaign();
  campaign.gifts.items[0].quantity=2;
  const h=setupOffers({campaign});
  for(const id of ['a','c']){
    h.block.querySelector('[data-offer-variant="v-'+id+'-2"]').remove();
    Object.assign(h.block.querySelector('[data-offer-variant="v-'+id+'"]').dataset,
      {inventoryTracker:'true',inventoryPolicy:'deny',inventoryQuantity:'1',available:String(id==='a')});
  }
  await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelectorAll('[data-offer-rule="a"],[data-offer-rule="c"]').length,0);
  assert.ok(h.block.querySelector('[data-offer-rule="b"]'));
});

test('receipts preserve merchant separators and combine identical gifts without changing cart units',async()=>{
  const campaign=offerCampaign();
  campaign.gifts.items=[rule('a',2,2)];
  campaign.copy={'widget.gifts.cart_label':'Gift {product_title} — {variant_name}','widget.bundles.cart_label':'{product_title}\n{variant_name}'};
  const h=setupOffers({campaign});
  await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  const gifts=h.block.querySelectorAll('.qb-offer-receipt[data-offer-role="gift"]');
  assert.equal(gifts.length,1);
  assert.equal(gifts[0].textContent,'Gift Product a — S × 2');
  assert.equal(h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"] .qb-receipt-label').textContent,'Product c\nS × 1');
  h.block.querySelector('[data-add-bundle]').click();await flushCart();
  const items=JSON.parse(h.calls.find(c=>c.url==='/cart/add').init.body).items;
  assert.equal(items.filter(i=>i.id==='v-a').reduce((n,i)=>n+i.quantity,0),2);
});
