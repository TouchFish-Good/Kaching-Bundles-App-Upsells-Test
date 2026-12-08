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
 assert.equal(h.block.querySelector('[data-offer-rule="c"] input').checked, true);
 h.resize();
 assert.deepEqual(order(), ['bundles', 'gifts']);
 assert.equal(h.block.querySelector('[data-offer-rule="c"] input').checked, true);
});


test('theme uses public order while receiving legacy-compatible module objects',async()=>{
 const campaign=offerCampaign();campaign.offerModuleOrder=['bundles','gifts'];
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 assert.deepEqual([...h.block.querySelectorAll('[data-offer-module]')].map(el=>el.dataset.offerModule),['bundles','gifts']);
});
