import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { sqliteD1 } from './helpers/sqlite-d1.mjs';
import { offerCampaign, offerMarkup, setupOffers, digest, changeOfferSelection } from '../theme-app-extension/helpers/offer-fixture.mjs';

let vite, modules;
before(async () => {
  vite = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  modules = await Promise.all([
    '/worker/src/db/migrate.ts', '/worker/src/db/campaigns.ts', '/worker/src/db/sessions.ts',
    '/worker/src/db/subscriptions.ts', '/worker/src/db/translations.ts', '/worker/src/index.ts',
    '/worker/src/services/discounts.ts',
  ].map(path => vite.ssrLoadModule(path)));
});
after(async () => { await vite?.close(); });

async function savedShop({ disabled = false, mutate } = {}) {
  const [{ applyMigrations }, { D1CampaignRepository }, { D1SessionStore }, { D1SubscriptionRepository }, { D1TranslationRepository }, { default: worker }, { buildDiscountRule }] = modules;
  const database = sqliteD1();
  await applyMigrations(database);
  const handle = 'local-offer-integration';
  // Synthetic values only, never load .env, TOML or a merchant session.
  const bindings = { DB: database, SHOPLINE_APP_KEY: 'local-app', SHOPLINE_MAIN_LINE_ELIGIBILITY_ENABLED:'true', TOKEN_ENCRYPTION_KEY: Buffer.from('0123456789abcdef0123456789abcdef').toString('base64url'), SHOPLINE_PRODUCT_DISCOUNT_FUNCTION_ID: 'local-function', SHOPLINE_OFFER_FUNCTION_CAPABILITIES: JSON.stringify({ [handle]: { functionId: 'local-function', protocol: 'gift-bundles-v1', skuIsVariantId: true, lineTotalTargets: true } }) };
  await new D1SessionStore(database, bindings.TOKEN_ENCRYPTION_KEY).upsert({ handle, storeId: '900001', installed: true, accessToken: 'synthetic-only', refreshToken: 'synthetic-only', scope: 'read_products', expiresAt: '2099-01-01T00:00:00Z' });
  await new D1SubscriptionRepository(database).writeEntitlement({ appKey: bindings.SHOPLINE_APP_KEY, handle, state: 'active', featureKeys: ['quantity_breaks_access'], activeSubscriptionId: 'local-sub', activeSpuKey: 'ultra', validFrom: null, validUntil: null, graceUntil: null, autoRecurring: true, absenceConfirmations: 0 });
  const fixture = offerCampaign();
  fixture.bundles.items.forEach(rule => { rule.quantity = 3; });
  const campaign = { id: fixture.id, name: 'Local integration', status: 'draft', startsAt: '2020-01-01T00:00:00Z', scope: { kind: 'products', productIds: ['main', 'main-2'], excludedProductIds: [] }, tiers: fixture.tiers.map((tier, displayOrder) => ({ ...tier, displayOrder })), combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: false }, gifts: fixture.gifts, bundles: fixture.bundles };
  if (disabled) { campaign.gifts.enabled = false; campaign.bundles.enabled = false; }
  mutate?.(campaign);
  const repository = new D1CampaignRepository(database);
  await repository.save(handle, campaign, 0);
  const stored = await database.prepare("SELECT campaign_json FROM quantity_breaks_campaigns WHERE shop_handle = ? AND id = ?").bind(handle, campaign.id).first();
  assert.ok(JSON.parse(stored.campaign_json).bundles.items.every(rule => rule.quantity === 1), "persisted canonical bundle quantity");
  // Seed actual historical JSON locally, proving read compatibility without a remote migration.
  await database.prepare("UPDATE quantity_breaks_campaigns SET campaign_json = ? WHERE shop_handle = ? AND id = ?").bind(JSON.stringify(campaign), handle, campaign.id).run();
  const lease = await repository.beginPublication(handle, campaign.id, 1, 'publish');
  // Local repository acknowledgement only; no platform publication is performed.
  await repository.finishPublication(handle, campaign.id, 1, 'publish', 'local-discount', lease.owner);
  const saved = await repository.get(handle, campaign.id);
  assert.ok(saved.bundles.items.every(rule => rule.quantity === 1), "save/read canonical bundle quantity");
  const translations = new D1TranslationRepository(database);
  const pending = [];
  async function response(locale = 'en', negotiate = true, expectedStatus = 200, params = {}) {
    const query = new URLSearchParams({ shop: handle, productId: 'main', locale, ...(negotiate ? { clientFeatures: 'gift-bundles-v1' } : {}), ...params });
    const result = await worker.fetch(new Request(`https://local.invalid/public/quantity-breaks/campaign?${query}`), bindings, { waitUntil(promise) { pending.push(promise); } });
    assert.equal(result.status, expectedStatus);
    await Promise.all(pending.splice(0));
    return result.json();
  }
  return { database, bindings, saved, translations, response, rule: buildDiscountRule(saved, 'USD') };
}

