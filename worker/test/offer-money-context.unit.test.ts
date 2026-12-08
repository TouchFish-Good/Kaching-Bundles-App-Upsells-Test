import {expect,it} from 'vitest';
import {buildDiscountRule,OfferMoneyConflictError} from '../src/services/discounts';
import {offerDraft} from './helpers/offers';
import {defaultOfferModule} from '../../shared/offer-core.mjs';
function campaign(){const c=offerDraft();const base=c.tiers[0];c.tiers=[{...base,tierId:'pct',displayOrder:0,quantity:2,discountType:'percentage',discountValue:1000},{...base,tierId:'fixed',displayOrder:1,quantity:3,discountType:'fixed_amount',discountValue:1000,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:2000},cn:{mode:'specified_amount',currencyCode:'CNY',amountMinor:3000},jp:{mode:'specified_amount',currencyCode:'JPY',amountMinor:40}}}];return c;}
function withBundle(c=campaign(),tierIds=['fixed']) {
 c.bundles={...defaultOfferModule('bundles'),enabled:true,items:[{ruleId:'a',productId:'bundle',allowedVariantIds:['v'],displayOrder:0,quantity:1,label:'',labelPosition:'corner',showImage:true,discountType:'fixed_price',discountValue:100,trigger:{type:'tiers',tierIds}}]};
 return c;
}
it('publishes free gifts with percentage tiers and independent market fixed amounts',()=>{expect(buildDiscountRule(campaign(),'USD')).toMatchObject({schemaVersion:2});});
it('preserves independent tier market modes for multiple products without compatibility hints',()=>{
 const c=campaign();c.scope.productIds!.push('other');c.tiers.push({...c.tiers[1],tierId:'auto',displayOrder:2,quantity:4,marketOverrides:{}});
 expect(buildDiscountRule(c,'USD')).toMatchObject({schemaVersion:2});
});
it('rejects bundle money modes that differ from its own trigger tiers',()=>{expect(()=>buildDiscountRule(withBundle(),'USD')).toThrow(/mixed currency/);});
it('does not treat a zero base value with a positive market override as currency neutral',()=>{
 const c=campaign();c.tiers.push({...c.tiers[1],tierId:'zero',displayOrder:2,quantity:4,discountValue:0,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:1}}});
 expect(()=>buildDiscountRule(withBundle(c,['zero']),'USD')).toThrow(/mixed currency/);
});
it('provides a bundle location and its trigger tier before publication',()=>{
 const c=withBundle();
 try{buildDiscountRule(c,'USD');throw Error('Expected conflict');}catch(error){
  expect(error).toBeInstanceOf(OfferMoneyConflictError);
  expect((error as OfferMoneyConflictError).moneyConflicts).toEqual(expect.arrayContaining([expect.objectContaining({marketId:'us',reason:'bundle_market_amount_required',rules:expect.arrayContaining([expect.objectContaining({kind:'bundle',id:'a',index:0,mode:'auto_convert'}),expect.objectContaining({kind:'tier',id:'fixed',index:1,mode:'specified_amount',currencyCode:'USD'})])})]));
 }
});
it('publishes matched bundle markets with independent numeric prices',()=>{
 const c=withBundle();c.bundles!.items[0].marketOverrides={us:{mode:'specified_amount',currencyCode:'USD',amountMinor:500},cn:{mode:'specified_amount',currencyCode:'CNY',amountMinor:600},jp:{mode:'specified_amount',currencyCode:'JPY',amountMinor:70}};
 expect(buildDiscountRule(c,'USD')).toMatchObject({schemaVersion:2,bundles:{items:[{marketOverrides:{us:{amountMinor:500},jp:{amountMinor:70}}}]}});
 expect(c.gifts!.items[0].marketOverrides).toBeUndefined();
});
it('checks other bundle markets even when its US market matches',()=>{
 const c=withBundle();c.bundles!.items[0].marketOverrides={us:{mode:'specified_amount',currencyCode:'USD',amountMinor:500}};
 try{buildDiscountRule(c,'USD');throw Error('Expected conflict');}catch(error){
  expect(error).toBeInstanceOf(OfferMoneyConflictError);
  expect((error as OfferMoneyConflictError).moneyConflicts.map(c=>c.marketId)).toEqual(['cn','jp']);
 }
});

it('publishes one bundle price supplement for both automatic and specified trigger tiers',()=>{
 const c=withBundle();c.tiers.push({...c.tiers[1],tierId:'auto',displayOrder:2,quantity:4,marketOverrides:{}});
 c.bundles!.items[0].trigger={type:'tiers',tierIds:['fixed','auto']};
 c.bundles!.items[0].marketOverrides={us:{mode:'specified_amount',currencyCode:'USD',amountMinor:500},cn:{mode:'specified_amount',currencyCode:'CNY',amountMinor:600},jp:{mode:'specified_amount',currencyCode:'JPY',amountMinor:70}};
 expect(buildDiscountRule(c,'USD')).toMatchObject({schemaVersion:2,bundles:{items:[{discountValue:100,marketOverrides:{us:{amountMinor:500}}}]}});
});
