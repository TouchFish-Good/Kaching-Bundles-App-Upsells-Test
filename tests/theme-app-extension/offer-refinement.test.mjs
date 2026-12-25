import test from 'node:test';
import assert from 'node:assert/strict';
import { setupOffers, offerCampaign, offerMarkup } from './helpers/offer-fixture.mjs';

test('gift cards and receipts omit savings amounts while keeping the gift included', async () => {
  const h=setupOffers();await h.theme.mountBlock(h.block);
  const card=h.block.querySelector('[data-offer-rule="a"]');
  assert.ok(!card.querySelector('.qb-offer-prices b'));
  assert.ok(!card.querySelector('.qb-offer-prices del'));
  assert.equal(Boolean(card.querySelector('.qb-offer-savings')),false);
  assert.equal(card.dataset.included,'true');
  assert.equal(h.block.querySelector('.qb-savings-amount').textContent,'-$40.00');
  const receipt=h.block.querySelector('.qb-offer-receipt[data-offer-role="gift"]');
  assert.doesNotMatch(receipt.textContent,/×|\$|Save/);assert.ok(receipt.textContent.includes('Product a'));
});
test('gift savings can be hidden without removing the qualifying free gift',async()=>{
  const campaign=offerCampaign();campaign.gifts.display.showSavings=false;
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  const card=h.block.querySelector('[data-offer-rule="a"]');
  assert.equal(card.dataset.included,'true');assert.ok(!card.querySelector('.qb-offer-savings'));
  assert.ok(!h.block.querySelector('.qb-offer-receipt[data-offer-role="gift"]').querySelector('b'));
});
test('gift and bundle source properties use the main title and are merchant-only',()=>{
  const {theme}=setupOffers();
  const items=theme.buildCompositeItems([{id:'main-v',quantity:4}],[{id:'gift-v',quantity:1,role:'gift',ruleId:'a',productId:'gift-p'},{id:'bundle-v',quantity:1,role:'bundle',ruleId:'b',productId:'bundle-p'}],{campaignId:'offers',productId:'main',context:'ctx',productTitle:'商品A',giftProperty:{name:'赠品',value:'参与「商品A」活动获得'}});
  const gift=items[1], visible=gift.properties.filter(p=>p.roleVisibility==='all');
  assert.deepEqual(JSON.parse(JSON.stringify(visible)),[]);
  assert.ok(gift.properties.some(p=>p.name==='Gift Source'&&p.value==='商品A'&&p.roleVisibility==='merchant'));
  assert.ok(items[2].properties.some(p=>p.name==='Bundle Source'&&p.value==='商品A'&&p.roleVisibility==='merchant'));
  for(const item of items)for(const p of item.properties){assert.equal(Object.hasOwn(p,'show'),false);if(p.name.startsWith('_qb_'))assert.equal(p.roleVisibility,'none');}
  assert.ok(items[0].properties.every(p=>p.roleVisibility==='none'));assert.ok(items[2].properties.every(p=>p.roleVisibility===(p.name==='Bundle Source'?'merchant':'none')));
});
test('actual source properties ignore legacy visible translation and are merchant-only',async()=>{
  const campaign=offerCampaign();campaign.name='活动 A';campaign.copy={'widget.gift_property_label':'赠品','widget.gift_property_value':'参与「{product_title}」活动获得'};
  let posted;const h=setupOffers({campaign,markup:offerMarkup(campaign).replace('data-product-handle="main-handle"','data-product-handle="main-handle" data-product-title="商品A"'),fetcher:async(url,init)=>{
    if(url.includes('/campaign'))return {ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign})};
    if(url==='/cart/add'){posted=JSON.parse(init.body);return {ok:true,json:async()=>({items:posted.items})};}
    return {ok:true,json:async()=>url.includes('/api/carts')?{items:[]}:{version:2,clientFeatures:'gift-bundles-v1',campaign}};
  }});
  await h.theme.mountBlock(h.block);h.block.querySelector('[data-add-bundle]').click();
  for(let i=0;i<15&&!posted;i++)await new Promise(resolve=>setTimeout(resolve,0));
  assert.ok(posted);const gift=posted.items.find(i=>i.properties?.some(p=>p.name==='_qb_role'&&p.value==='gift'));
  assert.ok(gift.properties.some(p=>p.name==='Gift Source'&&p.value==='商品A'&&p.roleVisibility==='merchant'));
  assert.ok(gift.properties.some(p=>p.name==='Gift Source'&&p.type==='text'&&p.urls===undefined));
  for(const item of posted.items)assert.ok(item.properties.some(p=>p.name==='Discount Source'&&p.value==='活动 A'&&p.roleVisibility==='merchant'&&p.type==='text'));
});
test('gift source default on actual add is merchant-only and uses the source title',async()=>{
  const campaign=offerCampaign();campaign.copy={};
  let posted;const h=setupOffers({campaign,markup:offerMarkup(campaign).replace('data-product-handle="main-handle"','data-product-handle="main-handle" data-product-title="商品A"'),fetcher:async(url,init)=>{
    if(url.includes('/campaign'))return {ok:true,json:async()=>({version:2,clientFeatures:'gift-bundles-v1',campaign})};
    if(url==='/cart/add'){posted=JSON.parse(init.body);return {ok:true,json:async()=>({items:posted.items})};}
    return {ok:true,json:async()=>url.includes('/api/carts')?{items:[]}:{version:2,clientFeatures:'gift-bundles-v1',campaign}};
  }});
  await h.theme.mountBlock(h.block);h.block.querySelector('[data-add-bundle]').click();
  for(let i=0;i<15&&!posted;i++)await new Promise(resolve=>setTimeout(resolve,0));
  assert.ok(posted);const gift=posted.items.find(i=>i.properties?.some(p=>p.name==='_qb_role'&&p.value==='gift'));
  assert.ok(gift.properties.some(p=>p.name==='Gift Source'&&p.value==='商品A'&&p.roleVisibility==='merchant'));
});
test('carousel hides the corresponding arrow at each boundary and keeps both in the list wrapper',async()=>{
 const pending=[];const campaign=offerCampaign();campaign.bundles.style.desktop.layout.mode='carousel';
 const h=setupOffers({campaign,timers:{setTimeout(fn){pending.push(fn);return pending.length;},clearTimeout(){}}});await h.theme.mountBlock(h.block);
 const section=h.block.querySelector('[data-offer-module="bundles"]'),grid=section.querySelector('.qb-offer-grid');
 Object.defineProperties(grid,{clientWidth:{value:300},scrollWidth:{value:900},scrollLeft:{value:0,writable:true}});pending.forEach(fn=>fn());
 const [prev,next]=section.querySelectorAll('.qb-offer-nav button');assert.equal(prev.hidden,true);assert.equal(next.hidden,false);
 for(const [button,label,path] of [[prev,'Previous','m15 18-6-6 6-6'],[next,'Next','m9 18 6-6-6-6']]){
  assert.equal(button.textContent,'');assert.equal(button.getAttribute('aria-label'),label);
  assert.equal(button.querySelector('svg').getAttribute('aria-hidden'),'true');
  assert.equal(button.querySelector('svg path').getAttribute('d'),path);
 }
 assert.equal(prev.closest('.qb-offer-list').querySelector('.qb-offer-grid'),grid);
 grid.scrollLeft=600;grid.dispatchEvent(new h.window.Event('scroll'));assert.equal(prev.hidden,false);assert.equal(next.hidden,true);
});
test('offer price, variant and border presentation tokens follow the active device',async()=>{
  const campaign=offerCampaign();
  for(const kind of ['gifts','bundles']){
    campaign[kind].style.desktop={...campaign[kind].style.desktop,colors:{price:'#112233',comparePrice:'#223344',savings:'#334455',variant:'#445566',selectedBorder:'#556677'},typography:{price:{sizePx:19,weight:700},comparePrice:{sizePx:15,weight:300},savings:{sizePx:17,weight:500},variant:{sizePx:18,weight:400}},card:{radiusPx:24}};
    campaign[kind].style.mobile={...campaign[kind].style.mobile,colors:{savings:'#998877'},card:{radiusPx:12}};
  }
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  for(const kind of ['gifts','bundles']){
    const style=h.block.querySelector(`[data-offer-module="${kind}"]`).style;
    assert.equal(style.getPropertyValue('--qb-offer-price-color'),'#112233');assert.equal(style.getPropertyValue('--qb-offer-price-size'),'19px');
    assert.equal(style.getPropertyValue('--qb-offer-comparePrice-weight'),'300');assert.equal(style.getPropertyValue('--qb-offer-savings-color'),'#334455');
    assert.equal(style.getPropertyValue('--qb-offer-variant-size'),'18px');assert.equal(style.getPropertyValue('--qb-offer-selectedBorder-color'),'#556677');assert.equal(style.getPropertyValue('--qb-offer-card-radius'),'24px');
  }
  h.resize();
  for(const kind of ['gifts','bundles']){
    const style=h.block.querySelector(`[data-offer-module="${kind}"]`).style;
    assert.equal(style.getPropertyValue('--qb-offer-savings-color'),'#998877');assert.equal(style.getPropertyValue('--qb-offer-card-radius'),'12px');
  }
});
test('omitted presentation fields render the defaults advertised by the editor',async()=>{
 const h=setupOffers();await h.theme.mountBlock(h.block);
 const style=h.block.querySelector('[data-offer-module="bundles"]').style;
 for(const [key,value] of Object.entries({'card-radius':'8px','price-size':'14px','comparePrice-size':'12px','comparePrice-color':'#777777','comparePrice-weight':'400','variant-weight':'var(--qb-variant-value-weight, 700)','savings-weight':'400'}))assert.equal(style.getPropertyValue('--qb-offer-'+key),value,key);
});

