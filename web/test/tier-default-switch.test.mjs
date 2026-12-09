import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import i18next from 'i18next';
import { createServer } from 'vite';

test('default tier switches are exclusive, can be cleared, and preserve their saved state', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/quantity-breaks/edit', pretendToBeVisual: true });
  const keys = ['window', 'document', 'HTMLElement', 'ResizeObserver', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, ResizeObserver: class { observe() {} disconnect() {} }, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.getElementById('root'));
  try {
    const { CampaignEditor } = await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');
    const { I18nextProvider, initReactI18next } = await vite.ssrLoadModule('react-i18next');
    const i18n = i18next.createInstance();
    await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: {} } } });
    const campaign = {
      id: 'switches', name: 'Default tier', discountName: 'Tier discount', status: 'Draft',
      scope: { kind: 'products', productIds: ['product-1'], excludedProductIds: [] }, startsAt: '2026-12-01T00:00:00.000Z', neverExpires: true,
      tiers: [
        { tierId: 'single', label: 'Single', quantity: 1, discountType: 'none', discountPercent: 0, recommended: false },
        { tierId: 'duo', label: 'Duo', quantity: 2, discountType: 'percentage', discountValue: 10, discountPercent: 10, recommended: true },
      ],
    };
    const saved = [];
    const notices = [];
    const fetcher = async url => Response.json(url.includes('/markets') ? { shopCurrencyCode: 'USD', markets: [] } : url.includes('/products') ? { products: [], missingIds: [] } : { translations: {}, state: 'clear', conflicts: [] });
    const render = async (value, key) => act(async () => root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(CampaignEditor, {
      key, campaign: value, campaigns: [], fetcher, onCancel() {}, onSave: async payload => saved.push(payload), notify: (...args) => notices.push(args),
    }))));
    const switches = () => [...document.querySelectorAll('[class*="tierEditRow"] [role="switch"][aria-label="Default selected"]')];
    const states = () => switches().map(control => control.getAttribute('aria-checked'));
    const save = async () => {
      const before = saved.length;
      await act(async () => document.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
      assert.equal(saved.length, before + 1, JSON.stringify(notices));
      return saved.at(-1);
    };
    await render(campaign, 'initial');
    assert.equal(switches().length, 2, 'each tier exposes a named switch');
    assert.deepEqual(states(), ['false', 'true']);
    assert.ok(switches().every(control => control.parentElement.textContent.includes('Default selected')), 'the label remains visible beside each switch');
    await act(async () => switches()[0].click());
    assert.deepEqual(states(), ['true', 'false'], 'enabling another tier clears the previous default');
    const selected = await save();
    assert.deepEqual(selected.tiers.map(tier => tier.recommended), [true, false]);
    await render({ ...campaign, tiers: selected.tiers }, 'selected-reload');
    assert.deepEqual(states(), ['true', 'false']);
    await act(async () => switches()[0].click());
    assert.deepEqual(states(), ['false', 'false'], 'switching off clears the explicit default');
    const cleared = await save();
    assert.deepEqual(cleared.tiers.map(tier => tier.recommended), [false, false]);
    await render({ ...campaign, tiers: cleared.tiers }, 'cleared-reload');
    assert.deepEqual(states(), ['false', 'false']);
  } finally {
    await act(async () => root.unmount());
    for (const key of keys) {
      if (previous[key] === undefined) delete globalThis[key];
      else globalThis[key] = previous[key];
    }
    dom.window.close();
    await vite.close();
  }
});
