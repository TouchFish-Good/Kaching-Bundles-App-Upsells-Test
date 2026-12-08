import { resolve4 } from 'node:dns/promises';
import { isIP } from 'node:net';
import https from 'node:https';
import { GatewayError, MAX_BODY, safeResponseHeaders } from './protocol.mjs';
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);
const PARTNER = new Set(['/v20260901/app_subscribe/productList.json', '/v20260901/app_subscribe/create_pay.json', '/v20260901/app_subscribe/charges/status.json', '/v20260901/app_subscribe/list.json', '/v20260901/app_subscribe/detail.json']);
export function validateTarget(value, method) {
  let url;
  try { url = new URL(value); } catch { throw new GatewayError(400, 'INVALID_TARGET'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash || !METHODS.has(method) || /%2f|%5c/i.test(url.pathname)) throw new GatewayError(400, 'INVALID_TARGET');
  const shop = /^[a-z0-9][a-z0-9-]{0,127}\.myshopline\.com$/.test(url.hostname);
  const oauth = ['/admin/oauth/token/create', '/admin/oauth/token/refresh'].includes(url.pathname);
  const admin = /^\/admin\/(openapi|api)\/v\d{8}\/.+/.test(url.pathname) || /^\/admin\/graph\/v\d{8}\/graphql\.json$/.test(url.pathname);
  if (!(shop && (admin || (oauth && method === 'POST'))) && !(url.hostname === 'partner.myshopline.com' && PARTNER.has(url.pathname))) throw new GatewayError(400, 'INVALID_TARGET');
  return url;
}
export function publicIPv4(ip) {
  if (isIP(ip) !== 4) return false;
  const [a,b,c] = ip.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}
export async function resolvePublicIPv4(hostname, resolver = resolve4) {
  const addresses = await resolver(hostname);
  if (!Array.isArray(addresses) || !addresses.length || addresses.some(ip => !publicIPv4(ip))) throw new Error('INVALID_DNS');
  return addresses[0];
}
const agent = new https.Agent({ keepAlive: true, maxSockets: 32, maxTotalSockets: 32, maxFreeSockets: 8, timeout: 25000 });
export async function requestUpstream(input, signal) {
  const url = validateTarget(input.url, input.method);
  const pinned = await Promise.race([
    resolvePublicIPv4(url.hostname),
    new Promise((_, reject) => { if (signal.aborted) reject(signal.reason); else signal.addEventListener('abort', () => reject(signal.reason), { once: true }); }),
  ]);
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const request = https.request({ hostname: pinned, servername: url.hostname, port: 443, family: 4, path: url.pathname + url.search, method: input.method, headers: { ...input.headers, host: url.hostname, 'accept-encoding': 'identity', ...(input.body.length ? { 'content-length': String(input.body.length) } : {}) }, agent, signal, rejectUnauthorized: true }, response => {
      const encoding = response.headers['content-encoding'];
      if (encoding && encoding !== 'identity') { response.destroy(); reject(new Error('UNSUPPORTED_ENCODING')); return; }
      const chunks = []; let length = 0;
      response.on('data', chunk => { length += chunk.length; if (length > MAX_BODY) response.destroy(new Error('RESPONSE_TOO_LARGE')); else chunks.push(chunk); });
      response.on('error', reject);
      response.on('aborted', () => reject(new Error('UPSTREAM_ABORTED')));
      response.on('end', () => resolve({ status: response.statusCode, statusText: response.statusMessage ?? '', headers: safeResponseHeaders(response.headers), bodyBase64: Buffer.concat(chunks).toString('base64') }));
    });
    request.on('error', reject);
    request.end(input.body);
  });
}
