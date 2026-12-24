import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

let initialized = false;
const response = data => ({ ok: true, json: async () => data });
const clear = { state: 'clear', conflicts: [] };
const products = [1, 2].map(n => ({ id: `product-${n}`, title: `Product ${n}`, imageUrl: null }));
const collections = [1, 2].map(n => ({ id: `collection-${n}`, title: `Collection ${n}`, kind: 'manual', productsCount: 1, imageUrl: null }));

async function editor(run, { coverage = async () => response(clear), collectionProducts, campaigns = [] } = {}) {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/quantity-breaks/new?lang=en' });
  const names = ['window', 'document', 'HTMLElement', 'ResizeObserver', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  dom.window.requestAnimationFrame = callback => setTimeout(callback, 0);
  dom.window.HTMLElement.prototype.attachEvent = () => {};
  dom.window.HTMLElement.prototype.detachEvent = () => {};
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, ResizeObserver: class { observe() {} disconnect() {} }, IS_REACT_ACT_ENVIRONMENT: true });
  let root;
  let unmounted = false;
  try {
    if (!initialized) {
      const { initI18next } = await vite.ssrLoadModule('/src/utils/i18n.ts');
      await initI18next();
      initialized = true;
    }
    const { CampaignEditor } = await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');
    const requests = [];
    const collectionRequests = [];
    const fetcher = async (url, options = {}) => {
      if (url.includes('/campaigns/coverage')) {
        const call = { candidate: JSON.parse(options.body).campaign, signal: options.signal };
        requests.push(call);
        return coverage(call, requests.length);
      }
      if (/\/collections\/collection-\d+\/products/.test(url)) {
        collectionRequests.push({ url, signal: options.signal });
        return collectionProducts ? collectionProducts(url, options) : response({ products: [products[0]], nextPageInfo: null });
      }
      if (url.includes('/collections/')) return response({ collection: collections.find(c => url.endsWith(c.id)) });
      if (url.includes('/collections')) return response({ collections, nextPageInfo: null });
      if (url.includes('/products')) return response({ products, nextPageInfo: null, missingIds: [] });
      return response({ shopCurrencyCode: 'USD', markets: [] });
    };
    root = createRoot(document.getElementById('root'));
    await act(() => root.render(React.createElement(CampaignEditor, { campaign: null, campaigns, onCancel() {}, onSave: async () => {}, notify() {}, fetcher })));
    const click = async element => { assert.ok(element, 'expected clickable control'); await act(() => element.click()); };
    const button = (label, parent = document) => [...parent.querySelectorAll('button')].find(b => b.textContent === label);
    const dialog = () => document.querySelector('[role="dialog"]');
    const open = async kind => click(button(kind === 'products' ? 'Add products' : 'Add product collections'));
    const toggle = async title => {
      const row = [...dialog().querySelectorAll('li')].find(row => row.textContent.includes(title));
      assert.ok(row, `picker row ${title}`);
      const checkbox = row.querySelector('input[type="checkbox"]');
      await act(() => Simulate.change(checkbox, { target: { checked: !checkbox.checked } }));
    };
    const confirm = async count => click(button(`Select ${count} ${count === 1 ? 'item' : 'items'}`, dialog()));
    const guard = () => document.querySelector('[class*="overlapGuard"]');
    const switchScope = async kind => click(document.querySelectorAll('input[name="campaign-scope"]')[kind === 'collections' ? 1 : 0]);
    const unmount = async () => { await act(() => root.unmount()); unmounted = true; };
    await run({ requests, collectionRequests, click, button, dialog, open, toggle, confirm, guard, switchScope, unmount });
  } finally {
    if (root && !unmounted) await act(() => root.unmount());
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
}

