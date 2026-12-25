import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
await i18n.use(initReactI18next).init({
  lng: "en",
  resources: {
    en: {
      translation: JSON.parse(
        await readFile(
          new URL("../src/locales/en.json", import.meta.url),
          "utf8",
        ),
      ),
    },
  },
  interpolation: { escapeValue: false },
});
import { test } from "node:test";
import React, { act } from "react";
import { createServer } from "vite";
import { JSDOM, VirtualConsole } from "jsdom";
import { defaultOfferModule } from "../../shared/offer-core.mjs";
async function harness(run) {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
  });
  const jsdomErrors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => jsdomErrors.push(error.message));
  virtualConsole.sendTo(console);
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost",
    virtualConsole,
  });
  const keys = [
    "window",
    "document",
    "HTMLElement",
    "ResizeObserver",
    "IS_REACT_ACT_ENVIRONMENT",
  ];
  const old = Object.fromEntries(keys.map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  // ReactDOM detects input-event support at import time; install the DOM first.
  const { createRoot } = await import("react-dom/client");
  const { Simulate } = await import("react-dom/test-utils");
  const root = createRoot(document.getElementById("root"));
  try {
    await run({
      vite,
      root,
      render: async (C, p) => act(() => root.render(React.createElement(C, p))),
      click: async (el) => act(() => el.click()),
      change: async (el, value) =>
        act(() => {
          const proto =
            el.tagName === "SELECT"
              ? window.HTMLSelectElement.prototype
              : el.tagName === "TEXTAREA"
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
          if (el.tagName === "SELECT")
            el.dispatchEvent(new window.Event("change", { bubbles: true }));
          else Simulate.change(el, { target: { value } });
        }),
    });
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, old);
    dom.window.close();
    await vite.close();
    assert.deepEqual(jsdomErrors, [], "unexpected jsdom exceptions must fail the DOM harness");
  }
}

const tiers = [
  { tierId: 'gid:bar:one', quantity: 1, label: 'One', discountPercent: 0 },
  { tierId: 'gid:bar:two', quantity: 2, label: 'Two', discountPercent: 0 },
  { tierId: 'gid:bar:four', quantity: 4, label: 'Four', discountPercent: 0 },
];
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });

test('Custom immediately exposes matching tier checkboxes and preserves historical quantity until explicit edit', () => harness(async ({ vite, render, change, click }) => {
  const { OfferTriggerEditor } = await vite.ssrLoadModule('/src/prototype/OfferTriggerEditor.tsx');
  for (const [operator, quantity, checked] of [
    ['gte', 2, [false, true, true]], ['gt', 2, [false, false, true]], ['eq', 2, [false, true, false]], ['eq', 3, [false, false, false]],
  ]) {
    let current = { type: 'quantity', operator, quantity };
    let writes = 0;
    function Form() {
      const [value, setValue] = React.useState(current); current = value;
      return React.createElement(OfferTriggerEditor, { value, onChange: next => { writes++; setValue(next); }, tiers, locale: 'en' });
    }
    await render(Form, { key: operator + quantity });
    assert.equal(writes, 0, 'mount must not rewrite persisted historical triggers');
    assert.equal(document.querySelectorAll('select').length, 1, 'Custom has no nested quantity/type selector');
    assert.equal(document.querySelector('input[type="number"]'), null);
    assert.deepEqual([...document.querySelectorAll('input[type="checkbox"]')].map(el => el.checked), checked);
    await change(document.querySelector('[data-offer-trigger]'), 'custom');
    assert.equal(current.type, 'tiers');
    assert.deepEqual(current.tierIds, checked.map((selected, i) => selected ? tiers[i].tierId : null).filter(Boolean));
    await click(document.querySelector('input[type="checkbox"]'));
    assert.equal(current.tierIds.includes('gid:bar:one'), true);
  }
}));

test('editing historical Custom checkboxes persists tier IDs and keeps Custom expanded', () => harness(async ({ vite, render, click }) => {
  const { OfferTriggerEditor } = await vite.ssrLoadModule('/src/prototype/OfferTriggerEditor.tsx');
  let current = { type: 'quantity', operator: 'eq', quantity: 2 };
  function Form() {
    const [value, setValue] = React.useState(current); current = value;
    return React.createElement(OfferTriggerEditor, { value, onChange: setValue, tiers, locale: 'en' });
  }
  await render(Form, {});
  await click([...document.querySelectorAll('input[type="checkbox"]')][2]);
  assert.deepEqual(current, { type: 'tiers', tierIds: ['gid:bar:two', 'gid:bar:four'] });
  assert.equal(document.querySelector('[data-offer-trigger]').value, 'custom');
  assert.equal(document.querySelectorAll('input[type="checkbox"]').length, 3);
}));