test('discount and bundle sources are merchant-only text without requiring a shop handle',()=>{
 const {theme}=setupOffers();const context={campaignId:'offers',campaignName:'活动 A',productId:'main',productTitle:'商品 A',context:'ctx'};
 const items=theme.buildCompositeItems([{id:'main-v',quantity:2}],[{id:'bundle-v',quantity:1,role:'bundle',ruleId:'bundle',productId:'bundle'},{id:'gift-v',quantity:1,role:'gift',ruleId:'gift',productId:'gift'}],context);
 for(const item of items){const p=item.properties.find(p=>p.name==='Discount Source');assert.equal(p.type,'text');assert.equal(p.roleVisibility,'merchant');assert.equal(p.value,'活动 A');assert.equal(p.urls,undefined);}
 const bundle=items[1].properties.find(p=>p.name==='Bundle Source');assert.equal(bundle.type,'text');assert.equal(bundle.value,'商品 A');assert.equal(bundle.roleVisibility,'merchant');assert.equal(bundle.urls,undefined);
 const gift=items[2].properties.find(p=>p.name==='Gift Source');assert.equal(gift.type,'text');assert.equal(gift.value,'商品 A');assert.equal(gift.roleVisibility,'merchant');assert.equal(gift.urls,undefined);
 const pure=theme.buildCartItems(['v'],[{id:'v',available:true}],context);assert.ok(pure[0].properties.some(p=>p.name==='Discount Source'&&p.type==='text'));
});

