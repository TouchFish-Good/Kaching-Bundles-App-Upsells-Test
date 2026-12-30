import { env } from 'cloudflare:test';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { applyMigrations } from '../src/db/migrate';
import { D1CampaignRepository } from '../src/db/campaigns';
import { D1SessionStore } from '../src/db/sessions';
import { campaignRepository, buildOfferIndex, writeOfferIndex, verifiedOfferReferences } from '../src/services/offer-index';
import { offerConfigDigest } from '../src/services/offer-config';
import { offerDraft } from './helpers/offers';
import type { Env } from '../src/env';
const bindings={...(env as Env),TOKEN_ENCRYPTION_KEY:'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY',SHOPLINE_PRODUCT_DISCOUNT_FUNCTION_ID:'test-function',SHOPLINE_OFFER_FUNCTION_CAPABILITIES:JSON.stringify({demo:{functionId:'test-function',protocol:'gift-bundles-v1',skuIsVariantId:true,lineTotalTargets:true}})};
const session={handle:'demo',accessToken:'test-only-admin',scope:'read_products,write_products'};
function product(id='gift-product',variant='900719925474099312345'){return {id,handle:`handle-${id}`,variants:[{id:variant,product_id:id}]};}
let stored:any;
function upstream(){return vi.fn(async (url:RequestInfo|URL,init?:RequestInit)=>{
 const target=new URL(String(url));
 if(target.pathname.endsWith('/products/products.json'))return Response.json({products:[product()]});
 if(init?.method==='POST'||init?.method==='PUT'){const body=JSON.parse(String(init.body));stored={id:'900719925474099312399',namespace:'qb_test_offers',key:'catalog_v1',owner_resource:'shop',type:'json',...body.metafield};return Response.json({metafield:stored});}
 return Response.json({metafields:stored?[stored]:[]});
});}

it('keeps each verified variant option in its original position when only some nested values are supplied', async () => {
  const product = { id: 'gift-product', handle: 'gift', options: ['Colour', 'Size', 'Print', 'Material', 'Style'], variants: [
    { id: 'mixed', options: ['Red', { value: '' }, null], option1: 'Black', option2: 'XL', option4: 'Wool', option5: 'Tall' },
  ] };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ products: [product] })));
  const [ref] = await verifiedOfferReferences(session, [{ productId: 'gift-product', variantIds: ['mixed'] }]);
  expect(ref.variants[0]).toMatchObject({ title: 'Red / XL / Wool / Tall', options: [
    { name: 'Colour', value: 'Red' }, { name: 'Size', value: 'XL' }, { name: 'Material', value: 'Wool' }, { name: 'Style', value: 'Tall' },
  ] });
});