function evaluate(rule, batch, transform = value => value) {
  const lines = batch.map((item, index) => ({ id: `line-${index}`, quantity: item.quantity, properties: item.properties,
    merchandise: { productVariant: { sku: item.id, product: { id: item.id === 'v-main' ? 'main' : `p-${item.id.slice(2, 3)}` }, priceSet: { shopMoney: { amount: item.id === 'v-main' ? '10.00' : '20.00', currencyCode: 'USD' }, presentmentMoney: { amount: item.id === 'v-main' ? '10.00' : '20.00', currencyCode: 'USD' } } } } }));
  const request = transform({ cart: { lines }, discountNodes: [{ priceRuleId: 'local-rule', metafields: [{ namespace: 'sale', key: 'quantity_breaks', type: 'json', value: JSON.stringify(rule) }] }], localization: { marketId: 'local-market' } });
  const run = spawnSync('go', ['test', './internal/discount', '-run', '^TestOfferCrossLayerCodec$', '-count=1', '-v'], { cwd: fileURLToPath(new URL('../../product-discount-customizations/', import.meta.url)), env: { ...process.env, QB_LOCAL_INTEGRATION_REQUEST: JSON.stringify(request) }, encoding: 'utf8' });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const encoded = run.stdout.match(/^QB_LOCAL_RESULT=(.*)$/m);
  assert.ok(encoded, run.stdout);
  const result = JSON.parse(encoded[1]);
  return (result.discounts || []).flatMap(discount => discount.targets || []).map(target => ({ line: target.cartLine.id, quantity: target.cartLine.quantity, amount: target.value.fixedAmount.amount, each: target.value.fixedAmount.appliesToEachItem })).sort((a, b) => a.line.localeCompare(b.line));
}

async function cartFromPublic(response, quantity) {
  const campaign = response.campaign;
  const source = offerCampaign();
  const markup = offerMarkup(source).replace(digest, campaign.catalogIndex.digest);
  let batch;
  const h = setupOffers({ response, markup, fetcher: async (url, init) => {
    if (url === '/cart/add') { assert.equal(batch, undefined, 'one write per explicit action'); batch = JSON.parse(init.body).items; return { ok: true, json: async () => ({ items: batch }) }; }
    if (url === '/api/carts/ajax-cart') return { ok: true, json: async () => ({ items: [] }) };
    assert.match(String(url), /\/public\/quantity-breaks\/campaign/);
    return { ok: true, json: async () => response };
  } });
  await h.theme.mountBlock(h.block);
  h.block.querySelector(`[data-tier-id="t${quantity}"] .qb-tier-header`).click();
  for (const id of ['c', 'd']) changeOfferSelection(h,id);
  h.block.querySelector('[data-add-bundle]').click();
  for (let i = 0; i < 100 && !batch; i++) await new Promise(resolve => setImmediate(resolve));
  assert.ok(batch, 'mounted widget must submit the actual composite batch');
  return { h, batch };
}

