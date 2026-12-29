import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import Handlebars from 'handlebars';
import {parseHTML,DOMParser} from 'linkedom';
const source=()=>fs.readFileSync(new URL('../../theme-app-extension/public/cart-associations.js',import.meta.url),'utf8');
function load(host={}) { vm.runInNewContext(source(),{globalThis:host,URL,URLSearchParams,setTimeout,clearTimeout,AbortController,console}); return host.QuantityBreaksTestCart; }
function line(role='gift',context='one',id=role,groupId=id,extra={}) {return {id,key:`${id}:${groupId}`,variant_id:id,group_id:groupId,product_id:role==='main'?'source':id,quantity:1,properties:Object.entries({_qb_protocol:'gift-bundles-v1',_qb_campaign:'campaign',_qb_context:context,_qb_source_product:'source',_qb_role:role,...(role==='main'?{}:{_qb_rule:role})}).map(([name,value])=>({name,value,type:'text',roleVisibility:'none'})),...extra};}
const copy=v=>JSON.parse(JSON.stringify(v));
test('only orphan gifts and bundles in the same campaign/source/add context are removed',()=>{
 const api=load(); const items=[line('gift'),line('bundle'),line('main','other'),line('gift','other','gift','other-gift'),{id:'gift',variant_id:'gift',group_id:'ordinary',quantity:1,properties:[]}];
 const plan=api.plan({items});assert.deepEqual(copy(plan).map(x=>x.id),['gift','bundle']);
 assert.equal(api.plan({items:[line('main'),...items]}).length,0);
 assert.equal(api.plan({items:[line('main','one','m2'),line('gift')]}).length,0);
});
test('partial main removal and independent combinations with the same variant remain intact',()=>{
 const api=load();assert.equal(api.plan({items:[line('main','one','m2'),line('gift')]}).length,0);
 const p=api.plan({items:[line('gift','one','same','group-a'),line('gift','two','same','group-b'),line('main','two')]});
 assert.deepEqual(copy(p).map(x=>[x.id,x.groupId]),[['same','group-a']]);
});
test('unknown carts, malformed protocol and ambiguous SKU/group identities never produce deletes',()=>{
 const api=load();for(const cart of [null,{}, {items:null},{items:[line('gift'),line('main','one','main','main',{quantity:-1})]}])assert.equal(api.plan(cart).length,0);
 for(const extra of [{group_id:undefined},{quantity:NaN},{properties:[]},{properties:[...line().properties,{name:'_qb_role',value:'main'}]}])assert.equal(api.plan({items:[line('gift','one','gift','gift',extra)]}).length,0);
 assert.equal(api.plan({items:[line(),line('gift','two')]}).length,0);
 assert.equal(api.plan({items:[line(),{id:'gift',variant_id:'gift',group_id:'gift',quantity:1,properties:[]}]}).length,0);
});
function harness(initial,options={}) {
 const {document,window}=parseHTML('<html><body><div id="cart"></div></body></html>');let cart=copy(initial);const calls=[];let reloaded=0;
 const host={document,Event:window.Event,CustomEvent:window.CustomEvent,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){reloaded++;}},AbortController,
 fetch:async(url,init={})=>{if(String(url).includes('/public/quantity-breaks/cart-badges')){if(options.badgeFailure)throw Error('unavailable');return {ok:true,json:async()=>options.badgePayload??({version:1,discountIds:['owned']})};}calls.push({url,init});if(options.fetcher)return options.fetcher(url,init,()=>cart,v=>{cart=v;});if(url==='/cart/update'){const p=JSON.parse(init.body);cart.items=cart.items.filter(l=>!(l.variant_id===p.id&&String(l.group_id)===p.groupId));}return {ok:true,status:200,json:async()=>copy(cart)};}};
 const api=load(host);return {api,host,calls,get cart(){return cart;},set cart(v){cart=v;},get reloaded(){return reloaded;}};
}
test('reconciles on a cart page with no product block and uses exact group deletion',async()=>{
 const h=harness({items:[line(),line('bundle'),line('gift','other','gift','other'),line('main','other')]});await h.api.reconcile();
 assert.deepEqual(h.calls.filter(x=>x.url==='/cart/update').map(x=>JSON.parse(x.init.body)),[{id:'gift',quantity:0,groupId:'gift'},{id:'bundle',quantity:0,groupId:'bundle'}]);
 assert.deepEqual(h.cart.items.map(l=>l.group_id),['other','main']);assert.equal(h.reloaded,1);
});
test('fresh recheck preserves a main reintroduced during a read',async()=>{
 let reads=0;const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{reads++;if(reads===2)set({items:[line(),line('main')]});return {ok:true,json:async()=>copy(get())};}});
 await h.api.reconcile();assert.equal(h.calls.some(x=>x.url==='/cart/update'),false);
});
test('failed and uncertain writes are verified and not blindly retried',async()=>{
 const h=harness({items:[line()]},{fetcher:async(url,init,get)=>{if(url==='/cart/update')throw Error('offline');return {ok:true,json:async()=>copy(get())};}});
 await h.api.reconcile();await h.api.reconcile();assert.equal(h.calls.filter(x=>x.url==='/cart/update').length,1);assert.equal(h.reloaded,0);
});
test('failed reads and invalid cart responses do not write',async()=>{
 for(const fetcher of [async()=>{throw Error('offline');},async()=>({ok:true,json:async()=>({items:null})}),async()=>({ok:false,status:500})]){
 const h=harness({items:[line()]},{fetcher});await h.api.reconcile();assert.equal(h.calls.some(x=>x.url==='/cart/update'),false);}
});
test('repeated script load installs only one fetch wrapper and event controller',async()=>{
 const h=harness({items:[]});const fetch=h.host.fetch;load(h.host);assert.equal(h.host.fetch,fetch);assert.equal(h.host.QuantityBreaksTestCart,h.api);
 await h.api.reconcile();
});
const tick=()=>new Promise(resolve=>setTimeout(resolve,130));
test('fetch removal triggers cleanup automatically and preserves the native response',async()=>{
 const h=harness({items:[line('main'),line()]});await h.api.reconcile();
 const response=await h.host.fetch('/cart/update',{method:'POST',body:JSON.stringify({id:'main',groupId:'main',quantity:0})});assert.equal(response.ok,true);
 await tick();assert.equal(h.cart.items.length,0);assert.equal(h.calls.filter(x=>x.url==='/cart/update').length,2);
});
test('in-flight composite add defers cleanup until its main has arrived',async()=>{
 let finish;const barrier=new Promise(resolve=>{finish=resolve;});
 const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{
  if(url==='/cart/add'){await barrier;set({items:[line(),line('main')]});}
  return {ok:true,json:async()=>copy(get())};
 }});
 const adding=h.host.fetch('/cart/add',{method:'POST'});await h.api.reconcile();assert.equal(h.calls.length,1);
 finish();await adding;await tick();assert.equal(h.calls.some(x=>x.url==='/cart/update'),false);
});
test('same-origin filter never observes or changes unrelated and cross-origin fetches',async()=>{
 const h=harness({items:[]});await h.api.reconcile();await tick();const count=h.calls.length;
 await h.host.fetch('https://other.test/cart/update',{method:'POST'});
 await h.host.fetch('/api/preferences',{method:'POST'});
 await h.host.fetch('https://other.test/ajax/openapi/cart/change',{method:'POST'});
 await h.host.fetch('/ajax/openapi/cart/change',{method:'GET'});await tick();assert.equal(h.calls.length,count+4);
});
test('an uncertain write which committed is confirmed by read before refreshing',async()=>{
 const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{
  if(url==='/cart/update'){set({items:[]});throw Error('response lost');}
  return {ok:true,json:async()=>copy(get())};
 }});await h.api.reconcile();assert.equal(h.reloaded,1);assert.equal(h.calls.filter(x=>x.url==='/cart/update').length,1);
});
test('modern open drawer refreshes in place without add notifications or page reload',async()=>{
 const h=harness({items:[line()]});const listeners={},events=[];
 h.host.themeEventCenter={addListener(name,fn){listeners[name]=fn;},dispatch(e){events.push(e);}};
 h.host.ThemeEvent=class{constructor(type,init){this.type=type;this.detail=init.detail;}};
 h.api.schedule();listeners['cart:opened']();await h.api.reconcile();
 assert.deepEqual(copy(events.map(e=>[e.type,e.detail])),[['cart:open',{refresh:true}]]);assert.equal(h.reloaded,0);
});
test('cart refresh event triggers cleanup without intercepting the deletion control',async()=>{
 const h=harness({items:[line('main'),line()]});await h.api.reconcile();h.cart={items:[line()]};
 h.host.document.dispatchEvent(new h.host.Event('cart:updated'));await tick();assert.equal(h.cart.items.length,0);
});
test('XHR cart writes are observed, including updates from legacy drawers',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let cart={items:[line('main'),line()]};const writes=[];
 class XHR {open(){} addEventListener(name,fn){this[name]=fn;}send(){cart={items:[line()]};this.loadend();}}
 const host={document,XMLHttpRequest:XHR,CustomEvent:window.CustomEvent,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async(url,init)=>{
  if(url==='/cart/update'){writes.push(JSON.parse(init.body));cart={items:[]};}return {ok:true,json:async()=>copy(cart)};
 }};
 const api=load(host);await api.reconcile();const xhr=new host.XMLHttpRequest();xhr.open('POST','/ajax/openapi/cart/change');xhr.send();await tick();
 assert.deepEqual(writes,[{id:'gift',groupId:'gift',quantity:0}]);
});
test('OS3 and OS2.1 load an invisible global embed and the product fallback',()=>{
 for(const [folder,filter] of [['blocks','asset_url()'],['compatibility/blocks',"asset_url 'cart-associations.js'"]]){
 const embed=fs.readFileSync(new URL(`../../theme-app-extension/${folder}/app-embed-block.html`,import.meta.url),'utf8');
 assert.equal(fs.existsSync(new URL(`../../theme-app-extension/${folder}/cart-associations-embed.html`,import.meta.url)),false);
 assert.doesNotMatch(embed,/showButton|buttonText|app-embed-block__|public\/app-embed-block/);
 assert.match(embed,/cart-associations\.js/);assert.ok(embed.includes(filter));assert.equal(JSON.parse(embed.match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]).target,'body');
 const block=fs.readFileSync(new URL(`../../theme-app-extension/${folder}/app-block.html`,import.meta.url),'utf8');assert.ok(block.indexOf('cart-associations.js')<block.indexOf('app-block.js'));
 }
});
test('same context string in another campaign or source cannot keep orphan accessories alive',()=>{
 const api=load();for(const key of ['_qb_campaign','_qb_source_product']){
 const main=line('main');main.properties.find(p=>p.name===key).value='another';if(key==='_qb_source_product')main.product_id='another';
 assert.equal(api.plan({items:[main,line()]}).length,1);
 }
});
test('zero quantity main and accessory lines do not count as live cart contents',()=>{
 const api=load();assert.equal(api.plan({items:[line('main','one','main','main',{quantity:0}),line()]}).length,1);
 assert.equal(api.plan({items:[line('gift','one','gift','gift',{quantity:0})]}).length,0);
});
test('simultaneous reconciliation requests serialize and do not duplicate removal writes',async()=>{
 const h=harness({items:[line(),line('bundle')]});await Promise.all([h.api.reconcile(),h.api.reconcile(),h.api.reconcile()]);await tick();
 assert.equal(h.calls.filter(x=>x.url==='/cart/update').length,2);
});
test('non-string variant IDs in a snapshot cannot bypass duplicate identity protection',()=>{
 const api=load();assert.equal(api.plan({items:[line('gift','one','123','0'),{id:123,variant_id:123,group_id:'0',quantity:1,properties:[]}]}).length,0);
});

