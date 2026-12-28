import assert from 'node:assert/strict';
import {test} from 'node:test';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

test('preview follows initial catalog, ordered selection and collection detail, rejecting stale responses',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const old=Object.fromEntries(['window','document','HTMLElement','IS_REACT_ACT_ENVIRONMENT'].map(k=>[k,globalThis[k]]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const root=createRoot(document.getElementById('root'));let current,release;
 const product=id=>({id,title:id,imageUrl:null,variants:[{id:id+'v',price:17}]});
 const fetcher=async(url)=>{
  const u=new URL(url,'http://localhost');
  if(u.pathname.includes('/collections/empty/'))return Response.json({products:[]});
  if(u.pathname.includes('/collections/'))return Response.json({products:[{id:'member',title:'Summary only'}]});
  const id=u.searchParams.get('ids');
  if(id && id.includes(','))return Response.json({products:id.split(',').map(product).map(item=>({...item, title:item.id}))});
  if(id==='missing')return Response.json({products:[],missingIds:['missing']});
  if(id==='error')throw Error('network unavailable');
  if(id==='slow')return new Promise(r=>{release=()=>r(Response.json({products:[product('slow')]}))});
  return Response.json({products:[product(id||'catalog-first')]});
 };
 try{
  const {useCampaignPreviewProduct}=await vite.ssrLoadModule('/src/prototype/campaign-preview-product.ts');
  function App(props){current=useCampaignPreviewProduct({fetcher,...props});return React.createElement('span',null,current.product?.title||current.state)}
  const render=async props=>act(async()=>root.render(React.createElement(App,{scope:'Specific products',productIds:[],collectionIds:[],...props})));
  await render({});assert.equal(current.product.id,'catalog-first');
  await render({productIds:['b','a']});assert.equal(current.product.id,'b');
  assert.deepEqual(current.products.map(item=>item.id), ['b','a']);
  await render({productIds:['slow']});assert.equal(current.product,undefined,'old product clears while the latest scope loads');
  await render({productIds:['a']});assert.equal(current.product.id,'a');
  await act(async()=>release());assert.equal(current.product.id,'a');
  await render({productIds:['missing']});assert.equal(current.product,undefined);assert.equal(current.state,'empty','missing selected product never falls back to an unrelated catalog item');
  await render({productIds:['error']});assert.equal(current.product,undefined);assert.equal(current.state,'error');
  assert.deepEqual(current.products, [], 'failed scope must not fall back to full catalog');
  await render({productIds:['slow']});
  assert.deepEqual(current.products, [], 'in-flight scope must not fall back to full catalog');
  await act(()=>current.chooseProduct(product('manual')));
  await act(async()=>release());assert.equal(current.product.id,'slow','unverified candidate cannot cancel the scoped lookup');
  await render({productIds:['a','b']});
  await act(()=>current.chooseProduct(product('manual')));
  assert.equal(current.product.id,'a');
  await act(()=>current.chooseProduct(product('b')));
  assert.equal(current.product.id,'b');
  await render({scope:'Product collections',collectionIds:['collection','other']});assert.equal(current.product.id,'member');assert.equal(current.product.variants[0].price,17);
  await render({scope:'Product collections',collectionIds:['empty','collection']});assert.equal(current.product.id,'member');assert.equal(current.state,'ready');
  await render({scope:'Product collections',collectionIds:[]});assert.equal(current.product,undefined);assert.equal(current.emptyReason,'no-collection');
 }finally{await act(()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await vite.close()}
});

test('collection previews search ordered products and pages before falling back to the first sold-out product', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const keys = ['window', 'document', 'HTMLElement', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document,
    HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true,
  });
  const root = createRoot(document.getElementById('root'));
  const products = Object.fromEntries(['sold', 'sold-later', 'stock', 'later-stock'].map(id => [id, {
    id, title: id, variants: [
      { id: id + '-s', inventoryTracker: true, inventoryPolicy: 'deny', inventory: 0, available: false },
      { id: id + '-l', inventoryTracker: true, inventoryPolicy: 'deny', inventory: id.includes('stock') ? 3 : 0, available: id.includes('stock') },
    ],
  }]));
  const calls = [];
  let current, releasePage;
  const fetcher = async input => {
    const url = new URL(input, 'http://localhost');
    calls.push(url.pathname + url.search);
    const match = url.pathname.match(/collections\/([^/]+)\/products$/);
    if (match) {
      const id = match[1];
      if (id === 'deferred') {
        await new Promise(resolve => { releasePage = resolve; });
        return Response.json({ products: [{id: 'sold'}, {id: 'stock'}] });
      }
      if (id === 'failed') throw Error('offline');
      let members = [];
      if (id === 'mixed') members = ['sold', 'stock'];
      if (id === 'sold') members = ['sold'];
      if (id === 'sold-later') members = ['sold-later'];
      if (id === 'later') members = ['later-stock'];
      if (id === 'paged') members = url.searchParams.has('page_info') ? ['stock'] : ['sold'];
      return Response.json({
        products: members.map(id => ({ id })),
        nextPageInfo: id === 'paged' && !url.searchParams.has('page_info') ? 'page-two' : null,
      });
    }
    const ids = url.searchParams.get('ids').split(',');
    return Response.json({ products: ids.map(id => products[id]).filter(Boolean).reverse(), missingIds: [] });
  };

  try {
    const { useCampaignPreviewProduct } = await vite.ssrLoadModule('/src/prototype/campaign-preview-product.ts');
    function Probe({ collectionIds }) {
      current = useCampaignPreviewProduct({ fetcher, scope: 'Product collections', productIds: [], collectionIds });
      return React.createElement('span', null, current.product?.id ?? current.state);
    }
    const render = collectionIds => act(async () => root.render(React.createElement(Probe, { collectionIds })));
    await render(['empty', 'mixed', 'later']);
    assert.equal(current.product?.id, 'stock');
    assert.equal(new Set(current.products.map(product => product.id)).size, 3, 'collection products are merged and deduplicated');
    assert.deepEqual(new Set(current.products.map(product => product.id)), new Set(['sold', 'stock', 'later-stock']));
    assert.equal(calls.some(url => url.includes('/later/')), true, 'all selected collections are loaded');
    await render(['empty', 'sold', 'later']);
    assert.equal(current.product?.id, 'later-stock');
    assert.deepEqual(new Set(current.products.map(product => product.id)), new Set(['sold', 'later-stock']));
    await render(['empty', 'sold', 'sold-later']);
    assert.equal(current.product?.id, 'sold');
    assert.deepEqual(new Set(current.products.map(product => product.id)), new Set(['sold', 'sold-later']));
    await render(['empty', 'empty-too']);
    assert.equal(current.state, 'empty');
    assert.equal(current.emptyReason, 'empty-collection');
    calls.length = 0;
    await render(['paged', 'later']);
    assert.equal(current.product?.id, 'stock');
    assert.ok(calls.some(url => url.includes('page_info=page-two')));
    assert.equal(calls.some(url => url.includes('/later/')), true);
    assert.deepEqual(new Set(current.products.map(product => product.id)), new Set(['sold', 'stock', 'later-stock']));
    calls.length = 0;
    await render(['sold', 'deferred']);
    assert.equal(current.state, 'loading');
    assert.equal(current.product?.id, 'sold', 'a verified first page renders while the next loads');
    assert.deepEqual(current.products, [], 'the picker is not yet populated');
    await act(async () => releasePage());
    assert.equal(current.product?.id, 'stock');
    assert.deepEqual(current.products.map(p => p.id), ['sold', 'stock']);
    assert.deepEqual(calls.filter(url => url.includes('?ids=')), [
      '/api/quantity-breaks/products?ids=sold', '/api/quantity-breaks/products?ids=stock',
    ]);
    await render(['sold', 'failed']);
    assert.equal(current.state, 'error', 'a failed lookup must not imply all products are sold out');
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});
