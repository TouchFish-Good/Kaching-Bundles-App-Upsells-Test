import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { offerCampaign, offerMarkup } from './helpers/offer-fixture.mjs';
import { os21Context, renderOs21 } from './helpers/os21-fixture.mjs';

const assets = new URL('../../theme-app-extension/public/', import.meta.url);
const script = readFileSync(new URL('app-block.js', assets), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const response = () => ({ ok: true, json: async () => ({ version: 2, clientFeatures: 'gift-bundles-v1', campaign: offerCampaign() }) });
function mount(html, { production, pending, cartPending } = {}) {
  const { document, window } = parseHTML('<html><body>' + html + '</body></html>');
  const queries = [], adds = [];
  const host = { document, MutationObserver: window.MutationObserver, Event: window.Event,
    fetch: async (url, init) => {
      if (url === '/cart/add') {
        adds.push(JSON.parse(init.body).items.map(row => row.id));
        return cartPending || { ok: false, status: 422 };
      }
      if (url.startsWith('/')) return { ok: true, json: async () => ({ items: [] }) };
      queries.push(new URL(url));
      return queries.length === 1 && pending ? pending : response();
    } };
  if (production) host.QuantityBreaksTheme = production;
  const run = () => vm.runInNewContext(script, { globalThis: host, URL, Intl, console, setTimeout, clearTimeout });
  run();
  return { host, document, queries, adds, run };
}

test('test asset neither starts the production runtime nor requests its product', async () => {
  const production = { start() { throw Error('production runtime was invoked'); } };
  const foreign = '<div class="quantity-breaks-app-block" data-shop="foreign" data-product-id="foreign" hidden><span data-variant-id="foreign-v" data-price="100" data-available="true"></span></div>';
  for (const existing of [undefined, production]) {
    const { host, document, queries, run } = mount(foreign + offerMarkup(), { production: existing });
    await flush();
    run();
    await flush();
    assert.deepEqual(queries.map(url => [url.host, url.searchParams.get('shop')]), [['app-test.vswwy.cn', 'test']]);
    assert.equal(host.QuantityBreaksTheme, existing);
    assert.ok(document.querySelector('.quantity-breaks-app-block').hidden);
    assert.ok(document.querySelector('[data-qb-test-block] .qb-add'));
  }
});

for (const legacy of [false, true]) {
  const markup = legacy ? renderOs21() : offerMarkup();
  test((legacy ? '2.1' : '3.0') + ' blocks a synchronous stale add, then reads only the replacement catalogue', async () => {
    const { document, queries, adds } = mount(markup);
    await flush();
    const block = document.querySelector('[data-product-id]');
    const staleButton = block.querySelector('[data-add-bundle]');
    assert.ok(staleButton);
    block.dataset.productId = 'second';
    block.dataset.productHandle = 'new-product';
    staleButton.click();
    await flush();
    assert.deepEqual(adds, []);
    assert.ok(block.hidden);
    assert.equal(queries.length, 1);
    const next = structuredClone(os21Context);
    Object.assign(next.product, { id: 'second', handle: 'new-product' });
    next.product.variants[0].id = 'v-second';
    const nextMarkup = legacy ? renderOs21(next) : offerMarkup().replaceAll('data-product-id="main"', 'data-product-id="second"').replaceAll('main-handle', 'new-product').replace('v-main', 'v-second');
    block.innerHTML = parseHTML(nextMarkup).document.querySelector('[data-product-id]').innerHTML;
    await flush();
    assert.equal(queries.length, 2);
    assert.equal(queries[1].searchParams.get('productId'), 'second');
    staleButton.click();
    block.querySelector('[data-add-bundle]').click();
    await flush();
    assert.equal(adds.length, 1);
    assert.equal(adds[0][0], 'v-second');
  });
}

test('in-flight previous catalogue cannot be mounted under a different shop or overwrite its response', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const { document, queries, adds } = mount(renderOs21(), { pending });
  const block = document.querySelector('[data-product-id]');
  block.dataset.shopId = '123';
  await flush();
  assert.equal(queries.length, 1);
  const next = structuredClone(os21Context);
  next.shop.id = '123';
  next.product.variants[0].id = 'new-shop-sku';
  block.innerHTML = parseHTML(renderOs21(next)).document.querySelector('[data-product-id]').innerHTML;
  await flush();
  resolve(response());
  await flush();
  assert.equal(queries.length, 2);
  assert.equal(queries[1].searchParams.get('shopId'), '123');
  block.querySelector('[data-add-bundle]').click();
  await flush();
  assert.deepEqual(adds, [['new-shop-sku']]);
});

test('price and summary CSS leave unrelated theme elements untouched on desktop and mobile', () => {
  const css = readFileSync(new URL('app-block.css', assets), 'utf8');
  const { document } = parseHTML('<style>' + css + '</style><footer><b class="qb-product-price"></b><del class="qb-product-original"></del><div class="qb-summary-row"><span class="qb-original"></span></div></footer>');
  function check(rules) {
    for (const rule of rules) {
      if (rule.cssRules) check(rule.cssRules);
      if (rule.selectorText && /qb-(product-price|product-original|summary-row)/.test(rule.selectorText)) {
        assert.equal(!!document.querySelector(rule.selectorText), false, rule.selectorText);
      }
    }
  }
  check(document.querySelector('style').sheet.cssRules);
});

test('replacing a catalogue for the same product keeps the add locked until its result arrives', async () => {
  let resolve;
  const cartPending = new Promise(done => { resolve = done; });
  const { document, adds } = mount(offerMarkup(), { cartPending });
  await flush();
  const block = document.querySelector('[data-qb-test-block]');
  block.querySelector('[data-add-bundle]').click();
  await flush();
  block.innerHTML = parseHTML(offerMarkup()).document.querySelector('[data-qb-test-block]').innerHTML;
  await flush();
  assert.equal(block.querySelector('[data-add-bundle]').disabled, true);
  resolve({ ok: false, status: 422 });
  await flush();
  assert.equal(adds.length, 1);
  assert.equal(block.querySelector('[data-add-bundle]').disabled, false);
});

test('removing the test root attribute immediately prevents the old controller from adding', async () => {
  const { document, adds } = mount(offerMarkup());
  await flush();
  const block = document.querySelector('[data-qb-test-block]');
  block.removeAttribute('data-qb-test-block');
  block.querySelector('[data-add-bundle]').click();
  await flush();
  assert.deepEqual(adds, []);
});