test('observed openapi change removes linked accessories and refreshes the open drawer without navigation',async()=>{
 const url='/ajax/openapi/cart/change';
 const h=harness({items:[line('main'),line(),line('bundle')]},{fetcher:async(path,init,get,set)=>{
  if(path===url)set({items:get().items.filter(l=>l.product_id!=='source')});
  if(path==='/cart/update'){const p=JSON.parse(init.body);set({items:get().items.filter(l=>!(l.variant_id===p.id&&l.group_id===p.groupId))});}
  return {ok:true,json:async()=>copy(get())};
 }});
 const listeners={},events=[];
 h.host.themeEventCenter={addListener(name,fn){listeners[name]=fn;},dispatch(e){events.push(e);}};
 h.host.ThemeEvent=class{constructor(type,init){this.type=type;this.detail=init.detail;}};
 h.api.schedule();listeners['cart:opened']();await h.api.reconcile();await tick();
 const response=await h.host.fetch(url,{method:'POST',body:JSON.stringify({id:'main:group',quantity:0})});
 assert.equal(response.ok,true);await tick();
 assert.deepEqual(h.cart.items,[]);
 assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,2);
 assert.deepEqual(copy(events.map(e=>[e.type,e.detail])),[['cart:open',{refresh:true}]]);
 assert.equal(h.reloaded,0);
});

test('successful cleanup reuses complete write responses instead of extra verification reads',async()=>{
 const h=harness({items:[line(),line('bundle')]});await h.api.reconcile();
 assert.equal(h.calls.filter(c=>c.url==='/api/carts/ajax-cart').length,3);
 assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,2);
 assert.equal(h.cart.items.length,0);assert.equal(h.reloaded,1);
});
test('incomplete write response falls back to a fresh read before confirming removal',async()=>{
 const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{
  if(url==='/cart/update'){set({items:[]});return {ok:true,json:async()=>({ok:true})};}
  return {ok:true,json:async()=>copy(get())};
 }});await h.api.reconcile();
 assert.equal(h.calls.filter(c=>c.url==='/api/carts/ajax-cart').length,3);
 assert.equal(h.reloaded,1);
});
test('a main reintroduced during cleanup prevents deleting remaining accessories',async()=>{
 const h=harness({items:[line(),line('bundle')]},{fetcher:async(url,init,get,set)=>{
  if(url==='/cart/update')set({items:[line('main'),line('bundle')]});
  return {ok:true,json:async()=>copy(get())};
 }});await h.api.reconcile();
 assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,1);
 assert.deepEqual(h.cart.items.map(l=>l.id),['main','bundle']);
});

const gate=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function immediateHarness(items,{mainFails=false,accessoryFails=false}={}) {
 const main=gate(),accessories=gate();
 const h=harness({items},{fetcher:async(url,init,get,set)=>{
  if(url==='/ajax/openapi/cart/change'){
   await main.promise;if(mainFails)throw Error('main rejected');
   const p=JSON.parse(init.body);set({items:get().items.filter(l=>`${l.variant_id}:${l.group_id}`!==p.id)});
  }
  if(url==='/cart/update'){
   await accessories.promise;if(accessoryFails)throw Error('accessory rejected');
   const p=JSON.parse(init.body);set({items:get().items.filter(l=>!(l.variant_id===p.id&&l.group_id===p.groupId))});
  }
  return {ok:true,json:async()=>copy(get())};
 }});return {h,main,accessories};
}
test('last-main deletion starts both accessory writes before the main response and refreshes once after all settle',async()=>{
 const {h,main,accessories}=immediateHarness([line('main'),line(),line('bundle'),line('main','other','other'),line('gift','other','other-gift')]);
 await h.api.reconcile();await tick();const before=h.calls.length;
 const deletion=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:'main:main',quantity:0})});
 assert.deepEqual(h.calls.slice(before).map(c=>c.url),['/ajax/openapi/cart/change','/cart/update','/cart/update']);
 assert.equal(h.reloaded,0);accessories.resolve();await tick();assert.equal(h.reloaded,0);
 main.resolve();await deletion;await tick();
 assert.deepEqual(h.cart.items.map(l=>l.id),['other','other-gift']);assert.equal(h.reloaded,1);
});
test('requested removal deliberately deletes accessories even if the main request fails',async()=>{
 const {h,main,accessories}=immediateHarness([line('main'),line(),line('bundle')],{mainFails:true});
 await h.api.reconcile();await tick();
 const deletion=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:'main:main',quantity:0})});
 const rejection=assert.rejects(deletion,/main rejected/);accessories.resolve();main.resolve();await rejection;await tick();
 assert.deepEqual(h.cart.items.map(l=>l.id),['main']);assert.equal(h.reloaded,1);
});
test('remaining main variants, unrelated rows, and ambiguous SKU-only deletion never start early accessory writes',async()=>{
 for(const [items,id,quantity] of [
  [[line('main'),line('main','one','second'),line()],'main:main',0],
  [[line('main'),line()],'main',0],
  [[line('main'),line()],'gift:gift',0],
  [[line('main'),line()],'main:main',1],
 ]){
  const {h,main,accessories}=immediateHarness(items);await h.api.reconcile();await tick();
  const before=h.calls.length;const deletion=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id,quantity})});
  assert.equal(h.calls.slice(before).filter(c=>c.url==='/cart/update').length,0);
  accessories.resolve();main.resolve();await deletion;await tick();
 }
});
test('uncertain parallel accessory writes are confirmed by reading and not blindly retried',async()=>{
 const {h,main,accessories}=immediateHarness([line('main'),line()],{accessoryFails:true});
 await h.api.reconcile();await tick();
 const deletion=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:'main:main',quantity:0})});
 accessories.resolve();main.resolve();await deletion;await tick();await h.api.reconcile();
 assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,1);assert.deepEqual(h.cart.items.map(l=>l.id),['gift']);
});

