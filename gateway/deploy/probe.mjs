import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash,createHmac,randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

/** Authenticate to the running loopback process without printing its key or headers. */
export async function probe(clientsFile,port=3100){
 const {test:key}=JSON.parse(readFileSync(clientsFile,'utf8'));
 if(!/^[a-f0-9]{64,128}$/.test(key??'')||!Number.isInteger(port)||port<1||port>65535)throw new Error('INVALID_READINESS_CONFIG');
 const body=JSON.stringify({version:1,url:'https://buchaqian.myshopline.com/admin/openapi/v20260901/products/products.json?limit=1',method:'GET',headers:{Authorization:'Bearer fixed-egress-readiness-probe',Accept:'application/json','Content-Type':'application/json; charset=utf-8','User-Agent':'SHOPLINE-Quantity-Breaks-App/1.0'},bodyBase64:null});
 const timestamp=String(Math.floor(Date.now()/1000)),nonce=randomUUID(),digest=createHash('sha256').update(body).digest('hex');
 const signature=createHmac('sha256',key).update(`v1\ntest\n${timestamp}\n${nonce}\n${digest}`).digest('hex');
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>request.destroy(new Error('GATEWAY_READINESS_FAILED')),30000);
  const request=http.request({hostname:'127.0.0.1',port,path:'/v1/forward',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),'X-Egress-Client':'test','X-Egress-Timestamp':timestamp,'X-Egress-Nonce':nonce,'X-Egress-Body-SHA256':digest,'X-Egress-Signature':signature}},response=>{
   const chunks=[];let size=0;
   response.on('data',chunk=>{size+=chunk.length;if(size>1024*1024)response.destroy(new Error('GATEWAY_READINESS_FAILED'));else chunks.push(chunk);});
   response.on('error',()=>{clearTimeout(timer);reject(new Error('GATEWAY_READINESS_FAILED'));});
   response.on('end',()=>{
    clearTimeout(timer);
    try{const value=JSON.parse(Buffer.concat(chunks).toString());if(response.statusCode!==200||value.version!==1||!Number.isInteger(value.status)||value.status<200||value.status>599)throw new Error();resolve(value.status);}
    catch{reject(new Error('GATEWAY_READINESS_FAILED'));}
   });
  });
  request.on('error',()=>{clearTimeout(timer);reject(new Error('GATEWAY_READINESS_FAILED'));});request.end(body);
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.info(JSON.stringify({event:'egress_readiness_verified',upstreamStatus:await probe(process.argv[2]??'/etc/shopline-egress/clients.json')}));}
 catch{console.error('Gateway signed readiness probe failed.');process.exitCode=1;}
}
