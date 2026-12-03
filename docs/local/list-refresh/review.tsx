import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import i18n from 'i18next';
import {I18nextProvider} from 'react-i18next';
import zh from '../../../web/src/locales/zh-Hans.json';
import {Dashboard} from '../../../web/src/pages/quantity-breaks';
import {FeedbackBoard} from '../../../web/src/prototype/FeedbackBoard';
import {AdminLanguageSelect} from '../../../web/src/prototype/AdminLanguageSelect';
import {toAdminCampaign} from '../../../web/src/prototype/campaign-adapter';
await i18n.init({lng:'zh-Hans',resources:{'zh-Hans':{translation:zh}}});
const raw={id:'demo',name:'本地模拟折扣',status:'draft',scope:{kind:'all',excludedProductIds:[]},tiers:[{tierId:'two',displayOrder:0,quantity:2,discountType:'percentage',discountValue:1000}],revision:1,updatedAt:'2026-12-03T00:00:00Z',combinesWith:{orderDiscounts:false,shippingDiscounts:false}};
let feedbackReads=0;
let releaseFeedback;
const fetcher=async()=>{if(feedbackReads>0)await new Promise(resolve=>{releaseFeedback=resolve;});return Response.json({data:{items:[{id:'one',authorLabel:'商家',isMine:true,title:++feedbackReads===1?'本地模拟建议':'已刷新建议列表',excerpt:'仅用于刷新按钮验收',status:'pending',voteCount:1,commentCount:0,voted:false,createdAt:'2026-12-03T00:00:00Z',hasOfficialReply:false}],total:1,totalPages:1,page:1}});};
function App(){const[n,setN]=useState(0);const[busy,setBusy]=useState(false);const lang=<AdminLanguageSelect value="zh-Hans" onChange={()=>{}} label="语言"/>;return <main><p>本地模拟 · 真实页面组件</p>{location.search.includes('feedback')?<FeedbackBoard fetcher={fetcher} notify={()=>{}} languageControl={lang}/>:<Dashboard campaigns={[toAdminCampaign({...raw,name:n?'已刷新折扣列表':raw.name})]} onCreate={()=>{}} onEdit={()=>{}} onBatchAction={async()=>{}} refreshing={busy} onRefresh={()=>setBusy(true)} languageControl={lang}/>}<button onClick={()=>{setN(n+1);setBusy(false);releaseFeedback?.();}}>完成模拟请求</button></main>}
createRoot(document.getElementById('root')!).render(<I18nextProvider i18n={i18n}><App/></I18nextProvider>);