for (const kind of ['products', 'collections']) {
  test(`${kind}: add/update checks latest IDs; draft/cancel do not; removal rechecks remaining IDs`, async () => {
    await editor(async ({ requests, click, button, dialog, open, toggle, confirm, switchScope }) => {
      if (kind === 'collections') await switchScope(kind);
      assert.equal(requests.length, 0);
      assert.equal(document.querySelector('[class*="overlapGuard"]'), null, 'idle coverage prompt is hidden');
      const title = kind === 'products' ? 'Product' : 'Collection';
      const key = kind === 'products' ? 'productIds' : 'collectionIds';
      const prefix = kind === 'products' ? 'product' : 'collection';
      await open(kind);
      await toggle(`${title} 1`);
      assert.equal(requests.length, 0, 'draft changes do not check');
      await click(button('Cancel', dialog()));
      assert.equal(requests.length, 0, 'Cancel does not check');
      await open(kind);
      await toggle(`${title} 1`);
      await confirm(1);
      assert.equal(requests.length, 1);
      const resultButton = document.querySelector('button[data-coverage-state="clear"]');
      assert.equal(resultButton.textContent, 'Selected products do not overlap with other discounts');
      assert.equal(resultButton.disabled, false);
      assert.equal(document.querySelector('[class*="overlapGuard"]'), null);
      assert.doesNotMatch(document.body.textContent, /Product coverage must be verified before activation|启用前需验证商品范围/);
      assert.deepEqual(requests.at(-1).candidate.scope[key], [`${prefix}-1`]);
      assert.equal(requests.at(-1).candidate.scope.kind, kind);
      await open(kind);
      await toggle(`${title} 2`);
      assert.equal(requests.length, 1);
      await confirm(2);
      assert.equal(requests.length, 2);
      assert.deepEqual(requests.at(-1).candidate.scope[key], [`${prefix}-1`, `${prefix}-2`]);
      await click(document.querySelector(`button[aria-label="Remove ${title} 1"]`));
      assert.equal(requests.length, 3);
      assert.deepEqual(requests.at(-1).candidate.scope[key], [`${prefix}-2`]);
      await click(document.querySelector(`button[aria-label="Remove ${title} 2"]`));
      assert.equal(requests.length, 3, 'last removal does not send empty coverage');
      assert.equal(requests.at(-1).signal.aborted, true);
      assert.ok(button('Check campaign coverage'));
    });
  });
}

test('an old response cannot overwrite newer coverage even when transport ignores abort', async () => {
  let resolveOld;
  await editor(async ({ requests, open, toggle, confirm, guard }) => {
    await open('products');
    await toggle('Product 1');
    await confirm(1);
    assert.equal(document.querySelector('button[data-coverage-state="checking"]').textContent, 'Checking product coverage...');
    assert.equal(guard(), null);
    await open('products');
    await toggle('Product 2');
    await confirm(2);
    assert.equal(requests[0].signal.aborted, true);
    const latest = document.querySelector('button[data-coverage-state]').textContent;
    await act(async () => resolveOld(response({ state: 'conflict', conflicts: [{ campaignId: 'other', campaignName: 'Older conflicting campaign', discountName: 'Older discount', itemId: 'product-1', itemName: 'Product 1', type: 'products' }] })));
    assert.equal(document.querySelector('button[data-coverage-state]').textContent, latest);
    assert.equal(guard(), null);
    assert.doesNotMatch(document.body.textContent, /Older conflicting campaign/);
  }, { coverage: (_call, n) => n === 1 ? new Promise(resolve => { resolveOld = resolve; }) : response(clear) });
});

test('scope switch cancels a pending collection page and suppresses its coverage request', async () => {
  const pages = [];
  await editor(async ({ requests, collectionRequests, switchScope, open, toggle, confirm, guard }) => {
    await switchScope('collections');
    await open('collections');
    await toggle('Collection 1');
    await confirm(1);
    assert.ok(collectionRequests.length);
    // Product preview may also load this collection; the coverage request is the last one.
    await switchScope('products');
    assert.ok(collectionRequests.every(call => call.signal.aborted));
    await act(async () => { for (const resolve of pages) resolve(response({ products: [products[0]], nextPageInfo: null })); });
    assert.equal(requests.length, 0);
    assert.equal(guard(), null, 'switching scope clears the idle coverage prompt');
  }, { collectionProducts: () => new Promise(resolve => { pages.push(resolve); }) });
});

test('failed automatic coverage can retry manually; unmount cancels a pending retry', async () => {
  await editor(async ({ requests, open, toggle, confirm, click, button, guard, unmount }) => {
    await open('products');
    await toggle('Product 1');
    await confirm(1);
    assert.equal(guard(), null);
    const retry = document.querySelector('button[data-coverage-state="unverified"]');
    assert.match(retry.textContent, /could not|unable|verify|verified|unavailable/i);
    await click(retry);
    assert.equal(requests.length, 2);
    assert.equal(requests[1].signal.aborted, false);
    await unmount();
    assert.equal(requests[1].signal.aborted, true);
  }, { coverage: (_call, n) => n === 1 ? Promise.reject(new Error('Network unavailable')) : new Promise(() => {}) });
});