test('trigger presets preserve tier identifiers containing colons and Custom remains open after checkbox changes', () => harness(async ({ vite, render, change, click }) => {
  const { OfferTriggerEditor } = await vite.ssrLoadModule('/src/prototype/OfferTriggerEditor.tsx');
  let current = { type: 'tiers', tierIds: ['gid:bar:two'] };
  function Form() {
    const [value, setValue] = React.useState(current); current = value;
    return React.createElement(OfferTriggerEditor, { value, onChange: setValue, tiers, locale: 'en' });
  }
  await render(Form, {});
  await change(document.querySelector('[data-offer-trigger]'), 'from:gid:bar:two');
  assert.deepEqual(current, { type: 'tiers', tierIds: ['gid:bar:two', 'gid:bar:four'] });
  await change(document.querySelector('[data-offer-trigger]'), 'only:gid:bar:four');
  assert.deepEqual(current, { type: 'tiers', tierIds: ['gid:bar:four'] });
  await change(document.querySelector('[data-offer-trigger]'), 'custom');
  await click(document.querySelector('input[type="checkbox"]'));
  assert.equal(document.querySelector('[data-offer-trigger]').value, 'custom');
  assert.deepEqual(current.tierIds, ['gid:bar:four', 'gid:bar:one']);
}));

test('header device buttons serve settings and styles independently and hide on collapse', () => harness(async ({ vite, render, click, change }) => {
  const { OfferModulePanel } = await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  const shared = (await vite.ssrLoadModule('/src/pages/quantity-breaks.module.css')).default;
  let current = defaultOfferModule('gifts');
  const fetcher = async () => new Response(JSON.stringify({ products: [], missingIds: [] }));
  function Form() {
    const [value, setValue] = React.useState(current); current = value;
    return React.createElement(OfferModulePanel, { kind: 'gifts', value, onChange: setValue, tiers, locale: 'en', fetcher, currencyCode: 'USD', onDraftError: () => {} });
  }
  await render(Form, {});
  const header = () => document.querySelector('[data-offer-panel] > header');
  assert.equal(header().querySelector('[role="group"]'), null);
  await click(document.querySelector('[aria-expanded]'));
  await click(document.querySelector('[role="tab"][id$="style-tab"]'));
  const group = header().querySelector('[role="group"]');
  assert.ok(group, 'device switch belongs in module header');
  assert.ok(group.classList.contains(shared.styleDeviceToggle));
  assert.equal(group.nextElementSibling.getAttribute('role'), 'switch');
  assert.equal(group.querySelector('button').textContent, 'PC');
  assert.equal(document.querySelector('[role="tabpanel"] [role="group"]'), null);
  const desktopSize = current.style.desktop.typography?.sectionTitle?.sizePx ?? 16;
  await click([...group.querySelectorAll('button')][1]);
  await change(document.querySelector('[aria-label="Section title size"]'), '23');
  assert.equal(current.style.mobile.typography.sectionTitle.sizePx, 23);
  assert.equal(current.style.desktop.typography?.sectionTitle?.sizePx ?? 16, desktopSize);
  await click(document.querySelector('[role="tab"][id$="settings-tab"]'));
  assert.ok(header().querySelector('[role="group"]'));
  assert.equal(document.querySelector('[data-offer-lock-blur]').value,'5');
  await click(document.querySelector('[role="tab"][id$="style-tab"]'));
  await click(document.querySelector('[aria-expanded]'));
  assert.equal(header().querySelector('[role="group"]'), null);
}));

test('new products default to configured tiers at quantity two or higher', () => harness(async ({ vite, render, click }) => {
  const { OfferModulePanel } = await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  let current = defaultOfferModule('gifts');
  const product = { id: 'new-product', title: 'New product', imageUrl: null, variants: [{ id: 'variant', title: 'Default', price: 100, compareAtPrice: null, options: [], imageUrl: null, inventory: 10, inventoryPolicy: 'deny', available: true }] };
  const fetcher = async () => new Response(JSON.stringify({ products: [product], missingIds: [], nextPageInfo: null }));
  function Form() {
    const [value, setValue] = React.useState(current); current = value;
    return React.createElement(OfferModulePanel, { kind: 'gifts', value, onChange: setValue, tiers, locale: 'en', fetcher, currencyCode: 'USD', onDraftError: () => {} });
  }
  await render(Form, {});
  await click(document.querySelector('[aria-expanded]')); await settle();
  await click([...document.querySelectorAll('button')].find(el => el.textContent === 'Add products')); await settle();
  await click(document.querySelector('[role="dialog"] input[type="checkbox"]'));
  await click([...document.querySelectorAll('[role="dialog"] button')].find(el => /Select 1/.test(el.textContent))); await settle();
  assert.deepEqual(current.items[0].trigger, { type: 'tiers', tierIds: ['gid:bar:two', 'gid:bar:four'] });
}));

