import http from 'node:http';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const previous=execFileSync('git',['show','f57b399:theme-app-extension/public/cart-associations.js'],{cwd:new URL('../../../',import.meta.url),encoding:'utf8'});
const runtime=new URL('../../../theme-app-extension/public/cart-associations.js',import.meta.url);
const line=(role,id,group,title)=>({id,variant_id:id,key:id+':'+group,group_id:group==='gift'?'38':group==='bundle'?'39':'0',product_id:role==='main'?'source':id,title,quantity:1,properties:role?Object.entries({_qb_protocol:'gift-bundles-v1',_qb_campaign:'campaign',_qb_context:'one',_qb_source_product:'source',_qb_role:role,...(role==='main'?{}:{_qb_rule:role})}).map(([name,value])=>({name,value})):[]});
const cart={items:[line('main','main','main','主商品'),line('gift','gift','gift','Example T-Shirt · 赠品'),line('bundle','bundle','bundle','捆绑商品'),line(null,'gift','ordinary','Example T-Shirt · 独立购买')]};
const page=before=>`<!doctype html><html lang="zh"><meta charset="utf-8"><title>赠品图片角标 · 本地验证</title><style>:root{--plugin-gift-color_discount_5:rgba(238,71,0,.05);--plugin-gift-color_discount:rgb(238,71,0)}body{font:15px system-ui;margin:32px;background:#f7f7f7;color:#222}main{max-width:900px;margin:auto}#cart{width:min(420px, 100%);box-sizing:border-box;margin-left:auto;background:white;border:1px solid #ddd;border-radius:10px;padding:20px}.cart-item{display:flex;gap:16px;padding:16px;border-bottom:1px solid #eee}.cart-item__title{font-weight:600}.cart-item__options{font-size:12px;color:#666;margin-top:8px}.cart-item__properties{font-size:12px;color:#777;margin-top:8px}button{padding:10px;background:white;border:1px solid #aaa;border-radius:6px}.cart-item__picture{display:flex;flex:0 0 140px;width:140px;height:140px}.cart-item__picture>a{display:block;width:100%;height:100%}.cart-item__picture img{width:100%;height:100%;object-fit:cover}.cart-item__product-infos-text{min-width:0}button:disabled{opacity:.4}h1{font-size:24px}@media(max-width:600px){body{margin:16px}.cart-item{gap:12px;padding:12px 0}.cart-item__picture{flex-basis:80px;width:80px;height:80px}}</style><main><h1>赠品图片角标 · 本地验证</h1><p>沿用实店商品行标识和规格结构；使用模拟购物车，不连接店铺。</p><p>预期：赠品图片左上角显示独立样式角标，其他商品无角标；赠品数量限制保持。</p><button id="rerender">重绘购物车</button><p id="feedback">等待数量操作</p><div id="cart"></div></main><script>
const rows=${JSON.stringify(cart.items)};
function render(){document.querySelector('#cart').innerHTML=rows.map(l=>'<div class="cart-item" data-key="'+l.key+'"><div class="cart-item__picture"><a href="/products/test"><img alt="商品图" src="https://img-va.myshopline.com/image/store/1726037928557/xbzl0014-type-01-2.jpg?w=280&h=280"></a></div><div class="cart-item__product-infos-text"><div class="cart-item__title">'+l.title+'</div><div class="cart-item__options">COLOR: RED / SIZE: XL</div><div class="cart-item__properties">商品属性</div><button name="minus">−</button> <input type="number" name="quantity" value="1" min="1" max="99" style="width:48px"> <button name="plus">+</button> <button name="remove">删除</button></div></div>').join('');}
render();document.querySelector('#rerender').onclick=render;
document.addEventListener('click',event=>{if(event.target.name==='plus'){const input=event.target.closest('.cart-item').querySelector('input');input.value=Number(input.value)+1;input.dispatchEvent(new Event('change',{bubbles:true}));}});
document.addEventListener('change',event=>{if(event.target.name==='quantity')document.querySelector('#feedback').textContent='主题收到数量更新：'+event.target.value;});

</script><script src="/cart-associations.js${before?'?before=1':''}" defer></script></html>`;
http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.statusCode=405;res.end();return;}
 if(req.url.startsWith('/cart-associations.js')){res.setHeader('Content-Type','text/javascript');res.end(req.url.includes('before=1')?previous:fs.readFileSync(runtime));return;}
 if(req.url==='/api/carts/ajax-cart'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(cart));return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page(req.url.includes('before=1')));
}).listen(5197,'127.0.0.1');
