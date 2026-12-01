import http from 'node:http';
import fs from 'node:fs';
const runtime=new URL('../../../theme-app-extension/public/cart-associations.js',import.meta.url);
const line=(role,id,group,title)=>({id,variant_id:id,group_id:group,product_id:role==='main'?'source':id,title,quantity:1,properties:role?Object.entries({_qb_protocol:'gift-bundles-v1',_qb_campaign:'campaign',_qb_context:'one',_qb_source_product:'source',_qb_role:role,...(role==='main'?{}:{_qb_rule:role})}).map(([name,value])=>({name,value})):[]});
const cart={items:[line('main','main','main','主商品'),line('gift','gift','gift','Example T-Shirt · 赠品'),line('bundle','bundle','bundle','捆绑商品'),line(null,'gift','ordinary','Example T-Shirt · 独立购买')]};
const page=before=>`<!doctype html><html lang="zh"><meta charset="utf-8"><title>赠品购物车标签 · 本地验证</title><style>:root{--plugin-gift-color_discount_5:rgba(238,71,0,.05);--plugin-gift-color_discount:rgb(238,71,0)}body{font:15px system-ui;margin:32px;background:#f7f7f7;color:#222}main{max-width:900px;margin:auto}#cart{width:420px;margin-left:auto;background:white;border:1px solid #ddd;border-radius:10px;padding:20px}.cart-item{padding:16px;border-bottom:1px solid #eee}.cart-item__title{font-weight:600}.cart-item__options{font-size:12px;color:#666;margin-top:8px}.cart-item__properties{font-size:12px;color:#777;margin-top:8px}button{padding:10px;background:white;border:1px solid #aaa;border-radius:6px}h1{font-size:24px}</style><main><h1>赠品购物车标签 · 本地验证</h1><p>沿用实店商品行标识和规格结构；使用模拟购物车，不连接店铺。</p><p>预期：仅赠品规格下显示 Free Gift；主商品、捆绑、独立同款均不显示。</p><button id="rerender">重绘购物车</button><div id="cart"></div></main><script>
const rows=${JSON.stringify(cart.items)};
function render(){document.querySelector('#cart').innerHTML=rows.map(l=>'<div class="cart-item" data-key="'+l.variant_id+':'+l.group_id+'"><div class="cart-item__product-infos-text"><div class="cart-item__title">'+l.title+'</div><div class="cart-item__options">COLOR: RED / SIZE: XL</div><div class="cart-item__properties">商品属性</div></div></div>').join('');}
render();document.querySelector('#rerender').onclick=render;
</script>${before?'':'<script src="/cart-associations.js" defer></script>'}</html>`;
http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.statusCode=405;res.end();return;}
 if(req.url==='/cart-associations.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(runtime));return;}
 if(req.url==='/api/carts/ajax-cart'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(cart));return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page(req.url.includes('before=1')));
}).listen(5195,'127.0.0.1');