test('switching scope restores the idle button until confirmed selection or manual check', async () => {
  await editor(async ({ requests, switchScope, open, toggle, confirm }) => {
    await switchScope('collections');
    await open('collections');
    await toggle('Collection 1');
    await confirm(1);
    assert.equal(requests.length, 1);
    await switchScope('products');
    assert.equal(requests.length, 1);
    await open('products');
    await toggle('Product 1');
    await confirm(1);
    assert.equal(requests.length, 2);
    await switchScope('collections');
    assert.equal(requests.length, 2, 'switching alone does not start a check');
    const retry = document.querySelector('button[data-coverage-state="idle"]');
    assert.equal(retry.textContent, 'Check campaign coverage');
    await act(() => retry.click());
    assert.equal(requests.length, 3);
    assert.deepEqual(requests.at(-1).candidate.scope, { kind: 'collections', collectionIds: ['collection-1'], excludedProductIds: [] });
  });
});

for (const state of ['clear', 'conflict']) {
  test(`collection priority notice hides only the clear result (${state})`, async () => {
    await editor(async ({ switchScope, open, toggle, confirm }) => {
      await switchScope('collections');
      await open('collections');
      await toggle('Collection 1');
      await confirm(1);
      const priority = document.querySelector('[class*="collectionPriorityGuard"]');
      assert.ok(priority);
      assert.match(priority.textContent, /Direct product discount/);
      assert.doesNotMatch(document.body.textContent, /No conflicting campaign found/);
      assert.equal(document.querySelectorAll('[class*="overlapGuard"]').length, state === 'clear' ? 1 : 2);
      assert.equal(document.querySelector('button[data-coverage-state]').disabled, false);
      if (state === 'conflict') assert.match(document.body.textContent, /Conflicting collection campaign/);
    }, {
      campaigns: [{ id: 'direct', name: 'Direct product campaign', discountName: 'Direct product discount', status: 'Active', scope: { kind: 'products', productIds: ['product-1'], excludedProductIds: [] } }],
      coverage: async () => response({ state, conflicts: state === 'conflict' ? [{ campaignId: 'other', campaignName: 'Conflicting collection campaign', discountName: 'Collection discount', itemId: 'collection-1', itemName: 'Collection 1', type: 'collections' }] : [] }),
    });
  });
}

for (const kind of ['products', 'collections']) {
  test(`${kind}: conflict result is shown on a clickable button with an inline table`, async () => {
    await editor(async ({ switchScope, open, toggle, confirm, requests, click }) => {
      if (kind === 'collections') await switchScope(kind);
      await open(kind);
      await toggle(kind === 'products' ? 'Product 1' : 'Collection 1');
      await confirm(1);
      const resultButton = document.querySelector('button[data-coverage-state="conflict"]');
      assert.equal(resultButton.textContent, 'Product scope overlaps with other discounts');
      assert.equal(resultButton.disabled, false);
      assert.equal(document.querySelectorAll('[class*="overlapGuard"] table tbody tr').length, 1);
      await click(resultButton);
      assert.equal(requests.length, 2, 'the result button can trigger a fresh check');
    }, { coverage: async () => response({ state: 'conflict', conflicts: [{ campaignId: 'other', campaignName: 'Other campaign', discountName: 'Other discount', itemId: kind === 'products' ? 'product-1' : 'collection-1', itemName: 'Conflicting item', type: kind }] }) });
  });
}

test('empty collections keep the explanation on the button without a coverage guard', async () => {
  await editor(async ({ switchScope, open, toggle, confirm, requests }) => {
    await switchScope('collections');
    await open('collections');
    await toggle('Collection 1');
    await confirm(1);
    const resultButton = document.querySelector('button[data-coverage-state="empty"]');
    assert.ok(resultButton);
    assert.match(resultButton.title, /Cannot activate/);
    assert.equal(document.querySelector('[class*="overlapGuard"]'), null);
    assert.equal(requests.length, 0);
  }, { collectionProducts: async () => response({ products: [], nextPageInfo: null }) });
});