test('XHR drawer deletion starts accessory writes while the main XHR is still pending',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');
 let cart={items:[line('main'),line(),line('bundle')]};const writes=[];let xhr;
 class XHR {open(){} addEventListener(name,fn){this[name]=fn;}send(){xhr=this;} }
 const host={document,XMLHttpRequest:XHR,CustomEvent:window.CustomEvent,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async(url,init)=>{
  if(url==='/cart/update'){const p=JSON.parse(init.body);writes.push(p);cart={items:cart.items.filter(l=>!(l.variant_id===p.id&&l.group_id===p.groupId))};}
  return {ok:true,json:async()=>copy(cart)};
 }};
 const api=load(host);await api.reconcile();await tick();
 const request=new host.XMLHttpRequest();request.open('POST','/ajax/openapi/cart/change');request.send(JSON.stringify({id:'main:main',quantity:0}));
 assert.deepEqual(writes.map(p=>p.id),['gift','bundle']);
 cart={items:[]};xhr.loadend();await tick();assert.equal(cart.items.length,0);
});
test('without a current cart snapshot the main request proceeds and confirmed cleanup remains available',async()=>{
 const {h,main,accessories}=immediateHarness([line('main'),line()]);
 const deletion=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:'main:main',quantity:0})});
 assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,0);
 accessories.resolve();main.resolve();await deletion;await tick();assert.equal(h.cart.items.length,0);
});
test('an in-flight add invalidates the cached cart and blocks speculative accessory deletion',async()=>{
 const adding=gate(),main=gate();let count=0;
 const h=harness({items:[line('main'),line()]},{fetcher:async(url,init,get)=>{
  if(url==='/cart/add')await adding.promise;
  if(url==='/ajax/openapi/cart/change')await main.promise;
  if(url==='/cart/update')count++;
  return {ok:true,json:async()=>copy(get())};
 }});await h.api.reconcile();await tick();
 const add=h.host.fetch('/cart/add',{method:'POST'});
 const del=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:'main:main',quantity:0})});
 assert.equal(count,0);adding.resolve();main.resolve();await Promise.all([add,del]);await tick();assert.equal(count,0);
});

const cartRow=(key,picture=true)=>`<div class="cart-item" data-key="${key}">${picture?'<div class="cart-item__picture"><a href="/products/test"><img alt="Product"></a></div>':''}<div class="cart-item__product-infos-text"><div class="cart-item__title">Product</div><div class="cart-item__options">Color: Red</div><div class="cart-item__properties">Source</div></div></div>`;
test('exclusive gift badge overlays the exact gift picture without third party selectors',async()=>{
 const h=harness({items:[line('main'),line(),line('bundle'),{id:'gift',variant_id:'gift',group_id:'ordinary',quantity:1,properties:[]}]});
 h.host.document.body.innerHTML=cartRow('main:main')+cartRow('gift:gift')+cartRow('bundle:bundle')+cartRow('gift:ordinary');
 await h.api.reconcile();const rows=h.host.document.querySelectorAll('.cart-item');
 const picture=rows[1].querySelector('.cart-item__picture'),slot=picture.querySelector('[data-qb-test-gift-badge]');
 assert.ok(slot);assert.equal(slot.parentElement,picture);assert.equal(slot.className,'qb-test-cart-gift-badge');assert.equal(slot.textContent,'Gift');
 const label=slot.querySelector('.qb-test-cart-gift-badge__text.notranslate');assert.ok(label);
 const icon=label.querySelector('svg.qb-test-cart-gift-badge__icon');assert.ok(icon);assert.equal(icon.namespaceURI,'http://www.w3.org/2000/svg');assert.equal(icon.getAttribute('viewBox'),'0 0 24 24');assert.equal(icon.getAttribute('aria-hidden'),'true');assert.equal(icon.getAttribute('focusable'),'false');assert.match(icon.querySelector('path').getAttribute('d'),/^M14.5 2C16.433/);
 assert.equal(h.host.document.querySelectorAll('.sales-gift-custom-tag, .slot-cart-item-info').length,0);
 const style=h.host.document.querySelector('[data-qb-test-cart-gift-badge-styles]');assert.ok(style);
 assert.match(style.textContent,/--qb-cart-gift-badge-background/);assert.doesNotMatch(style.textContent,/--plugin-gift-/);
 assert.equal(h.host.document.querySelectorAll('[data-qb-test-gift-badge]').length,1);
 await h.api.reconcile();assert.equal(h.host.document.querySelectorAll('[data-qb-test-gift-badge]').length,1);assert.equal(h.host.document.querySelectorAll('[data-qb-test-cart-gift-badge-styles]').length,1);
});
test('cart rerender restores the gift badge without additional cart reads',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let reads=0;
 const host={document,MutationObserver:window.MutationObserver,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async()=>{reads++;return {ok:true,json:async()=>({items:[line('main'),line()]})};}};
 const api=load(host);document.body.innerHTML=cartRow('gift:gift');await api.reconcile();await tick();const before=reads;
 document.body.innerHTML=cartRow('gift:gift');await tick();
 assert.equal(document.querySelectorAll('.qb-test-cart-gift-badge').length,1);assert.equal(reads,before);
});
test('reused cart row drops only our stale gift badge and preserves native plugin content',async()=>{
 const h=harness({items:[line('main'),line()]});h.host.document.body.innerHTML=cartRow('gift:gift');
 await h.api.reconcile();const row=h.host.document.querySelector('.cart-item');
 row.insertAdjacentHTML('beforeend','<div class="slot-cart-item-info"><span class="sales-gift-custom-tag">Native badge</span></div>');
 row.setAttribute('data-key','gift:ordinary');h.cart={items:[{id:'gift',variant_id:'gift',group_id:'ordinary',quantity:1,properties:[]}]};
 await h.api.reconcile();assert.equal(row.querySelectorAll('.sales-gift-custom-tag').length,1);
 assert.equal(row.querySelector('.sales-gift-custom-tag').textContent,'Native badge');
});
test('missing picture or ambiguous gift identity does not inject a misplaced badge',async()=>{
 const h=harness({items:[line('main'),line(),line('gift','other')]});
 h.host.document.body.innerHTML=cartRow('gift:gift')+cartRow('gift:other',false)+cartRow('unknown:unknown');
 await h.api.reconcile();assert.equal(h.host.document.querySelectorAll('[data-qb-test-gift-badge]').length,0);
});

const quantityRow=(key)=>cartRow(key).replace('</div></div>', '</div><button name="minus">−</button><input type="number" name="quantity" value="2" max="99"><button name="plus">+</button><button name="remove">Remove</button></div>');
test('only verified gift controls block increasing, preserving decrease and removal',async()=>{
 const h=harness({items:[line('main'),line('gift','one','gift','gift',{quantity:2}),line('bundle')]});
 h.host.document.body.innerHTML=quantityRow('gift:gift')+quantityRow('main:main')+quantityRow('bundle:bundle');
 await h.api.reconcile();const rows=h.host.document.querySelectorAll('.cart-item');
 assert.equal(rows[0].querySelector('[name=plus]').hasAttribute('disabled'),true);
 assert.equal(rows[0].querySelector('input').getAttribute('max'),'2');
 assert.equal(rows[0].querySelector('[name=minus]').hasAttribute('disabled'),false);
 assert.equal(rows[0].querySelector('[name=remove]').hasAttribute('disabled'),false);
 for(const row of [...rows].slice(1))assert.equal(row.querySelector('[name=plus]').hasAttribute('disabled'),false);
 const input=rows[0].querySelector('input');let changes=0;h.host.document.addEventListener('change',()=>changes++);
 input.value='9';input.dispatchEvent(new h.host.Event('change',{bubbles:true}));
 assert.equal(input.value,'2');assert.equal(changes,0);
 input.value='1';input.dispatchEvent(new h.host.Event('change',{bubbles:true}));assert.equal(changes,1);
 rows[0].setAttribute('data-key','bundle:bundle');await h.api.reconcile();
 assert.equal(rows[0].querySelector('[name=plus]').hasAttribute('disabled'),false);
 assert.equal(input.getAttribute('max'),'99');
});
test('gift quantity limits survive theme rerenders and retain stricter native limits',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let reads=0;
 const host={document,MutationObserver:window.MutationObserver,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async()=>{reads++;return {ok:true,json:async()=>({items:[line('main'),line('gift','one','gift','gift',{quantity:2})]})};}};
 const api=load(host);document.body.innerHTML=quantityRow('gift:gift');await api.reconcile();await tick();const before=reads;
 document.body.innerHTML=quantityRow('gift:gift');await tick();
 assert.equal(document.querySelector('[name=plus]').hasAttribute('disabled'),true);assert.equal(document.querySelector('input').getAttribute('max'),'2');assert.equal(reads,before);
 document.querySelector('input').setAttribute('max','1');await tick();assert.equal(document.querySelector('input').getAttribute('max'),'1');
});

test('ambiguous gifts remain editable and native disabled buttons stay disabled after row reuse',async()=>{
 const h=harness({items:[line('main'),line(),line('gift','other')]});h.host.document.body.innerHTML=quantityRow('gift:gift');
 await h.api.reconcile();assert.equal(h.host.document.querySelector('[name=plus]').hasAttribute('disabled'),false);
 h.cart={items:[line('main'),line()]};const plus=h.host.document.querySelector('[name=plus]');plus.setAttribute('disabled','');
 await h.api.reconcile();h.host.document.querySelector('.cart-item').setAttribute('data-key','ordinary:ordinary');await h.api.reconcile();
 assert.equal(plus.hasAttribute('disabled'),true);
});

