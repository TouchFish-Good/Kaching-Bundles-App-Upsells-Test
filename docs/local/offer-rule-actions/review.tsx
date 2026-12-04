import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {OfferModulePanel} from '../../../web/src/prototype/OfferModulePanel';
import {defaultOfferModule} from '../../../shared/offer-core.mjs';
const products=['A','B','C'].map(id=>({id,title:'商品 '+id,imageUrl:null,variants:[{id:'v-'+id,title:'默认规格',price:20,available:true}]}));
const fetcher=async()=>Response.json({products,missingIds:[],nextPageInfo:null});
const kind=location.search.includes('bundles')?'bundles':'gifts';
const rules=products.slice(0,2).map((p,i)=>({ruleId:'r-'+p.id,displayOrder:i,productId:p.id,allowedVariantIds:['v-'+p.id],quantity:kind==='gifts'?3:1,label:'保留标签',labelPosition:'corner',showImage:true,discountType:kind==='gifts'?'fixed_price':'percentage',discountValue:kind==='gifts'?0:2500,trigger:{type:'tiers',tierIds:['two']}}));
function App(){const[value,setValue]=useState({...defaultOfferModule(kind),enabled:true,items:rules});return <main><h1>本地模拟 · 删除确认与更换商品</h1><p>使用真实编辑组件；取消不改变配置，更换保留标签、数量及触发条件。</p><OfferModulePanel kind={kind} value={value} onChange={setValue} onDraftError={()=>{}} tiers={[{tierId:'two',quantity:2,label:'两件优惠',discountType:'none'}]} locale="zh-Hans" fetcher={fetcher} currencyCode="USD"/><output data-rules={JSON.stringify(value.items)}>{value.items.map(r=>`${r.productId} · 数量 ${r.quantity} · ${r.label}`).join(' ／ ')}</output></main>}
createRoot(document.getElementById('root')!).render(<App/>);
