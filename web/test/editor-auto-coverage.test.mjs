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

async function editor(run, { coverage = async () => response(clear), collectionProducts, campaigns = [], campaign = null, strictMode = false, editorKey, onSave = async () => {} } = {}) {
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
    let props = { campaign, campaigns, onCancel() {}, onSave, notify() {}, fetcher, editorKey };
    const rerender = async updates => { props = { ...props, ...updates }; await act(() => root.render(strictMode ? React.createElement(React.StrictMode, null, React.createElement(CampaignEditor, { ...props, key: props.editorKey })) : React.createElement(CampaignEditor, { ...props, key: props.editorKey }))); };
    await rerender({});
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
    const switchScope = async kind => click(document.querySelectorAll('input[name="campaign-scope"]')[kind === 'collections' ? 1 : 2]);
    const unmount = async () => { await act(() => root.unmount()); unmounted = true; };
    await run({ requests, collectionRequests, click, button, dialog, open, toggle, confirm, guard, switchScope, unmount, rerender });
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

test('switching scope restores cached results; manual check bypasses the cache', async () => {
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
    assert.equal(requests.length, 2, 'the previously checked collection is cached');
    const retry = document.querySelector('button[data-coverage-state="clear"]');
    assert.equal(retry.textContent, 'Selected products do not overlap with other discounts');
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
      assert.doesNotMatch(document.body.textContent, /No conflicting campaign found|Selected products do not overlap/);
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


test('identical confirmed selection reuses cache; changed schedule and expired cache recheck', async () => {
  const originalNow = Date.now;
  let time = originalNow();
  Date.now = () => time;
  try {
    await editor(async ({ requests, open, toggle, confirm, switchScope }) => {
      await open('products'); await toggle('Product 1'); await confirm(1);
      await open('products'); await confirm(1);
      assert.equal(requests.length, 1, 'reconfirming same IDs uses cache');
      await act(() => Simulate.change(document.getElementById('schedule-starts-at'), { target: { value: '2027-02-01T10:00' } }));
      assert.equal(requests.length, 2, 'schedule change automatically rechecks');
      await switchScope('collections');
      time += 30_000;
      await switchScope('products');
      assert.equal(requests.length, 3, '30 second boundary expires cache');
    });
  } finally { Date.now = originalNow; }
});

test('failed forced refresh invalidates cached success and failures are never restored', async () => {
  await editor(async ({ requests, open, toggle, confirm, switchScope, click }) => {
    await open('products'); await toggle('Product 1'); await confirm(1);
    await click(document.querySelector('button[data-coverage-state="clear"]'));
    assert.ok(document.querySelector('button[data-coverage-state="unverified"]'));
    await switchScope('collections'); await switchScope('products');
    assert.equal(requests.length, 3, 'failed refresh cannot restore the old clear snapshot');
    await switchScope('collections'); await switchScope('products');
    assert.equal(requests.length, 4, 'automatic failure is not cached either');
  }, { coverage: (_call, n) => n === 1 ? response(clear) : Promise.reject(new Error('Network unavailable')) });
});

test('campaign context and store changes invalidate cached and displayed results', async () => {
  const other = { id: 'other', name: 'Other', discountName: 'Other discount', status: 'Active', revision: 1, scope: { kind: 'products', productIds: ['product-2'] } };
  await editor(async ({ requests, open, toggle, confirm, rerender, switchScope }) => {
    await open('products'); await toggle('Product 1'); await confirm(1);
    await switchScope('collections'); await switchScope('products');
    assert.equal(requests.length, 1);
    await rerender({ campaigns: [{ ...other, status: 'Expired', revision: 2 }] });
    assert.equal(requests.length, 2);
    await rerender({ previewSessionKey: 'another-store:session' });
    assert.equal(requests.length, 3);
  }, { campaigns: [other] });
});

test('restoring cached collection conflict retains priority table without collection coverage lookup', async () => {
  await editor(async ({ requests, collectionRequests, switchScope, open, toggle, confirm }) => {
    await switchScope('collections'); await open('collections'); await toggle('Collection 1'); await confirm(1);
    assert.equal(document.querySelectorAll('[class*="overlapGuard"] table').length, 2);
    await switchScope('products');
    const before = collectionRequests.length;
    await switchScope('collections');
    assert.equal(requests.length, 1);
    // Switching still performs the independent product preview lookup, but no coverage lookup.
    assert.equal(collectionRequests.length - before, 1);
    assert.ok(document.querySelector('button[data-coverage-state="conflict"]'));
    assert.equal(document.querySelectorAll('[class*="overlapGuard"] table').length, 2);
    assert.match(document.body.textContent, /Direct product discount/);
  }, {
    campaigns: [{ id: 'direct', name: 'Direct campaign', discountName: 'Direct product discount', status: 'Active', scope: { kind: 'products', productIds: ['product-1'] } }],
    coverage: () => response({ state: 'conflict', conflicts: [{ campaignId: 'other', campaignName: 'Other collection', discountName: 'Other', itemId: 'collection-1', itemName: 'Collection 1', type: 'collections' }] }),
  });
});

test('a late canceled response never creates a cache entry', async () => {
  let resolveOld;
  await editor(async ({ requests, open, toggle, confirm, switchScope }) => {
    await open('products'); await toggle('Product 1'); await confirm(1);
    await switchScope('collections');
    await act(async () => resolveOld(response(clear)));
    await switchScope('products');
    assert.equal(requests.length, 2, 'returning to canceled scope must make a fresh request');
  }, { coverage: (_call, n) => n === 1 ? new Promise(resolve => { resolveOld = resolve; }) : response(clear) });
});


const savedCampaign = kind => ({
  id: 'existing', name: 'Saved offer', discountName: 'Saved discount', status: 'Active',
  scope: kind === 'collections' ? { kind, collectionIds: ['collection-1'], excludedProductIds: [] } : { kind, productIds: ['product-1'], excludedProductIds: [] },
  tiers: [{ tierId: 'tier-1', quantity: 1, label: 'Single', discountPercent: 0 }],
  startsAt: '2026-12-01T10:00:00.000Z', neverExpires: true, products: '1 item', schedule: '', updated: '',
});

for (const kind of ['products', 'collections']) {
  test(`${kind}: opening a saved campaign checks coverage; reentering performs a fresh check`, async () => {
    await editor(async ({ requests, rerender }) => {
      assert.equal(requests.length, 1, 'saved scope is checked on entry without editing');
      assert.equal(requests[0].candidate.id, 'existing');
      assert.deepEqual(requests[0].candidate.scope, savedCampaign(kind).scope);
      assert.ok(document.querySelector('button[data-coverage-state="conflict"]'));
      assert.match(document.body.textContent, /Existing overlap/);
      await rerender({ campaigns: [] });
      assert.equal(requests.length, 1, 'ordinary rerenders do not repeat the check');
      await rerender({ editorKey: 'reopened-editor' });
      assert.equal(requests.length, 2, 'reopening creates a new editor and cannot reuse old cache');
    }, {
      campaign: savedCampaign(kind),
      coverage: () => response({ state: 'conflict', conflicts: [{ campaignId: 'other', campaignName: 'Existing overlap', discountName: 'Other discount', itemId: kind === 'collections' ? 'collection-1' : 'product-1', itemName: 'Saved scope item', type: kind }] }),
    });
  });
}

test('saved scope entry survives StrictMode effect cleanup and cancels on departure', async () => {
  await editor(async ({ requests, unmount }) => {
    assert.ok(requests.length >= 1, 'opening starts coverage under StrictMode');
    const active = requests.filter(request => !request.signal.aborted);
    assert.equal(active.length, 1, 'effect replay leaves exactly one active request');
    assert.ok(document.querySelector('button[data-coverage-state="checking"]'));
    await unmount();
    assert.ok(requests.every(request => request.signal.aborted));
  }, { campaign: savedCampaign('products'), strictMode: true, coverage: () => new Promise(() => {}) });
});

test('an existing campaign without selected IDs does not send an empty automatic request', async () => {
  await editor(async ({ requests }) => {
    assert.equal(requests.length, 0);
    assert.ok(document.querySelector('button[data-coverage-state="idle"]'));
  }, { campaign: { ...savedCampaign('products'), scope: { kind: 'products', productIds: [], excludedProductIds: [] } } });
});

for (const [status, action] of [['Active','disable'], ['Scheduled','disable'], ['Ended','enable'], ['Draft','enable']]) {
  test('editor confirms and saves edits with one status action for ' + status, async () => {
    const saves = [];
    const now = Date.now();
    const campaign = { ...savedCampaign('products'), status, revision: 7, neverExpires: false,
      startsAt: new Date(now + (status === 'Scheduled' ? 60_000 : -120_000)).toISOString(),
      endsAt: new Date(now + (status === 'Ended' ? -60_000 : 120_000)).toISOString() };
    await editor(async ({ click, button, dialog, requests }) => {
      const trigger = document.querySelector('[data-editor-action]');
      assert.equal(trigger?.dataset.editorAction, action);
      assert.match(trigger.nextElementSibling.textContent, /Exit/);
      await act(() => Simulate.change(document.querySelector('#campaign-name'), { target: { value: 'Edited' } }));
      await click(trigger);
      await click(button('Cancel', dialog()));
      assert.equal(saves.length, 0);
      await click(trigger);
      await click(dialog().querySelector('button:last-child'));
      assert.equal(saves.length, 1);
      const [draft, intent, context] = saves[0];
      assert.equal(draft.name, 'Edited');
      assert.equal(draft.revision, 7);
      assert.equal(intent, 'update');
      assert.equal(context.editorAction, action);
      if (action === 'enable') {
        assert.equal(draft.neverExpires, true);
        assert.equal(draft.endsAt, undefined);
        assert.equal(requests.at(-1).candidate.neverExpires, true);
        assert.equal(requests.at(-1).candidate.endsAt, undefined);
      }
    }, { campaign, onSave: async (...args) => { saves.push(args); } });
  });
}

test('create and unresolved states cannot submit an editor status action', async () => {
  await editor(async ({ rerender }) => {
    assert.equal(document.querySelector('[data-editor-action]'), null);
    for (const status of ['Pausing', 'Starting', 'Unverified']) {
      await rerender({ campaign: { ...savedCampaign('products'), status, revision: 3 } });
      assert.equal(document.querySelector('[data-editor-action]:enabled'), null);
    }
  });
});

test('an expired campaign cannot be enabled when its new open-ended schedule overlaps', async () => {
  let saves = 0;
  const campaign = { ...savedCampaign('products'), status: 'Ended', revision: 9, neverExpires: false, endsAt: '2026-12-02T10:00:00.000Z' };
  await editor(async ({ click, dialog, requests }) => {
    const trigger = document.querySelector('[data-editor-action]');
    await click(trigger);
    await click(dialog().querySelector('button:last-child'));
    assert.equal(requests[0].candidate.endsAt, campaign.endsAt);
    assert.equal(requests.at(-1).candidate.neverExpires, true);
    assert.equal(requests.at(-1).candidate.endsAt, undefined);
    assert.equal(trigger.disabled, false);
    assert.equal(saves, 0);
  }, { campaign, coverage: async ({ candidate }) => response(candidate.neverExpires ? { state: 'conflict', conflicts: [] } : clear), onSave: async () => { saves++; } });
});


test('a persisted end boundary closes stale confirmation and keeps dirty edits', async () => {
  const campaign = { ...savedCampaign('products'), revision: 8, neverExpires: false };
  await editor(async ({ rerender, click, dialog }) => {
    const name = document.querySelector('#campaign-name');
    await act(() => Simulate.change(name, { target: { value: 'Pending edit' } }));
    const action = () => document.querySelector('[data-editor-action]');
    await rerender({campaign: {...campaign, endsAt: new Date(Date.now()+800).toISOString()}});
    assert.equal(action().dataset.editorAction, 'disable');
    await click(action());
    assert.ok(dialog());
    await act(async () => new Promise(resolve => setTimeout(resolve, 950)));
    assert.equal(dialog(), null);
    assert.equal(action().dataset.editorAction, 'enable');
    assert.equal(name.value, 'Pending edit');
  }, {campaign});
});

test('retry publication preserves the saved start and end, unlike immediate enable', async () => {
  const campaign={...savedCampaign('products'),status:'Draft',revision:1,neverExpires:false,
    startsAt:'2035-04-01T06:01:02.000Z',endsAt:'2035-05-01T06:01:02.000Z'};
  const saves=[];
  await editor(async ({click})=>{
    await click(document.querySelector('[data-republish]'));
    assert.equal(saves.length,1);
    const [draft,intent,context]=saves[0];
    assert.equal(intent,'update');
    assert.equal(context.editorAction,undefined);
    assert.equal(draft.startsAt,campaign.startsAt);
    assert.equal(draft.endsAt,campaign.endsAt);
    assert.equal(draft.neverExpires,false);
  },{campaign,onSave:async (...args)=>saves.push(args)});
});

test('restored edits compare to the new server values after resolving conflicts', async () => {
  const original={...savedCampaign('products'),revision:1};
  await editor(async ({rerender,click})=>{
    await rerender({previewSessionKey:'42',editorKey:'first'});
    const change = (id,value)=>act(async()=>Simulate.change(document.getElementById(id),{target:{value}}));
    await change('campaign-name','Local change');
    await rerender({campaign:{...original,revision:2,discountName:'Server B'},editorKey:'second'});
    await click(document.querySelector('[role="alert"] button:last-child'));
    await change('campaign-name',original.name);
    assert.ok(document.querySelector('[class*="editorSaveBar"]'));
    await change('campaign-discount-name','Server B');
    assert.equal(document.querySelector('[class*="editorSaveBar"]'),null);
  },{campaign:original});
});

test('priority details and republish have translations in every admin language', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { APP_LOCALES } = await vite.ssrLoadModule('/src/prototype/admin-locale.ts');
    const { editorButtons } = await vite.ssrLoadModule('/src/prototype/recovery-copy.ts');
    for (const locale of APP_LOCALES) {
      const { republish, coverageDetailsButton } = editorButtons(locale);
      assert.ok(republish.trim());
      assert.match(coverageDetailsButton(16), /16/);
      if (locale !== 'en') {
        assert.notEqual(republish, 'Republish', locale);
        assert.notEqual(coverageDetailsButton(16), 'View details (16)', locale);
      }
    }
    assert.equal(editorButtons('zh-Hant').coverageDetailsButton(6), '查看詳情（6）');
  } finally { await vite.close(); }
});

test('four scope options keep exclusions local and select a preview outside the exclusion list', async () => {
  await editor(async ({ requests, click, button, toggle, confirm, dialog }) => {
    const choices = [...document.querySelectorAll('input[name="campaign-scope"]')];
    assert.deepEqual(choices.map(input => input.parentElement.textContent), ['All products', 'Product collections', 'Specific products', 'Exclude specific products']);
    assert.ok(choices[2].checked);
    await click(choices[3]);
    await click(button('Add products to exclude'));
    await toggle('Product 1');
    await confirm(1);
    assert.deepEqual(requests.at(-1).candidate.scope, { kind: 'all', excludedProductIds: ['product-1'] });
    assert.equal(document.querySelector('[data-preview-product-title]').textContent, 'Product 2');
    await click(document.querySelector('[data-preview-control="product"] button'));
    assert.doesNotMatch(dialog().textContent, /Product 1/);
    await click(button('Cancel', dialog()));
    await click(choices[0]);
    assert.deepEqual(requests.at(-1).candidate.scope, { kind: 'all', excludedProductIds: [] });
    assert.equal(document.querySelector('[data-preview-product-title]').textContent, 'Product 1');
    await click(choices[3]);
    assert.equal(document.querySelector('[data-preview-product-title]').textContent, 'Product 2');
  });
});

test('preview and automatic coverage share the initial collection page', async () => {
  await editor(async ({ switchScope, open, toggle, confirm, collectionRequests }) => {
    await switchScope('collections');
    await open('collections');
    await toggle('Collection 1');
    await confirm(1);
    assert.equal(collectionRequests.length, 1);
  });
});

test('editing a legacy collection preserves its own exclusions and previews only eligible products', async () => {
  const scope = { kind: 'collections', collectionIds: ['collection-1'], excludedProductIds: ['product-1'] };
  await editor(async ({ requests }) => {
    assert.deepEqual(requests.at(-1).candidate.scope, scope);
    assert.equal(document.querySelector('[data-preview-product-title]').textContent, 'Product 2');
  }, {
    campaign: { id: 'legacy', name: 'Legacy', scope, status: 'Draft', tiers: [{ tierId: 'one', quantity: 1, discountPercent: 0 }] },
    collectionProducts: async () => response({ products, nextPageInfo: null }),
  });
});