test('real SHOPLINE item.key matches drawer rows independently of numeric group_id',async()=>{
 const h=harness({items:[line('main','one','main','0',{key:'main:main-hash'}),line('gift','one','gift','38',{key:'gift:gift-hash'}),line('bundle','one','gift','39',{key:'gift:bundle-hash'}),{id:'gift',variant_id:'gift',group_id:'25',key:'gift:ordinary-hash',quantity:1,properties:[]}]});
 h.host.document.body.innerHTML=quantityRow('gift:gift-hash')+quantityRow('gift:bundle-hash')+quantityRow('gift:ordinary-hash');
 await h.api.reconcile();const rows=h.host.document.querySelectorAll('.cart-item');
 assert.equal(rows[0].querySelector('[data-qb-test-gift-badge]')?.textContent,'Gift');
 assert.equal(rows[0].querySelector('[name=plus]').hasAttribute('disabled'),true);assert.equal(rows[0].querySelector('input').getAttribute('max'),'1');
 for(const row of [...rows].slice(1)){assert.equal(row.querySelector('[data-qb-test-gift-badge]'),null);assert.equal(row.querySelector('[name=plus]').hasAttribute('disabled'),false);}
 const before=h.calls.length;const pending=h.host.fetch('/ajax/openapi/cart/change',{method:'POST',body:JSON.stringify({id:'main:main-hash',quantity:0})});
 assert.equal(h.calls.slice(before).filter(c=>c.url==='/cart/update').length,2);await pending;await tick();
});

test('missing or invalid real key never guesses a gift row from group_id',async()=>{
 for(const key of [undefined,'different:hash','gift:']){
  const h=harness({items:[line('main'),line('gift','one','gift','gift',{key})]});h.host.document.body.innerHTML=quantityRow('gift:gift');await h.api.reconcile();
  assert.equal(h.host.document.querySelector('[data-qb-test-gift-badge]'),null);assert.equal(h.host.document.querySelector('[name=plus]').hasAttribute('disabled'),false);
 }
});

test('third party gift tags coexist and our picture anchor is cleaned on row reuse',async()=>{
 const h=harness({items:[line('main'),line()]});h.host.document.body.innerHTML=cartRow('gift:gift');const row=h.host.document.querySelector('.cart-item');
 row.insertAdjacentHTML('beforeend','<div class="slot-cart-item-info"><span class="sales-gift-custom-tag">Other plugin</span></div>');
 await h.api.reconcile();assert.equal(row.querySelectorAll('[data-qb-test-gift-badge]').length,1);assert.equal(row.querySelector('.sales-gift-custom-tag').textContent,'Other plugin');
 const picture=row.querySelector('.cart-item__picture');assert.equal(picture.classList.contains('qb-test-cart-gift-badge-anchor'),true);
 row.setAttribute('data-key','ordinary:ordinary');await h.api.reconcile();assert.equal(row.querySelector('[data-qb-test-gift-badge]'),null);assert.equal(picture.classList.contains('qb-test-cart-gift-badge-anchor'),false);assert.equal(row.querySelector('.sales-gift-custom-tag').textContent,'Other plugin');
});

test('both app embed schemas expose gift badge switch, corners, gradient, color and size ranges',()=>{
 for(const folder of ['blocks','compatibility/blocks']){
  const template=fs.readFileSync(new URL(`../../theme-app-extension/${folder}/app-embed-block.html`,import.meta.url),'utf8');const schema=JSON.parse(template.match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);
  const settings=Object.fromEntries(schema.settings.map(s=>[s.id,s]));
  assert.equal(settings.gift_badge_enabled?.type,'switch');assert.equal(settings.gift_badge_enabled.default,true);
  if(folder==='blocks')assert.deepEqual(settings.gift_badge_position.options.map(o=>o.value),['top-left','bottom-left','top-right','bottom-right','product-info']);else for(const kind of ['gift','bundle','multi']){assert.equal(settings[kind+'_badge_position'],undefined);assert.ok(!template.includes('data-position='));}
  assert.equal(settings.gift_badge_background.type,folder==='blocks'?'color_background':'color');assert.equal(settings.gift_badge_background.default,folder==='blocks'?'linear-gradient(134deg, #E91E63 0%, #FF6584 100%)':'#E91E63');assert.equal(settings.gift_badge_color.type,'color');assert.equal(settings.gift_badge_color.default,'#ffffff');
  for(const id of ['gift_badge_font_size','gift_badge_icon_size'])assert.equal(settings[id].type,'range');
  assert.match(template,/data-qb-test-gift-badge-config/);
 }
});
test('embed controls update corners, colors, sizes and hide badges without unlocking gift quantities',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let reads=0;
 const host={document,MutationObserver:window.MutationObserver,Event:window.Event,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async()=>{reads++;return {ok:true,json:async()=>({items:[line('main'),line()]})};}};
 const api=load(host);document.body.innerHTML='<div hidden data-qb-test-gift-badge-config data-enabled="true" data-position="bottom-right" data-font-size="16" data-icon-size="20" style="--qb-cart-gift-badge-background:linear-gradient(90deg, red, blue);--qb-cart-gift-badge-color:#ffffff"></div>'+quantityRow('gift:gift');await api.reconcile();await tick();const before=reads;
 let badge=document.querySelector('[data-qb-test-gift-badge]');assert.equal(badge.style.bottom,'0');assert.equal(badge.style.right,'0');assert.equal(badge.style.top,'auto');assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-font-size'),'16px');assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-icon-size'),'20px');assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-color'),'#ffffff');assert.match(badge.style.getPropertyValue('--qb-cart-gift-badge-background'),/linear-gradient/);
 const config=document.querySelector('[data-qb-test-gift-badge-config]');
 for(const position of ['top-left','top-right','bottom-left','bottom-right']){config.setAttribute('data-position',position);await tick();badge=document.querySelector('[data-qb-test-gift-badge]');assert.equal(badge.style[position.startsWith('top')?'top':'bottom'],'0');assert.equal(badge.style[position.endsWith('left')?'left':'right'],'0');}
 config.setAttribute('data-enabled','false');await tick();assert.equal(document.querySelector('[data-qb-test-gift-badge]'),null);assert.equal(document.querySelector('[name=plus]').hasAttribute('disabled'),true);
 config.setAttribute('data-enabled','true');await tick();assert.equal(document.querySelectorAll('[data-qb-test-gift-badge]').length,1);assert.equal(reads,before);
 config.remove();await tick();badge=document.querySelector('[data-qb-test-gift-badge]');assert.equal(badge.style.top,'0');assert.equal(badge.style.left,'0');assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-color') || '','');
});

test('badge controls clamp size inputs and use safe corner defaults',async()=>{
 const h=harness({items:[line('main'),line()]});h.host.document.body.innerHTML='<div hidden data-qb-test-gift-badge-config data-position="invalid" data-font-size="1000" data-icon-size="NaN"></div>'+quantityRow('gift:gift');await h.api.reconcile();
 const badge=h.host.document.querySelector('[data-qb-test-gift-badge]');assert.equal(badge.style.top,'0');assert.equal(badge.style.left,'0');assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-font-size'),'20px');assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-icon-size'),'14px');
 assert.equal(badge.style.getPropertyValue('--qb-cart-gift-badge-background'),'transparent');
});


test('gift badge independently toggles localized text and icon without unlocking quantities or reading cart again',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let reads=0;
 const host={document,MutationObserver:window.MutationObserver,Event:window.Event,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async()=>{reads++;return {ok:true,json:async()=>({items:[line('main'),line()]})};}};
 const api=load(host);document.body.innerHTML='<div hidden data-qb-test-gift-badge-config data-label="赠品" data-show-text="true" data-show-icon="true"></div>'+quantityRow('gift:gift');await api.reconcile();await tick();const initialReads=reads;
 const config=document.querySelector('[data-qb-test-gift-badge-config]');
 for(const [showText,showIcon] of [[true,true],[false,true],[true,false],[false,false],[true,true]]){
  config.setAttribute('data-show-text',String(showText));config.setAttribute('data-show-icon',String(showIcon));await tick();
  const badge=document.querySelector('[data-qb-test-gift-badge]');
  assert.equal(!!badge,showText||showIcon);
  if(badge){assert.equal(badge.querySelector('.qb-test-cart-gift-badge__label').hidden,!showText);assert.equal(badge.querySelector('svg').hasAttribute('hidden'),!showIcon);assert.equal(badge.getAttribute('aria-label'),'赠品');}
  assert.equal(document.querySelector('[name=plus]').hasAttribute('disabled'),true);
 }
 config.setAttribute('data-label','<img src=x onerror=alert(1)>');await tick();
 assert.equal(document.querySelector('.qb-test-cart-gift-badge__label').textContent,'<img src=x onerror=alert(1)>');assert.equal(document.querySelector('.qb-test-cart-gift-badge img'),null);
 assert.equal(reads,initialReads);
});

