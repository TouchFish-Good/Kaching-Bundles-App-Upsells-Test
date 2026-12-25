import {createServer} from 'vite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {offerCampaign,offerMarkup} from '../../../tests/theme-app-extension/helpers/offer-fixture.mjs';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const sqlite=new DatabaseSync(':memory:');
sqlite.exec('CREATE TABLE quantity_breaks_translations (shop_handle TEXT, locale TEXT, copy_json TEXT, updated_at TEXT, PRIMARY KEY(shop_handle,locale))');
const database={prepare(sql){return{bind(...args){return{async first(){return sqlite.prepare(sql).get(...args)??null;},async run(){sqlite.prepare(sql).run(...args);}};}};}};
const server=await createServer({root:root+'web',server:{host:'127.0.0.1',port:5350,strictPort:true,hmr:false,ws:false,fs:{allow:[root]}},plugins:[{name:'translation-key-audit',configureServer(vite){vite.middlewares.use(async(req,res,next)=>{
 const url=new URL(req.url,'http://127.0.0.1:5350');
 if(url.pathname==='/local-copy'){
  const {D1TranslationRepository}=await vite.ssrLoadModule(root+'worker/src/db/translations.ts');
  const repository=new D1TranslationRepository(database);const locale=url.searchParams.get('locale')||'en';
  res.setHeader('Content-Type','application/json');
  try{
   if(req.method==='PUT'){let raw='';for await(const chunk of req)raw+=chunk.toString();await repository.write('local-audit',locale,JSON.parse(raw));}
   return res.end(JSON.stringify({translations:await repository.read('local-audit',locale)}));
  }catch(error){res.statusCode=400;return res.end(JSON.stringify({error:error.message}));}
 }
 if(url.pathname==='/translations'){
  res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(await vite.transformIndexHtml(req.url,`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/@fs/${root}docs/local/translation-key-audit/fixture.tsx"></script></html>`));
 }
 if(url.pathname==='/native'){
  const campaign=offerCampaign();campaign.name='Local translation audit';campaign.tiers=[{tierId:'t',quantity:2,recommended:true,discountType:'percentage',discountValue:1000,tag:'{discount_text} {saving_amount} {discount_value}'}];
  campaign.copy={'widget.tier_discount_text':'Tier wording verified','widget.tier_items':'Quantity: {quantity}','widget.tier_savings_badge':'Saved {saving_amount}','widget.no_stock':'Stock translation verified'};
  campaign.widget={showTierSavingsBadge:true};
  const markup=offerMarkup(campaign).replace('data-offer-native="1"',`data-theme-version="${url.searchParams.get('theme')==='2.1'?'2.1':'3.0'}" data-offer-native="1"`);
  res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/theme.css"><style>body{font-family:Arial,sans-serif;margin:24px}main{max-width:390px;margin:auto}</style><main><p>Local native translation audit</p>${markup}</main><script>window.fetch=async(url)=>({ok:true,status:200,json:async()=>url==='/cart/add'?({message:'Out of stock',description:'stock not enough',items:null}):String(url).includes('ajax-cart')?({items:[]}):${JSON.stringify({version:2,clientFeatures:'gift-bundles-v1',campaign})}});</script><script src="/theme.js"></script></html>`);
 }
 if(/^\/theme\.(js|css)$/.test(url.pathname)){const ext=url.pathname.split('.').at(-1);res.setHeader('Content-Type',ext==='js'?'text/javascript':'text/css');return res.end(readFileSync(root+`theme-app-extension/public/app-block.${ext}`));}
 next();
});}}]});
await server.listen();console.log('Local synthetic translation audit: http://127.0.0.1:5350/translations and /native');
