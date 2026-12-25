import React from 'react';
import {createRoot} from 'react-dom/client';
import {createInstance} from 'i18next';
import {I18nextProvider,initReactI18next} from 'react-i18next';
import {Translations} from '../../../web/src/prototype/Translations';
import english from '../../../web/src/locales/en.json';
import '../../../web/src/index.css';
const i18n=createInstance();await i18n.use(initReactI18next).init({lng:'en',resources:{en:{translation:english}},interpolation:{escapeValue:false}});
const catalog=Array.from({length:6},(_,i)=>({id:`p${i}`,title:`Audit product ${i+1}`,imageUrl:null,variants:[{id:`v${i}`,title:'Small',price:20,compareAtPrice:25,available:true,inventory:200,inventoryPolicy:'deny',inventoryTracker:true,options:[{name:'Size',value:'Small'}],imageUrl:null}]}));
const fetcher:typeof fetch=async(input,init)=>{
 const url=String(input);
 if(/\/(gifts|bundles)\/preview/.test(url)){
  const body=JSON.parse(String(init?.body));return Response.json({version:2,...body,products:body.selection.map(item=>({id:item.productId,title:catalog.find(p=>p.id===item.productId)?.title,identityVerified:true,available:true,availability:'available',variants:item.variantIds.map(id=>({id,title:'Small',available:true,availability:'available',price:{amountMinor:2000,currencyCode:'USD',currencyDecimals:2}}))}))});
 }
 if(url.includes('/markets'))return Response.json({shopCurrencyCode:'USD',markets:[{id:'primary',enabled:true,primary:true,currencyCode:'USD',defaultLocale:'en',regionCodes:['US']}]});
 if(url.includes('store-languages'))return Response.json({defaultLanguage:'en',languages:['en','zh-Hans']});
 if(url.includes('/products'))return Response.json({products:catalog,nextPageInfo:null,missingIds:[]});
 if(url.includes('/translations/'))return fetch('/local-copy?locale='+encodeURIComponent(url.split('/').at(-1)!),init);
 throw Error('Unexpected local fixture request: '+url);
};
createRoot(document.getElementById('root')!).render(<I18nextProvider i18n={i18n}><main style={{maxWidth:1280,margin:'24px auto',padding:16}}><p>Local translation editor audit · synthetic products</p><Translations shopId="translation-key-audit" fetcher={fetcher} notify={()=>{}}/></main></I18nextProvider>);