test('every existing storefront locale renders a gift badge through the OS2.1 embed and carries the same OS3 copy',async()=>{
 const root=new URL('../../theme-app-extension/',import.meta.url);const template=fs.readFileSync(new URL('compatibility/blocks/app-embed-block.html',root),'utf8');
 const schema=JSON.parse(template.match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);const hb=Handlebars.create();
 const names=fs.readdirSync(new URL('i18n/',root)).filter(name=>name.endsWith('.json')&&!name.endsWith('.schema.json'));assert.equal(names.length,36);
 for(const name of names){
  const locale=name.slice(0,-5),copy=JSON.parse(fs.readFileSync(new URL('i18n/'+name,root),'utf8'));const label=copy.app_block.widget.cart_gift_badge;
  assert.ok(typeof label==='string'&&label.trim(),locale+' has translated gift badge');
  hb.registerHelper('t',key=>key.split('.').reduce((v,k)=>v?.[k],schema.locales[locale])||key);
  const settings=Object.fromEntries(schema.settings.map(s=>[s.id,s.default]));
  assert.equal(settings.gift_badge_show_text,true);assert.equal(settings.gift_badge_show_icon,true);
  const h=harness({items:[line('main'),line()]});h.host.document.body.innerHTML=hb.compile(template.split('<script')[0])({block:{settings}})+'<div class="cart-item" data-key="gift:gift"><div class="cart-item__details"></div></div>';await h.api.reconcile();
  assert.equal(h.host.document.querySelector('.qb-test-cart-gift-badge__label').textContent,label,locale);
  if(locale==='zh-hans-cn')assert.equal(label,'赠品');if(locale==='zh-hant-tw')assert.equal(label,'贈品');if(locale==='en')assert.equal(label,'Gift');
 }
});

test('missing badge copy falls back to Gift while translated copy updates after embed replacement',async()=>{
 const h=harness({items:[line('main'),line()]});h.host.document.body.innerHTML='<div hidden data-qb-test-gift-badge-config data-label="app_block.widget.cart_gift_badge"></div>'+quantityRow('gift:gift');await h.api.reconcile();
 assert.equal(h.host.document.querySelector('.qb-test-cart-gift-badge__label').textContent,'Gift');
 h.host.document.querySelector('[data-qb-test-gift-badge-config]').setAttribute('data-label','贈品');await h.api.reconcile();
 assert.equal(h.host.document.querySelector('.qb-test-cart-gift-badge__label').textContent,'贈品');
});

test('product-only runtime uses localized product copy when global embed is absent',async()=>{
 const h=harness({items:[line('main'),line()]});h.host.document.body.innerHTML='<div data-qb-test-block><span hidden data-qb-copy="widget.cart_gift_badge">赠品</span></div>'+quantityRow('gift:gift');await h.api.reconcile();
 assert.equal(h.host.document.querySelector('.qb-test-cart-gift-badge__label')?.textContent,'赠品');
});

test('bundle and main badges use separate icons, translations, controls and zero corner offsets',async()=>{
 const h=harness({items:[line('main','one','main','main',{line_level_discount_allocations:[allocation()]}),line(),line('bundle'),{...line('main','one','plain','plain'),properties:[]}]});h.host.Shopline={handle:'shop'};
 h.host.document.body.innerHTML='<div hidden data-qb-test-gift-badge-config data-radius="12"></div><div hidden data-qb-test-bundle-badge-config data-label="捆绑商品" data-radius="8" data-position="bottom-right"></div><div hidden data-qb-test-multi-badge-config data-label="多件商品" data-radius="0"></div>'+quantityRow('main:main')+quantityRow('gift:gift')+quantityRow('bundle:bundle')+quantityRow('plain:plain');
 await h.api.reconcile();
 const bundle=h.host.document.querySelector('[data-qb-test-bundle-badge]'),main=h.host.document.querySelector('[data-qb-test-multi-badge]');assert.ok(bundle);assert.ok(main);
 assert.equal(bundle.textContent,'捆绑商品');assert.equal(main.textContent,'多件商品');assert.equal(bundle.style.bottom,'0');assert.equal(bundle.style.right,'0');
 assert.equal(bundle.style.getPropertyValue('--qb-cart-bundle-badge-radius'),'8px');assert.equal(main.style.getPropertyValue('--qb-cart-multi-badge-radius'),'0px');assert.equal(h.host.document.querySelector('[data-qb-test-gift-badge]').style.getPropertyValue('--qb-cart-gift-badge-radius'),'12px');
 assert.equal(bundle.querySelector('svg').getAttribute('viewBox'),'0 0 32 32');assert.equal(bundle.querySelector('svg').getAttribute('fill'),'none');assert.equal(bundle.querySelector('svg').getAttribute('stroke-width'),'1.8');assert.equal(bundle.querySelectorAll('path').length,2);
 assert.equal(main.querySelector('svg').getAttribute('viewBox'),'0 0 24 24');assert.equal(main.querySelector('svg').getAttribute('stroke-width'),'1.6');assert.equal(main.querySelectorAll('path').length,3);
 assert.equal(h.host.document.querySelector('[data-key="plain:plain"] [data-qb-test-multi-badge]'),null);
 assert.equal(h.host.document.querySelector('[data-key="main:main"] [name=plus]').hasAttribute('disabled'),false);assert.equal(h.host.document.querySelector('[data-key="bundle:bundle"] [name=plus]').hasAttribute('disabled'),false);
 h.host.document.querySelector('[data-qb-test-bundle-badge-config]').setAttribute('data-enabled','false');await h.api.reconcile();assert.equal(h.host.document.querySelector('[data-qb-test-bundle-badge]'),null);assert.ok(h.host.document.querySelector('[data-qb-test-multi-badge]'));assert.ok(h.host.document.querySelector('[data-qb-test-gift-badge]'));
});

test('all badge types have independent radius controls and complete localized embed labels',()=>{
 const root=new URL('../../theme-app-extension/',import.meta.url);
 for(const folder of ['blocks','compatibility/blocks']){
  const template=fs.readFileSync(new URL(folder+'/app-embed-block.html',root),'utf8'),schema=JSON.parse(template.match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);const settings=Object.fromEntries(schema.settings.map(s=>[s.id,s]));
  for(const kind of ['gift','bundle','multi']){
   assert.equal(settings[kind+'_badge_radius']?.type,'range');assert.equal(settings[kind+'_badge_radius'].default,4);
   if(kind!=='gift'){for(const field of ['enabled','show_text','show_icon'])assert.equal(settings[kind+'_badge_'+field]?.default,true);assert.equal(settings[kind+'_badge_color'].default,'#ffffff');assert.equal(settings[kind+'_badge_icon_size'].default,18);}
  }
 }
 const embed=JSON.parse(fs.readFileSync(new URL('compatibility/blocks/app-embed-block.html',root),'utf8').match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);
 for(const locale of Object.values(embed.locales))for(const key of ['cart_gift_badge','cart_bundle_badge','cart_multi_badge'])assert.ok(locale.app_block?.widget?.[key]?.trim());
 assert.equal(embed.locales['zh-hans-cn'].app_block.widget.cart_bundle_badge,'捆绑');assert.equal(embed.locales['zh-hans-cn'].app_block.widget.cart_multi_badge,'多件');
});

test('pure multi badge marker never becomes an accessory and does not block orphan cleanup',async()=>{
 const marked={id:'multi',variant_id:'multi',key:'multi:hash',product_id:'source',group_id:'0',quantity:2,properties:[{name:'_quantity_breaks_badge',value:JSON.stringify({version:1,campaignId:'campaign',productId:'source'}),type:'text',roleVisibility:'none'}]};
 const h=harness({items:[marked,line('gift')]});h.host.document.body.innerHTML=cartRow('multi:hash');await h.api.reconcile();assert.equal(h.host.document.querySelector('[data-qb-test-multi-badge]')??null,null);assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,1);
 for(const extra of [{product_id:'other'},{properties:[...marked.properties,...marked.properties]},{properties:[{name:'_quantity_breaks_badge',value:'invalid'}]}]){
  const b=harness({items:[{...marked,...extra}]});b.host.document.body.innerHTML=cartRow('multi:hash');await b.api.reconcile();assert.equal(b.host.document.querySelector('[data-qb-test-multi-badge]'),null);
 }
});

test('bundle and multi controls update independently on redraw without duplicate badges or cart reads',async()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let reads=0;
 const host={document,Shopline:{handle:'shop'},MutationObserver:window.MutationObserver,location:{href:'https://shop.test/cart',origin:'https://shop.test',reload(){}},fetch:async(url)=>{reads++;return {ok:true,json:async()=>String(url).includes('/cart-badges')?{version:1,discountIds:['owned']}:{items:[line('main','one','main','main',{line_level_discount_allocations:[allocation()]}),line('bundle')]}};}};
 const api=load(host);document.body.innerHTML='<div hidden data-qb-test-bundle-badge-config></div><div hidden data-qb-test-multi-badge-config></div>'+quantityRow('main:main')+quantityRow('bundle:bundle');await api.reconcile();await tick();const before=reads;
 for(const kind of ['bundle','multi']){
  const config=document.querySelector(`[data-qb-test-${kind}-badge-config]`);
  for(const [showText,showIcon] of [[false,true],[true,false],[false,false],[true,true]]){
   config.setAttribute('data-show-text',String(showText));config.setAttribute('data-show-icon',String(showIcon));config.setAttribute('data-radius',kind==='bundle'?'999':'-1');await tick();
   const badge=document.querySelector(`[data-qb-test-${kind}-badge]`);assert.equal(!!badge,showText||showIcon);
   if(badge){assert.equal(badge.querySelector(`.qb-test-cart-${kind}-badge__label`).hidden,!showText);assert.equal(badge.querySelector('svg').hasAttribute('hidden'),!showIcon);assert.equal(badge.style.getPropertyValue(`--qb-cart-${kind}-badge-radius`),kind==='bundle'?'24px':'0px');}
  }
 }
 document.querySelector('[data-key="bundle:bundle"]').outerHTML=quantityRow('bundle:bundle');await tick();
 assert.equal(document.querySelectorAll('[data-qb-test-bundle-badge]').length,1);assert.equal(document.querySelectorAll('[data-qb-test-multi-badge]').length,1);assert.equal(reads,before);
});