for (const [quantity, roles, discounts] of [
  [2, ['main', 'gift', 'bundle', 'bundle'], [['line-1', '20.00'], ['line-2', '10.00'], ['line-3', '10.00']]],
  [4, ['main', 'gift', 'gift', 'bundle', 'bundle'], [['line-1', '20.00'], ['line-2', '20.00'], ['line-3', '10.00'], ['line-4', '10.00']]],
]) test(`saved D1 → Worker v2 → mounted theme batch → real Go codec at main quantity ${quantity}`, async () => {
  const local = await savedShop();
  try {
    const response = await local.response();
    assert.equal(response.campaign.revision, local.saved.revision);
    assert.ok(response.campaign.bundles.items.every(rule => rule.quantity === 1));
    assert.ok(local.rule.bundles.items.every(rule => rule.quantity === 1));
    assert.deepEqual(response.campaign.gifts, local.saved.gifts);
    assert.equal(response.campaign.offerCapability.functionVerified, true);
    const { batch } = await cartFromPublic(response, quantity);
    assert.deepEqual(batch.map(item => item.properties.find(p => p.name === '_qb_role').value), roles);
    assert.equal(batch[0].quantity, quantity);
    const expected = discounts.map(([line, amount]) => ({ line, quantity: 1, amount, each: false }));
    assert.deepEqual(evaluate(local.rule, batch), expected);
    assert.deepEqual(evaluate(local.rule, batch, request => { request.cart.lines.slice(1).forEach(line => line.quantity = 3); return request; }), expected, 'excess accessory units remain normal priced');
    assert.deepEqual(evaluate(local.rule, batch, request => {
      const duplicate = structuredClone(request.cart.lines[1]); duplicate.id = 'z-duplicate-context';
      duplicate.properties.find(p => p.name === '_qb_context').value = 'another-context';
      request.cart.lines.push(duplicate); return request;
    }), expected, 'a new context cannot mint another quota');
    assert.deepEqual(evaluate(local.rule, batch, request => { request.cart.lines[0].quantity = 1; return request; }), [], 'accessories cannot fund their own triggers');
    assert.deepEqual(evaluate(local.rule, batch, request => { request.cart.lines.slice(1).forEach(line => line.properties.find(p => p.name === '_qb_rule').value = 'forged'); return request; }), [], 'forged rule properties receive no discount');
  } finally { local.database.close(); }
});

test('Go pools two qualifying Products once and caps actual line totals across duplicate contexts', async () => {
  const local = await savedShop();
  try {
    const { batch } = await cartFromPublic(await local.response(), 4);
    const result = evaluate(local.rule, batch, request => {
      const main = structuredClone(request.cart.lines[0]); main.id = 'second-main';
      main.merchandise.productVariant.product.id = 'main-2'; main.merchandise.productVariant.sku = 'v-main-2';
      main.properties.find(p => p.name === '_qb_source_product').value = 'main-2';
      request.cart.lines.slice(1).forEach(line => line.quantity = 3);
      const duplicate = structuredClone(request.cart.lines[1]); duplicate.id = 'z-duplicate-context'; duplicate.quantity = 1;
      duplicate.properties.find(p => p.name === '_qb_context').value = 'another-context';
      request.cart.lines.push(main, duplicate); return request;
    });
    assert.deepEqual(result, [
      { line: 'line-1', quantity: 2, amount: '40.00', each: false },
      { line: 'line-2', quantity: 2, amount: '40.00', each: false },
      { line: 'line-3', quantity: 2, amount: '20.00', each: false },
      { line: 'line-4', quantity: 2, amount: '20.00', each: false },
    ], 'two Products grant two units; extra units and new contexts get no extra discount');
  } finally { local.database.close(); }
});

test('saved locale title and explicit empty heading reach the actual theme without disabling gifts', async () => {
  const local = await savedShop();
  try {
    await local.translations.write('local-offer-integration', 'fr', { 'widget.gifts.title': '', 'widget.bundles.title': 'Ensemble choisi' });
    const response = await local.response('fr');
    const { h } = await cartFromPublic({ ...response, campaign: { ...response.campaign } }, 4);
    assert.ok(h.block.querySelector('[data-offer-module="gifts"]'));
    assert.equal(h.block.querySelector('[data-offer-module="gifts"] h4'), null);
    assert.match(h.block.textContent, /Ensemble choisi/);
    assert.equal(h.block.querySelectorAll('[data-offer-role="gift"][data-included="true"]').length, 2);
    const english = await local.response('en');
    assert.deepEqual(english.campaign.offerTitles, { gifts: '🎁 Free gifts with your order', bundles: 'Frequently Bought Together' });
  } finally { local.database.close(); }
});

test('both saved disabled modules and nonnegotiating clients preserve v1 and main-only widget initialization', async () => {
  for (const disabled of [false, true]) {
    const local = await savedShop({ disabled });
    try {
      const response = await local.response('en', disabled);
      assert.equal(response.version, undefined);
      assert.equal(response.campaign.gifts, undefined);
      assert.equal(response.campaign.catalogIndex, undefined);
      const h = setupOffers({ response }); await h.theme.mountBlock(h.block);
      assert.equal(h.block.querySelectorAll('[data-offer-rule]').length, 0);
      assert.equal(h.calls.length, 1);
      if (disabled) { assert.equal(local.rule.schemaVersion, 1); assert.equal(local.rule.gifts, undefined); }
    } finally { local.database.close(); }
  }
});

