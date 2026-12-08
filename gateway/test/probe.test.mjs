import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createGateway } from '../src/server.mjs';
import { SqliteNonceStore } from '../src/nonce-store.mjs';
import { probe } from '../deploy/probe.mjs';
test('readiness verifies the key loaded by the live process, not only its health endpoint',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'egress-probe-')),file=join(dir,'clients.json'),key='c'.repeat(64);
 const store=new SqliteNonceStore(join(dir,'nonce.sqlite'));
 const server=createGateway({clients:{test:key},nonceStore:store,upstream:async()=>({status:401,statusText:'Unauthorized',headers:{},bodyBase64:''})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  writeFileSync(file,JSON.stringify({test:key}),{mode:0o600});assert.equal(await probe(file,server.address().port),401);
  writeFileSync(file,JSON.stringify({test:'d'.repeat(64)}));await assert.rejects(probe(file,server.address().port),/GATEWAY_READINESS_FAILED/);
 }finally{await new Promise(resolve=>server.close(resolve));store.close();rmSync(dir,{recursive:true});}
});