it('normalizes product option names and variant values from both API shapes',async()=>{
 const product={id:'gift-product',handle:'gift',title:'Gift',options:['Color','Size'],variants:[
  {id:'v-black',product_id:'gift-product',title:'Default Title',options:[],option1:'Black',option2:'XL'},
  {id:'v-white',product_id:'gift-product',title:'Default Title',options:['White','L']},
 ]};
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({products:[product]})));
 const refs=await verifiedOfferReferences(session,[{productId:'gift-product',variantIds:['v-black','v-white']}]);
 expect(refs[0].optionNames).toEqual(['Color','Size']);
 expect(refs[0].variants.map(v=>({title:v.title,options:v.options}))).toEqual([
  {title:'Default Title',options:[{name:'Color',value:'Black'},{name:'Size',value:'XL'}]},
  {title:'Default Title',options:[{name:'Color',value:'White'},{name:'Size',value:'L'}]},
 ]);
 const unnamed={id:'unnamed',handle:'unnamed',title:'Unnamed',variants:[{id:'v-unnamed',product_id:'unnamed',title:'Default Title',option1:'Red',option2:'M'}]};
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({products:[unnamed]})));
 const unnamedRefs=await verifiedOfferReferences(session,[{productId:'unnamed',variantIds:['v-unnamed']}]);
 expect(unnamedRefs[0].variants[0].options).toEqual([{name:'Option 1',value:'Red'},{name:'Option 2',value:'M'}]);
});
beforeEach(async()=>{await applyMigrations(bindings.DB);stored=undefined;await bindings.DB.batch(['quantity_breaks_campaigns','quantity_breaks_publications','quantity_breaks_shop_locks','quantity_breaks_staged_updates'].map(table=>bindings.DB.prepare(`DELETE FROM ${table}`)));await new D1SessionStore(bindings.DB,bindings.TOKEN_ENCRYPTION_KEY).upsert({...session,storeId:'900001',refreshToken:'test-only-refresh',expiresAt:'2099-01-01T00:00:00Z',installed:true});});
afterEach(()=>vi.unstubAllGlobals());
it('digest ignores lifecycle/style/title but detects exact whitelist and scope changes',async()=>{
 const c=offerDraft(),first=await offerConfigDigest(c);expect(first).toMatch(/^[a-f0-9]{64}$/);
 c.gifts!.items[0].label='new visual';c.gifts!.style.mobile.image.sizePx=150;expect(await offerConfigDigest({...c,status:'scheduled',revision:99} as any)).toBe(first);
 c.gifts!.items[0].allowedVariantIds=['900719925474099312346'];expect(await offerConfigDigest(c)).not.toBe(first);
});
it('builds aggregate exact native references without price/stock and never drops another published campaign',async()=>{
 const c=offerDraft(),other={...offerDraft(),id:'other',scope:{kind:'products' as const,productIds:['main-other'],excludedProductIds:[]}};
 const fetcher=upstream();vi.stubGlobal('fetch',fetcher);
 const index=await buildOfferIndex(session,[other],c);expect(index.entries.map(entry=>entry.campaignId)).toEqual(['offers','other']);expect(index.entries[0]).toMatchObject({products:[{id:'gift-product',handle:'handle-gift-product',variantIds:['900719925474099312345']}],scope:{kind:'products',productIds:['main']}});expect(JSON.stringify(index)).not.toMatch(/price|stock|token|Visual|style/);
});
it.each(['foreign-product','foreign-variant','numeric-id','missing-handle'])('rejects %s identities rather than guessing',async mode=>{
 const p=product();if(mode==='foreign-product')p.id='foreign';if(mode==='foreign-variant')p.variants[0].id='foreign';if(mode==='numeric-id')(p as any).id=9007199254740993;if(mode==='missing-handle')p.handle='';vi.stubGlobal('fetch',vi.fn(async()=>Response.json({products:[p]})));
 await expect(buildOfferIndex(session,[],offerDraft())).rejects.toThrow(/identity|variant|handle|Product/i);
});
it('uses exact namespace/key, idempotent create/readback and known-ID update with required Admin headers',async()=>{
 const fetcher=upstream();vi.stubGlobal('fetch',fetcher);const index=await buildOfferIndex(session,[],offerDraft());
 await writeOfferIndex(session,index);await writeOfferIndex(session,index);const changed={...index,entries:[]};await writeOfferIndex(session,changed);
 const mutations=fetcher.mock.calls.filter(([,init])=>init?.method==='POST'||init?.method==='PUT');expect(mutations.map(([,init])=>init?.method)).toEqual(['POST','PUT']);expect(String(mutations[1][0])).toContain('/metafields/900719925474099312399.json');for(const [,init] of mutations){const headers=new Headers(init?.headers);expect(headers.get('Accept')).toBe('application/json');expect(headers.get('User-Agent')).toBe('SHOPLINE-Quantity-Breaks-App/1.0');}
});
// SHOPLINE's JSON metafields can reorder object keys, including nested objects.
function reorderedJson(value: unknown): unknown {
 if(Array.isArray(value))return value.map(reorderedJson);
 if(value!==null&&typeof value==='object')return Object.fromEntries(Object.entries(value).reverse().map(([key,item])=>[key,reorderedJson(item)]));
 return value;
}
it.each(['object','string'])('confirms reordered %s JSON and skips an identical retry',async representation=>{
 const base=upstream();
 const fetcher=vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{
  const response=await base(url,init),payload=await response.json() as any;
  for(const field of payload.metafield?[payload.metafield]:payload.metafields??[]){
   const value=reorderedJson(field.value);field.value=representation==='string'?JSON.stringify(value):value;
  }
  return Response.json(payload);
 });
 vi.stubGlobal('fetch',fetcher);
 const index=await buildOfferIndex(session,[],offerDraft());
 await expect(writeOfferIndex(session,index)).resolves.toBeUndefined();
 await expect(writeOfferIndex(session,index)).resolves.toBeUndefined();
 const changed={...index,entries:[]};
 await expect(writeOfferIndex(session,changed)).resolves.toBeUndefined();
 expect(fetcher.mock.calls.filter(([,init])=>init?.method).map(([,init])=>init?.method)).toEqual(['POST','PUT']);
});
it.each(['write','readback'])('rejects changed content, array order and identity during %s confirmation',async phase=>{
 for(const fault of ['content','array-order','identity']){
  stored=undefined;const base=upstream();let written=false;
  vi.stubGlobal('fetch',vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{
   const response=await base(url,init),payload=await response.json() as any;
   const mutation=init?.method==='POST'||init?.method==='PUT';
   if((phase==='write'&&mutation)||(phase==='readback'&&written&&!mutation)){
    const field=payload.metafield??payload.metafields?.[0];
    field.value=reorderedJson(field.value);
    if(fault==='content')field.value.entries[0].digest='different-digest';
    if(fault==='array-order')field.value.entries[0].products[0].variantIds.reverse();
    if(fault==='identity')field.id='900719925474099312400';
   }
   if(mutation)written=true;
   return Response.json(payload);
  }));
  const index=await buildOfferIndex(session,[],offerDraft());
  index.entries[0].products[0].variantIds.push('second-variant');
  if(fault==='identity')stored={id:'900719925474099312399',namespace:'qb_test_offers',key:'catalog_v1',owner_resource:'shop',type:'json',value:{version:1,entries:[]}};
  await expect(writeOfferIndex(session,index),fault).rejects.toThrow(phase==='write'?/write was not confirmed/:/readback was not confirmed/);
 }
});
it('syncs candidate overlay inside existing lease before acknowledgement and keeps digest after final row revision',async()=>{
 const fetcher=upstream();vi.stubGlobal('fetch',fetcher);const repo=campaignRepository(bindings),c=offerDraft();c.status='draft';await repo.save('demo',c,0);
 const lease=await repo.beginPublication('demo',c.id,1,'publish');expect(stored.value.entries).toHaveLength(1);expect((await repo.get('demo',c.id))?.revision).toBe(1);
 const done=await repo.finishPublication('demo',c.id,1,'publish','discount',lease.owner);expect(stored.value.entries[0].digest).toBe(await offerConfigDigest(done));expect(done.revision).toBe(2);
});
it('index write failure leaves publication unacknowledged and releases the shop lease for safe retry',async()=>{
 const fetcher=upstream();vi.stubGlobal('fetch',vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>init?.method==='POST'?new Response('',{status:503}):fetcher(url,init)));
 const repo=campaignRepository(bindings),c=offerDraft();c.status='draft';await repo.save('demo',c,0);await expect(repo.beginPublication('demo',c.id,1,'publish')).rejects.toThrow();expect((await repo.getPublication('demo',c.id)).state).toBe('idle');expect((await repo.get('demo',c.id))?.status).toBe('draft');expect(await bindings.DB.prepare('SELECT * FROM quantity_breaks_shop_locks').first()).toBeNull();
});
it('stale lease owner cannot write the index or acknowledge publication',async()=>{
 const fetcher=upstream();vi.stubGlobal('fetch',vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{if(String(url).includes('/metafields.json')&&!init?.method)await bindings.DB.prepare("UPDATE quantity_breaks_shop_locks SET owner='another-owner'").run();return fetcher(url,init)}));
 const repo=campaignRepository(bindings),c=offerDraft();c.status='draft';await repo.save('demo',c,0);await expect(repo.beginPublication('demo',c.id,1,'publish')).rejects.toThrow(/lock|lease/i);expect(stored).toBeUndefined();
});
it('pure v1 publication adds no index requests',async()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const repo=campaignRepository(bindings),c=offerDraft();delete c.gifts;c.status='draft';await repo.save('demo',c,0);const lease=await repo.beginPublication('demo',c.id,1,'publish');await repo.finishPublication('demo',c.id,1,'publish','discount',lease.owner);expect(fetcher).not.toHaveBeenCalled();
});
it('publication of a second campaign and disabling the first preserves all other index entries',async()=>{
 const fetcher=upstream();vi.stubGlobal('fetch',fetcher);const repo=campaignRepository(bindings);
 for(const id of ['first','second']){const c={...offerDraft(),id,status:'draft' as const,scope:{kind:'products' as const,productIds:[`main-${id}`],excludedProductIds:[]}};await repo.save('demo',c,0);const lease=await repo.beginPublication('demo',id,1,'publish');await repo.finishPublication('demo',id,1,'publish',`discount-${id}`,lease.owner);}
 expect(stored.value.entries.map((entry:any)=>entry.campaignId)).toEqual(['first','second']);
 const first=(await repo.get('demo','first'))!;first.gifts!.enabled=false;const update=await repo.beginUpdate('demo',first,first.revision,'discount-first');expect(stored.value.entries.map((entry:any)=>entry.campaignId)).toEqual(['second']);await repo.finishUpdate('demo','first',first.revision,'discount-first',update.owner);expect(stored.value.entries[0].digest).toBe(await offerConfigDigest((await repo.get('demo','second'))!));
});
it('unconfirmed index readback never acknowledges a publication and can safely retry',async()=>{
 const base=upstream();let reads=0;vi.stubGlobal('fetch',vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{if(String(url).includes('/metafields.json')&&!init?.method&&++reads>1)return Response.json({metafields:[]});return base(url,init)}));
 const repo=campaignRepository(bindings),c=offerDraft();c.status='draft';await repo.save('demo',c,0);await expect(repo.beginPublication('demo',c.id,1,'publish')).rejects.toThrow(/readback/);expect((await repo.getPublication('demo',c.id)).state).toBe('idle');expect((await repo.get('demo',c.id))?.revision).toBe(1);
 vi.stubGlobal('fetch',base);const lease=await repo.beginPublication('demo',c.id,1,'publish');await repo.finishPublication('demo',c.id,1,'publish','discount',lease.owner);expect((await repo.getPublication('demo',c.id)).state).toBe('active');
});
it('unsafe numeric metafield identities are rejected before update rather than rounded',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({metafields:[{id:9007199254740993,namespace:'qb_test_offers',key:'catalog_v1',owner_resource:'shop',type:'json',value:{version:1,entries:[]}}]})));
 await expect(writeOfferIndex(session,{version:1,entries:[]})).rejects.toThrow(/unsafe/);
});
it('requires explicit Function capability before any index mutation or catalog request',async()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const repo=campaignRepository({...bindings,SHOPLINE_OFFER_FUNCTION_CAPABILITIES:undefined}),c=offerDraft();c.status='draft';await repo.save('demo',c,0);await expect(repo.beginPublication('demo',c.id,1,'publish')).rejects.toThrow(/capability/);expect(fetcher).not.toHaveBeenCalled();
});
it('fixed-egress aggregate publication uses transport even when its session came directly from D1',async()=>{
 const config={...bindings,SHOPLINE_EGRESS_URL:'https://shopline-egress.vswwy.cn/v1/forward',SHOPLINE_EGRESS_CLIENT:'test',SHOPLINE_EGRESS_KEY:'a'.repeat(64),SHOPLINE_EGRESS_REQUIRED:'true'};
 const original=upstream(),calls:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  calls.push(String(input));expect(String(input)).toBe(config.SHOPLINE_EGRESS_URL);
  const sent=JSON.parse(String(init?.body));const r=await original(sent.url,{method:sent.method,headers:sent.headers,body:sent.bodyBase64===null?undefined:atob(sent.bodyBase64)});
  return Response.json({version:1,status:r.status,statusText:'',headers:{'Content-Type':'application/json'},bodyBase64:btoa(await r.text())});
 }));
 const repo=campaignRepository(config),c=offerDraft();c.status='draft';await repo.save('demo',c,0);
 const lease=await repo.beginPublication('demo',c.id,1,'publish');expect(stored.value.entries).toHaveLength(1);
 expect(calls.length).toBeGreaterThan(1);await repo.finishPublication('demo',c.id,1,'publish','discount',lease.owner);
});
it.each(['pause','update'])('restores the published offer index after rejected %s',async action=>{
 const f=upstream();vi.stubGlobal('fetch',f);
 const repo=campaignRepository(bindings), c=offerDraft();c.status='draft';await repo.save('demo',c,0);
 const lease=await repo.beginPublication('demo',c.id,1,'publish');await repo.finishPublication('demo',c.id,1,'publish','d',lease.owner);
 const before=structuredClone(stored.value);
 if(action==='pause'){
  const l=await repo.beginPublication('demo',c.id,2,'pause');
  await repo.markPublicationFailure('demo',c.id,false,'pause',l.owner);
 }else{
  c.gifts!.enabled=false;
  const l=await repo.beginUpdate('demo',c,2,'d');
  await repo.markUpdateFailure('demo',c.id,false,l.owner);
 }
 expect(stored.value).toEqual(before);
 expect((await repo.getPublication('demo',c.id)).state).toBe('active');
});