test('add confirmation distinguishes different source values',async()=>{
 const {theme}=setupOffers();const items=theme.buildCompositeItems([{id:'main-v',quantity:2}],[],{campaignId:'offers',campaignName:'活动 A',shopHandle:'shop',productId:'main',context:'ctx'});
 const altered=JSON.parse(JSON.stringify(items));altered[0].properties.find(p=>p.name==='Discount Source').value='Other';
 const response=await theme.addComposite(items,async()=>({ok:true,json:async()=>({items:altered})}),async()=>({items:[]}));assert.equal(response.status,'uncertain');
 const confirmed=await theme.addComposite(items,async()=>({ok:true,json:async()=>({items:JSON.parse(JSON.stringify(items))})}),async()=>({items:[]}));assert.equal(confirmed.status,'added');
});
test('locked presentation hides only ineligible cards and retains independent device colors and blur',async()=>{
 for(const mobile of [false,true]){
 const campaign=offerCampaign();campaign.tiers.forEach(t=>t.recommended=t.quantity===2);for(const kind of ['gifts','bundles']){
  campaign[kind].display={...campaign[kind].display,hideUntilUnlocked:true,showLockedProductInfo:mobile};
  campaign[kind].style[mobile?'mobile':'desktop']={...campaign[kind].style[mobile?'mobile':'desktop'],colors:{lockedBackground:'#ff000000',lockedText:'#123456',lockedIcon:'#654321'},lock:{blurPx:19}};
 }
 const h=setupOffers({campaign,mobile});await h.theme.mountBlock(h.block);
 for(const kind of ['gifts','bundles']){const section=h.block.querySelector(`[data-offer-module="${kind}"]`);assert.equal(section.style.getPropertyValue('--qb-offer-lock-filter'),mobile?'none':'blur(19px)');assert.equal(section.style.getPropertyValue('--qb-offer-lockedBackground'),'#ff000000');}
 const locked=h.block.querySelector('[data-offer-rule="b"]');assert.equal(locked.dataset.locked,'true');assert.equal(locked.style.display,'none');assert.match(locked.querySelector('.qb-offer-lock svg path:last-child').getAttribute('d'),/M24 30/);
 assert.notEqual(h.block.querySelector('[data-offer-rule="a"]').style.display,'none');
 h.block.querySelector('[data-tier-id="t4"] .qb-tier-header').click();assert.equal(h.block.querySelector('[data-offer-rule="b"]').dataset.locked,'false');assert.notEqual(h.block.querySelector('[data-offer-rule="b"]').style.display,'none');
 }
});

