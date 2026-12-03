import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {OfferModulePanel} from '../../../web/src/prototype/OfferModulePanel';
import {defaultOfferModule} from '../../../shared/offer-core.mjs';
const products=['A','B'].map(id=>({id,title:'商品 '+id,variants:[{id:'v-'+id,title:'默认规格',price:20,available:true}]}));
const rules=products.map((p,i)=>({ruleId:'r-'+p.id,displayOrder:i,productId:p.id,allowedVariantIds:['v-'+p.id],quantity:1,label:'',labelPosition:'corner',showImage:true,discountType:'fixed_price',discountValue:0,trigger:{type:'quantity',operator:'gte',quantity:2}}));
const fetcher=async()=>Response.json({products,missingIds:[]});
function Panel({kind}){const [value,setValue]=useState({...defaultOfferModule(kind),enabled:true,items:rules});return <section><OfferModulePanel kind={kind} value={value} onChange={setValue} onDraftError={()=>{}} tiers={[{tierId:'two',quantity:2,discountType:'none'}]} locale="zh-Hans" fetcher={fetcher} currencyCode="USD"/><output data-order={kind}>{value.items.map(x=>x.productId+':'+x.displayOrder).join(' → ')}</output></section>}
createRoot(document.getElementById('root')!).render(<main><h1>本地模拟 · 赠品／捆绑顺序验证</h1><p>使用真实编辑组件。拖动手柄可用上下方向键调序；底部记录实际 displayOrder。</p><Panel kind="gifts"/><Panel kind="bundles"/></main>);
