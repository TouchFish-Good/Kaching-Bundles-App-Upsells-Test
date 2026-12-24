import {chromium} from '/Users/SL/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='/Users/SL/Desktop/多件折扣-测试环境/duojianzhekou-test/docs/local/store-discount-combination-title';
await mkdir(out,{recursive:true});
const labels={en:'Combine with store discounts',fr:'Cumuler avec les remises de la boutique',de:'Mit Shop-Rabatten kombinieren',es:'Combinar con descuentos de la tienda',it:'Cumula con gli sconti del negozio',nl:'Combineren met winkelkortingen',sv:'Kombinera med butikens rabatter',tr:'Mağaza indirimleriyle birleştir','pt-BR':'Acumular com descontos da loja','zh-Hans':'叠加主站折扣','zh-Hant':'疊加主站折扣',id:'Gabungkan dengan diskon toko',ja:'ストア割引と併用',ms:'Gabungkan dengan diskaun kedai',th:'ใช้ร่วมกับส่วนลดของร้านค้า',vi:'Kết hợp với ưu đãi của cửa hàng'};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
try {
for(const before of [true,false])for(const width of [1440,390])for(const [locale,title]of Object.entries(labels)){
 if(before&&!['en','zh-Hans'].includes(locale))continue;
 const page=await browser.newPage({viewport:{width,height:960}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async r=>{const path=new URL(r.request().url()).pathname;let data=path.endsWith('/products')?{products:[],nextPageInfo:null,missingIds:[]}:path.endsWith('/translations')?{translations:{}}:{shopCurrencyCode:'USD',markets:[]};await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto(`http://127.0.0.1:${before?4368:4369}/?lang=${locale}`);
 const group=page.locator('[class*="combinationControls"]').first();await group.waitFor({state:'attached'});
 const panel=group.locator('xpath=ancestor::details');if(!(await panel.evaluate(el=>el.open)))await panel.locator(':scope > summary').click();
 await group.scrollIntoViewIfNeeded();
 const heading=page.locator('#store-discount-combination-title');
 if(before)assert.equal(await heading.count(),0);else{
  assert.equal(await heading.textContent(),title);
  const style=await heading.evaluate(el=>({size:getComputedStyle(el).fontSize,weight:getComputedStyle(el).fontWeight}));assert.deepEqual(style,{size:'13px',weight:'700'});
  assert.equal(await group.getAttribute('aria-labelledby'),'store-discount-combination-title');
  assert.equal(await group.getByRole('switch').count(),3);
  const toggle=group.getByRole('switch').nth(1);assert.equal(await toggle.getAttribute('aria-checked'),'false');await toggle.click();assert.equal(await toggle.getAttribute('aria-checked'),'true');await toggle.click();
 }
 if(['en','zh-Hans'].includes(locale)){
  await panel.screenshot({path:`${out}/${before?'before':'after'}-${locale}-${width}.png`});
 }
 assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 results.push({before,width,locale,heading:before?null:title,pageErrors:errors});await page.close();
}
await writeFile(out+'/results.json',JSON.stringify({fixture:'Real React CampaignEditor, mocked catalog and market responses. No store operations.',results},null,2));console.log(JSON.stringify({scenarios:results.length,passed:results.length}));
}finally{await browser.close();}
