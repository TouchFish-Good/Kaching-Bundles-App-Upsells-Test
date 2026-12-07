import {expect,it} from 'vitest';
import {buildDiscountRule,OfferMoneyConflictError} from '../src/services/discounts';
import {offerDraft} from './helpers/offers';
function campaign(){const c=offerDraft();const base=c.tiers[0];c.tiers=[{...base,tierId:'pct',displayOrder:0,quantity:2,discountType:'percentage',discountValue:1000},{...base,tierId:'fixed',displayOrder:1,quantity:3,discountType:'fixed_amount',discountValue:1000,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:2000},cn:{mode:'specified_amount',currencyCode:'CNY',amountMinor:3000},jp:{mode:'specified_amount',currencyCode:'JPY',amountMinor:40}}}];return c;}
it('publishes free gifts with percentage tiers and consistent market fixed amounts',()=>{expect(buildDiscountRule(campaign(),'USD')).toMatchObject({schemaVersion:2});});
it('still rejects positive fixed amounts using incompatible money contexts',()=>{const c=campaign();c.tiers.push({...c.tiers[1],tierId:'auto',displayOrder:2,quantity:4,marketOverrides:{}});expect(()=>buildDiscountRule(c,'USD')).toThrow(/mixed currency/);});
it('does not treat a zero base value with a positive market override as currency neutral',()=>{const c=campaign();delete c.tiers[1].marketOverrides!.us;c.tiers.push({...c.tiers[1],tierId:'zero',displayOrder:2,quantity:4,discountValue:0,marketOverrides:{us:{mode:'specified_amount',currencyCode:'USD',amountMinor:1}}});expect(()=>buildDiscountRule(c,'USD')).toThrow(/mixed currency/);});

it('provides structured conflict locations before publication instead of only a generic message',()=>{
 const c=campaign();c.tiers.push({...c.tiers[1],tierId:'auto',displayOrder:2,quantity:4,marketOverrides:{}});
 try{buildDiscountRule(c,'USD');throw Error('Expected conflict');}catch(error){
  expect(error).toBeInstanceOf(OfferMoneyConflictError);
  expect((error as OfferMoneyConflictError).moneyConflicts).toEqual(expect.arrayContaining([expect.objectContaining({marketId:'us',rules:expect.arrayContaining([expect.objectContaining({kind:'tier',id:'fixed',index:1,mode:'specified_amount',currencyCode:'USD'}),expect.objectContaining({kind:'tier',id:'auto',index:2,mode:'auto_convert'})])})]));
 }
});