const allocation=(id='owned',amount=1)=>({amount,discount_application:{activity_seq:id,promotion_seq:id,title:'Same editable title',status:'enable'}});
test('actual owned discount badges ordinary and component adds, but never unrelated discounts or marker-only rows',async()=>{
 const ordinary={id:'ordinary',variant_id:'ordinary',key:'ordinary:hash',product_id:'source',quantity:2,properties:[],line_level_discount_allocations:[allocation()]};
 const h=harness({items:[ordinary,line('main','one','main','main',{line_level_discount_allocations:[allocation()]}),line('bundle','one','bundle','bundle',{line_level_discount_allocations:[allocation()]}),line('gift','one','gift','gift',{line_level_discount_allocations:[allocation()]})]});
 h.host.Shopline={handle:'shop'};
 h.host.document.body.innerHTML=quantityRow('ordinary:hash')+quantityRow('main:main')+quantityRow('bundle:bundle')+quantityRow('gift:gift');
 await h.api.reconcile();assert.equal(h.host.document.querySelectorAll('[data-qb-test-multi-badge]').length,2);assert.ok(h.host.document.querySelector('[data-qb-test-bundle-badge]'));assert.ok(h.host.document.querySelector('[data-qb-test-gift-badge]'));
 for(const allocations of [null,[],[allocation('other')],[allocation('owned',0)],[allocation('owned',-1)]]){h.cart={items:[{...ordinary,line_level_discount_allocations:allocations}]};await h.api.reconcile();assert.equal(h.host.document.querySelectorAll('[data-qb-test-multi-badge]').length,0);}
 h.cart={items:[ordinary]};await h.api.reconcile();assert.equal(h.host.document.querySelectorAll('[data-qb-test-multi-badge]').length,1);
});

test('unavailable, malformed or revoked discount identity responses cannot preserve a stale multi badge',async()=>{
 const item={id:'ordinary',variant_id:'ordinary',key:'ordinary:hash',quantity:2,properties:[],line_level_discount_allocations:[allocation()]};
 for(const options of [{badgeFailure:true},{badgePayload:{version:1,discountIds:[]}},{badgePayload:{discountIds:['owned']}},{badgePayload:{version:1,discountIds:[123]}}]){const h=harness({items:[item]},options);h.host.Shopline={handle:'shop'};h.host.document.body.innerHTML=quantityRow('ordinary:hash');await h.api.reconcile();assert.equal(h.host.document.querySelector('[data-qb-test-multi-badge]'),null);}
});

function sourceLine(extra={}) {return {...line('main','ctx','sku','group'),properties:[...line('main','ctx','sku','group').properties,{name:'Discount Source',value:'Sale',type:'link',urls:['https://shop.myshopline.com/admin/apps/duojianzhekou-ceshihuanjing?path=%2Fquantity-breaks%2Fcampaigns%2Fcampaign%2Fedit'],roleVisibility:'merchant'},{name:'Size',value:'XL',type:'text',roleVisibility:'all'}],line_level_discount_allocations:[allocation('owned',13.2),allocation('unrelated',100)],...extra};}
const sourceRegistry=[{id:'owned',campaignId:'campaign',name:'Sale'}];
test('Discount Source uses the actual matching line allocation and market currency, preserves properties and includes current quantity',()=>{
 const h=harness({items:[]});h.host.Shopline={handle:'shop'};const item=sourceLine();const [update]=h.api.sourceUpdates({currency:'USD',items:[item]},sourceRegistry);
 assert.equal(update.id,'sku');assert.equal(update.groupId,'group');assert.equal(update.quantity,item.quantity);assert.equal(update.properties.find(p=>p.name==='Discount Source').value,'Sale｜Same editable title | USD 13.20');assert.equal(update.properties.find(p=>p.name==='Size').value,'XL');assert.equal(update.properties.find(p=>p.name==='Discount Source').roleVisibility,'merchant');assert.equal(update.properties.find(p=>p.name==='Discount Source').type,'text');assert.equal(update.properties.find(p=>p.name==='Discount Source').urls,undefined);
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[{...item,properties:update.properties}]},sourceRegistry).length,0);
 for(const [currency,amount,value] of [['JPY',120,'Sale｜Same editable title | JPY 120'],['KWD','1.234','Sale｜Same editable title | KWD 1.234']]){assert.equal(h.api.sourceUpdates({currency,items:[sourceLine({line_level_discount_allocations:[allocation('owned',amount)]})]},sourceRegistry)[0].properties.find(p=>p.name==='Discount Source').value,value);}
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[sourceLine({line_level_discount_allocations:[]})]},sourceRegistry)[0].properties.find(p=>p.name==='Discount Source').value,'Sale｜USD 0.00');
});
test('source amount updates reject ambiguous rows, malformed amounts, unavailable identity, and foreign links',()=>{
 const h=harness({items:[]});h.host.Shopline={handle:'shop'};
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[sourceLine(),sourceLine()]},sourceRegistry).length,0);
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[sourceLine()]},[]).length,0);
 for(const amount of ['bad',-1,0.001,Infinity])assert.equal(h.api.sourceUpdates({currency:'USD',items:[sourceLine({line_level_discount_allocations:[allocation('owned',amount)]})]},sourceRegistry).length,0);
 const wrong=sourceLine();wrong.properties.find(p=>p.name==='Discount Source').urls=['https://other.myshopline.com/admin/apps/duojianzhekou-ceshihuanjing?path=%2Fquantity-breaks%2Fcampaigns%2Fcampaign%2Fedit'];assert.equal(h.api.sourceUpdates({currency:'USD',items:[wrong]},sourceRegistry).length,0);
});

test('actual source synchronization updates properties once with current quantity without repeating a settled update',async()=>{
 let writes=0;const h=harness({currency:'USD',items:[sourceLine()]},{badgePayload:{version:1,discountIds:['owned'],sources:sourceRegistry},fetcher:async(url,init,get,set)=>{if(url==='/cart/update'){writes++;const body=JSON.parse(init.body);assert.equal(body.quantity,get().items[0].quantity);assert.equal(body.id,'sku');assert.equal(body.groupId,'group');const cart=copy(get());cart.items[0].properties=body.properties;set(cart);}return {ok:true,json:async()=>copy(get())};}});h.host.Shopline={handle:'shop'};
 await h.api.reconcile();assert.equal(writes,1);assert.equal(h.cart.items[0].properties.find(p=>p.name==='Discount Source').value,'Sale｜Same editable title | USD 13.20');await h.api.reconcile();assert.equal(writes,1);
 h.cart={...h.cart,items:[{...h.cart.items[0],quantity:1,line_level_discount_allocations:[allocation('owned',5)]}]};await h.api.reconcile();assert.equal(writes,2);assert.equal(h.cart.items[0].properties.find(p=>p.name==='Discount Source').value,'Sale｜Same editable title | USD 5.00');
});
test('a deleted source line during final reread cannot be recreated by metadata synchronization',async()=>{
 let reads=0;const h=harness({currency:'USD',items:[sourceLine()]},{badgePayload:{version:1,discountIds:['owned'],sources:sourceRegistry},fetcher:async(url,init,get,set)=>{if(url==='/api/carts/ajax-cart'&&++reads===2)set({currency:'USD',items:[]});assert.notEqual(url,'/cart/update');return {ok:true,json:async()=>copy(get())};}});h.host.Shopline={handle:'shop'};await h.api.reconcile();assert.equal(h.cart.items.length,0);
});

test('real OS2.1 cart details append gift bundle and multi badges as the last child',async()=>{
 const html=fs.readFileSync(new URL('./fixtures/os21-cart-item.html',import.meta.url),'utf8');
 const id='18077565423296336395943770',key=id+':1d7080272ba7439eb08e459813904fba';
 for(const role of ['gift','bundle','main']){
  const item=line(role,'one',id,'numeric-group',{key,...(role==='main'?{line_level_discount_allocations:[allocation()]}:{})});
  const h=harness({items:role==='main'?[item]:[line('main'),item]});h.host.Shopline={handle:'shop'};h.host.document.body.innerHTML='<div hidden data-qb-test-cart-shop-id="123"></div>'+html;
  await h.api.reconcile();const kind=role==='main'?'multi':role,badge=h.host.document.querySelector(`[data-qb-test-${kind}-badge]`);
  assert.ok(badge,role+' should render on the supplied OS2.1 row');assert.equal(badge.parentElement.classList.contains('cart-item__details'),true);assert.equal(badge.parentElement.lastElementChild,badge);assert.equal(h.host.document.querySelector('.cart-item__media [data-qb-test-'+kind+'-badge]'),null);assert.equal(badge.classList.contains('qb-test-cart-'+kind+'-badge--details'),true);assert.equal(h.host.document.querySelectorAll('[data-qb-test-'+kind+'-badge]').length,1);assert.ok(!badge.style.top);assert.ok(!badge.style.left);
  badge.parentElement.insertAdjacentHTML('beforeend','<span class="native-note">Native note</span>');await h.api.reconcile();assert.equal(badge.parentElement.lastElementChild,badge);
  assert.equal(h.host.document.querySelector('button[name=plus]').hasAttribute('disabled'),role==='gift');
  h.host.document.body.innerHTML='<div hidden data-qb-test-cart-shop-id="123"></div>'+html;await h.api.reconcile();assert.equal(h.host.document.querySelectorAll('[data-qb-test-'+kind+'-badge]').length,1);
 }
});

