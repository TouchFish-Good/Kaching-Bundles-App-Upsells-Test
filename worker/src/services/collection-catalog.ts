import type { AuthContext } from '../auth/session';
import { requestWithSession } from './shopline-egress';
import { shoplineAdminHeaders } from './shopline-admin-request-headers';

// Admin GraphQL v20260901 Collection fields verified against the Admin docs.
// The developer schema search also contains Storefront Collection definitions;
// ruleSet and productsCount here are the verified Admin fields.
const FIELDS = 'id title image { url } productsCount ruleSet { appliedDisjunctively }';
const PAGE_QUERY = `query CollectionCatalog($first: Int!, $after: String, $query: String) { collections(first: $first, after: $after, query: $query) { nodes { ${FIELDS} } pageInfo { hasNextPage endCursor } } }`;
const DETAIL_QUERY = `query CollectionCatalogDetail($id: ID!) { collection(id: $id) { ${FIELDS} } }`;
type Session = Pick<AuthContext, 'handle' | 'accessToken' | 'shoplineFetch'>;
type Collection = { id: string; title: string; kind: 'manual' | 'smart'; imageUrl: string | null; productsCount: number | null };
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

export function normalizeCollectionId(value: string): string {
  const id = value.startsWith('gid:') ? /^gid:\/\/shopline\/Collection\/([A-Za-z0-9_-]{1,64})$/.exec(value)?.[1] : value;
  if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw Error('Invalid collection ID.');
  return id;
}

function collection(value: unknown): Collection {
  if (!object(value) || typeof value.id !== 'string' || !value.id.startsWith('gid://shopline/Collection/')) throw Error('SHOPLINE collection identity is invalid.');
  const id = normalizeCollectionId(value.id);
  if (value.ruleSet !== null && (!object(value.ruleSet) || typeof value.ruleSet.appliedDisjunctively !== 'boolean')) throw Error('SHOPLINE collection type is unavailable.');
  if (value.productsCount !== null && (!Number.isSafeInteger(value.productsCount) || Number(value.productsCount) < 0)) throw Error('SHOPLINE collection count is invalid.');
  const url = object(value.image) && typeof value.image.url === 'string' && /^https?:\/\//i.test(value.image.url) ? value.image.url : null;
  return { id, title: typeof value.title === 'string' ? value.title : id, kind: value.ruleSet === null ? 'manual' : 'smart', imageUrl: url, productsCount: value.productsCount as number | null };
}

async function query(session: Session, operation: string, variables: Record<string, unknown>, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const deadline = signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000);
  const response = await requestWithSession(session, `https://${session.handle}.myshopline.com/admin/graph/v20260901/graphql.json`, {
    method: 'POST', headers: shoplineAdminHeaders(session.accessToken), body: JSON.stringify({ query: operation, variables }), signal: deadline,
  });
  if (!response.ok) { await response.body?.cancel(); throw Error(`SHOPLINE collection request failed (${response.status}).`); }
  const payload: unknown = await response.json();
  if (!object(payload) || (Array.isArray(payload.errors) && payload.errors.length > 0) || !object(payload.data)) throw Error('SHOPLINE collection response is unavailable.');
  return payload.data;
}

export async function fetchCollectionPage(session: Session, options: { title?: string; cursor?: string }, signal?: AbortSignal): Promise<{ collections: Collection[]; nextPageInfo: string | null }> {
  const search = options.title ? `title:'${options.title.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : undefined;
  const data = await query(session, PAGE_QUERY, { first: 50, after: options.cursor ?? null, query: search ?? null }, signal);
  const page = data.collections;
  if (!object(page) || !Array.isArray(page.nodes) || page.nodes.length > 50 || !object(page.pageInfo) || typeof page.pageInfo.hasNextPage !== 'boolean') throw Error('SHOPLINE collection page is invalid.');
  const cursor = page.pageInfo.endCursor;
  if (page.pageInfo.hasNextPage && (typeof cursor !== 'string' || !cursor || cursor.length > 2048 || /\s/.test(cursor) || cursor === options.cursor)) throw Error('SHOPLINE collection pagination is invalid.');
  const collections = page.nodes.map(collection);
  if (new Set(collections.map(item => item.id)).size !== collections.length) throw Error('SHOPLINE collection page has duplicate identities.');
  return { collections, nextPageInfo: page.pageInfo.hasNextPage ? cursor as string : null };
}

export async function fetchCollectionDetail(session: Session, value: string, signal?: AbortSignal): Promise<Collection | null> {
  const id = normalizeCollectionId(value);
  const data = await query(session, DETAIL_QUERY, { id: `gid://shopline/Collection/${id}` }, signal);
  if (data.collection === null) return null;
  const result = collection(data.collection);
  if (result.id !== id) throw Error('SHOPLINE collection identity does not match.');
  return result;
}
