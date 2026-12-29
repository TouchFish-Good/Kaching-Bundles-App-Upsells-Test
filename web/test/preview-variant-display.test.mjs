import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';

const product = {
  id: 'stock-preview', title: 'Stock preview', optionNames: ['Size'],
  variants: [
    { id: 'available', price: 20, compareAtPrice: 30, inventory: 10, available: true, options: [{ name: 'Size', value: 'S' }] },
    { id: 'sold-out', price: 42, compareAtPrice: 60, inventory: 0, available: false, options: [{ name: 'Size', value: 'L' }] },
  ],
};
const props = {
  device: 'desktop', accent: '#171717', locale: 'en', compact: true, previewOnly: true, notify: () => {},
  campaignProduct: product,
  tiers: [{ quantity: 1, label: 'Single', discountType: 'percentage', discountPercent: 20, discountValue: 20, recommended: true }],
  config: { allowMixed: true, showSelectors: true, selectorStyle: 'Dropdown', imageTileSize: 48, imageTileRadius: 6, showImageColorValue: true, widgetFontSize: 14, showStock: false, showPricing: true },
};

test('unselected preview dropdown uses the saved choose-option translation or its English default', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const { defaultCampaignWidgetConfig } = await vite.ssrLoadModule('/src/prototype/widget-config.ts');
    const campaignConfig = defaultCampaignWidgetConfig();
    campaignConfig.variants.defaultSelection = 'none';
    for (const [translations, expected] of [[{}, 'Choose an option'], [{ 'widget.choose_option': '请选择规格' }, '请选择规格']]) {
      const html = renderToStaticMarkup(React.createElement(StorefrontWidget, { ...props, campaignConfig, translations }));
      const document = new JSDOM(html).window.document;
      const placeholder = document.querySelector('select option[value=""]');
      assert.equal(placeholder.textContent, expected);
      assert.ok(placeholder.disabled);
      assert.ok(placeholder.selected);
      const automatic = new JSDOM(renderToStaticMarkup(React.createElement(StorefrontWidget, {
        ...props, campaignConfig, translations, autoSelectPreviewVariant: true,
      })));
      assert.equal(automatic.window.document.querySelector('select option[selected]').value, 'S');
      automatic.window.close();
    }
  } finally { await vite.close(); }
});