function os21Drawer(h){h.host.DOMParser=DOMParser;h.host.document.body.innerHTML='<div hidden data-qb-test-cart-shop-id="123"></div><cart-drawer class="active"><div id="CartDrawer"><div class="cart-drawer__body"><span>stale gift</span></div></div><div id="overlay">keep overlay</div></cart-drawer><cart-drawer-items></cart-drawer-items><div id="cart-icon-bubble"><span id="cart-icon-bubble-wrapper">1</span></div>';h.host.document.querySelector('cart-drawer-items').currentItemCount=9;h.host.document.querySelector('cart-drawer-items').getSectionsToRender=()=>[{id:'CartDrawer',section:'cart-drawer',selector:'.cart-drawer__body'},{id:'cart-icon-bubble',section:'cart-icon-bubble',selector:'#cart-icon-bubble-wrapper'}];}
test('OS2.1 cleanup refreshes native drawer sections and cart count without page navigation or reopening',async()=>{
 const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{if(url==='/cart/update')set({items:[]});if(String(url).includes('sections='))return {ok:true,json:async()=>({'cart-drawer':'<div class="cart-drawer__body">empty cart</div>','cart-icon-bubble':'<div id="cart-icon-bubble-wrapper">0</div>'})};return {ok:true,json:async()=>copy(get())};}});os21Drawer(h);await h.api.reconcile();
 assert.equal(h.reloaded,0);assert.equal(h.host.document.querySelector('cart-drawer-items').currentItemCount,0);assert.equal(h.host.document.querySelector('.cart-drawer__body').textContent,'empty cart');assert.equal(h.host.document.querySelector('#cart-icon-bubble-wrapper').textContent,'0');assert.equal(h.host.document.querySelector('cart-drawer').classList.contains('active'),true);assert.equal(h.host.document.querySelector('#overlay').textContent,'keep overlay');assert.equal(h.calls.filter(c=>String(c.url).includes('sections=')).length,1);
});
test('OS2.1 partial section failure keeps current DOM and never falls back to a page reload',async()=>{
 const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{if(url==='/cart/update')set({items:[]});if(String(url).includes('sections='))return {ok:true,json:async()=>({'cart-drawer':null,'cart-icon-bubble':'<div id="cart-icon-bubble-wrapper">0</div>'})};return {ok:true,json:async()=>copy(get())};}});os21Drawer(h);await h.api.reconcile();assert.equal(h.reloaded,0);assert.equal(h.host.document.querySelector('.cart-drawer__body').textContent,'stale gift');assert.equal(h.host.document.querySelector('#cart-icon-bubble-wrapper').textContent,'1');
});

test('OS2.1 stale section responses cannot overwrite a newer cart mutation',async()=>{
 let release,entered;const wait=new Promise(resolve=>{release=resolve;}),started=new Promise(resolve=>{entered=resolve;});
 const h=harness({items:[line()]},{fetcher:async(url,init,get,set)=>{if(url==='/cart/update')set({items:[]});if(String(url).includes('sections=')){entered();await wait;return {ok:true,json:async()=>({'cart-drawer':'<div class="cart-drawer__body">stale rendered cart</div>','cart-icon-bubble':'<div id="cart-icon-bubble-wrapper">0</div>'})};}return {ok:true,json:async()=>copy(get())};}});os21Drawer(h);
 const running=h.api.reconcile();await started;await h.host.fetch('/cart/add',{method:'POST',body:'{}'});release();await running;assert.equal(h.reloaded,0);assert.equal(h.host.document.querySelector('.cart-drawer__body').textContent,'stale gift');
});

test('OS2.1 badge colors accept real string settings as well as hex objects and missing defaults',()=>{
 const source=fs.readFileSync(new URL('../../theme-app-extension/compatibility/blocks/app-embed-block.html',import.meta.url),'utf8').split('<script')[0],hb=Handlebars.create();hb.registerHelper('t',()=> 'Label');
 for(const form of ['string','object','missing']){
  const settings={};for(const kind of ['gift','bundle','multi']){settings[kind+'_badge_background']=form==='string'?'#123456':form==='object'?{hex:'#123456'}:undefined;settings[kind+'_badge_color']=form==='string'?'#abcdef':form==='object'?{hex:'#abcdef'}:undefined;}
  const {document}=parseHTML(hb.compile(source)({block:{settings},shop:{id:'123'}}));
  for(const kind of ['gift','bundle','multi']){const node=document.querySelector('[data-qb-test-'+kind+'-badge-config]');assert.equal(node.style.getPropertyValue('--qb-cart-'+kind+'-badge-color').trim(),form==='missing'?'#ffffff':'#abcdef');assert.equal(node.style.getPropertyValue('--qb-cart-'+kind+'-badge-background').trim(),form==='missing'?{gift:'#E91E63',bundle:'#7C3AED',multi:'#6d57ff'}[kind]:'#123456');}
 }
});

test('source metadata updates in an open OS2.1 drawer keep DOM and avoid section refresh',async()=>{
 const h=harness({currency:'USD',items:[sourceLine()]},{badgePayload:{version:1,discountIds:['owned'],sources:sourceRegistry},fetcher:async(url,init,get,set)=>{if(url==='/cart/update'){const cart=copy(get());cart.items[0].properties=JSON.parse(init.body).properties;set(cart);}if(String(url).includes('sections='))return {ok:true,json:async()=>({'cart-drawer':'<div class="cart-drawer__body">updated metadata</div>','cart-icon-bubble':'<div id="cart-icon-bubble-wrapper">1</div>'})};return {ok:true,json:async()=>copy(get())};}});h.host.Shopline={handle:'shop'};h.host.location.href='https://shop.test/products/main';os21Drawer(h);await h.api.reconcile();assert.equal(h.reloaded,0);assert.equal(h.host.document.querySelector('.cart-drawer__body').textContent,'stale gift');assert.equal(h.calls.some(c=>String(c.url).includes('sections=')),false);assert.match(h.cart.items[0].properties.find(p=>p.name==='Discount Source').value,/USD 13\.20$/);
});

test('OS2.1 never falls back to an image badge if details are absent',async()=>{
 const h=harness({items:[line('main'),line('gift')]});h.host.document.body.innerHTML='<div hidden data-qb-test-cart-shop-id="123"></div>'+quantityRow('gift:gift');await h.api.reconcile();assert.equal(h.host.document.querySelector('[data-qb-test-gift-badge]'),null);assert.ok(h.host.document.querySelector('button[name=plus]').hasAttribute('disabled'));
});

test('OS3 badges switch between all image corners and the last product-info child without duplicates',async()=>{
 for(const role of ['gift','bundle','main']){
  const kind=role==='main'?'multi':role,item=line(role,'one',role,role,role==='main'?{line_level_discount_allocations:[allocation()]}:{});
  const h=harness({items:role==='main'?[item]:[line('main'),item]});h.host.Shopline={handle:'shop',themeTypeVersion:3};h.host.document.body.innerHTML='<div hidden data-qb-test-'+kind+'-badge-config data-position="product-info"></div>'+quantityRow(role+':'+role);
  const config=h.host.document.querySelector('[data-qb-test-'+kind+'-badge-config]');
  await h.api.reconcile();let badge=h.host.document.querySelector('[data-qb-test-'+kind+'-badge]'),info=h.host.document.querySelector('.cart-item__product-infos-text'),image=h.host.document.querySelector('.cart-item__picture');
  assert.ok(badge);assert.ok(badge.parentElement===info);assert.ok(info.lastElementChild===badge);assert.ok(!image.querySelector('[data-qb-test-'+kind+'-badge]'));assert.ok(!badge.style.top);assert.equal(image.classList.contains('qb-test-cart-'+kind+'-badge-anchor'),false);
  info.insertAdjacentHTML('beforeend','<span>Native update</span>');await h.api.reconcile();assert.ok(info.lastElementChild===badge);
  for(const position of ['top-left','bottom-left','top-right','bottom-right']){config.setAttribute('data-position',position);await h.api.reconcile();assert.ok(badge.parentElement===image);assert.equal(badge.classList.contains('qb-test-cart-'+kind+'-badge--details'),false);assert.equal(image.classList.contains('qb-test-cart-'+kind+'-badge-anchor'),true);}
  config.setAttribute('data-position','product-info');await h.api.reconcile();assert.ok(badge.parentElement===info);assert.equal(image.classList.contains('qb-test-cart-'+kind+'-badge-anchor'),false);assert.equal(h.host.document.querySelectorAll('[data-qb-test-'+kind+'-badge]').length,1);
  info.remove();await h.api.reconcile();assert.ok(!h.host.document.querySelector('[data-qb-test-'+kind+'-badge]'));
 }
});
test('OS3 position controls use precise image labels and include product info, OS2.1 has no position controls',()=>{
 for(const folder of ['blocks','compatibility/blocks']){
  const source=fs.readFileSync(new URL('../../theme-app-extension/'+folder+'/app-embed-block.html',import.meta.url),'utf8'),schema=JSON.parse(source.match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);
  for(const kind of ['gift','bundle','multi']){const setting=schema.settings.find(s=>s.id===kind+'_badge_position');if(folder==='compatibility/blocks')assert.equal(setting,undefined);else assert.deepEqual(setting.options,[{value:'top-left',label:'t:appBlock.cartBadges.topLeft'},{value:'bottom-left',label:'t:appBlock.cartBadges.bottomLeft'},{value:'top-right',label:'t:appBlock.cartBadges.topRight'},{value:'bottom-right',label:'t:appBlock.cartBadges.bottomRight'},{value:'product-info',label:'t:appBlock.cartBadges.productInfo'}]);}
 }
});

