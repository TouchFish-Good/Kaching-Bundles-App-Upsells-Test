import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Trash2} from 'lucide-react';
import {OfferVariantPicker} from '../../../web/src/prototype/OfferVariantPicker';
import {OfferVariantPicker as Reference} from './reference';
import styles from '../../../web/src/prototype/offers.module.css';
const variants=Array.from({length:96},(_,i)=>({id:'variant-'+i,title:'款式 '+(i+1),price:10,available:true}));
const Picker=location.search.includes('reference')?Reference:OfferVariantPicker;
function App(){const[selected,setSelected]=useState(variants.map(v=>v.id));return <main><h1>本地模拟 · 96 款式</h1><section className={styles.panel}><Picker product={{id:'example',title:'示例商品',variants}} selected={selected} onChange={setSelected} locale="zh-Hans" action={<button type="button" className={styles.remove} aria-label="删除示例商品"><Trash2 size={16}/></button>} /></section></main>}
createRoot(document.getElementById('root')!).render(<App/>);
