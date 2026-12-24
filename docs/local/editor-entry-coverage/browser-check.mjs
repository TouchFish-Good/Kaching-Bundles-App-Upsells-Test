import {chromium} from '/Users/SL/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='/Users/SL/Desktop/多件折扣-测试环境/duojianzhekou-test/docs/local/editor-entry-coverage';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
try{
for(const before of [true,false])for(const width of [1440,390])for(const kind of ['products','collections']){
 const page=await browser.newPage({viewport:{width,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let requests=0;const pending=[];const products=[{id:'product-1',title:'示例商品',imageUrl:null}];
 await page.route('**/api/**',async r=>{
  const u=new URL(r.request().url());let data={};
  if(u.pathname.endsWith('/coverage')){
   requests++;const candidate=r.request().postDataJSON().campaign;
   assert.equal(candidate.id,'editing');assert.equal(candidate.scope.kind,kind);
   data={state:kind==='products'?'clear':'conflict',conflicts:kind==='products'?[]:[{campaignId:'other',campaignName:'重叠活动',discountName:'重叠折扣',itemId:'collection-1',itemName:'示例分类',type:kind}]};
   await new Promise(resolve=>pending.push(resolve));
  }else if(/\/collections\/[^/]+\/products$/.test(u.pathname))data={products,nextPageInfo:null};
  else if(u.pathname.endsWith('/collections/collection-1'))data={collection:{id:'collection-1',title:'示例分类',kind:'manual',productsCount:1,imageUrl:null}};
  else if(u.pathname.endsWith('/collections'))data={collections:[{id:'collection-1',title:'示例分类',kind:'manual',productsCount:1,imageUrl:null}],nextPageInfo:null};
  else if(u.pathname.endsWith('/products'))data={products,nextPageInfo:null,missingIds:[]};
  else if(u.pathname.endsWith('/translations'))data={translations:{}};
  else data={shopCurrencyCode:'USD',markets:[]};
  try{await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});}catch(e){if(!/closed|handled|cancel/i.test(e.message))throw e;}
 });
 const base=`http://127.0.0.1:${before?4378:4379}`;
 const url=`${base}/?lang=zh-Hans&edit=1&kind=${kind}&priority=1`;
 const scope=page.locator('[class*="editorPanelWithAction"]').first();
 const state=expected=>page.locator(`button[data-coverage-state="${expected}"]`).waitFor();
 await page.goto(url);
 if(before){
  await state('idle');await page.waitForLoadState('networkidle');assert.equal(requests,0);
  await scope.screenshot({path:`${out}/before-${kind}-${width}.png`});
 }else{
  await state('checking');assert.equal(requests,1);
  assert.equal(await scope.locator('button[data-coverage-state]').isDisabled(),true);
  await scope.screenshot({path:`${out}/after-checking-${kind}-${width}.png`});
  pending.shift()();await state(kind==='products'?'clear':'conflict');
  if(kind==='collections'){await scope.getByText('重叠活动',{exact:true}).waitFor();await scope.getByText('指定商品折扣',{exact:true}).waitFor();}
  await scope.screenshot({path:`${out}/after-result-${kind}-${width}.png`});
  // Re-enter within 30s: a new editor must check again despite the previous result.
  await page.reload();await state('checking');assert.equal(requests,2);pending.shift()();await state(kind==='products'?'clear':'conflict');
  await page.goto(`${base}/?lang=zh-Hans`);await state('idle');assert.equal(requests,2,'new blank campaign sends no coverage check');
  await page.goto(url);await state('checking');assert.equal(requests,3);
  await page.goto(`${base}/?lang=zh-Hans`);await state('idle');pending.shift()();await page.waitForLoadState('networkidle');await state('idle');
 }
 assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 results.push({before,width,kind,coverageRequests:requests,pageErrors:errors,overflow:false});await page.close();
}
await writeFile(out+'/results.json',JSON.stringify({fixture:'Real React CampaignEditor with mocked catalog and coverage; saved campaign route query exercises editor entry. No authenticated store operations.',results},null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
