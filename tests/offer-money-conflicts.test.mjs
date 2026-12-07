import assert from 'node:assert/strict';
import {test} from 'node:test';
import {findOfferMoneyConflicts} from '../shared/offer-money-conflicts.mjs';
const specified=currencyCode=>({mode:'specified_amount',amountMinor:500,currencyCode});
const item=(id,marketOverrides={},discountValue=500)=>({ruleId:id,productId:'p-'+id,displayOrder:0,discountType:'fixed_price',discountValue,marketOverrides});
test('conflict report locates only participating configured monetary rules in each market',()=>{
 const c={tiers:[{tierId:'percent',discountType:'percentage',discountValue:1000},{tierId:'three',label:'Three',discountType:'fixed_amount',discountValue:100,marketOverrides:{cn:specified('CNY')}}],gifts:{enabled:true,items:[item('gift',{},0)]},bundles:{enabled:true,items:[item('auto',{cn:{mode:'auto_convert'}}),item('market',{cn:specified('CNY')})]}};
 const conflicts=findOfferMoneyConflicts(c);
 assert.equal(conflicts.length,1);assert.equal(conflicts[0].marketId,'cn');
 assert.deepEqual(conflicts[0].rules.map(r=>[r.kind,r.id,r.index,r.mode]),[['tier','three',1,'specified_amount'],['bundle','auto',0,'auto_convert'],['bundle','market',1,'specified_amount']]);
 assert.equal(conflicts[0].rules[0].label,'Three');assert.equal(conflicts[0].rules[1].productId,'p-auto');
 c.bundles.items[0].marketOverrides.cn=specified('CNY');assert.deepEqual(findOfferMoneyConflicts(c),[]);
 c.bundles.items[0].marketOverrides.cn=specified('USD');assert.equal(findOfferMoneyConflicts(c).length,1);
});
test('different markets, free gifts, percentage and disabled bundles do not create false conflicts',()=>{
 const c={tiers:[{tierId:'percent',discountType:'percentage',discountValue:1000}],gifts:{enabled:true,items:[item('free',{},0)]},bundles:{enabled:true,items:[item('a',{us:specified('USD'),jp:{mode:'auto_convert'}})]}};
 assert.deepEqual(findOfferMoneyConflicts(c),[]);
 c.bundles.items.push(item('b'));assert.equal(findOfferMoneyConflicts(c).length,1);
 c.bundles.enabled=false;assert.deepEqual(findOfferMoneyConflicts(c),[]);
});
