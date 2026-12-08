import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { decodeBase64 } from '../src/protocol.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGateway } from '../src/server.mjs';
import { SqliteNonceStore } from '../src/nonce-store.mjs';
import { validateTarget, publicIPv4, resolvePublicIPv4 } from '../src/upstream.mjs';

const key = 'a'.repeat(64), now = 1800000000000;
const target = 'https://buchaqian.myshopline.com/admin/openapi/v20260901/products/products.json?limit=50';
const payload = { version: 1, url: target, method: 'GET', headers: { Authorization: 'Bearer shop-token', Accept: 'application/json' }, bodyBase64: null };
let serial = 0;
function signed(body, extra = {}) {
  const timestamp = String(Math.floor(now / 1000)), nonce = String(++serial).padStart(32, '0');
  const digest = createHash('sha256').update(body).digest('hex');
  const signature = createHmac('sha256', key).update(`v1\ntest\n${timestamp}\n${nonce}\n${digest}`).digest('hex');
  return { 'content-type': 'application/json', 'x-egress-client': 'test', 'x-egress-timestamp': timestamp, 'x-egress-nonce': nonce, 'x-egress-signature': signature, 'x-egress-body-sha256': digest, ...extra };
}
async function setup(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'egress-test-'));
  const store = new SqliteNonceStore(join(dir, 'nonces.sqlite'));
  const calls = [];
  const gateway = createGateway({ clients: { test: key }, nonceStore: store, now: () => now,
    upstream: async input => { calls.push(input); return { status: 401, statusText: 'Unauthorized', headers: { 'Content-Type': 'application/json', Link: '<https://buchaqian.myshopline.com/?page_info=cursor>; rel="next"', 'Retry-After': '5', traceId: 'trace-123' }, bodyBase64: Buffer.from('{"error":"未授权"}').toString('base64') }; }, ...options });
  gateway.listen(0, '127.0.0.1'); await once(gateway, 'listening');
  t.after(async () => { await new Promise(resolve => gateway.close(resolve)); store.close(); rmSync(dir, { recursive: true }); });
  const url = `http://127.0.0.1:${gateway.address().port}`;
  const send = (input = payload, headers) => { const body = JSON.stringify(input); return fetch(url + '/v1/forward', { method: 'POST', headers: headers ?? signed(body), body }); };
  return { gateway, calls, url, send };
}

