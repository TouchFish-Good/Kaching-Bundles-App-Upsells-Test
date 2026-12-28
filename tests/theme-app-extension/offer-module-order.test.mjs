import assert from 'node:assert/strict';
import { test } from 'node:test';
import { offerCampaign, setupOffers, changeOfferSelection } from './helpers/offer-fixture.mjs';

for (const mobile of [false, true]) test(`saved module order renders on ${mobile ? 'mobile' : 'desktop'} without changing gift or bundle selection`, async () => {
 const campaign = offerCampaign(); campaign.gifts.displayOrder = 1; campaign.bundles.displayOrder = 0;
 const h = setupOffers({ campaign, mobile });
 await h.theme.mountBlock(h.block);
 const order = () => [...h.block.querySelectorAll('[data-offer-module]')].map(el => el.dataset.offerModule);
 assert.deepEqual(order(), ['bundles', 'gifts']);
 h.block.querySelector('[data-tier-id="t4"] .qb-tier-header').click();
 changeOfferSelection(h, 'c');
 const verifyChoice = () => {
   const card = h.block.querySelector('[data-offer-rule="c"]');
   assert.equal(card.dataset.included, 'true');
   if (card.getAttribute('role') === 'checkbox') {
     assert.equal(card.getAttribute('aria-checked'), 'true');
     assert.equal(card.querySelector('input'), null);
   } else {
     assert.equal(card.querySelector('input[type="checkbox"]').checked, true);
   }
 };
 verifyChoice();
 h.resize();
 assert.deepEqual(order(), ['bundles', 'gifts']);
 verifyChoice();
});


test('theme uses public order while receiving legacy-compatible module objects',async()=>{
 const campaign=offerCampaign();campaign.offerModuleOrder=['bundles','gifts'];
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 assert.deepEqual([...h.block.querySelectorAll('[data-offer-module]')].map(el=>el.dataset.offerModule),['bundles','gifts']);
});

test('sold out modules leave no empty headings or receipt rows', async () => {
  const h = setupOffers();
  h.block.querySelectorAll('[data-offer-variant]').forEach(node => node.dataset.available = 'false');
  await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelectorAll('[data-offer-module]:not([hidden])').length, 0);
  assert.equal(h.block.querySelectorAll('.qb-offer-receipt').length, 0);
});