test('text discount sources update through hidden campaign identity for composite and ordinary app lines',()=>{
 const h=harness({items:[]});
 for(const ordinary of [false,true]){
   const item=sourceLine();
   item.properties=item.properties.filter(p=>!ordinary || !p.name.startsWith('_qb_'));
   const property=item.properties.find(p=>p.name==='Discount Source');property.type='text';delete property.urls;
   if(ordinary)item.properties.push({name:'_quantity_breaks_badge',value:JSON.stringify({version:1,campaignId:'campaign',productId:'main'}),type:'text',roleVisibility:'none'});
   const [update]=h.api.sourceUpdates({currency:'USD',items:[item]},sourceRegistry);
   const result=update.properties.find(p=>p.name==='Discount Source');
   assert.equal(result.value,'Sale｜Same editable title | USD 13.20');assert.equal(result.type,'text');assert.equal(result.urls,undefined);
   assert.equal(h.api.sourceUpdates({currency:'USD',items:[{...item,properties:update.properties}]},sourceRegistry).length,0);
 }
 const unmarked=sourceLine();unmarked.properties=[{name:'Discount Source',value:'Sale',type:'text',roleVisibility:'merchant'}];
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[unmarked]},sourceRegistry).length,0);
});

test('legacy metadata update includes the latest quantity and converts merchant source links to text',async()=>{
 let reads=0,writes=0;
 const item=sourceLine();item.properties.push({name:'Gift Source',value:'Main title',type:'link',urls:['https://shop.myshopline.com/products/main'],roleVisibility:'merchant'});
 const h=harness({currency:'USD',items:[item]},{badgePayload:{version:1,discountIds:['owned'],sources:sourceRegistry},fetcher:async(url,init,get,set)=>{
  if(url==='/api/carts/ajax-cart'&&++reads===2){const cart=copy(get());cart.items[0].quantity=3;set(cart);}
  if(url==='/cart/update'){
   writes++;const body=JSON.parse(init.body);assert.equal(body.quantity,3);assert.equal(body.groupId,'group');
   const gift=body.properties.find(p=>p.name==='Gift Source');assert.equal(gift.type,'text');assert.equal(gift.urls,undefined);assert.equal(gift.value,'Main title');assert.equal(gift.roleVisibility,'merchant');
   const cart=copy(get());cart.items[0].properties=body.properties;set(cart);
  }
  return {ok:true,json:async()=>copy(get())};
 }});h.host.Shopline={handle:'shop'};await h.api.reconcile();assert.equal(writes,1);await h.api.reconcile();assert.equal(writes,1);
});

test('Discount Source includes campaign title, actual matching discount title and allocated amount',()=>{
 const h=harness({items:[]});h.host.Shopline={handle:'shop'};
 const titled=(id,amount,title)=>{const a=allocation(id,amount);a.discount_application.title=title;return a;};
 const row=sourceLine({line_level_discount_allocations:[titled('owned',10,' Buy 2 save 10% '),titled('owned',3.2,'Buy 2 save 10%'),titled('unrelated',100,'Other discount')]});
 const [update]=h.api.sourceUpdates({currency:'USD',items:[row]},sourceRegistry);
 const result=update.properties.find(p=>p.name==='Discount Source');assert.equal(result.value,'Sale｜Buy 2 save 10% | USD 13.20');assert.equal(result.type,'text');assert.equal(result.roleVisibility,'merchant');
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[{...row,properties:update.properties}]},sourceRegistry).length,0);
 row.line_level_discount_allocations=[titled('owned',1,'First'),titled('owned',2,'Second')];
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[row]},sourceRegistry)[0].properties.find(p=>p.name==='Discount Source').value,'Sale｜First / Second | USD 3.00');
 row.line_level_discount_allocations=[titled('owned',3,'   ')];
 assert.equal(h.api.sourceUpdates({currency:'USD',items:[row]},sourceRegistry)[0].properties.find(p=>p.name==='Discount Source').value,'Sale｜USD 3.00');
});

test('source-only synchronization never dispatches OS3 cart refresh events or reloads a cart page',async()=>{
 const events=[];
 const h=harness({currency:'USD',items:[sourceLine()]},{badgePayload:{version:1,discountIds:['owned'],sources:sourceRegistry},fetcher:async(url,init,get,set)=>{
  if(url==='/cart/update'){const cart=copy(get());cart.items[0].properties=JSON.parse(init.body).properties;set(cart);}
  assert.equal(String(url).includes('sections='),false);return {ok:true,json:async()=>copy(get())};
 }});h.host.Shopline={handle:'shop'};h.host.ThemeEvent=class {constructor(name){this.type=name;}};h.host.themeEventCenter={addListener(){},dispatch(e){events.push(e);}};
 await h.api.reconcile();assert.equal(events.length,0);assert.equal(h.reloaded,0);assert.match(h.cart.items[0].properties.find(p=>p.name==='Discount Source').value,/USD 13\.20$/);
 await h.api.reconcile();assert.equal(h.calls.filter(c=>c.url==='/cart/update').length,1);
});

test('test cart uses only its own store and badge configuration next to a production cart', async () => {
  const {document} = parseHTML('<html><body></body></html>');
  document.body.innerHTML = '<div data-qb-cart-shop="live"></div><div data-qb-gift-badge-config data-label="Live"></div>' +
    '<div data-qb-test-cart-shop="sandbox"></div><div data-qb-test-gift-badge-config data-label="Sandbox"></div>' + quantityRow('gift:gift');
  const picture = document.querySelector('.cart-item__picture');
  picture.insertAdjacentHTML('beforeend', '<span data-qb-gift-badge>Live</span>');
  const requested = [];
  const production = {};
  const host = {document, QuantityBreaksCart: production, fetch: async url => {
    if (url.startsWith('https://')) {
      requested.push(new URL(url).searchParams.get('shop'));
      return {ok:true, json:async()=>({version:1, discountIds:['owned']})};
    }
    return {ok:true, json:async()=>({items:[line('main','one','main','main',{line_level_discount_allocations:[allocation()]}), line()]})};
  }};
  const api = load(host);
  assert.ok(api && api !== production);
  await api.reconcile();
  assert.equal(host.QuantityBreaksCart, production);
  assert.deepEqual(requested, ['sandbox']);
  assert.equal(picture.querySelector('[data-qb-gift-badge]').textContent, 'Live');
  assert.equal(picture.querySelector('[data-qb-test-gift-badge]').textContent, 'Sandbox');
});

test('each embed name, help, setting and option resolves through its own editor locale files',()=>{
  const root = new URL('../../theme-app-extension/',import.meta.url);
  const locales = fs.readdirSync(new URL('i18n/',root)).filter(name=>name.endsWith('.schema.json'));
  assert.equal(locales.length,36);
  for (const [folder,translations] of [['blocks','i18n'],['compatibility/blocks','compatibility/locales']]) {
    const html = fs.readFileSync(new URL(folder+'/app-embed-block.html',root),'utf8');
    const schema = JSON.parse(html.match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);
    const fields = [schema.name, ...schema.settings.flatMap(setting=>[
      setting.label, ...(setting.info ? [setting.info] : []), ...(setting.options ?? []).map(option=>option.label),
    ])];
    assert.ok(fields.includes('t:appBlock.cartBadgeHelp.title'));
    assert.ok(fields.includes('t:appBlock.cartBadgeHelp.message'));
    if(folder==='compatibility/blocks') {
      const labels=schema.settings.map(s=>s.label);
      assert.equal(labels[labels.indexOf('t:appBlock.cartBadgeHelp.title')+1],'t:appBlock.cartBadgeHelp.message');
      assert.ok(!schema.settings.some(s=>s.info==='t:appBlock.cartBadgeHelp.message'));
    }
    for (const locale of locales) {
      const data = JSON.parse(fs.readFileSync(new URL(translations+'/'+locale,root),'utf8'));
      for (const field of fields) {
        assert.match(field,/^t:/);
        const value = field.slice(2).split('.').reduce((obj,key)=>obj?.[key],data);
        assert.ok(typeof value==='string' && value.trim() && !value.startsWith('t:'),folder+' '+locale+' '+field);
      }
      assert.match(data.appBlock.cartBadgeHelp.message,/appideasbox@gmail\.com/);
    }
  }
});
