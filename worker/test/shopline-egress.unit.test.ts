import { afterEach, expect, it, vi } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { createShoplineFetch, withShoplineTransport, requestWithSession } from '../src/services/shopline-egress';
const config={SHOPLINE_EGRESS_URL:'https://shopline-egress.vswwy.cn/v1/forward',SHOPLINE_EGRESS_CLIENT:'test',SHOPLINE_EGRESS_KEY:'a'.repeat(64),SHOPLINE_EGRESS_REQUIRED:'true'};
const target='https://buchaqian.myshopline.com/admin/openapi/v20260901/products/products.json?limit=50';
afterEach(()=>vi.restoreAllMocks());
const response=(status=200,body='{"products":[]}',headers:Record<string,string>={})=>Response.json({version:1,status,statusText:'',headers,bodyBase64:Buffer.from(body).toString('base64')});
it('signs the exact body for the configured gateway and preserves UTF-8 upstream bytes',async()=>{
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
  expect(String(input)).toBe(config.SHOPLINE_EGRESS_URL);expect(init?.redirect).toBe('manual');
  const body=String(init?.body),data=JSON.parse(body),h=new Headers(init?.headers);
  expect(data.url).toBe(target);expect(data.method).toBe('POST');expect(data.headers.authorization).toBe('Bearer token');expect(Buffer.from(data.bodyBase64,'base64').toString()).toBe('{"name":"中文"}');
  const signed=`v1\ntest\n${h.get('x-egress-timestamp')}\n${h.get('x-egress-nonce')}\n${createHash('sha256').update(body).digest('hex')}`;
  expect(h.get('x-egress-body-sha256')).toBe(createHash('sha256').update(body).digest('hex'));
  expect(h.get('x-egress-signature')).toBe(createHmac('sha256',config.SHOPLINE_EGRESS_KEY).update(signed).digest('hex'));return response();
 });
 expect(await(await createShoplineFetch(config)(target,{method:'POST',headers:{Authorization:'Bearer token'},body:'{"name":"中文"}'})).json()).toEqual({products:[]});
});
it('preserves 429 and Link/Retry-After/traceId headers',async()=>{
 vi.spyOn(globalThis,'fetch').mockResolvedValue(response(429,'{"error":"limited"}',{Link:'<https://buchaqian.myshopline.com/?page_info=abc>; rel="next"','Retry-After':'7',traceId:'trace-1'}));
 const r=await createShoplineFetch(config)(target);expect(r.status).toBe(429);expect(r.headers.get('link')).toContain('page_info=abc');expect(r.headers.get('retry-after')).toBe('7');expect(r.headers.get('traceid')).toBe('trace-1');expect(await r.json()).toEqual({error:'limited'});
});
it.each([204,304])('reconstructs null-body status %s',async status=>{vi.spyOn(globalThis,'fetch').mockResolvedValue(response(status,''));const r=await createShoplineFetch(config)(target);expect(r.status).toBe(status);expect(await r.text()).toBe('');});
it('gateway 401 cannot become upstream reauthorization and cannot trigger direct fallback',async()=>{
 const calls:string[]=[];vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{calls.push(String(input));return Response.json({error:'UNAUTHORIZED'},{status:401});});
 await expect(createShoplineFetch(config)(target)).rejects.toThrow(/^SHOPLINE egress transport unavailable$/);expect(calls).toEqual([config.SHOPLINE_EGRESS_URL]);
});
it('network errors hide secret details and never retry directly',async()=>{
 const calls:string[]=[];vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{calls.push(String(input));throw new Error('private-token');});
 await expect(createShoplineFetch(config)(target)).rejects.toThrow(/^SHOPLINE egress transport unavailable$/);expect(calls).toEqual([config.SHOPLINE_EGRESS_URL]);
});
it('partial or required configuration cannot bypass the gateway',async()=>{
 const f=vi.spyOn(globalThis,'fetch');for(const bad of [{SHOPLINE_EGRESS_REQUIRED:'true'},{SHOPLINE_EGRESS_URL:config.SHOPLINE_EGRESS_URL},{...config,SHOPLINE_EGRESS_URL:'http://evil.test'},{...config,SHOPLINE_EGRESS_KEY:'short'}])await expect(async()=>createShoplineFetch(bad)(target)).rejects.toThrow();expect(f).not.toHaveBeenCalled();
});
it('existing unconfigured environments retain direct behavior',async()=>{vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{expect(String(input)).toBe(target);return new Response('direct');});expect(await(await createShoplineFetch({})(target)).text()).toBe('direct');});
it('already aborted requests do not reach the network',async()=>{const f=vi.spyOn(globalThis,'fetch');const c=new AbortController();c.abort();await expect(createShoplineFetch(config)(target,{signal:c.signal})).rejects.toThrow();expect(f).not.toHaveBeenCalled();});
it('in-flight cancellation reaches the gateway',async()=>{
 const c=new AbortController();let ready=()=>{};const started=new Promise<void>(r=>ready=r);
 vi.spyOn(globalThis,'fetch').mockImplementation(async(_input,init)=>new Promise((_resolve,reject)=>{ready();init?.signal?.addEventListener('abort',()=>reject(init.signal?.reason));}));
 const pending=createShoplineFetch(config)(target,{signal:c.signal});await started;c.abort();await expect(pending).rejects.toThrow();
});
it('session serialization cannot reveal transport configuration',async()=>{vi.spyOn(globalThis,'fetch').mockResolvedValue(response());const s=withShoplineTransport({handle:'buchaqian',accessToken:'token',scope:'read_products'},config);expect(Object.keys(s)).toEqual(['handle','accessToken','scope']);expect(JSON.stringify(s)).not.toContain(config.SHOPLINE_EGRESS_KEY);expect((await requestWithSession(s,target)).status).toBe(200);});
it('malformed gateway responses cannot become SHOPLINE data',async()=>{for(const data of [{version:2,status:200,headers:{},bodyBase64:''},{version:1,status:0,headers:{},bodyBase64:''},{version:1,status:200,headers:{},bodyBase64:'bad!'}]){vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json(data));await expect(createShoplineFetch(config)(target)).rejects.toThrow('SHOPLINE egress transport unavailable');vi.restoreAllMocks();}});
it('OAuth code exchange uses egress without changing the SHOPLINE signature payload',async()=>{
 const {exchangeCode}=await import('../src/services/shopline-oauth');
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
  expect(String(input)).toBe(config.SHOPLINE_EGRESS_URL);const sent=JSON.parse(String(init?.body));
  expect(sent.url).toBe('https://demo.myshopline.com/admin/oauth/token/create');expect(sent.method).toBe('POST');expect(Buffer.from(sent.bodyBase64,'base64').toString()).toBe('{"code":"oauth-code"}');expect(sent.headers.appkey).toBe('test-app');
  return response(200,'{"data":{"accessToken":"new-token","expireTime":"2030-01-01T00:00:00.000Z","scope":"read_products"}}');
 });
 const token=await exchangeCode('demo','oauth-code',{...config,SHOPLINE_APP_KEY:'test-app',SHOPLINE_APP_SECRET:'secret',SCOPES:'read_products'} as import('../src/env').Env);expect(token.accessToken).toBe('new-token');
});
it('Partner subscription queries use their own credential inside the gateway envelope',async()=>{
 const {PartnerSubscriptionClient}=await import('../src/services/subscriptions');
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
  expect(String(input)).toBe(config.SHOPLINE_EGRESS_URL);const sent=JSON.parse(String(init?.body));expect(sent.url).toContain('https://partner.myshopline.com/v20260901/app_subscribe/list.json?');expect(sent.headers['x-shopline-access-token']).toBe('partner-token');expect(sent.headers.authorization).toBeUndefined();
  return response(200,'{"subscriptions":{"data":[],"last_page":true}}');
 });
 expect((await new PartnerSubscriptionClient('partner-token',createShoplineFetch(config)).listSubscriptions({appKey:'test-app',handle:'demo'})).lastPage).toBe(true);
});
it('authenticated product batches inherit the fixed-egress session transport',async()=>{
 const {getCampaignProducts}=await import('../src/services/shopline-admin');
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{expect(String(input)).toBe(config.SHOPLINE_EGRESS_URL);const sent=JSON.parse(String(init?.body));expect(sent.headers['user-agent']).toBe('SHOPLINE-Quantity-Breaks-App/1.0');return response(200,'{"products":[{"id":"123","title":"商品","variants":[]}]}');});
 const session=withShoplineTransport({handle:'demo',accessToken:'token',scope:'read_products'},config);
 expect((await getCampaignProducts(session,['123'])).products[0].title).toBe('商品');
});