test('accessory-configured products remain main eligible across public protocols and Go',async()=>{
 const local=await savedShop({mutate:c=>{c.gifts.items[0].productId='main';c.tiers.forEach(t=>{t.discountType='percentage';t.discountValue=50;});}});
 try{
 for(const negotiate of [false,true]){
  await local.response('en',negotiate,200);
  await local.response('en',negotiate,200,{shopId:'900001',themeVersion:'2.1'});
 }
 assert.deepEqual(local.rule.scope.excludedProductIds,[],'no generated accessory exclusions');
 const batch=[{id:'v-main',quantity:4,properties:[]}];assert.ok(evaluate(local.rule,batch).some(t=>t.line==='line-0'),'ordinary main receives its tier discount');
 const ordinary=structuredClone(local.rule);delete ordinary.gifts;delete ordinary.bundles;ordinary.schemaVersion=1;ordinary.scope.excludedProductIds=[];
 assert.ok(evaluate(ordinary,batch,request=>{request.discountNodes.push({priceRuleId:'accessory-other',metafields:[{namespace:'sale',key:'quantity_breaks',type:'json',value:JSON.stringify({...local.rule,scope:{kind:'products',productIds:['other-main'],excludedProductIds:[]}})}]});return request;}).length>0,'cross-campaign accessory config does not block ordinary main discounts');
 }finally{local.database.close();}
});

test('offer presentation survives D1 save/read and public projection without entering Function rules',async()=>{
 const local=await savedShop({mutate:campaign=>{
  campaign.gifts.style.desktop.layout.cardLayout='grid';campaign.gifts.style.desktop.layout.columns=2;campaign.gifts.style.desktop.layout.mode='carousel';
  campaign.gifts.style.desktop.colors={sectionTitle:'#11223380',badgeText:'#ffffff',badgeBackground:'#171717'};
  campaign.gifts.style.desktop.typography={sectionTitle:{sizePx:16,weight:600},badge:{sizePx:11,weight:700}};
 }});
 const published=await local.response();assert.deepEqual(published.campaign.gifts.style,local.saved.gifts.style);assert.equal(local.saved.gifts.style.desktop.layout.cardLayout,'grid');assert.equal(local.saved.gifts.style.desktop.colors.sectionTitle,'#11223380');assert.equal(JSON.stringify(local.rule).includes('cardLayout'),false);
});

test('visual gift options persist through D1 and public v2 but never enter Function projection', async () => {
  const shop = await savedShop({mutate(campaign) {
    campaign.gifts.items[0].showSavings = false;
    campaign.gifts.style.desktop.card = {radiusPx: 18};
    campaign.gifts.style.desktop.colors = {savings:'#123456',selectedBorder:'#00000080'};
    campaign.gifts.style.mobile.typography = {variant:{sizePx:12,weight:500}};
  }});
  const publicData=await shop.response();
  assert.equal(shop.saved.gifts.items[0].showSavings,false);
  assert.equal(publicData.campaign.gifts.items[0].showSavings,false);
  assert.deepEqual(publicData.campaign.gifts.style.desktop.card,{radiusPx:18});
  assert.deepEqual(publicData.campaign.gifts.style.mobile.typography.variant,{sizePx:12,weight:500});
  assert.equal(Object.hasOwn(shop.rule.gifts.items[0],'showSavings'),false);
  assert.equal(Object.hasOwn(shop.rule.gifts,'style'),false);
});

test('explicit merchant exclusions still block ordinary main lines and public OS2.1 campaigns',async()=>{
 const local=await savedShop({mutate:c=>{c.scope.excludedProductIds=['main'];c.gifts.items[0].productId='main';}});
 try{
  assert.deepEqual(local.rule.scope.excludedProductIds,['main']);
  await local.response('en',true,404,{shopId:'900001',themeVersion:'2.1'});
  assert.deepEqual(evaluate(local.rule,[{id:'v-main',quantity:4,properties:[]}]),[]);
 }finally{local.database.close();}
});

test('rollout defaults to old accessory exclusion until Function and published rules are migrated',async()=>{
 const local=await savedShop({mutate:c=>{c.gifts.items[0].productId='main';}});
 try{
  delete local.bindings.SHOPLINE_MAIN_LINE_ELIGIBILITY_ENABLED;
  for(const negotiate of [false,true])await local.response('en',negotiate,404);
  await local.response('en',true,404,{shopId:'900001',themeVersion:'2.1'});
  await local.response('en',true,200,{productId:'main-2'});
  local.bindings.SHOPLINE_MAIN_LINE_ELIGIBILITY_ENABLED='true';
  await local.response('en',true,200,{shopId:'900001',themeVersion:'2.1'});
 }finally{local.database.close();}
});

