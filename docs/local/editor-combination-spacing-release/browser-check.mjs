import {chromium} from '/Users/SL/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='/Users/SL/Desktop/多件折扣-测试环境/duojianzhekou-test/docs/local/editor-combination-spacing-release';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
try{
for(const before of [true,false])for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async r=>{const u=new URL(r.request().url());const d=u.pathname.endsWith('/products')?{products:[],nextPageInfo:null,missingIds:[]}:u.pathname.endsWith('/translations')?{translations:{}}:{shopCurrencyCode:'USD',markets:[]};await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(d)});});
 await page.goto(`http://127.0.0.1:${before?4398:4399}/?lang=zh-Hans`);
 const heading=page.locator('#store-discount-combination-title');await heading.waitFor();
 const panel=heading.locator('xpath=ancestor::details');
 const group=page.locator('[class*="combinationControls"]').first();
 const styles=await heading.evaluate(el=>({marginTop:getComputedStyle(el).marginTop,previousDivider:el.previousElementSibling?.className.includes('editorDivider')}));
 styles.controlsMargin=await group.evaluate(el=>getComputedStyle(el).marginTop);
 assert.equal(styles.marginTop,before?'0px':'16px');assert.equal(styles.controlsMargin,before?'16px':'7px');assert.equal(styles.previousDivider,before);
 const switches=group.getByRole('switch');assert.equal(await switches.count(),3);
 for(let n=0;n<3;n++){const toggle=switches.nth(n);assert.equal(await toggle.getAttribute('aria-checked'),'false');await toggle.click();assert.equal(await toggle.getAttribute('aria-checked'),'true');await toggle.click();}
 await panel.screenshot({path:`${out}/${before?'before':'after'}-${width}.png`});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);assert.deepEqual(errors,[]);
 results.push({before,width,styles,overflow,pageErrors:errors});await page.close();
}
await writeFile(out+'/results.json',JSON.stringify({fixture:'Real React CampaignEditor with mocked directory/market APIs; no store mutation',results},null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