it('classifies gateway rejection without logging credentials or request details',async()=>{
 const log=vi.spyOn(console,'warn').mockImplementation(()=>{});
 vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({error:'UNAUTHORIZED',secret:'should-not-log'},{status:401}));
 await expect(createShoplineFetch(config)(target,{headers:{Authorization:'Bearer private-store-token'}})).rejects.toThrow('SHOPLINE egress transport unavailable');
 expect(log).toHaveBeenCalledTimes(1);
 expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({event:'shopline_egress_failure',phase:'gateway_response',gatewayStatus:401});
 const text=JSON.stringify(log.mock.calls);for(const secret of [config.SHOPLINE_EGRESS_KEY,'private-store-token','should-not-log','buchaqian','https://'])expect(text).not.toContain(secret);
});

it('uses a Workers-supported redirect mode and rejects gateway redirects without forwarding credentials',async()=>{
 const calls:string[]=[];let constructionFailure:unknown;
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
  let outbound:Request;try{outbound=new Request(input,init);}catch(error){constructionFailure=error;throw error;}calls.push(outbound.url);
  expect(outbound.redirect).toBe('manual');
  return new Response(null,{status:302,headers:{Location:'https://untrusted.example/'}});
 });
 await expect(createShoplineFetch(config)(target)).rejects.toThrow('SHOPLINE egress transport unavailable');
 expect(constructionFailure).toBeUndefined();
 expect(calls).toEqual([config.SHOPLINE_EGRESS_URL]);
});
