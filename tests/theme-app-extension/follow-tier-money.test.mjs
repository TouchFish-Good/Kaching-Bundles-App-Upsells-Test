import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setupOffers,offerCampaign,offerMarkup,changeOfferSelection} from './helpers/offer-fixture.mjs';

test('native bundle price and receipt follow the active tier without erasing the market supplement',async()=>{
 const campaign=offerCampaign();campaign.marketId='us';campaign.gifts.enabled=false;
 campaign.tiers=[{tierId:'t1',quantity:1,discountType:'none'},{tierId:'t2',quantity:2,discountType:'fixed_price',discountValue:1000},{tierId:'t4',quantity:4,recommended:true,discountType:'fixed_amount',discountValue:100,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:300}}}];
 campaign.bundles.items=[{...campaign.bundles.items[0],discountType:'fixed_price',discountValue:500,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:1200}}}];
 const h=setupOffers({campaign,markup:offerMarkup(campaign)});await h.theme.mountBlock(h.block);
 h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();changeOfferSelection(h,'c');
 const receipt=()=>h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"]').textContent;
 assert.match(receipt(),/\$5\.00/);assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$25.00');
 h.block.querySelector('[data-tier-id="t4"] .qb-tier-header').click();
 assert.match(receipt(),/\$12\.00/);assert.equal(h.block.querySelector('[data-bundle-total]').textContent,'$40.00');
 h.block.querySelector('[data-tier-id="t2"] .qb-tier-header').click();
 assert.match(receipt(),/\$5\.00/);assert.equal(campaign.bundles.items[0].marketOverrides.us.amountMinor,1200);
});
test('OS2.1 and OS3 ship the same updated offer money runtime',async()=>{
 const a=await readFile(new URL('../../theme-app-extension/public/app-block.js',import.meta.url));
 const b=await readFile(new URL('../../theme-app-extension/compatibility/assets/app-block.js',import.meta.url));
 assert.deepEqual(a,b);
});