it.each(['uncertain', 'restore-failed'])('rebuilds after %s only once the platform confirms activity', async fault => {
  const fetcher = upstream();
  vi.stubGlobal('fetch', fetcher);
  const repo = campaignRepository(bindings);
  const c = offerDraft();
  c.status = 'draft';
  await repo.save('demo', c, 0);
  const lease = await repo.beginPublication('demo', c.id, 1, 'publish');
  await repo.finishPublication('demo', c.id, 1, 'publish', 'd', lease.owner);
  const before = structuredClone(stored.value);
  const pause = await repo.beginPublication('demo', c.id, 2, 'pause');
  if (fault === 'restore-failed') vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
  await repo.markPublicationFailure('demo', c.id, fault === 'uncertain', 'pause', pause.owner);
  expect((await repo.getPublication('demo', c.id)).state).toBe('needs_reconciliation');
  expect(stored.value.entries).toHaveLength(0);
  vi.stubGlobal('fetch', fetcher);
  await repo.reconcilePlatformState('demo', c.id, 'active', null);
  expect(stored.value).toEqual(before);
  expect(await repo.hasLiveShopLock('demo')).toBe(false);
});

it('restores two verified campaigns in a single shop index rebuild', async () => {
  const fetcher = upstream();
  vi.stubGlobal('fetch', fetcher);
  const repo = campaignRepository(bindings);
  for (const id of ['first', 'second']) {
    const draft = offerDraft();
    draft.status = 'draft';
    draft.id = id;
    draft.scope.productIds = [id];
    await repo.save('demo', draft, 0);
    const publish = await repo.beginPublication('demo', id, 1, 'publish');
    await repo.finishPublication('demo', id, 1, 'publish', id, publish.owner);
  }
  const before = structuredClone(stored.value);
  for (const id of ['first', 'second']) {
    const pause = await repo.beginPublication('demo', id, 2, 'pause');
    await repo.markPublicationFailure('demo', id, true, 'pause', pause.owner);
  }
  fetcher.mockClear();
  await repo.reconcilePlatformStates('demo', ['first', 'second'].map(campaignId => ({campaignId, state:'active', nodeId:null})));
  expect(stored.value).toEqual(before);
  expect(fetcher.mock.calls.filter(([url]) => String(url).includes('/products/products.json'))).toHaveLength(1);
});

