const {test}=require('node:test');
const assert=require('node:assert/strict');
const {offerMarketOverrideForTier,offerDiscountMinor}=require('../../shared/offer-core.cjs');
const market={mode:'specified_amount',currencyCode:'USD',amountMinor:1200};
const bundle={discountType:'fixed_price',discountValue:10000,marketOverrides:{us:market}};
const automatic={discountType:'fixed_price',marketOverrides:{us:{mode:'auto_convert'}}};
const specified={discountType:'fixed_amount',marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:300}}};
test('automatic tiers use the base amount even when a supplemental US price exists',()=>{
 const override=offerMarketOverrideForTier(bundle,automatic,'us');
 assert.equal(override,undefined);
 assert.equal(offerDiscountMinor(15000,bundle,override),5000);
});
test('specified tiers use this bundle US price independently from the main discount amount',()=>{
 const override=offerMarketOverrideForTier(bundle,specified,'us');
 assert.deepEqual(override,market);
 assert.equal(offerDiscountMinor(2000,bundle,override),800);
 assert.equal(bundle.discountValue,10000);
});
test('missing or wrong-currency supplemental prices are unavailable rather than a base-amount fallback',()=>{
 assert.equal(offerMarketOverrideForTier({...bundle,marketOverrides:{}},specified,'us'),null);
 assert.equal(offerMarketOverrideForTier({...bundle,marketOverrides:{us:{...market,currencyCode:'EUR'}}},specified,'us'),null);
});
test('percentage and free bundles need no market amount while fixed tiers share their context',()=>{
 assert.equal(offerMarketOverrideForTier({...bundle,discountType:'percentage',discountValue:1000,marketOverrides:undefined},specified,'us'),undefined);
 const free={...bundle,discountValue:0,marketOverrides:undefined};
 assert.deepEqual(offerMarketOverrideForTier(free,specified,'us'),{mode:'specified_amount',currencyCode:'USD',amountMinor:0});
});
test('percentage and no-discount main tiers retain the existing independent bundle pricing',()=>{
 for(const discountType of ['none','percentage'])assert.deepEqual(offerMarketOverrideForTier(bundle,{discountType},'us'),market);
});

test('a free market price remains currency neutral under the active specified tier',()=>{
 const free={...bundle,marketOverrides:{us:{mode:'specified_amount',currencyCode:'EUR',amountMinor:0}}};
 assert.deepEqual(offerMarketOverrideForTier(free,specified,'us'),{mode:'specified_amount',currencyCode:'USD',amountMinor:0});
});