test('sold-out preview selection shows its selling price without a discount or stock marker and still blocks cart', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const previous = Object.fromEntries(['window', 'document', 'HTMLElement', 'ResizeObserver', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, ResizeObserver: class { observe() {} disconnect() {} }, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.getElementById('root'));
  try {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const { defaultCampaignWidgetConfig } = await vite.ssrLoadModule('/src/prototype/widget-config.ts');
    const campaignConfig = { ...defaultCampaignWidgetConfig(), showTierSavingsBadge: true, showCartVariantDetails: true };
    const tiers = [{ ...props.tiers[0], tag: '{discount_text}|{saving_amount}|{discount_value}' }];
    const render = (extra = {}) => act(() => root.render(React.createElement(StorefrontWidget, {
      ...props, offerCurrencyCode: 'USD', campaignConfig, tiers, translations: { 'widget.tier_discount_text': 'Deal' }, ...extra,
    })));
    const select = async value => act(() => {
      const dropdown = document.querySelector('select');
      dropdown.value = value;
      dropdown.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    const price = () => document.querySelector('[class*="stockState"]');
    const cart = () => document.querySelector('button[class*="addBundle"]');
    await render();
    assert.equal(price().querySelector('b').textContent, '$16.00', 'available variant still receives the tier discount');
    const tag = () => document.querySelector('[class*="tierTag"]')?.textContent;
    assert.equal(tag(), 'Deal|$4.00|20%');
    assert.equal(document.querySelector('[class*="summaryOriginalPrice"]').textContent, '$20.00');
    await select('L');
    assert.equal(tag(), undefined);
    assert.equal(document.querySelector('[class*="tierSavingsBadge"], [class*="tierAmount"]'), null);
    assert.match(document.querySelector('[class*="bundleSummary"]').textContent, /L \(Sold out\)/);
    assert.equal(price().textContent, '$42.00');
    assert.equal(price().querySelector('del'), null);
    assert.doesNotMatch(price().className, /soldOut/);
    assert.equal(cart().textContent, 'Sold out');
    assert.ok(cart().disabled);
    const market = { state: 'ready', currencyCode: 'USD', amountsByVariant: { available: 3000, 'sold-out': 5500 } };
    await render({ previewPricing: market });
    assert.equal(price().textContent, '$55.00', 'use the selected market price, not shop price');
    await render({ previewPricing: { ...market, amountsByVariant: { available: 3000 } } });
    assert.equal(price().textContent, '…', 'missing market price must not fall back to the shop price');
    assert.ok(cart().disabled);
    await render({ previewPricing: market });
    await select('S');
    assert.equal(price().querySelector('b').textContent, '$24.00');
    assert.equal(tag(), 'Deal|$6.00|20%');
    assert.equal(cart().disabled, false, 'available selection restores cart');
    await select('L');
    await render({ device: 'mobile', config: { ...props.config, showSelectors: false } });
    assert.equal(document.querySelector('select').value, 'L', 'unavailable choices remain editable after a device switch');
    await select('S');
    assert.equal(cart().disabled, false);
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});


test('preview omits unset subtitle rows and preserves configured subtitles regardless of market price readiness', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const tiers = [
      { quantity: 1, label: 'Missing', discountPercent: 0 },
      { quantity: 2, label: 'Empty', subtitle: '', discountPercent: 10 },
      { quantity: 3, label: 'Whitespace', subtitle: '  ', discountPercent: 20 },
      { quantity: 4, label: 'Configured', subtitle: '任选四件，享受优惠', discountPercent: 30 },
    ];
    for (const previewPricing of [undefined, { state: 'loading' }, { state: 'unavailable' }, { state: 'ready', currencyCode: 'USD', amountsByVariant: { available: 3000 } }]) {
      const html = renderToStaticMarkup(React.createElement(StorefrontWidget, { ...props, tiers, previewPricing }));
      const dom = new JSDOM(html);
      try {
        const subtitles = [...dom.window.document.querySelectorAll('[class*="tierSubtitle"]')];
        assert.deepEqual(subtitles.map(node => node.textContent), ['任选四件，享受优惠']);
        assert.equal(dom.window.document.querySelectorAll('button[class*="tierOption"]').length, 4, 'keep every tier visible');
      } finally { dom.window.close(); }
    }
  } finally { await vite.close(); }
});

test('fully sold-out merchant previews default to the first variant and retain the stock guard', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const keys = ['window', 'document', 'HTMLElement', 'ResizeObserver', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    ResizeObserver: class { observe() {} disconnect() {} },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const root = createRoot(document.getElementById('root'));
  try {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const { defaultCampaignWidgetConfig } = await vite.ssrLoadModule('/src/prototype/widget-config.ts');
    const soldProduct = {
      ...product,
      variants: product.variants.map(variant => ({
        ...variant,
        inventory: 0,
        inventoryTracker: true,
        inventoryPolicy: 'deny',
        available: false,
      })),
    };
    const demands = [];
    const render = extra => act(() => root.render(React.createElement(StorefrontWidget, {
      ...props,
      campaignProduct: soldProduct,
      onPreviewPriceDemand: (id, ids) => demands.push({ id, ids }),
      ...extra,
    })));
    const dropdown = () => document.querySelector('select');

    await render();
    assert.equal(dropdown().value, 'S');
    assert.deepEqual(demands.at(-1).ids, ['available']);
    assert.equal(document.querySelector('button[class*="addBundle"]').disabled, true);
    await act(() => {
      dropdown().value = 'L';
      dropdown().dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    assert.equal(dropdown().value, 'L', 'the merchant can still inspect another sold-out variant');
    await render({ campaignProduct: { ...soldProduct, id: 'second-product' } });
    assert.equal(dropdown().value, 'S', 'switching products starts at the new product first variant');

    const campaignConfig = defaultCampaignWidgetConfig();
    campaignConfig.variants.defaultSelection = 'none';
    await render({ campaignConfig });
    assert.equal(dropdown().value, 'S', 'fully sold-out preview still has a representative variant');
    await render({ campaignConfig, tiers: [{ ...props.tiers[0], quantity: 3 }] });
    assert.deepEqual([...document.querySelectorAll('select')].map(select => select.value), ['S', 'S', 'S']);
    assert.equal(document.querySelector('button[class*="addBundle"]').disabled, true);

    await render({ key: 'non-preview', previewOnly: false, campaignConfig });
    assert.equal(dropdown().value, '', 'the fallback belongs to merchant previews');
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});

test('automatic tier over stock is unavailable without advertising savings', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const html = renderToStaticMarkup(React.createElement(StorefrontWidget, {
      ...props, offerCurrencyCode: 'USD',
      campaignProduct: { ...product, variants: product.variants.map(v => ({ ...v, inventoryTracker: true, inventoryPolicy: 'deny' })) },
      tiers: [{...props.tiers[0], quantity:11, tag:'Deal {saving_amount}'}],
    }));
    const dom = new JSDOM(html);
    const doc = dom.window.document;
    assert.equal(doc.querySelector('[class*="tierTag"], [class*="tierAmount"]'), null);
    assert.match(doc.querySelector('[class*="bundleSummary"]').textContent, /S \(Sold out\) × 11/);
    assert.match(doc.querySelector('[data-cart-feedback]').textContent, /Not enough/);
    assert.equal(doc.querySelector('button[class*="addBundle"]').textContent, 'Sold out');
    dom.window.close();
  } finally { await vite.close(); }
});

test('a missing catalog price cannot produce a free translation preview or override a live market price', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    for (const [price, market, expected] of [[null, undefined, null], [0, undefined, '$0.00'], [null, 2000, '$16.00']]) {
      const doc = new JSDOM(renderToStaticMarkup(React.createElement(StorefrontWidget, {
        ...props, offerCurrencyCode: 'USD',
        campaignProduct: { ...product, variants: [{ ...product.variants[0], price }] },
        previewPricing: market === undefined ? undefined : { state:'ready', currencyCode:'USD', amountsByVariant:{available:market} },
      }))).window.document;
      const button = doc.querySelector('button[class*="addBundle"]');
      assert.equal(button.disabled, expected === null);
      if (expected) assert.ok(button.textContent.includes(expected));
      else assert.doesNotMatch(doc.body.textContent, /\$0\.00/);
      doc.defaultView.close();
    }
  } finally { await vite.close(); }
});

