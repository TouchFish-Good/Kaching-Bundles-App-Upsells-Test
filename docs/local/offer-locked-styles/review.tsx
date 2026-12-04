import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {OfferModulePanel} from '../../../web/src/prototype/OfferModulePanel';
import {OfferPreview} from '../../../web/src/prototype/OfferPreview';
import {useOfferSelection} from '../../../web/src/prototype/offer-selection';
import {defaultOfferModule} from '../../../shared/offer-core.mjs';
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#ead9c8"/><path d="M40 60h80v50H40zM50 110v25m60-25v25" fill="#9b6844" stroke="#6d452e" stroke-width="6"/></svg>');
const products=['A','B','C'].map(id=>({id,title:'商品 '+id,imageUrl:image,variants:[{id:'v-'+id,title:'默认规格',price:20,available:true}]}));
const previewProducts=products.map(p=>({...p,identityVerified:true,availability:'available',available:true,variants:p.variants.map(v=>({...v,availability:'available',price:{amountMinor:2000,currencyCode:'USD',currencyDecimals:2}}))}));
const fetcher=async()=>Response.json({products,missingIds:[],nextPageInfo:null});
const kind=location.search.includes('bundles')?'bundles':'gifts';
const tiers=[{tierId:'two',quantity:2,label:'两件优惠',discountType:'none'}];
const rules=products.slice(0,2).map((p,i)=>({ruleId:'r-'+p.id,displayOrder:i,productId:p.id,allowedVariantIds:['v-'+p.id],quantity:kind==='gifts'?1:1,label:'',labelPosition:'corner',showImage:true,discountType:kind==='gifts'?'fixed_price':'percentage',discountValue:kind==='gifts'?0:2500,trigger:{type:'tiers',tierIds:['two']}}));
function App(){const[value,setValue]=useState({...defaultOfferModule(kind),enabled:true,items:rules});const[quantity,setQuantity]=useState(1);
const selection=useOfferSelection({[kind]:value,preview:{state:'ready',products:previewProducts},tiers,mainProductId:'main',mainQuantity:quantity,currencyCode:'USD'});
return <main><h1>本地模拟 · 锁定卡片样式</h1><p>真实编辑器与预览组件；合成商品数据，不写入商家数据。</p><div className="layout"><OfferModulePanel kind={kind} value={value} onChange={setValue} onDraftError={()=>{}} tiers={tiers} locale="zh-Hans" fetcher={fetcher} currencyCode="USD"/><aside className="preview"><label>主商品数量 <input aria-label="主商品数量" type="number" value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></label><OfferPreview selection={selection} device="desktop" locale="zh-Hans" translations={{}} tiers={tiers} onUnlock={()=>setQuantity(2)} mainTotal={2000*quantity} mainReady currencyCode="USD"/></aside></div><output data-config={JSON.stringify(value)} /></main>}
createRoot(document.getElementById('root')!).render(<App/>);
