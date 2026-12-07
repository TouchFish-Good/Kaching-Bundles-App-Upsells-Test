import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';
import { defaultOfferModule } from '../../shared/offer-core.mjs';

test('bundle market notice stays below the collapsed heading, loads titles and follows stacking toggles', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const keys = ['window', 'document', 'HTMLElement', 'IS_REACT_ACT_ENVIRONMENT'];
  const old = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  try {
    const { OfferModulePanel } = await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
    const value = { ...defaultOfferModule('bundles'), enabled: true, items: [{ ruleId: 'r', productId: 'p', displayOrder: 0, discountType: 'fixed_price', discountValue: 500, allowedVariantIds: ['v'], quantity: 1, trigger: { type: 'quantity', operator: 'gte', quantity: 2 }, marketOverrides: { us: { mode: 'specified_amount', amountMinor: 500, currencyCode: 'USD' } } }] };
    const props = { kind: 'bundles', value, onChange() {}, onDraftError() {}, fetcher: async () => Response.json({ products: [{ id: 'p', title: 'Bundle product', variants: [] }] }), locale: 'zh-Hans', currencyCode: 'USD', tiers: [], markets: { state: 'ready', data: { markets: [{ id: 'us', name: 'United States' }] } }, combinationTypes: ['order'] };
    await act(async () => { root.render(React.createElement(OfferModulePanel, props)); });
    const notice = document.querySelector('[data-market-notice="bundles"]');
    assert.ok(notice);
    assert.equal(document.querySelector('[aria-expanded]').getAttribute('aria-expanded'), 'false');
    assert.deepEqual([...notice.querySelectorAll('th')].map(el => el.textContent), ['商品标题', '市场']);
    assert.match(notice.textContent, /Bundle product/);
    assert.match(notice.textContent, /United States/);
    assert.match(notice.textContent, /订单折扣/);
    await act(() => root.render(React.createElement(OfferModulePanel, { ...props, combinationTypes: [] })));
    assert.equal(document.querySelector('[data-market-notice]'), null);
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, old);
    dom.window.close();
    await vite.close();
  }
});
