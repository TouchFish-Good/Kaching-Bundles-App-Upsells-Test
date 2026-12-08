import { describe, expect, it, vi } from 'vitest';
import { fetchCollectionPage, fetchCollectionDetail, normalizeCollectionId } from '../src/services/collection-catalog';

const gid = (id: string) => `gid://shopline/Collection/${id}`;
const node = (id: string, smart = false, count: number | null = 0) => ({ id: gid(id), title: `Collection ${id}`, image: { url: 'https://example.test/collection.png' }, productsCount: count, ruleSet: smart ? { appliedDisjunctively: false } : null });
const session = (payload: unknown) => ({ handle: 'catalog-shop', accessToken: 'test-access', shoplineFetch: vi.fn(async () => Response.json(payload)) });

describe('unified collection catalog', () => {
  it('reads all collection kinds in one page, preserving long IDs, authoritative counts and pagination', async () => {
    const context = session({ data: { collections: { nodes: [node('16077565423338447209343770'), node('2', true, 7)], pageInfo: { hasNextPage: true, endCursor: 'next-cursor' } } } });
    const result = await fetchCollectionPage(context, { title: "A' OR collection_type:SMART", cursor: 'previous' });
    expect(result).toEqual({ collections: [
      { id: '16077565423338447209343770', title: 'Collection 16077565423338447209343770', kind: 'manual', imageUrl: 'https://example.test/collection.png', productsCount: 0 },
      { id: '2', title: 'Collection 2', kind: 'smart', imageUrl: 'https://example.test/collection.png', productsCount: 7 },
    ], nextPageInfo: 'next-cursor' });
    const [url, init] = context.shoplineFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://catalog-shop.myshopline.com/admin/graph/v20260901/graphql.json');
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer test-access');expect(headers.get('Accept')).toBe('application/json');expect(headers.get('User-Agent')).toBe('SHOPLINE-Quantity-Breaks-App/1.0');
    const body=JSON.parse(String(init.body));expect(body.variables.after).toBe('previous');expect(body.variables.query).toBe("title:'A\\' OR collection_type:SMART'");
    expect(body.query).toContain('ruleSet');expect(body.query).toContain('productsCount');expect(body.variables.query).not.toMatch(/^collection_type:/);
  });

  it('keeps an unknown count distinct from zero and does not infer a manual collection from missing metadata', async () => {
    const context=session({data:{collection:node('3',true,null)}});
    expect(await fetchCollectionDetail(context,gid('3'))).toMatchObject({id:'3',kind:'smart',productsCount:null});
    const bad={...node('4')};delete (bad as Partial<typeof bad>).ruleSet;
    await expect(fetchCollectionDetail(session({data:{collection:bad}}),'4')).rejects.toThrow();
  });

  it('rejects wrong GID types, mismatched detail identities, GraphQL errors and broken next cursors', async () => {
    expect(normalizeCollectionId(gid('12345678901234567890'))).toBe('12345678901234567890');
    expect(()=>normalizeCollectionId('gid://shopline/Product/3')).toThrow();
    await expect(fetchCollectionDetail(session({data:{collection:node('4')}}),'3')).rejects.toThrow();
    await expect(fetchCollectionPage(session({errors:[{message:'denied'}],data:{collections:{nodes:[],pageInfo:{hasNextPage:false,endCursor:null}}}}),{})).rejects.toThrow();
    await expect(fetchCollectionPage(session({data:{collections:{nodes:[],pageInfo:{hasNextPage:true,endCursor:null}}}}),{})).rejects.toThrow();
  });
});
