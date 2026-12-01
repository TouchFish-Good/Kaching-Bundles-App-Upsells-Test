import http from 'node:http';
import fs from 'node:fs';
const runtime=new URL('../../../theme-app-extension/public/cart-associations.js',import.meta.url);
let cart;
const timeline=[];
const make=(role,context,id,title,group,product)=>({id,variant_id:id,product_id:product||id,quantity:1,group_id:group,title,properties:Object.entries({_qb_protocol:'gift-bundles-v1',_qb_campaign:'campaign',_qb_source_product:'main-product',_qb_context:context,_qb_role:role,...(role==='main'?{}:{_qb_rule:role})}).map(([name,value])=>({name,value,type:'text',roleVisibility:'none'}))});
function reset(){cart={items:[make('main','A','main-red','组合 A · 主商品红色','main-red','main-product'),make('main','A','main-blue','组合 A · 主商品蓝色','main-blue','main-product'),make('gift','A','gift','组合 A · 赠品','gift-a'),make('bundle','A','bundle','组合 A · 捆绑商品','bundle-a'),{id:'gift',variant_id:'gift',product_id:'gift',quantity:1,group_id:'ordinary',title:'同款赠品 · 单独购买',properties:[]},make('main','B','main-red','组合 B · 主商品','main-b','main-product'),make('gift','B','gift','组合 B · 赠品','gift-b')]};}reset();
const page=`<!doctype html><html lang="zh"><meta charset="utf-8"><title>购物车关联删除 · 本地验证</title><style>body{font:16px system-ui;background:#f5f5f5;color:#202020;margin:32px}main{max-width:920px;margin:auto}button{padding:10px 14px;background:white;border:1px solid #bbb;border-radius:6px;cursor:pointer}header{display:flex;gap:12px;margin:20px 0}#cart{background:white;border:1px solid #ddd;border-radius:10px;padding:20px}.row{display:flex;justify-content:space-between;align-items:center;padding:12px;border-bottom:1px solid #eee}small{color:#666}#status{padding:14px;background:#e6f3eb}body.drawer #cart{max-width:440px;margin-left:auto;box-shadow:0 0 20px #0002}h1{font-size:24px}</style><main><h1>购物车关联删除 · 本地验证</h1><p>真实联动脚本＋本地模拟接口；不连接店铺、不下单。</p><header><button id="reset">重置购物车</button><button id="drawer">切换抽屉视图</button></header><p id="status">删除组合 A 全部主商品后，对应赠品和捆绑商品一起移除。</p><section id="cart"></section><p><small>预期保留：单独购买的同款商品，以及组合 B 的主商品／赠品。</small></p></main><script>
let mode=false;const listeners={};window.ThemeEvent=class{constructor(type,init){this.type=type;this.detail=init.detail;}};window.themeEventCenter={addListener(n,fn){(listeners[n]||=[]).push(fn);},dispatch(e){if(e.type==='cart:open')render();for(const fn of listeners[e.type]||[])fn(e);}};
async function render(){const c=await(await fetch('/api/carts/ajax-cart')).json();document.querySelector('#cart').replaceChildren(...c.items.map(l=>{let row=document.createElement('div');row.className='row';let span=document.createElement('span');span.textContent=l.title+' × '+l.quantity;row.append(span);if(l.properties.some(p=>p.name==='_qb_role'&&p.value==='main')){let b=document.createElement('button');b.textContent='删除';b.onclick=async()=>{await fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:l.variant_id+':'+l.group_id,quantity:0})});await render();};row.append(b);}return row;}));}
document.addEventListener('quantity-breaks:cart-cleaned',e=>{document.querySelector('#status').textContent='已自动移除 '+e.detail.removed.length+' 行关联商品；独立购买和其他组合保留。';if(!mode){e.preventDefault();render();}});
document.querySelector('#reset').onclick=async()=>{await fetch('/reset',{method:'POST'});location.reload();};document.querySelector('#drawer').onclick=()=>{mode=!mode;document.body.classList.toggle('drawer',mode);themeEventCenter.dispatch(new ThemeEvent(mode?'cart:opened':'cart:closed',{detail:{}}));};render();
</script><script src="/cart-associations.js" defer></script></html>`;
http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;res.setHeader('Cache-Control','no-store');
 if(req.url==='/cart-associations.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(runtime));return;}
 if(req.url==='/requests'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(timeline));return;}
 if(req.url==='/cart/update'||req.url==='/ajax/openapi/cart/change'){
  const p=JSON.parse(body);timeline.push({phase:'start',path:req.url,id:p.id,at:Date.now()});
  await new Promise(resolve=>setTimeout(resolve,req.url==='/cart/update'?200:1200));
  cart.items=cart.items.filter(l=>req.url==='/cart/update'?!(l.id===p.id&&l.group_id===p.groupId):l.variant_id+':'+l.group_id!==p.id);
  timeline.push({phase:'end',path:req.url,id:p.id,at:Date.now()});
 }
 if(req.url==='/reset')reset();
 if(req.url==='/api/carts/ajax-cart'||req.url==='/cart/update'||req.url==='/ajax/openapi/cart/change'||req.url==='/reset'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(cart));return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page);
}).listen(5194,'127.0.0.1');