test('unauthenticated callers cannot cause an upstream request', async t => {
  const x = await setup(t); const r = await x.send(payload, {});
  assert.equal(r.status, 401); assert.equal(x.calls.length, 0);
});
test('signed traffic preserves upstream error status, UTF-8, pagination and retry headers', async t => {
  const x = await setup(t); const r = await x.send(); const data = await r.json();
  assert.equal(r.status, 200); assert.equal(data.status, 401);
  assert.equal(Buffer.from(data.bodyBase64, 'base64').toString(), '{"error":"未授权"}');
  assert.equal(new Headers(data.headers).get('link'), '<https://buchaqian.myshopline.com/?page_info=cursor>; rel="next"');
  assert.equal(new Headers(data.headers).get('retry-after'), '5');
  assert.equal(new Headers(data.headers).get('traceid'), 'trace-123'); assert.equal(x.calls.length, 1);
});
test('a changed body cannot reuse a valid signature', async t => {
  const x = await setup(t); const body = JSON.stringify(payload);
  const r = await x.send({ ...payload, method: 'DELETE' }, signed(body));
  assert.equal(r.status, 401); assert.equal(x.calls.length, 0);
});
test('expired signatures and unknown clients are denied before upstream', async t => {
  const x = await setup(t); const body = JSON.stringify(payload);
  for (const extra of [{ 'x-egress-timestamp': '1' }, { 'x-egress-client': 'production' }]) {
    const r = await x.send(payload, signed(body, extra)); assert.equal(r.status, 401);
  }
  assert.equal(x.calls.length, 0);
});
test('concurrent replay permits one request only', async t => {
  const x = await setup(t); const headers = signed(JSON.stringify(payload));
  const responses = await Promise.all([x.send(payload, headers), x.send(payload, headers)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]); assert.equal(x.calls.length, 1);
});
test('persisted nonces survive process/store restart and can expire', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egress-nonce-')); const file = join(dir, 'nonce.sqlite');
  try {
    let store = new SqliteNonceStore(file); assert.equal(store.claim('test', 'nonce', now), true); store.close();
    store = new SqliteNonceStore(file); assert.equal(store.claim('test', 'nonce', now + 1000), false);
    assert.equal(store.claim('test', 'nonce', now + 181000), true); store.close();
  } finally { rmSync(dir, { recursive: true }); }
});
test('invalid targets and methods cannot reach upstream', async t => {
  const x = await setup(t);
  for (const url of ['http://buchaqian.myshopline.com/admin/openapi/v20260901/a', 'https://buchaqian.myshopline.com.evil.test/admin/openapi/v20260901/a', 'https://127.0.0.1/admin/openapi/v20260901/a', 'https://u:p@buchaqian.myshopline.com/admin/openapi/v20260901/a', 'https://buchaqian.myshopline.com:8443/admin/openapi/v20260901/a', 'https://buchaqian.myshopline.com/admin/oauth-web/', 'https://partner.myshopline.com/anything']) {
    assert.equal((await x.send({ ...payload, url })).status, 400, url);
  }
  assert.equal((await x.send({ ...payload, method: 'CONNECT' })).status, 400);
  assert.equal(x.calls.length, 0);
});
test('only the documented OAuth endpoints accept POST and preserve exact signed request bytes', async t => {
  const x = await setup(t); const body = Buffer.from('{"code":"中文-code"}');
  await x.send({ ...payload, url: 'https://buchaqian.myshopline.com/admin/oauth/token/create', method: 'POST', headers: { appkey: 'app-key', timestamp: '123', sign: 'oauth-sign' }, bodyBase64: body.toString('base64') });
  assert.equal(x.calls.length, 1); assert.equal(x.calls[0].body.toString(), body.toString());
  assert.equal((await x.send({ ...payload, url: 'https://buchaqian.myshopline.com/admin/oauth/token/refresh', method: 'GET' })).status, 400);
});
test('partner and admin request headers remain separate, hop-by-hop and cookies are removed', async t => {
  const x = await setup(t);
  await x.send({ ...payload, url: 'https://partner.myshopline.com/v20260901/app_subscribe/list.json', headers: { 'X-Shopline-Access-Token': 'partner-token', Host: 'evil.test', Cookie: 'private', 'X-Requested-With': 'browser', 'X-Egress-Signature': 'leak' } });
  assert.equal(x.calls[0].headers['x-shopline-access-token'], 'partner-token');
  for (const name of ['host', 'cookie', 'x-requested-with', 'x-egress-signature']) assert.equal(x.calls[0].headers[name], undefined);
});
test('oversized and malformed base64 are rejected before upstream', async t => {
  const x = await setup(t, { maxEnvelopeBytes: 1024 });
  assert.equal((await x.send({ ...payload, bodyBase64: 'x'.repeat(2048) })).status, 413);
  assert.equal((await x.send({ ...payload, method: 'POST', bodyBase64: 'not-base64!' })).status, 400);
  assert.equal(x.calls.length, 0);
});
test('upstream failures are gateway errors without leaking URLs or credentials', async t => {
  const x = await setup(t, { upstream: async () => { throw new Error('secret-token https://private?code=secret'); } });
  const r = await x.send(); assert.equal(r.status, 502); assert.equal(await r.text(), '{"error":"UPSTREAM_UNAVAILABLE"}');
});
test('health is public but other paths are not proxy endpoints', async t => {
  const x = await setup(t); assert.equal((await fetch(x.url + '/healthz')).status, 200);
  assert.equal((await fetch(x.url + '/anything')).status, 404); assert.equal(x.calls.length, 0);
});
test('IPv4 selection rejects private and special ranges, including mixed DNS answers', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '100.64.0.1', '169.254.169.254', '172.16.0.1', '192.168.0.1', '192.0.2.1', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '0.0.0.0', '::1']) assert.equal(publicIPv4(ip), false, ip);
  assert.equal(publicIPv4('107.173.170.151'), true);
  await assert.rejects(resolvePublicIPv4('buchaqian.myshopline.com', async () => ['107.173.170.151', '127.0.0.1']));
  assert.equal(await resolvePublicIPv4('buchaqian.myshopline.com', async () => ['107.173.170.151']), '107.173.170.151');
});
test('target validator restricts paths and strips URL fragments by rejecting them', () => {
  assert.equal(validateTarget(target, 'GET').hostname, 'buchaqian.myshopline.com');
  assert.throws(() => validateTarget(target + '#anything', 'GET'));
  assert.throws(() => validateTarget('https://partner.myshopline.com/v20260901/app_subscribe/not-real.json', 'GET'));
});
test('multi-megabyte JSON bodies survive base64 decoding without regexp stack overflow',async t=>{
 const x=await setup(t);const raw=Buffer.from('x'.repeat(2*1024*1024));
 const r=await x.send({...payload,method:'POST',bodyBase64:raw.toString('base64')});
 assert.equal(r.status,200);assert.equal(x.calls[0].body.length,raw.length);
});
test('gateway concurrency is bounded without forwarding excess calls',async t=>{
 let release; const pending=new Promise(r=>{release=r;});let started;const ready=new Promise(r=>{started=r;});
 const x=await setup(t,{maxConcurrent:1,upstream:async()=>{started();await pending;return{status:204,statusText:'',headers:{},bodyBase64:''};}});
 const first=x.send();await ready;const second=await x.send();assert.equal(second.status,503);release();assert.equal((await first).status,200);
});

test('the complete 16 MiB body limit is decodable on the deployed Node 22 runtime',()=>{
 const raw=Buffer.alloc(16*1024*1024,97);assert.equal(decodeBase64(raw.toString('base64')).length,raw.length);
});
test('unsigned partial uploads are rejected before they can occupy a concurrency slot',async t=>{
 const x=await setup(t,{maxConcurrent:1});
 const request=http.request(x.url+'/v1/forward',{method:'POST',headers:{'content-type':'application/json','x-egress-client':'test','content-length':String(24*1024*1024)}});
 request.on('error',()=>{});
 try{
  const received=new Promise(resolve=>request.once('response',r=>{r.resume();resolve(r.statusCode);}));request.write('x');
  assert.equal(await Promise.race([received,new Promise(resolve=>setTimeout(()=>resolve('not-rejected'),500))]),401);
  assert.equal((await x.send()).status,200);
 }finally{request.destroy();}
});
test('nonce retention covers the entire maximum accepted clock-skew replay window',()=>{
 const dir=mkdtempSync(join(tmpdir(),'egress-skew-'));const store=new SqliteNonceStore(join(dir,'nonce.sqlite'));
 try{assert.equal(store.claim('test','future-request',now),true);assert.equal(store.claim('test','future-request',now+120000),false);}finally{store.close();rmSync(dir,{recursive:true});}
});
