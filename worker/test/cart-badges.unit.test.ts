import {Hono} from 'hono';
import {beforeEach,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({installed:true,access:true,status:'active',publication:'active',endsAt:null as string|null,startsAt:null as string|null}));
vi.mock('../src/db/sessions',()=>({D1SessionStore:class{installationScope(){return state.installed?{storeId:'123',cacheKey:'shop:123'}:null;}getInstalledHandleByStoreId(){return state.installed?'shop':null;}}}));
vi.mock('../src/db/subscriptions',()=>({D1SubscriptionRepository:class{readEntitlement(){return {access:state.access};}}}));
vi.mock('../src/routes/subscription-access',()=>({hasSubscriptionAccess:(e:any)=>e.access,requireSubscriptionAccess:vi.fn()}));
vi.mock('../src/auth/rate-limit',()=>({requirePublicRateLimit:async()=>null}));
vi.mock('../src/db/campaigns',()=>({D1CampaignRepository:class{list(){return [{id:'campaign',name:'Sale',status:state.status,startsAt:state.startsAt,endsAt:state.endsAt}];}getPublication(){return {state:state.publication,discountId:'7807323850912827644'};}}}));
import {registerStorefrontRoutes} from '../src/routes/storefront';
const app=new Hono<any>();registerStorefrontRoutes(app);
const request=(query='shop=shop')=>app.request('/public/quantity-breaks/cart-badges?'+query,{}, {now:()=>Date.parse('2026-12-02T00:00:00Z')});
beforeEach(()=>Object.assign(state,{installed:true,access:true,status:'active',publication:'active',endsAt:null,startsAt:null}));
it('returns only stable owned published IDs, no draft config or credentials',async()=>{const r=await request();expect(await r.json()).toEqual({version:1,discountIds:['7807323850912827644'],sources:[{id:'7807323850912827644',campaignId:'campaign',name:'Sale'}]});expect(r.headers.get('Cache-Control')).toBe('no-store');expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');expect(await(await request('shopId=123')).json()).toEqual({version:1,discountIds:['7807323850912827644'],sources:[{id:'7807323850912827644',campaignId:'campaign',name:'Sale'}]});});
it('excludes paused, expired, future, uninstalled and subscription-revoked identities',async()=>{for(const extra of [{status:'paused'},{publication:'paused'},{endsAt:'2026-12-01T00:00:00Z'},{startsAt:'2027-01-01T00:00:00Z'},{installed:false},{access:false}]){Object.assign(state,{installed:true,access:true,status:'active',publication:'active',endsAt:null,startsAt:null},extra);expect(await(await request()).json()).toEqual({version:1,discountIds:[],sources:[]});}});
it('rejects invalid shop identities',async()=>{expect((await request('shop=../bad')).status).toBe(400);expect((await request('shopId=bad')).status).toBe(400);});
it('does not silently prefer another store ID over the requested handle', async () => {
  expect((await request('shopId=123&shop=other')).status).toBe(400);
});
