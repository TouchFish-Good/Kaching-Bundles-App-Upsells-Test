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
 const c=offerCampaign(), layout=url.searchParams.get('layout')||'stacked';
 c.gifts.items=c.gifts.items.slice(0,1);
 for(const kind of ['gifts','bundles']){
  c[kind].display={...c[kind].display,labelPosition:url.searchParams.get('label')||'below_title',showImage:url.searchParams.get('image')!=='false',showSavings:true};
  for(const d of ['desktop','mobile'])c[kind].style[d].layout={mode:url.searchParams.has('carousel')?'carousel':'grid',cardLayout:layout,columns:layout==='stacked'?1:layout==='grid'?2:3,columnGapPx:12,rowGapPx:12};
  c[kind].items.forEach((r,i)=>{r.label=kind==='gifts'?'FREE':'Save 50%';if(i===1)r.allowedVariantIds=r.allowedVariantIds.slice(0,1);});
 }
 return c;
}
const server=await createServer({root:root+'web',server:{host:'127.0.0.1',port:5348,strictPort:true,hmr:false,ws:false,fs:{allow:[root]}},plugins:[{name:'bundle-layout-review',configureServer(vite){vite.middlewares.use(async(req,res,next)=>{
 const url=new URL(req.url,'http://127.0.0.1:5348');
 if(url.pathname==='/native'){
  const campaign=campaignFor(url);
  let markup=offerMarkup(campaign).replace('data-offer-native="1"','data-theme-version="'+(url.searchParams.get('theme')||'3.0')+'" data-offer-native="1"');
  markup=markup.replace(/data-offer-product="([^"]+)"/g,(_,id)=>`data-image="${image}" data-offer-product="${id}"`).replace('data-title="Product c"','data-title="Everyday cotton T-shirt with a long product title"');
  const prefix=url.searchParams.has('before')?'/before':'/current';
  const html=`<!doctype html><html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bundle single-column native review</title><link rel="stylesheet" href="${prefix}.css"><style>body{margin:24px;font-family:Arial,sans-serif;color:#171717}main{width:${Number(url.searchParams.get('width')||560)}px;max-width:100%;margin:auto}</style><main><p>Local native ${url.searchParams.get('theme')||'3.0'} · ${url.searchParams.has('before')?'reference':'updated'}</p>${markup}</main><script>window.fetch=async()=>({ok:true,json:async()=>(${JSON.stringify({version:2,clientFeatures:'gift-bundles-v1',campaign})})});</script><script src="${prefix}.js"></script></html>`;
  res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);
 }
 if(/^\/(before|current)\.(css|js)$/.test(url.pathname)){
  const [,version,ext]=url.pathname.match(/^\/(before|current)\.(css|js)$/);res.setHeader('Content-Type',ext==='css'?'text/css':'text/javascript');return res.end(version==='before'?before[ext]:readFileSync(root+`theme-app-extension/public/app-block.${ext}`));
 }
 if(url.pathname==='/react'){
  const html=await vite.transformIndexHtml(req.url,`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bundle single-column React review</title><div id="root"></div><script type="module" src="/@fs/${root}docs/local/bundle-single-column/fixture.tsx"></script></html>`);res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);
 }
 next();
});}}]});
await server.listen();console.log('http://127.0.0.1:5348/native and /react (local synthetic data only)');
