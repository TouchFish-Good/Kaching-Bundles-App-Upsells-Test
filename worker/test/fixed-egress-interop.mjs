// Real Worker adapter -> real HTTP gateway -> controlled upstream contract test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createGateway } from '../../gateway/src/server.mjs';
import { SqliteNonceStore } from '../../gateway/src/nonce-store.mjs';
const require=createRequire(new URL('../package.json',import.meta.url));
test('real adapter and gateway agree on signatures, original request bytes and upstream response semantics',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'egress-interop-')),key='b'.repeat(64),originalFetch=globalThis.fetch;
 const store=new SqliteNonceStore(join(dir,'nonce.sqlite'));
 const server=createGateway({clients:{test:key},nonceStore:store,upstream:async input=>{
  assert.equal(input.url,'https://demo.myshopline.com/admin/openapi/v20260901/products/products.json');
  assert.equal(input.headers.authorization,'Bearer fake-shop-token');assert.equal(input.body.toString(),'{"name":"商品"}');
  return {status:429,statusText:'Too Many Requests',headers:{Link:'<https://demo.myshopline.com/?page_info=next>; rel="next"','Retry-After':'7',traceId:'trace-interop'},bodyBase64:Buffer.from('{"error":"限流"}').toString('base64')};
 }});
 try{
  const bundle=join(dir,'adapter.mjs');require('esbuild').buildSync({entryPoints:[fileURLToPath(new URL('../src/services/shopline-egress.ts',import.meta.url))],bundle:true,platform:'node',format:'esm',outfile:bundle});
  const {createShoplineFetch}=await import(pathToFileURL(bundle).href);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  globalThis.fetch=async(input,init)=>{assert.equal(String(input),'https://shopline-egress.vswwy.cn/v1/forward');return originalFetch(`http://127.0.0.1:${server.address().port}/v1/forward`,init);};
  const call=createShoplineFetch({SHOPLINE_EGRESS_URL:'https://shopline-egress.vswwy.cn/v1/forward',SHOPLINE_EGRESS_CLIENT:'test',SHOPLINE_EGRESS_KEY:key,SHOPLINE_EGRESS_REQUIRED:'true'});
  const result=await call('https://demo.myshopline.com/admin/openapi/v20260901/products/products.json',{method:'POST',headers:{Authorization:'Bearer fake-shop-token'},body:'{"name":"商品"}'});
  assert.equal(result.status,429);assert.equal(result.headers.get('retry-after'),'7');assert.equal(result.headers.get('traceid'),'trace-interop');assert.match(result.headers.get('link'),/page_info=next/);assert.equal(await result.text(),'{"error":"限流"}');
 }finally{globalThis.fetch=originalFetch;await new Promise(resolve=>server.close(resolve));store.close();rmSync(dir,{recursive:true});}
});