test('same Product and variant display in both modules and retain separate role discounts through Go',async()=>{
 const local=await savedShop({mutate:c=>{
  c.bundles.items[0].productId=c.gifts.items[0].productId;
  c.bundles.items[0].allowedVariantIds=[...c.gifts.items[0].allowedVariantIds];
 }});
 try{
  const response=await local.response();
  const {h,batch}=await cartFromPublic(response,2);
  assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'true');
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'true');
  const shared=batch.filter(item=>item.id==='v-a');assert.equal(shared.length,2);
  assert.deepEqual(shared.map(item=>item.properties.find(p=>p.name==='_qb_role').value),['gift','bundle']);
  assert.notDeepEqual(shared[0].properties,shared[1].properties,'same SKU roles must never merge into one cart line');
  const targets=evaluate(local.rule,batch);
  assert.deepEqual(targets,[{line:'line-1',quantity:1,amount:'20.00',each:false},{line:'line-2',quantity:1,amount:'10.00',each:false},{line:'line-3',quantity:1,amount:'10.00',each:false}]);
  assert.deepEqual(evaluate(local.rule,batch,req=>{req.cart.lines=req.cart.lines.slice(1);return req;}),[],'neither accessory role funds the other without a main');
  changeOfferSelection(h,'c');
  assert.equal(h.block.querySelector('[data-offer-rule="a"]').dataset.included,'true','cancelling bundle leaves gift');
  assert.equal(h.block.querySelector('[data-offer-rule="c"]').dataset.included,'false');
 }finally{local.database.close();}
});

test('module positions survive D1 save and public projection without entering Function money rules', async () => {
 const local = await savedShop({mutate: campaign => {campaign.gifts.displayOrder = 1;campaign.bundles.displayOrder = 0;}});
 try {
  const response = await local.response();
  assert.deepEqual(response.campaign.offerModuleOrder, ['bundles','gifts']);
  assert.equal(Object.hasOwn(response.campaign.gifts, 'displayOrder'), false);
  assert.equal(Object.hasOwn(response.campaign.bundles, 'displayOrder'), false);
  assert.equal(local.saved.gifts.displayOrder, 1);
  assert.equal(local.saved.bundles.displayOrder, 0);
  assert.equal(Object.hasOwn(local.rule.gifts, 'displayOrder'), false);
  assert.equal(Object.hasOwn(local.rule.bundles, 'displayOrder'), false);
  const previous = structuredClone(local.saved); delete previous.gifts.displayOrder; delete previous.bundles.displayOrder;
  assert.deepEqual(local.rule, modules[6].buildDiscountRule(previous, 'USD'), 'visual order cannot change the Function discount payload');
 } finally {local.database.close();}
});


test('legacy and single-enabled module public responses keep compatible module shapes',async()=>{
 for(const disabled of [false,true]){
  const local=await savedShop({mutate:c=>{c.gifts.displayOrder=1;c.bundles.displayOrder=0;if(disabled)c.gifts.enabled=false;}});
  try{const response=await local.response();assert.deepEqual(response.campaign.offerModuleOrder,['bundles','gifts']);assert.equal(Object.hasOwn(response.campaign.bundles,'displayOrder'),false);if(disabled)assert.equal(response.campaign.gifts,undefined);}finally{local.database.close()}
 }
 const local=await savedShop();try{const response=await local.response();assert.deepEqual(response.campaign.offerModuleOrder,['gifts','bundles']);}finally{local.database.close()}
});

test('tier gift layout persists through D1 and public projection without duplicating real theme cart gifts', async()=>{
 const local=await savedShop({mutate(campaign){
  campaign.gifts.style.desktop.layout.cardLayout='tiered';
  campaign.gifts.style.mobile.layout.cardLayout='tiered';
 }});
 try{
  const response=await local.response();
  for(const device of ['desktop','mobile'])assert.equal(response.campaign.gifts.style[device].layout.cardLayout,'tiered');
  assert.equal(Object.hasOwn(local.rule.gifts,'style'),false);
  for(const quantity of [2,4]){
   const {h,batch}=await cartFromPublic(response,quantity);
   assert.equal(h.block.querySelectorAll('.qb-tier [data-tier-gifts]').length,2);
   const gifts=batch.filter(item=>item.properties.some(p=>p.name==='_qb_role' && p.value==='gift'));
   assert.equal(gifts.length,quantity===2?1:2);
   assert.ok(gifts.every(item=>item.quantity===1));
   assert.equal(evaluate(local.rule,batch).length,quantity===2?3:4);
  }
 }finally{local.database.close();}
});
