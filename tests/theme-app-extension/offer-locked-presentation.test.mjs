import test from 'node:test';
import assert from 'node:assert/strict';
import {setupOffers,offerCampaign,changeOfferSelection} from './helpers/offer-fixture.mjs';

test('unselected bundle and locked gift hide variant dropdowns and retain the last choice after reselecting',async()=>{
 const campaign=offerCampaign();campaign.gifts.items[0].trigger.quantity=5;campaign.tiers.push({tierId:'t6',quantity:6,discountType:'none'});
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const gift=()=>h.block.querySelector('[data-offer-rule="a"]'),bundle=()=>h.block.querySelector('[data-offer-rule="c"]');
 assert.equal(!!gift().querySelector('select'),false);
 assert.equal(!!bundle().querySelector('select'),false);
 changeOfferSelection(h,'c');assert.ok(bundle().querySelector('select'));
 const select=bundle().querySelector('select');Array.from(select.options).forEach(o=>o.selected=o.value==='v-c-2');select.dispatchEvent(new h.window.Event('change'));
 changeOfferSelection(h,'c');assert.equal(!!bundle().querySelector('select'),false);
 changeOfferSelection(h,'c');assert.equal(bundle().querySelector('select').value,'v-c-2');
 gift().querySelector('.qb-offer-lock').click();assert.ok(gift().querySelector('select'));
});

for(const showInfo of [false,true])test(`tier gift lock shows its own resolved badge beside its icon without status text with product information ${showInfo}`,async()=>{
 const campaign=offerCampaign();campaign.gifts.items[0].trigger.quantity=5;campaign.gifts.items[0].label='{discount_text} {price}';
 campaign.tiers.push({tierId:'t6',quantity:6,discountType:'none'});campaign.gifts.display.showLockedProductInfo=showInfo;
 for(const device of ['desktop','mobile'])campaign.gifts.style[device].layout.cardLayout='tiered';
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const card=()=>h.block.querySelector('[data-tier-id="t6"] [data-offer-rule="a"]');
 const lock=card().querySelector('.qb-offer-lock');
 assert.deepEqual([...lock.children].map(el=>el.tagName.toLowerCase()),['svg','span']);
 assert.equal(!!lock.querySelector('[data-offer-lock-text]'),false);
 assert.doesNotMatch(lock.textContent,/Locked/);
 assert.equal(lock.querySelector('[data-offer-lock-badge]').textContent,'FREE $20.00');
 assert.equal(lock.querySelector('[data-offer-lock-badge] del')?.textContent,'$20.00');
 assert.equal(card().querySelectorAll('.qb-offer-content .qb-offer-label-below').length,0);
 assert.equal(!!card().querySelector('select'),false);
 if(showInfo)card().querySelector('.qb-offer-title').click();else lock.click();
 assert.equal(!!card().querySelector('.qb-offer-lock'),false);
 assert.equal(card().querySelector('.qb-offer-label-below').textContent,'FREE $20.00');assert.ok(card().querySelector('select'));
 assert.equal(card().querySelector('.qb-offer-label-below del')?.textContent,'$20.00');
});

test('locked gifts below-title badge moves into the overlay while corner badge stays in its original position',async()=>{
 for(const position of ['below_title','corner']){
  const campaign=offerCampaign();campaign.gifts.items[0].label='Gift A';campaign.gifts.display.labelPosition=position;
  campaign.gifts.items[0].trigger.quantity=5;campaign.tiers.push({tierId:'t6',quantity:6,discountType:'none'});
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  const card=h.block.querySelector('[data-offer-rule="a"]'),lock=card.querySelector('.qb-offer-lock');
  assert.equal(lock.querySelector('[data-offer-lock-badge]')?.textContent,position==='below_title'?'Gift A':undefined);
  assert.equal(card.querySelectorAll('.qb-offer-content .qb-offer-label-below').length,0);
  assert.equal(card.querySelectorAll('.qb-offer-label').length,position==='corner'?1:0);
 }
});
