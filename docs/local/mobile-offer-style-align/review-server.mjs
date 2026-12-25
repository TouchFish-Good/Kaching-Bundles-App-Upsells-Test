import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { offerCampaign, offerMarkup } from '../../../tests/theme-app-extension/helpers/offer-fixture.mjs';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const before={};
for(const ext of ['js','css'])before[ext]=execFileSync('git',['show',`HEAD:theme-app-extension/public/app-block.${ext}`],{cwd:root,encoding:'utf8'});
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="8" fill="#eee9e1"/><path d="M30 28 46 20h28l16 8 16 24-19 10-6-9v49H39V53l-6 9-19-10Z" fill="#899890"/></svg>');
function campaignFor(url){
 const c=offerCampaign();
 const colors={sectionTitle:'#123456',title:'#235634',badgeBackground:'#345678',badgeText:'#fedcba',price:'#852369',comparePrice:'#395b71',savings:'#8a4712',variant:'#613e8d',border:'#785634',selectedBorder:'#438765',eligibleBackground:'#f7e3d2',lockedBackground:'#bbeedd80',lockedIcon:'#b23456'};
 const typography=Object.fromEntries(Object.keys({sectionTitle:1,title:1,badge:1,price:1,comparePrice:1,savings:1,variant:1}).map((k,i)=>[k,{sizePx:21+i,weight:300+(i%5)*100}]));
 for(const kind of ['gifts','bundles']){
  c[kind].display={...c[kind].display,labelPosition:url.searchParams.get('label')||'below_title',showSavings:!url.searchParams.has('nosavings'),showLockedProductInfo:url.searchParams.has('info')};
  c[kind].items.forEach((r,i)=>{r.trigger.quantity=i?99:1;r.label=kind==='gifts'?'FREE {original_price}':'Save 50%';if(url.searchParams.has('single'))r.allowedVariantIds=r.allowedVariantIds.slice(0,1)});
  for(const d of ['desktop','mobile']){
   c[kind].style[d].layout={mode:url.searchParams.has('carousel')?'carousel':'grid',cardLayout:kind==='gifts'&&url.searchParams.has('tiered')?'tiered':url.searchParams.get('layout')||'stacked',columns:url.searchParams.get('layout')==='horizontal'?3:url.searchParams.get('layout')==='grid'?2:1,columnGapPx:12,rowGapPx:12};
   if(!url.searchParams.has('defaults')){c[kind].style[d].colors=d==='mobile'?colors:Object.fromEntries(Object.keys(colors).map(k=>[k,'#ee1111']));c[kind].style[d].typography=d==='mobile'?typography:Object.fromEntries(Object.keys(typography).map(k=>[k,{sizePx:11,weight:900}]));}
  }
 }
 if(url.searchParams.has('legacy'))for(const kind of ['gifts','bundles'])for(const d of ['desktop','mobile'])c[kind].style[d].colors={text:'#176b8f'};
 if(url.searchParams.has('inherit'))for(const kind of ['gifts','bundles'])for(const d of ['desktop','mobile']){delete c[kind].style[d].colors?.variant;delete c[kind].style[d].typography?.variant;}
 c.widget={version:1,showCartVariantDetails:true,showPriceSummary:true,colors:{cartLine:'#008877',summaryLabel:'#663399',variantBorder:'#cc1177',variantBackground:'#fff2ae',variantValue:'#146782',status:'#386f89'},typography:{cartLine:{sizePx:19,weight:500},summaryLabel:{sizePx:15,weight:300},variantValue:{sizePx:18,weight:500},status:{sizePx:17,weight:600}},mobile:{showCartVariantDetails:true,showPriceSummary:true,colors:{cartLine:'#008877',summaryLabel:'#663399',variantBorder:'#cc1177',variantBackground:'#fff2ae',variantValue:'#146782',status:'#386f89'},typography:{cartLine:{sizePx:19,weight:500},summaryLabel:{sizePx:15,weight:300},variantValue:{sizePx:18,weight:500},status:{sizePx:17,weight:600}}}};
 return c;
}
const server=await createServer({root:root+'web',server:{host:'127.0.0.1',port:5349,strictPort:true,hmr:false,ws:false,fs:{allow:[root]}},plugins:[{name:'offer-mobile-style-review',configureServer(vite){vite.middlewares.use(async(req,res,next)=>{
 const url=new URL(req.url,'http://127.0.0.1:5349');
 if(url.pathname==='/data.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(campaignFor(url)));}
 if(url.pathname==='/native'){
  const campaign=campaignFor(url);
  let markup=offerMarkup(campaign).replace('data-offer-native="1"','data-theme-version="'+(url.searchParams.get('theme')||'3.0')+'" data-offer-native="1"');
  if(url.searchParams.has('unready'))markup=markup.replace(/data-price="2000"/g,'data-price="invalid"');
  markup=markup.replace(/data-offer-product="([^"]+)"/g,(_,id)=>`data-image="${image}" data-offer-product="${id}"`).replace('data-title="Product c"','data-title="Everyday cotton T-shirt with a long product title"');
  const prefix=url.searchParams.has('before')?'/before':'/current';
  const html=`<!doctype html><html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Offer mobile style alignment</title><link rel="stylesheet" href="${prefix}.css"><style>body{margin:24px;font-family:Arial,sans-serif;color:#171717}main{width:${Number(url.searchParams.get('width')||560)}px;max-width:100%;margin:auto}</style><main><p>Local native ${url.searchParams.get('theme')||'3.0'} · ${url.searchParams.has('before')?'reference':'updated'}</p>${markup}</main><script>window.fetch=async()=>({ok:true,json:async()=>(${JSON.stringify({version:2,clientFeatures:'gift-bundles-v1',campaign})})});</script><script src="${prefix}.js"></script></html>`;
  res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);
 }
 if(/^\/(before|current)\.(css|js)$/.test(url.pathname)){
  const [,version,ext]=url.pathname.match(/^\/(before|current)\.(css|js)$/);res.setHeader('Content-Type',ext==='css'?'text/css':'text/javascript');return res.end(version==='before'?before[ext]:readFileSync(root+`theme-app-extension/public/app-block.${ext}`));
 }
 if(url.pathname==='/react'){
  const html=await vite.transformIndexHtml(req.url,`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bundle single-column React review</title><div id="root"></div><script type="module" src="/@fs/${root}docs/local/mobile-offer-style-align/fixture.tsx"></script></html>`);res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);
 }
 next();
});}}]});
await server.listen();console.log('http://127.0.0.1:5349/native and /react (local synthetic data only)');