test('offer panels follow shared preview device and propagate changes', () => harness(async ({ vite, render, click }) => {
  const { OfferModulePanel } = await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  function Form() {
    const [device, setDevice] = React.useState('desktop');
    return React.createElement(React.Fragment, null,
      React.createElement('button', { id: 'preview-mobile', onClick: () => setDevice('mobile') }, 'Preview Mobile'),
      ...['gifts', 'bundles'].map(kind => React.createElement('div', { key: kind, 'data-panel': kind },
        React.createElement(OfferModulePanel, { kind, device, onDeviceChange: setDevice,
          value: defaultOfferModule(kind), onChange() {}, tiers, locale: 'en', fetcher: fetch,
          currencyCode: 'USD', onDraftError() {} }))));
  }
  await render(Form, {});
  for (const kind of ['gifts', 'bundles']) {
    const panel = document.querySelector(`[data-panel="${kind}"]`);
    await click(panel.querySelector('[aria-expanded]'));
    await click(panel.querySelector('[role="tab"][id$="style-tab"]'));
  }
  const button = (kind, text) => [...document.querySelector(`[data-panel="${kind}"]`).querySelectorAll('button')].find(el => el.textContent === text);
  await click(document.querySelector('#preview-mobile'));
  for (const kind of ['gifts', 'bundles']) assert.equal(button(kind, 'Mobile').getAttribute('aria-pressed'), 'true');
  await click(button('gifts', 'PC'));
  for (const kind of ['gifts', 'bundles']) assert.equal(button(kind, 'PC').getAttribute('aria-pressed'), 'true');
}));