it('retains a retry marker across a failed rebuild and a new Worker instance', async () => {
  const fetcher = upstream();
  vi.stubGlobal('fetch', fetcher);
  const repo = campaignRepository(bindings);
  const draft = offerDraft();
  draft.status = 'draft';
  await repo.save('demo', draft, 0);
  const publish = await repo.beginPublication('demo', draft.id, 1, 'publish');
  await repo.finishPublication('demo', draft.id, 1, 'publish', 'd', publish.owner);
  const before = structuredClone(stored.value);
  const pause = await repo.beginPublication('demo', draft.id, 2, 'pause');
  await repo.markPublicationFailure('demo', draft.id, true, 'pause', pause.owner);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
  const observations = [{ campaignId: draft.id, state: 'active' as const, nodeId: null }];
  expect(await repo.reconcilePlatformStates('demo', observations)).toContain(draft.id);
  expect((await repo.getPublication('demo', draft.id)).stateReason).toBe('offer_index_pending');
  vi.stubGlobal('fetch', fetcher);
  const fresh = campaignRepository(bindings);
  expect((await fresh.reconcilePlatformStates('demo', observations)).size).toBe(0);
  expect((await fresh.getPublication('demo', draft.id)).stateReason).toBeUndefined();
  expect(stored.value).toEqual(before);
});

it('keeps only owned references when an older campaign shares the candidate product', async () => {
  const current = offerDraft();
  const previous = { ...offerDraft(), id: 'previous' };
  previous.gifts!.items[0].allowedVariantIds.push('no-longer-present');
  vi.stubGlobal('fetch', upstream());
  const index = await buildOfferIndex(session, [previous], current);
  expect(index.entries).toHaveLength(2);
  for (const entry of index.entries) expect(entry.products[0].variantIds).toEqual(['900719925474099312345']);
  expect(previous.gifts!.items[0].allowedVariantIds).toContain('no-longer-present');
  await expect(buildOfferIndex(session, [current], previous)).rejects.toMatchObject({
    issue: { kind: 'gifts', productId: 'gift-product', variantIds: ['no-longer-present'] },
  });
});