test('changing one automatic slot reallocates only untouched slots and honors explicit shortages', async () => {
  const vite = await createServer({server:{middlewareMode:true},appType:'custom'});
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost'});
  const previous = Object.fromEntries(['window','document','HTMLElement','ResizeObserver','IS_REACT_ACT_ENVIRONMENT'].map(k=>[k,globalThis[k]]));
  Object.assign(globalThis, {window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,ResizeObserver:class {observe(){} disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
  const root = createRoot(document.getElementById('root'));
  try {
    const {StorefrontWidget} = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const campaignProduct = {...product, variants:product.variants.map(v => ({...v,available:true,inventory:1,inventoryTracker:true,inventoryPolicy:'deny'}))};
    const render = id => act(async()=>root.render(React.createElement(StorefrontWidget, {...props,campaignProduct:{...campaignProduct,id},tiers:[{...props.tiers[0],quantity:2}]})));
    const selects = () => [...document.querySelectorAll('select')];
    const pick = (i,value) => act(async()=>{ const select=selects()[i]; select.value=value; select.dispatchEvent(new window.Event('change',{bubbles:true})); });
    await render('first');
    await pick(0,'L');
    assert.deepEqual(selects().map(s=>s.value),['L','S']);
    assert.equal(document.querySelector('button[class*="addBundle"]').disabled,false);
    await pick(1,'L');
    assert.equal(document.querySelector('button[class*="addBundle"]').disabled,true);
    await render('second');
    assert.deepEqual(selects().map(s=>s.value),['S','L']);
  } finally {await act(()=>root.unmount());Object.assign(globalThis,previous);dom.window.close();await vite.close();}
});
