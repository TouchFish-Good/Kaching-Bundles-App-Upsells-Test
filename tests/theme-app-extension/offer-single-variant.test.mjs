import assert from 'node:assert/strict';
import {test} from 'node:test';
import {offerCampaign,setupOffers,changeOfferSelection} from './helpers/offer-fixture.mjs';

for(const mobile of [false,true])test(`single configured gift and bundle variants render as values on ${mobile?'mobile':'desktop'}`,async()=>{
 const campaign=offerCampaign();campaign.gifts.items[0].allowedVariantIds=['v-a'];campaign.gifts.items[0].quantity=3;campaign.bundles.items[0].allowedVariantIds=['v-c'];
 const h=setupOffers({campaign,mobile});await h.theme.mountBlock(h.block);
 for(const id of ['a','c']){const card=h.block.querySelector(`[data-offer-rule="${id}"]`);assert.equal(card.querySelectorAll('select').length,0);assert.deepEqual([...card.querySelectorAll('[data-offer-variant-value]')].map(el=>el.textContent),['S']);}
 changeOfferSelection(h,'d');assert.ok(h.block.querySelector('[data-offer-rule="d"] select'));
});
