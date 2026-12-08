import http from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { GatewayError, MAX_ENVELOPE, MAX_BODY, decodeBase64, safeRequestHeaders, verifySignature, safeResponseHeaders } from './protocol.mjs';
import { SqliteNonceStore } from './nonce-store.mjs';
import { validateTarget, requestUpstream } from './upstream.mjs';

function send(response, status, value) {
  if (!response.destroyed && !response.headersSent) response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(value));
}
async function readBody(request, limit) {
  if (Number(request.headers['content-length']) > limit) throw new GatewayError(413, 'REQUEST_TOO_LARGE');
  const chunks = []; let length = 0;
  for await (const chunk of request) { length += chunk.length; if (length > limit) throw new GatewayError(413, 'REQUEST_TOO_LARGE'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
export function createGateway({ clients, nonceStore, now = Date.now, upstream = requestUpstream, maxEnvelopeBytes = MAX_ENVELOPE, maxConcurrent = 32, maxBufferedBytes = 64 * 1024 * 1024 }) {
  if (!clients || Object.entries(clients).some(([name,key]) => !['test','production'].includes(name) || !/^[a-f0-9]{64,128}$/.test(key)) || !Object.keys(clients).length || !nonceStore) throw new Error('INVALID_GATEWAY_CONFIG');
  let active = 0, reservedBytes = 0;
  const server = http.createServer(async (request, response) => {
    if (request.url === '/healthz' && request.method === 'GET') { send(response, 200, { ok: true, service: 'shopline-egress' }); return; }
    if (request.url !== '/v1/forward' || request.method !== 'POST') { send(response, 404, { error: 'NOT_FOUND' }); return; }
    let admitted = false, reservation = 0; let timer;
    const controller = new AbortController();
    const disconnected = () => { if (!response.writableEnded) controller.abort(new Error('CLIENT_DISCONNECTED')); };
    response.on('close', disconnected);
    try {
      if (!Object.hasOwn(clients, request.headers['x-egress-client'] ?? '') || request.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw new GatewayError(401, 'UNAUTHORIZED');
      const { client, nonce } = verifySignature(request.headers, null, clients, now());
      const declared = Number(request.headers['content-length']);
      if (Number.isFinite(declared) && declared > maxEnvelopeBytes) throw new GatewayError(413, 'REQUEST_TOO_LARGE');
      reservation = Number.isSafeInteger(declared) && declared >= 0 ? declared : maxEnvelopeBytes;
      if (active >= maxConcurrent || reservedBytes + reservation > maxBufferedBytes) throw new GatewayError(503, 'GATEWAY_BUSY');
      if (!nonceStore.claim(client, nonce, now())) throw new GatewayError(409, 'REPLAYED_REQUEST');
      active++; reservedBytes += reservation; admitted = true;
      // Bound upload/authentication as well as the upstream request.
      timer = setTimeout(() => { controller.abort(new Error('REQUEST_TIMEOUT')); request.destroy(); }, 10000);
      const raw = await readBody(request, maxEnvelopeBytes);
      verifySignature(request.headers, raw, clients, now());
      let envelope;
      try { envelope = JSON.parse(raw.toString('utf8')); } catch { throw new GatewayError(400, 'INVALID_ENVELOPE'); }
      if (!envelope || envelope.version !== 1 || typeof envelope.url !== 'string' || typeof envelope.method !== 'string') throw new GatewayError(400, 'INVALID_ENVELOPE');
      validateTarget(envelope.url, envelope.method);
      const headers = safeRequestHeaders(envelope.headers);
      const body = envelope.bodyBase64 === null ? Buffer.alloc(0) : decodeBase64(envelope.bodyBase64);
      if (['GET','HEAD'].includes(envelope.method) && body.length) throw new GatewayError(400, 'INVALID_BODY');
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(new Error('UPSTREAM_TIMEOUT')), 25000);
      const result = await upstream({ url: envelope.url, method: envelope.method, headers, body }, controller.signal);
      if (!Number.isInteger(result.status) || result.status < 200 || result.status > 599 || decodeBase64(result.bodyBase64).length > MAX_BODY) throw new Error('INVALID_UPSTREAM_RESPONSE');
      send(response, 200, { version: 1, ...result, headers: safeResponseHeaders(result.headers) });
      console.info(JSON.stringify({ event: 'egress_request', client, method: envelope.method, upstreamStatus: result.status }));
    } catch (error) {
      const status = error instanceof GatewayError ? error.status : controller.signal.aborted ? 504 : 502;
      const code = error instanceof GatewayError ? error.message : controller.signal.aborted ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE';
      send(response, status, { error: code });
    } finally { clearTimeout(timer); response.off('close', disconnected); if (admitted) { active--; reservedBytes -= reservation; } }
  });
  server.headersTimeout = 5000; server.requestTimeout = 10000; server.keepAliveTimeout = 5000; server.maxConnections = 64;
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const clients = JSON.parse(readFileSync(process.env.EGRESS_CLIENTS_FILE ?? '/etc/shopline-egress/clients.json', 'utf8'));
  const nonceStore = new SqliteNonceStore(process.env.EGRESS_NONCE_DB ?? '/var/lib/shopline-egress/nonces.sqlite');
  const server = createGateway({ clients, nonceStore });
  server.listen(3100, '127.0.0.1', () => console.info('shopline-egress listening on loopback'));
  for (const signal of ['SIGTERM','SIGINT']) process.on(signal, () => server.close(() => { nonceStore.close(); process.exit(0); }));
}
