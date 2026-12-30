import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
let vite, Widget, defaults, validateTranslations, Repository, storefrontCopy, translationCopy, initialTranslationDraft, locales;
before(async () => {
  vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  ({ StorefrontWidget: Widget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx'));
  ({ defaultCampaignWidgetConfig: defaults } = await vite.ssrLoadModule('/src/prototype/widget-config.ts'));
  ({ storefrontCopy } = await vite.ssrLoadModule('/src/prototype/storefront-copy.ts'));
  ({ translationCopy } = await vite.ssrLoadModule('/src/prototype/translation-preview.ts'));
  ({ initialTranslationDraft } = await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts'));
  ({ STOREFRONT_LOCALES: locales } = await vite.ssrLoadModule('/src/prototype/storefront-locales.ts'));
  ({ validateTranslations, D1TranslationRepository: Repository } = await vite.ssrLoadModule(fileURLToPath(new URL('../../worker/src/db/translations.ts', import.meta.url))));
});
after(async () => { await vite?.close(); });
const config = { allowMixed: true, showSelectors: true, selectorStyle: 'Dropdown', imageTileSize: 48, imageTileRadius: 6, showImageColorValue: false, widgetFontSize: 14, showStock: false, showPricing: true };
function props(translations = {}) { return { device: 'mobile', accent: '#171717', locale: 'en', notify() {}, previewOnly: true, compact: true, config, campaignConfig: { ...defaults(), showCartVariantDetails: true, showPriceSummary: true }, tiers: [{ tierId: 't', quantity: 1, label: '', discountPercent: 10, discountType: 'percentage', discountValue: 1000, tag: '{discount_text}' }], translations }; }
function render(p) { return new JSDOM(renderToStaticMarkup(React.createElement(Widget, p))).window.document; }

test('every generated storefront locale payload passes server validation and round trips through the repository', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE quantity_breaks_translations (shop_handle TEXT, locale TEXT, copy_json TEXT, updated_at TEXT, PRIMARY KEY(shop_handle, locale))');
  const database = { prepare(sql) { return { bind(...args) { return { async first() { return sqlite.prepare(sql).get(...args) ?? null; }, async run() { sqlite.prepare(sql).run(...args); } }; } }; } };
  try {
    const repository = new Repository(database);
    assert.equal(translationCopy.length, 26);
    for (const locale of locales) {
      const copy = initialTranslationDraft(locale, { 'widget.tier_discount_text': `Tier ${locale}` });
      assert.equal(Object.keys(copy).length, storefrontCopy.length);
      assert.match(copy['widget.select_options_progress'], /\{selected_quantity\}\/\{quantity\}/);
      if (locale === 'ja') assert.equal(copy['widget.select_options_progress'], 'オプションを選択（{selected_quantity}/{quantity}）');
      assert.equal(validateTranslations(copy), '', locale);
      await repository.write('shop-a', locale, copy);
      assert.deepEqual(await repository.read('shop-a', locale), copy);
      assert.deepEqual(await repository.read('shop-b', locale), {});
    }
    assert.match(validateTranslations({ 'widget.arbitrary_unknown_key': 'x' }), /Unknown translation key/);
  } finally { sqlite.close(); }
});

test('empty tier titles use the editable quantity translation while custom tier titles retain priority', () => {
  const p = props({ 'widget.tier_items': 'Quantity label {quantity}' });
  assert.equal(render(p).querySelector('[class*="tierTitleRow"] > strong').textContent, 'Quantity label 1');
  p.tiers[0].label = 'Merchant title';
  assert.equal(render(p).querySelector('[class*="tierTitleRow"] > strong').textContent, 'Merchant title');
});

test('unavailable preview totals use the editable calculated-at-checkout translation without a minus prefix', () => {
  const p = props({ 'widget.calculated_at_checkout': 'WAIT_FOR_CHECKOUT' });
  p.previewPricing = { state: 'unavailable', currencyCode: 'USD', amountsByVariant: {} };
  const document = render(p);
  assert.equal(document.body.textContent.split('WAIT_FOR_CHECKOUT').length, 2);
  assert.equal(document.querySelector('[class*="addBundle"]').textContent, 'Add 1 to cart');
  assert.equal(document.querySelector('[class*="grandTotal"]'), null);
});

test('tier discount wording can be intentionally blank without falling back to Save', () => {
  const document = render(props({ 'widget.tier_discount_text': '' }));
  assert.equal(document.querySelector('[class*="tierTag"]'), null);
});

function taggedCopy() { return Object.fromEntries(translationCopy.map(entry => [entry.key, `[[${entry.key}]] ${[...entry.source.matchAll(/\{[^}]+\}/g)].map(m => m[0]).join(' ')}`])); }
function collectKeys(observed, markup) { for (const entry of translationCopy) if (markup.includes(`[[${entry.key}]]`)) observed.add(entry.key); }

test('all 26 editable keys reach the actual preview across their visible and cart-result states', async () => {
  const dom = new JSDOM('<div id="contract"></div>', { url: 'http://localhost' });
  const old = Object.fromEntries(['window', 'document', 'HTMLElement', 'ResizeObserver', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, ResizeObserver: class { observe() {} disconnect() {} }, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const { defaultOfferModule } = await import('../../shared/offer-core.mjs');
  const root = createRoot(document.getElementById('contract'));
  const copy = taggedCopy(), observed = new Set();
  const products = ['gift', 'bundle'].map(id => ({ id, title: id, available: true, identityVerified: true, variants: [{ id: `${id}-v`, title: 'S', available: true, price: { amountMinor: 1000, currencyCode: 'USD', currencyDecimals: 2 } }] }));
  const moduleFor = (kind, id) => ({ ...defaultOfferModule(kind), enabled: true, items: [{ ruleId: id, productId: id, allowedVariantIds: [`${id}-v`], displayOrder: 0, quantity: 1, label: '{discount_text}', discountType: kind === 'gifts' ? 'fixed_price' : 'percentage', discountValue: kind === 'gifts' ? 0 : 1000, trigger: { type: 'quantity', operator: 'gte', quantity: 1 } }] });
  const engagementStyle = { backgroundColor: '#d9b765', textColor: '#4f3a12', fontSize: 14, fontWeight: 700, radiusPx: 10 };
  const normal = { ...props(copy), gifts: moduleFor('gifts', 'gift'), bundles: moduleFor('bundles', 'bundle'), offerPreview: { state: 'ready', products }, offerCurrencyCode: 'USD', tiers: [{ ...props().tiers[0], countdown: { enabled: true, endsAt: '2099-01-01T00:00:00.000Z', style: { desktop: engagementStyle, mobile: engagementStyle } }, scratchCard: { enabled: false, style: { desktop: engagementStyle, mobile: engagementStyle } } }] };
  const collect = () => collectKeys(observed, document.getElementById('contract').outerHTML);
  const show = async p => { await React.act(async () => { root.render(React.createElement(Widget, { ...p, key: p.campaignProduct?.id ?? 'normal' })); }); collect(); };
  try {
    await show(normal);
    await show({ ...normal, tiers: [{ ...normal.tiers[0], countdown: { ...normal.tiers[0].countdown, enabled: false }, scratchCard: { ...normal.tiers[0].scratchCard, enabled: true } }] });
    await React.act(async () => { document.querySelector('[data-rule-id="bundle"]').click(); }); collect();
    for (const outcome of ['success', 'failure', 'uncertain', 'no_stock']) {
      await show({ ...normal, previewCartOutcome: outcome });
      await React.act(async () => { document.querySelector('[class*="addBundle"]').click(); await new Promise(resolve => setTimeout(resolve, 750)); });
      collect();
    }
    await show({ ...normal, campaignConfig: { ...normal.campaignConfig, variants: { ...normal.campaignConfig.variants, defaultSelection: 'none' } }, campaignProduct: { id: 'new', title: 'New', optionNames: ['Size'], variants: [{ id: 'new-v', price: 10, title: 'S', options: [{ name: 'Size', value: 'S' }], available: true }] } });
    await show({ ...normal, campaignProduct: { id: 'sold-out', title: 'Sold out product', optionNames: ['Size'], variants: [{ id: 'sold-v', price: 10, title: 'S', options: [{ name: 'Size', value: 'S' }], available: false, inventory: 0, inventoryTracker: true, inventoryPolicy: 'deny' }] } });
    await show({ ...normal, previewPricing: { state: 'unavailable', currencyCode: 'USD', amountsByVariant: {} } });
    assert.deepEqual(translationCopy.map(entry => entry.key).filter(key => !observed.has(key)), [], 'editable keys with no preview consumer');
  } finally { await React.act(async () => root.unmount()); dom.window.close(); Object.assign(globalThis, old); }
});

for (const themeVersion of ['2.1', '3.0']) test(`all 26 editable keys reach OS${themeVersion} app-block rendering including composite-cart stock rejection`, async () => {
  const { offerCampaign, setupOffers, changeOfferSelection } = await import('../../tests/theme-app-extension/helpers/offer-fixture.mjs');
  const copy = taggedCopy(), observed = new Set();
  for (const mode of ['success', 'failure', 'uncertain', 'stock', 'choose', 'unpriced']) {
    const campaign = offerCampaign(); campaign.name = 'Translation audit'; campaign.copy = copy;
    for (const module of [campaign.gifts, campaign.bundles]) for (const rule of module.items) rule.label = '{discount_text}';
    campaign.offerTitles = { gifts: copy['widget.gifts.title'], bundles: copy['widget.bundles.title'] };
    campaign.tiers = [{ tierId: 't', quantity: 4, recommended: true, discountType: mode === 'unpriced' ? 'fixed_price' : 'percentage', discountValue: 1000, tag: '{discount_text}', countdown: { enabled: true, endsAt: '2099-01-01T00:00:00.000Z', style: { desktop: { backgroundColor: '#f1f5f3', textColor: '#171717', fontSize: 13, fontWeight: 700, radiusPx: 8 }, mobile: { backgroundColor: '#f1f5f3', textColor: '#171717', fontSize: 13, fontWeight: 700, radiusPx: 8 } } }, scratchCard: { enabled: true, style: { desktop: { backgroundColor: '#d9b765', textColor: '#4f3a12', fontSize: 14, fontWeight: 700, radiusPx: 10 }, mobile: { backgroundColor: '#d9b765', textColor: '#4f3a12', fontSize: 14, fontWeight: 700, radiusPx: 10 } } } }];
    campaign.widget = { showTierSavingsBadge: true, ...(mode === 'choose' ? { variants: { defaultSelection: 'none' } } : {}) };
    const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
    const fetcher = async (url, init) => {
      if (url === '/cart/add') return mode === 'stock' ? response({ message: 'Out of stock', description: 'stock not enough', items: null }) : mode === 'failure' ? response({ message: 'Rejected' }, 422) : mode === 'uncertain' ? response({}) : response({ items: JSON.parse(init.body).items });
      if (String(url).includes('ajax-cart')) return response({ items: [] });
      return response({ version: 2, clientFeatures: 'gift-bundles-v1', campaign });
    };
    const h = setupOffers({ campaign, fetcher }); h.block.dataset.themeVersion = themeVersion;
    if (mode === 'unpriced') h.block.dataset.shopCurrency = 'EUR';
    await h.theme.mountBlock(h.block);
    // Collect engagement copy before any accessory selection can trigger a
    // rerender that intentionally keeps the scratch surface in its unrevealed
    // state. This also verifies the actual mounted app-block DOM.
    collectKeys(observed, h.block.outerHTML);
    if (mode === 'success') assert.ok(h.block.querySelector('.qb-scratch-reveal'), `${themeVersion} scratch card should mount`);
    const scratch = h.block.querySelector('.qb-scratch-canvas');
    if (scratch) { const event = h.document.createEvent('Event'); event.initEvent('click', true, true); scratch.dispatchEvent(event); }
    if (mode !== 'choose' && mode !== 'unpriced') changeOfferSelection(h, 'c');
    collectKeys(observed, h.block.outerHTML);
    if (['success', 'failure', 'uncertain', 'stock'].includes(mode)) {
      h.block.querySelector('[data-add-bundle]').click();
      for (let i = 0; i < 30 && !h.block.querySelector('.qb-status').textContent; i++) await new Promise(resolve => setImmediate(resolve));
      collectKeys(observed, h.block.outerHTML);
      const expected = { success: 'widget.cart_success', failure: 'widget.cart_failure', uncertain: 'widget.cart_uncertain', stock: 'widget.no_stock' }[mode];
      assert.ok(h.block.querySelector('.qb-status').textContent.includes(`[[${expected}]]`), `${mode}: incorrect cart-result translation`);
    }
  }
  const campaign = offerCampaign(); campaign.copy = copy; campaign.widget = { variants: { defaultSelection: 'none' } };
  const h = setupOffers({ campaign }); h.block.dataset.themeVersion = themeVersion; h.block.querySelector('[data-variant-id]').dataset.available = 'false';
  await h.theme.mountBlock(h.block); collectKeys(observed, h.block.outerHTML);
  assert.deepEqual(translationCopy.map(entry => entry.key).filter(key => !observed.has(key)), [], 'editable keys with no app-block consumer');
});

test('preview uses first displayed tier without recommendation, no negative zero and localized defaults',()=>{
  const p=props();
  p.locale='ja';
  p.tiers=[1,3].map(quantity=>({tierId:'t'+quantity,quantity,discountType:'none',discountPercent:0,label:''}));
  p.previewPricing={state:'ready',currencyCode:'JPY',amountsByVariant:{v:20}};
  p.campaignProduct={id:'main',title:'Main',optionNames:['Size'],variants:[{id:'v',price:20,inventory:8,available:true,options:[{name:'Size',value:'S'}]}]};
  const text=render(p).body.textContent;
  assert.match(text,/1個をカートに追加/);
  assert.doesNotMatch(text,/-[￥¥]0/);
  assert.match(text,/まとめ買いでお得/);
});

test('all theme language defaults match editable checkout and receipt copy',async()=>{
  const {readFileSync}=await import('node:fs');
  for(const locale of locales){
    const code=locale.toLowerCase().replace('zh-hans','zh-hans-cn').replace('zh-hant','zh-hant-tw');
    const widget=JSON.parse(readFileSync(new URL('../../theme-app-extension/i18n/'+code+'.json',import.meta.url))).app_block.widget;
    const draft=initialTranslationDraft(locale,{});
    for (const key of ['cart_failure','cart_uncertain','total','tier_items'])assert.equal(draft['widget.'+key],widget[key],locale+' '+key);
  }
});
