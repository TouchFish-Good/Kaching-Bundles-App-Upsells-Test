import { hmacHex } from '../crypto';

export type ShoplineEgressConfig = {
  SHOPLINE_EGRESS_URL?: string;
  SHOPLINE_EGRESS_CLIENT?: string;
  SHOPLINE_EGRESS_KEY?: string;
  SHOPLINE_EGRESS_REQUIRED?: string;
};
export type ShoplineTransportContext = { shoplineFetch?: typeof fetch };
const MAX_BODY = 16 * 1024 * 1024;
const MAX_ENVELOPE = 24 * 1024 * 1024;
export class ShoplineEgressError extends Error {
  constructor() { super('SHOPLINE egress transport unavailable'); this.name = 'ShoplineEgressError'; }
}
function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
function unbase64(value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_BODY / 3) * 4 || value.length % 4 || /[^A-Za-z0-9+/=]/.test(value)) throw new ShoplineEgressError();
  const binary = atob(value);
  if (binary.length > MAX_BODY || btoa(binary) !== value) throw new ShoplineEgressError();
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array> {
  if (!body) return new Uint8Array();
  const reader = body.getReader(), chunks: Uint8Array[] = []; let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); throw new ShoplineEgressError(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
const DROP = new Set(['connection','content-length','content-encoding','transfer-encoding','set-cookie','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','upgrade']);
export function createShoplineFetch(env: ShoplineEgressConfig): typeof fetch {
  const url = env.SHOPLINE_EGRESS_URL, client = env.SHOPLINE_EGRESS_CLIENT, key = env.SHOPLINE_EGRESS_KEY;
  if (!url && !client && !key && env.SHOPLINE_EGRESS_REQUIRED !== 'true') return (input, init) => fetch(input, init);
  if (url !== 'https://shopline-egress.vswwy.cn/v1/forward' || !['test','production'].includes(client ?? '') || !/^[a-f0-9]{64,128}$/.test(key ?? '')) throw new ShoplineEgressError();
  return async (input, init) => {
    const request = new Request(input, init);
    request.signal.throwIfAborted();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)]);
    let phase = 'request_body';
    let gatewayStatus: number | null = null;
    try {
      const body = await readLimited(request.body, MAX_BODY);
      signal.throwIfAborted();
      const headers: Record<string,string> = {}; request.headers.forEach((value, name) => { headers[name] = value; });
      const raw = JSON.stringify({ version: 1, url: request.url, method: request.method, headers, bodyBase64: request.body === null ? null : base64(body) });
      if (new TextEncoder().encode(raw).byteLength > MAX_ENVELOPE) throw new ShoplineEgressError();
      const timestamp = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomUUID();
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))].map(x => x.toString(16).padStart(2,'0')).join('');
      const signature = await hmacHex(key!, `v1\n${client}\n${timestamp}\n${nonce}\n${digest}`);
      phase = 'gateway_request';
      const response = await fetch(url!, { method: 'POST', redirect: 'manual', signal, headers: { 'Content-Type': 'application/json', 'X-Egress-Client': client!, 'X-Egress-Timestamp': timestamp, 'X-Egress-Nonce': nonce, 'X-Egress-Signature': signature, 'X-Egress-Body-SHA256': digest }, body: raw });
      phase = 'gateway_response';
      gatewayStatus = response.status;
      if (!response.ok) { await response.body?.cancel(); throw new ShoplineEgressError(); }
      phase = 'decode_response';
      const data = JSON.parse(new TextDecoder().decode(await readLimited(response.body, MAX_ENVELOPE))) as Record<string,unknown>;
      if (!data || data.version !== 1 || !Number.isInteger(data.status) || Number(data.status) < 200 || Number(data.status) > 599 || !data.headers || typeof data.headers !== 'object' || Array.isArray(data.headers)) throw new ShoplineEgressError();
      const decoded = unbase64(data.bodyBase64);
      const restored = new Headers(); let headerBytes = 0;
      for (const [name,value] of Object.entries(data.headers)) {
        if (typeof value !== 'string' || (headerBytes += name.length + value.length) > 32768) throw new ShoplineEgressError();
        if (!DROP.has(name.toLowerCase())) restored.set(name,value);
      }
      phase = 'restore_response';
      const noBody = request.method === 'HEAD' || [204,205,304].includes(Number(data.status));
      return new Response(noBody ? null : decoded.slice().buffer, { status: Number(data.status), statusText: typeof data.statusText === 'string' ? data.statusText : '', headers: restored });
    } catch (error) {
      if (request.signal.aborted) throw request.signal.reason;
      console.warn(JSON.stringify({ event: 'shopline_egress_failure', phase, gatewayStatus }));
      throw new ShoplineEgressError();
    }
  };
}
export function withShoplineTransport<T extends object>(session: T, env: ShoplineEgressConfig): T & ShoplineTransportContext {
  Object.defineProperty(session, 'shoplineFetch', { value: createShoplineFetch(env), enumerable: false, configurable: true });
  return session;
}
export function requestWithSession(session: ShoplineTransportContext, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return session.shoplineFetch ? session.shoplineFetch(input, init) : fetch(input, init);
}
