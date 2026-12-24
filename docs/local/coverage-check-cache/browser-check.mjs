import {chromium} from '/Users/SL/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='/Users/SL/Desktop/多件折扣-测试环境/duojianzhekou-test/docs/local/coverage-check-cache';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
try {
 for(const before of [true,false]) for(const width of [1440,390]) {
  const page=await browser.newPage({viewport:{width,height:960}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{const original=Date.now;window.coverageTimeOffset=0;Date.now=()=>original()+window.coverageTimeOffset;});
  let requests=0,collectionLoads=0,failNext=false;
  const products=[{id:'product-1',title:'示例商品',imageUrl:null}];
  await page.route('**/api/**',async r=>{
   const u=new URL(r.request().url());let data={};let status=200;
   if(u.pathname.endsWith('/coverage')) {
    requests++;
    const kind=r.request().postDataJSON().campaign.scope.kind;
    if(failNext){status=503;failNext=false;data={error:'Fixture unavailable'};}
    else data={state:kind==='collections'?'conflict':'clear',conflicts:kind==='collections'?[{campaignId:'other',campaignName:'重叠活动',discountName:'重叠折扣',itemId:'collection-1',itemName:'示例分类',type:kind}]:[]};
   } else if(/\/collections\/[^/]+\/products$/.test(u.pathname)){collectionLoads++;data={products,nextPageInfo:null};}
   else if(u.pathname.endsWith('/collections'))data={collections:[{id:'collection-1',title:'示例分类',kind:'manual',productsCount:1,imageUrl:null}],nextPageInfo:null};
   else if(u.pathname.endsWith('/products'))data={products,nextPageInfo:null,missingIds:[]};
   else if(u.pathname.endsWith('/markets'))data={shopCurrencyCode:'USD',markets:[]};
   else if(u.pathname.endsWith('/translations'))data={translations:{}};
   await r.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.goto(`http://127.0.0.1:${before?4368:4369}/?lang=zh-Hans&priority=1`);
  const check=page.locator('button[data-coverage-state]');
  await check.waitFor();
  const scope=page.locator('[class*="editorPanelWithAction"]').first();
  const switchScope=async kind=>page.locator('input[name="campaign-scope"]').nth(kind==='collections'?1:0).check();
  const state=async expected=>{await page.locator(`button[data-coverage-state="${expected}"]`).waitFor();};
  const choose=async kind=>{
   await page.getByRole('button',{name:kind==='products'?'添加商品':'添加商品分类',exact:true}).first().click();
   const dlg=page.getByRole('dialog');
   await dlg.locator('li').filter({hasText:kind==='products'?'示例商品':'示例分类'}).locator('input[type=checkbox]').check();
   await dlg.getByRole('button',{name:'选择 1 项',exact:true}).click();
  };
  await choose('products');await state('clear');
  await switchScope('collections');await choose('collections');await state('conflict');
  await page.getByText('重叠活动',{exact:true}).waitFor();
  await scope.screenshot({path:`${out}/${before?'before':'after'}-initial-${width}.png`});
  assert.equal(requests,2);
  await switchScope('products');
  if(before) await state('idle'); else await state('clear');
  await switchScope('collections');
  if(before)await state('idle');else {
   await state('conflict');
   assert.equal(await scope.locator('[class*="overlapGuard"] table').count(),2);
   await scope.getByText('指定商品折扣',{exact:true}).waitFor();
  }
  assert.equal(requests,2,'scope switching reuses results without more coverage requests');
  await scope.screenshot({path:`${out}/${before?'before':'after'}-restored-${width}.png`});
  if(!before){
   const beforePreview=collectionLoads;
   for(let i=0;i<2;i++){await switchScope('products');await state('clear');await switchScope('collections');await state('conflict');}
   assert.equal(requests,2);
   await page.getByRole('button',{name:'添加商品分类',exact:true}).first().click();
   await page.getByRole('dialog').getByRole('button',{name:'选择 1 项',exact:true}).click();
   await state('conflict');assert.equal(requests,2,'same selection reuses cache');
   await check.click();await state('conflict');assert.equal(requests,3,'manual action forces request');
   await switchScope('products');await state('clear');
   await page.evaluate(()=>window.coverageTimeOffset+=30_001);
   await switchScope('collections');await state('conflict');assert.equal(requests,4,'expired cache checks automatically');
   failNext=true;await check.click();await state('unverified');assert.equal(requests,5);
   await switchScope('products');await state('clear');
   await switchScope('collections');await state('conflict');assert.equal(requests,7,'failed force invalidates previous cache; other scope also expired');
   await page.locator('#schedule-starts-at').fill('2027-03-01T10:00');await state('conflict');
   // Wait for the result of the schedule check, rather than the prior visible state.
   await page.waitForFunction(()=>document.querySelector('#schedule-starts-at').value==='2027-03-01T10:00');
   assert.equal(requests,8,'schedule update rechecks');
   assert.ok(collectionLoads>beforePreview,'independent preview may still load collection members');
   await scope.screenshot({path:`${out}/after-rechecked-${width}.png`});
  }
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert.equal(overflow,false);assert.deepEqual(errors,[]);
  results.push({before,width,coverageRequests:requests,collectionLoads,pageErrors:errors,overflow});
  await page.close();
 }
 await writeFile(out+'/results.json',JSON.stringify({fixture:'Real React editor in Chrome; mocked catalog, coverage and session. No real SHOPLINE validation or mutation.',results},null,2));
 console.log(JSON.stringify(results));
} finally {await browser.close();}
