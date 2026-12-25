import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {defaultOfferModule} from '../../../shared/offer-core.mjs';
import {OfferPreview} from '../../../web/src/prototype/OfferPreview';
const params=new URLSearchParams(location.search);
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="8" fill="#eee9e1"/><path d="M30 28 46 20h28l16 8 16 24-19 10-6-9v49H39V53l-6 9-19-10Z" fill="#899890"/></svg>');
const layout=params.get('layout')||'stacked';
const tiers=[{tierId:'t1',quantity:1},{tierId:'t4',quantity:4}];
function Fixture(){
 const [checked,setChecked]=useState(true),[variant,setVariant]=useState('S');
 const groups=['gifts','bundles'].map(kind=>{
  const module=defaultOfferModule(kind);module.enabled=true;module.display={...module.display,labelPosition:params.get('label')||'below_title',showImage:params.get('image')!=='false'};
  for(const d of ['desktop','mobile'])module.style[d].layout={mode:'grid',cardLayout:layout,columns:layout==='stacked'?1:layout==='grid'?2:3,columnGapPx:12,rowGapPx:12};
  const cards=Array.from({length:kind==='gifts'?1:2},(_,i)=>{
   const options=(i?['S']:['S','L']).map(title=>({id:kind+i+title,title,available:true,imageUrl:image,price:{amountMinor:title==='S'?2000:4000,currencyCode:'USD',currencyDecimals:2}}));
   const selected=options.find(v=>v.title===variant)||options[0];
   const rule={ruleId:kind+i,productId:kind+i,quantity:1,displayOrder:i,allowedVariantIds:options.map(v=>v.id),showImage:true,label:kind==='gifts'?'FREE':'Save 50%',labelPosition:'corner',discountType:'percentage',discountValue:5000,trigger:{type:'quantity',operator:'gte',quantity:1}};
   module.items.push(rule);
   return {rule,product:{title:i?'Single-variant T-shirt':'Everyday cotton T-shirt with a long product title',imageUrl:image},included:kind==='gifts'||checked,checked,eligible:true,ready:true,selectable:true,original:selected.price.amountMinor,savings:selected.price.amountMinor/2,potentialSavings:selected.price.amountMinor/2,options,selected:[selected],count:1,discountValue:5000};
  });return{kind,module,cards};
 });
 const selection={groups,safe:true,quoteReady:true,mainQualifies:true,select:(_m,_r,value)=>setChecked(value),selectVariant:(_k,_r,_i,id)=>setVariant(id.endsWith('L')?'L':'S')};
 return <main style={{width:Number(params.get('width')||560),maxWidth:'100%',margin:'24px auto',fontFamily:'Arial,sans-serif',color:'#171717'}}><p>Local React preview · updated</p><OfferPreview selection={selection} device="desktop" locale="en" translations={{}} tiers={tiers} currencyCode="USD" mainReady mainTotal={4000} onUnlock={()=>{}}/></main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