test('gift and bundle reorder handles move stable rules and preserve their settings', () => harness(async ({ vite, render, click }) => {
  const { OfferModulePanel } = await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  for (const kind of ['gifts', 'bundles']) {
    const items = ['a', 'b', 'c'].map(id => ({ ruleId: id, productId: id, productHandle: id, allowedVariantIds: [], quantity: 1, label: id, trigger: { type: 'tiers', tierIds: ['gid:bar:two'] }, discountType: 'percentage', discountValue: 10 }));
    let current;
    const fetcher = async () => new Response(JSON.stringify({ products: [], missingIds: [] }));
    function Form() {
      const [value, setValue] = React.useState({ ...defaultOfferModule(kind), items }); current = value;
      return React.createElement(OfferModulePanel, { kind, value, onChange: setValue, tiers, locale: 'en', fetcher, currencyCode: 'USD', onDraftError() {} });
    }
    await render(Form, { key: kind });
    await click(document.querySelector('[aria-expanded]')); await settle();
    const handle = document.querySelector('button[aria-roledescription="sortable"]');
    assert.ok(handle);
    await act(() => handle.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    assert.deepEqual(current.items.map(rule => rule.ruleId), ['b', 'a', 'c']);
    assert.deepEqual(current.items[1], {...items[0], displayOrder: 1});
    await act(() => document.querySelector('button[aria-roledescription="sortable"]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })));
    assert.deepEqual(current.items.map(rule => rule.ruleId), ['b', 'a', 'c']);
  }
}));

test('module primary controls share a row with Add products and bundle mode uses radio controls', () => harness(async ({ vite, render, click }) => {
  const { OfferModulePanel } = await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
  for (const kind of ['gifts', 'bundles']) {
    let current;
    function Form() {
      const [value, setValue] = React.useState(defaultOfferModule(kind)); current = value;
      return React.createElement(OfferModulePanel, { kind, value, onChange: setValue, tiers, locale: 'en', fetcher: fetch, currencyCode: 'USD', onDraftError() {} });
    }
    await render(Form, { key: kind });
    await click(document.querySelector('[aria-expanded]'));
    const primary = document.querySelector('[data-offer-settings-row="primary"]');
    assert.ok([...primary.querySelectorAll('button')].some(button => button.textContent === 'Add products'));
    assert.equal(primary.closest('[data-offer-settings-row="display"]'), null);
    assert.ok(primary.firstElementChild.querySelector('button'), 'Add products precedes the position or mode controls');
    assert.equal(primary.querySelectorAll('input[type="radio"]').length, 2);
    if (kind === 'bundles') {
      await click(primary.querySelectorAll('input[type="radio"]')[1]);
      assert.equal(current.selectionMode, 'multiple');
      await click(primary.querySelectorAll('input[type="radio"]')[0]);
      assert.equal(current.selectionMode, 'single');
    }
  }
}));

test('visibility and blur settings follow device selection while carousel remains in styles',()=>harness(async({vite,render,click,change})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
 for(const kind of ['gifts','bundles']){
  let current=defaultOfferModule(kind);current.style.mobile.layout.mode='carousel';current.style.desktop.lock={blurPx:8};current.style.mobile.lock={blurPx:11};
  function Form(){const [value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind,value,onChange:setValue,tiers,locale:'en',fetcher:fetch,currencyCode:'USD',onDraftError(){}});}
  await render(Form,{key:kind});await click(document.querySelector('[aria-expanded]'));
  const settings=document.querySelector('[data-offer-module-display]');
  const boxes=settings.querySelectorAll('input[type="checkbox"]');assert.equal(boxes.length,kind==='bundles'?4:3);
  assert.equal(boxes[boxes.length-2].hasAttribute('data-offer-hide-locked'),true);assert.equal(boxes[boxes.length-1].hasAttribute('data-offer-show-locked-info'),true);
  assert.equal(settings.querySelector('[role="switch"], [data-offer-carousel]'),null);
  const row=settings.querySelector('[data-offer-settings-row="locked-info"]');assert.equal(row.children.length,2);assert.equal(row.querySelector('input').type,'checkbox');assert.ok(row.querySelector('[data-offer-lock-blur]'));
  assert.equal(settings.querySelector('[data-offer-lock-blur]').value,'8');
  await click(boxes[boxes.length-2]);await click(boxes[boxes.length-1]);assert.equal(current.display.hideUntilUnlocked,true);assert.equal(current.display.showLockedProductInfo,true);assert.equal(current.display.showImage,true);assert.equal(settings.querySelector('[data-offer-lock-blur]'),null);
  await click(document.getElementById(`offer-${kind}-style-tab`));const style=document.querySelector('[role="tabpanel"]');assert.equal(style.querySelector('[data-offer-hide-locked], [data-offer-show-locked-info], [role="switch"]'),null);
  const carousel=style.querySelector('[data-offer-carousel]');assert.equal(carousel.type,'checkbox');assert.equal(carousel.checked,false);await click(carousel);assert.equal(current.style.desktop.layout.mode,'carousel');await click(carousel);assert.equal(current.style.desktop.layout.mode,'grid');assert.equal(current.style.mobile.layout.mode,'carousel');assert.equal(style.querySelector('[data-offer-lock-blur]'),null);
  await click(document.getElementById(`offer-${kind}-settings-tab`));await click(document.querySelector('[data-offer-show-locked-info]'));assert.equal(document.querySelector('[data-offer-lock-blur]').value,'8');await change(document.querySelector('[data-offer-lock-blur]'),'12');assert.equal(current.style.desktop.lock.blurPx,12);assert.equal(current.style.mobile.lock.blurPx,11);
  await click(document.querySelector('header [role="group"] button:last-child'));assert.equal(document.querySelector('[data-offer-lock-blur]').value,'11');assert.equal(current.display.hideUntilUnlocked,true);
 }
}));

test('gift label controls insert only the three supported variables and preserve merchant text',()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
 let current;
 const fetcher=async()=>new Response(JSON.stringify({products:[],missingIds:[]}));
 function Form(){const [value,setValue]=React.useState({...defaultOfferModule('gifts'),items:[{ruleId:'a',productId:'a',allowedVariantIds:[],quantity:1,label:'Special',labelPosition:'corner',showImage:true,discountType:'fixed_price',discountValue:0,trigger:{type:'tiers',tierIds:['gid:bar:two']}}]});current=value;return React.createElement(OfferModulePanel,{kind:'gifts',value,onChange:setValue,tiers,locale:'zh-Hans',fetcher,currencyCode:'USD',onDraftError(){}});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();
 assert.match(document.querySelector('[data-gift-label-token]').parentElement.parentElement.textContent,/标签文案/);
 const buttons=[...document.querySelectorAll('[data-gift-label-token]')];
 assert.equal(buttons.length,3);
 for(const button of buttons)await click(button);
 assert.equal(current.items[0].label,'Special {original_price} {price} {discount_text}');
 assert.deepEqual(buttons.map(button=>button.textContent),['原价','售价','优惠文案']);
}));
