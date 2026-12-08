import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'vite';

test('money conflict details identify market, tier and bundle titles with their actual modes',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {CampaignApiError}=await vite.ssrLoadModule('/src/prototype/campaign-api.ts');
  const {campaignSaveErrorMessage}=await vite.ssrLoadModule('/src/prototype/offer-money-conflict-details.ts');
  const conflicts=[{marketId:'cn',rules:[{kind:'tier',id:'t3',index:1,label:'买三件',mode:'specified_amount',currencyCode:'CNY'},{kind:'bundle',id:'a',index:0,productId:'p1',mode:'auto_convert'},{kind:'bundle',id:'b',index:1,productId:'p2',mode:'specified_amount',currencyCode:'CNY'}]}];
  const error=new CampaignApiError(400,'Unsafe mixed currency/money modes in gift/bundle publication.',undefined,conflicts);
  const calls=[];
  const fetcher=async url=>{calls.push(url);return Response.json(url.includes('/markets')?{markets:[{id:'cn',name:'中国'}]}:{products:[{id:'p1',title:'商品 A'},{id:'p2',title:'商品 B'}]});};
  const message=await campaignSaveErrorMessage(error,'zh-Hans',fetcher);
  for(const value of ['中国','商品 A','自动换算','指定市场金额','CNY'])assert.ok(message.includes(value),message);
  assert.doesNotMatch(message,/Unsafe mixed|赠品|买三件|商品 B/);assert.equal(calls.length,2);
  const tied=new CampaignApiError(400,error.message,undefined,[{marketId:'cn',rules:conflicts[0].rules.slice(1)}]);
  const tiedMessage=await campaignSaveErrorMessage(tied,'zh-Hans',fetcher);
  assert.match(tiedMessage,/商品 A/);assert.match(tiedMessage,/商品 B/);
  const fallback=await campaignSaveErrorMessage(error,'zh-Hans',async()=>{throw Error('unavailable')});
  assert.match(fallback,/cn/);assert.match(fallback,/p1/);assert.match(fallback,/#1/);
  const pairError=new CampaignApiError(400,error.message,undefined,[
    {marketId:'cn',reason:'same_main_product',rules:conflicts[0].rules.slice(0,2)},
    {marketId:'cn',reason:'different_main_products',rules:conflicts[0].rules.slice(1)},
  ]);
  const pairMessage=await campaignSaveErrorMessage(pairError,'zh-Hans',fetcher);
  assert.match(pairMessage,/买三件/);assert.match(pairMessage,/商品 A/);assert.doesNotMatch(pairMessage,/商品 B|其余金额规则/);
  const triggered=new CampaignApiError(400,error.message,undefined,[{marketId:'cn',reason:'bundle_trigger',rules:[conflicts[0].rules[1],conflicts[0].rules[0],{...conflicts[0].rules[0],id:'t4',index:2,label:'无关重复档位'}]}]);
  const triggeredMessage=await campaignSaveErrorMessage(triggered,'zh-Hans',fetcher);
  assert.match(triggeredMessage,/商品 A/);assert.match(triggeredMessage,/触发档位.*买三件/);assert.doesNotMatch(triggeredMessage,/无关重复档位|其余金额规则/);
  triggered.moneyConflicts[0].rules[2].mode='auto_convert';
  const mixedMessage=await campaignSaveErrorMessage(triggered,'zh-Hans',fetcher);
  assert.match(mixedMessage,/买三件/);assert.match(mixedMessage,/无关重复档位/);assert.match(mixedMessage,/调整档位设置或触发条件/);
  assert.match(await campaignSaveErrorMessage(new CampaignApiError(409,'Collection membership verification found no current products.'),'zh-Hans',async()=>{throw Error('must not request names')}),/所选分类暂无商品，无法启用活动/);
  let unrelatedCalls=0;assert.equal(await campaignSaveErrorMessage(Error('Other error'),'en',async()=>{unrelatedCalls++;}),'Other error');assert.equal(unrelatedCalls,0);
 }finally{await vite.close();}
});
