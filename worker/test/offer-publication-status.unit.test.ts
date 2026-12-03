import { afterEach, expect, it, vi } from 'vitest';
import { verifiedOfferReferences } from '../src/services/offer-index';
import { resolveOfferPreview } from '../src/services/offer-preview';
afterEach(()=>vi.unstubAllGlobals());
it('retains trusted draft status when market pricing is unavailable', async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url: RequestInfo | URL)=>{
  if(String(url).includes('/products/products.json')) {
   expect(new URL(String(url)).searchParams.get('fields')).toContain('status');
   return Response.json({products:[{id:'p',handle:'product',title:'Draft product',status:'draft',variants:[{id:'v',product_id:'p'}]}]});
  }
  return new Response('',{status:503});
 }));
 const session={handle:'demo',accessToken:'test',scope:'read_products'};
 const selection=[{productId:'p',variantIds:['v']}];
 expect((await verifiedOfferReferences(session,selection))[0].status).toBe('draft');
 const result=await resolveOfferPreview(session,selection,{marketId:'main',currencyCode:'USD'});
 expect(result.products[0]).toMatchObject({title:'Draft product',status:'draft',identityVerified:true,available:false});
});