test('hide-until-unlocked collapses empty offer sections and wrapper, then restores them at eligible tiers',async()=>{
 for(const mobile of [false,true]){
  const campaign=offerCampaign();campaign.tiers.forEach(t=>t.recommended=t.quantity===1);for(const kind of ['gifts','bundles'])campaign[kind].display.hideUntilUnlocked=true;
  const h=setupOffers({campaign,mobile});await h.theme.mountBlock(h.block);
  const section=kind=>h.block.querySelector(`[data-offer-module="${kind}"]`);
  for(const kind of ['gifts','bundles']){assert.equal(section(kind).hidden,true);assert.equal(section(kind).style.display,'none');}
  assert.equal(h.block.querySelector('.qb-offers').hidden,true);assert.ok(h.block.querySelector('[data-tier-id="t2"] .qb-tier-header'),'main tiers stay available');
  h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();for(const kind of ['gifts','bundles'])assert.equal(section(kind).hidden,false);assert.equal(h.block.querySelector('.qb-offers').hidden,false);
  h.block.querySelector('[data-tier-id="t1"] .qb-tier-header').click();assert.equal(h.block.querySelector('.qb-offers').hidden,true);
 }
});
test('hidden gift section does not hide a bundle section whose locked cards remain visible',async()=>{
 const campaign=offerCampaign();campaign.tiers.forEach(t=>t.recommended=t.quantity===1);campaign.gifts.display.hideUntilUnlocked=true;
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);assert.equal(h.block.querySelector('[data-offer-module="gifts"]').hidden,true);assert.equal(h.block.querySelector('[data-offer-module="bundles"]').hidden,false);assert.equal(h.block.querySelector('.qb-offers').hidden,false);
});
test('hide-until-unlocked also removes the section when catalog filtering leaves no cards',async()=>{
 const campaign=offerCampaign();for(const kind of ['gifts','bundles'])campaign[kind].display.hideUntilUnlocked=true;
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);for(const module of [campaign.gifts,campaign.bundles])for(const rule of module.items)for(const id of rule.allowedVariantIds)h.setNativeAvailability(rule.productId,id,false);
 h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();assert.equal(h.block.querySelectorAll('[data-offer-rule]').length,0);assert.equal(h.block.querySelector('.qb-offers').hidden,true);for(const section of h.block.querySelectorAll('[data-offer-module]'))assert.equal(section.hidden,true);
});
