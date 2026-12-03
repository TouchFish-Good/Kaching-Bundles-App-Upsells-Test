import http from 'node:http';
import fs from 'node:fs';
import {parseHTML} from 'linkedom';
import {execFileSync} from 'node:child_process';
import {offerCampaign,offerMarkup} from '../../../tests/theme-app-extension/helpers/offer-fixture.mjs';
const root=new URL('../../../',import.meta.url);
const previous=execFileSync('git',['show','5a6adcc:theme-app-extension/public/app-block.js'],{cwd:root,encoding:'utf8'});
const read=p=>fs.readFileSync(new URL(p,root),'utf8');
http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/runtime.js'){res.setHeader('Content-Type','text/javascript');return res.end(url.searchParams.get('before')==='1'?previous:read('theme-app-extension/public/app-block.js'));}
 if(url.pathname==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(read('theme-app-extension/public/app-block.css'));}
 const campaign=offerCampaign();campaign.name='Multi-buy activity';campaign.tiers.forEach(t=>{t.discountType='percentage';t.discountValue=1000;});campaign.bundles.items[0].productId='p-a';
 const theme=url.searchParams.get('theme')||'3.0';
 let markup=offerMarkup(campaign).replace('data-product-id="main"','data-product-id="p-a"');
 {const {document}=parseHTML('<html><body>'+markup+'</body></html>');for(const attr of ['data-offer-product','data-offer-ref']){const seen=new Set();for(const node of document.querySelectorAll('['+attr+']')){const id=node.getAttribute(attr);if(seen.has(id))node.remove();seen.add(id);}}markup=document.body.innerHTML;}
 if(theme==='2.1')markup=markup.replace('data-shop="test"','data-shop="test" data-shop-id="900001" data-theme-version="2.1"');
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><style>body{font:14px system-ui;background:#f5f5f5;color:#222;margin:24px}main{max-width:720px;margin:auto;background:white;padding:24px;border-radius:12px}h1{font-size:22px}.quantity-breaks-app-block{max-width:650px}</style><main><h1>Local mock · OS${theme} · Product A</h1><p>A is configured as both gift and bundle. Expected: A retains its main tier discount; A accessory cards hidden; B/D retained.</p>${markup}<p id="status"></p></main><script>window.fetch=async(url,init)=>({ok:true,json:async()=>String(url).includes('/campaign')?${JSON.stringify({version:2,clientFeatures:'gift-bundles-v1',campaign})}:{items:[]}});</script><script src="/runtime.js?before=${url.searchParams.get('before')||'0'}"></script>`);
}).listen(5210,'127.0.0.1',()=>console.log('Local role-filter mock: http://127.0.0.1:5210'));
