import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
export const MAX_BODY = 16 * 1024 * 1024;
export const MAX_ENVELOPE = 24 * 1024 * 1024;
export class GatewayError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
export function verifySignature(headers, rawBody, clients, now) {
  const client = headers['x-egress-client'], timestamp = headers['x-egress-timestamp'];
  const nonce = headers['x-egress-nonce'], signature = headers['x-egress-signature'];
  const digest = headers['x-egress-body-sha256'];
  const key = typeof client === 'string' && Object.hasOwn(clients, client) ? clients[client] : null;
  if (!key || !/^[a-f0-9]{64}$/.test(digest ?? '') || !/^\d{10,12}$/.test(timestamp ?? '') || !/^[a-zA-Z0-9_-]{16,128}$/.test(nonce ?? '') || !/^[a-f0-9]{64}$/.test(signature ?? '') || Math.abs(now - Number(timestamp) * 1000) > 60000) throw new GatewayError(401, 'UNAUTHORIZED');
  if (rawBody !== null && createHash('sha256').update(rawBody).digest('hex') !== digest) throw new GatewayError(401, 'UNAUTHORIZED');
  const expected = createHmac('sha256', key).update(`v1\n${client}\n${timestamp}\n${nonce}\n${digest}`).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) throw new GatewayError(401, 'UNAUTHORIZED');
  return { client, nonce };
}
export function decodeBase64(value, limit = MAX_BODY) {
  if (typeof value !== 'string' || value.length > Math.ceil(limit / 3) * 4 || value.length % 4 || /[^A-Za-z0-9+/=]/.test(value)) throw new GatewayError(400, 'INVALID_BODY');
  const body = Buffer.from(value, 'base64');
  if (body.length > limit || body.toString('base64') !== value) throw new GatewayError(400, 'INVALID_BODY');
  return body;
}
const REQUEST_HEADERS = new Set(['authorization', 'accept', 'content-type', 'user-agent', 'appkey', 'timestamp', 'sign', 'x-shopline-access-token', 'accept-language']);
export function safeRequestHeaders(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length > 128) throw new GatewayError(400, 'INVALID_HEADERS');
  const out = Object.create(null); let size = 0;
  for (const [name, value] of Object.entries(input)) {
    if (typeof value !== 'string' || /[\r\n\0]/.test(name + value) || (size += name.length + value.length) > 32768) throw new GatewayError(400, 'INVALID_HEADERS');
    if (REQUEST_HEADERS.has(name.toLowerCase())) out[name.toLowerCase()] = value;
  }
  return out;
}
const RESPONSE_DROP = new Set(['connection', 'transfer-encoding', 'content-length', 'content-encoding', 'set-cookie', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'upgrade']);
export function safeResponseHeaders(input) {
  const result = Object.create(null);
  const connection = String(input.connection ?? '').toLowerCase().split(',').map(x => x.trim());
  for (const [name, value] of Object.entries(input)) {
    if (value !== undefined && !RESPONSE_DROP.has(name.toLowerCase()) && !connection.includes(name.toLowerCase())) result[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return result;
}
