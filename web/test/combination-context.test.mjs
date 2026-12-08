import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'vite';

test('notices follow reachable tiers and effective market money, including percentage main tiers',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {getSpecifiedMarketCombinationRows,getZeroDiscountBundleMarketRows}=await vite.ssrLoadModule('/src/prototype/combination-policy.ts');
  const specified=amountMinor=>({mode:'specified_amount',currencyCode:'CNY',amountMinor});
  const tiers=[{tierId:'a',label:'Percent',quantity:2,discountType:'percentage',discountValue:1000},{tierId:'b',label:'Auto',quantity:3,discountType:'fixed_amount',discountValue:100},{tierId:'c',label:'Market',quantity:4,discountType:'fixed_amount',discountValue:100,marketOverrides:{cn:specified(100)}}];
  const item=(ruleId,discountType,discountValue)=>({ruleId,productId:ruleId,discountType,discountValue,trigger:{type:'quantity',operator:'gte',quantity:2}});
  const module={enabled:true,items:[{...item('x','fixed_amount',0),marketOverrides:{cn:specified(300)}},{...item('y','fixed_price',100),marketOverrides:{cn:specified(200)}},item('zero','percentage',0),item('free','fixed_price',0)]};
  const names={cn:'中国',us:'美国'};
  const rows=getSpecifiedMarketCombinationRows(tiers,names,module);
  assert.deepEqual(rows.map(r=>[r.tierId,r.marketNames,r.sources]),[
   ['a',['中国'],[{kind:'bundle',productId:'x',ruleId:'x',index:0},{kind:'bundle',productId:'y',ruleId:'y',index:1}]],
   ['c',['中国'],[{kind:'tier'},{kind:'bundle',productId:'x',ruleId:'x',index:0},{kind:'bundle',productId:'y',ruleId:'y',index:1}]],
  ]);
  const zero=getZeroDiscountBundleMarketRows(module,tiers,{},names,'zh-Hans');
  assert.equal(zero.some(r=>r.tierId==='free'),false,'fixed price zero is free, not zero discount');
  assert.equal(zero.find(r=>r.tierId==='zero').allMarkets,true);
  assert.deepEqual(zero.find(r=>r.tierId==='x').marketNames,['中国（Auto）','美国']);
  module.items[0].trigger={type:'quantity',operator:'eq',quantity:3};
  const next=getSpecifiedMarketCombinationRows(tiers,names,module);
  assert.deepEqual(next[0].sources,[{kind:'bundle',productId:'y',ruleId:'y',index:1}],'unreachable trigger never appears as a source');
  assert.deepEqual(getZeroDiscountBundleMarketRows({...module,enabled:false},tiers,{},names),[]);
  assert.deepEqual(getSpecifiedMarketCombinationRows(tiers,names,module,['us']),[],'inactive or deleted market overrides cannot appear as restriction sources');
  assert.equal(getZeroDiscountBundleMarketRows(module,tiers,{},names,'zh-Hans',['us']).find(r=>r.tierId==='x').allMarkets,true,'all markets means all currently enabled markets');
  assert.deepEqual(getZeroDiscountBundleMarketRows(module,tiers,{},names,'zh-Hans',[]),[],'no enabled markets means no market rows');
 }finally{await vite.close()}
});


test('one tier row merges markets and uses current rule positions even for repeated products',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {getSpecifiedMarketCombinationRows}=await vite.ssrLoadModule('/src/prototype/combination-policy.ts');
  const rule=(ruleId,market)=>({ruleId,productId:'same',discountType:'fixed_amount',discountValue:100,trigger:{type:'quantity',operator:'gte',quantity:2},marketOverrides:{[market]:{mode:'specified_amount',amountMinor:100,currencyCode:'USD'}}});
  const tiers=[{tierId:'a',label:'Tier',quantity:2,discountType:'percentage',discountValue:1000}];
  const items=[rule('a','us'),rule('b','ca')];
  let rows=getSpecifiedMarketCombinationRows(tiers,{us:'美国',ca:'加拿大'},{enabled:true,items});
  assert.equal(rows.length,1);assert.deepEqual(rows[0].marketNames,['美国','加拿大']);
  assert.deepEqual(rows[0].sources.map(s=>[s.ruleId,s.index]),[['a',0],['b',1]]);
  rows=getSpecifiedMarketCombinationRows(tiers,{us:'美国',ca:'加拿大'},{enabled:true,items:[items[1],items[0]]});
  assert.deepEqual(rows[0].sources.map(s=>[s.ruleId,s.index]),[['b',0],['a',1]]);
 }finally{await vite.close()}
});
