import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { defaultOfferModule } from '../../shared/offer-core.mjs';

let vite, OfferPreview, OfferReceipt;
before(async () => {
  vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  ({ OfferPreview, OfferReceipt } = await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx'));
});
after(async () => { await vite?.close(); });
function propsFor(kind = 'bundles') {
  const module = defaultOfferModule(kind);
  module.enabled = true;
  const variant = { id: 'v', title: 'S', available: true, price: { amountMinor: 2000, currencyCode: 'USD', currencyDecimals: 2 } };
  const rule = { ruleId: 'r', displayOrder: 0, productId: 'p', quantity: 1, allowedVariantIds: ['v'], label: 'Save', discountType: 'percentage', discountValue: 5000, trigger: { type: 'quantity', operator: 'gte', quantity: 1 } };
  module.items = [rule];
  return { device: 'mobile', locale: 'en', translations: {}, tiers: [{ tierId: 't', quantity: 1 }], onUnlock() {}, mainTotal: 1000, mainReady: true, currencyCode: 'USD', selection: { groups: [{ kind, module, cards: [{ rule, product: { title: 'Product' }, included: true, checked: true, eligible: true, ready: true, selectable: true, original: 2000, savings: 1000, potentialSavings: 1000, options: [variant], selected: [variant], count: 1 }] }] } };
}
function render(Component, props) { return new JSDOM(renderToStaticMarkup(React.createElement(Component, props))).window.document; }

test('bundle variant defaults inherit the main selector without replacing saved mobile overrides', () => {
  const props = propsFor();
  let section = render(OfferPreview, props).querySelector('[data-offer-kind="bundles"]');
  assert.equal(section.style.getPropertyValue('--offer-variant-color'), 'var(--variant-value-color, #262626)');
  assert.equal(section.style.getPropertyValue('--offer-variant-size'), 'var(--variant-value-size, 12px)');
  assert.equal(section.style.getPropertyValue('--offer-variant-weight'), 'var(--variant-value-weight, 700)');
  props.selection.groups[0].module.style.mobile.colors = { variant: '#123456' };
  props.selection.groups[0].module.style.mobile.typography = { variant: { sizePx: 19, weight: 500 } };
  section = render(OfferPreview, props).querySelector('[data-offer-kind="bundles"]');
  assert.equal(section.style.getPropertyValue('--offer-variant-color'), '#123456');
  assert.equal(section.style.getPropertyValue('--offer-variant-size'), '19px');
  assert.equal(section.style.getPropertyValue('--offer-variant-weight'), '500');
  const gift = render(OfferPreview, propsFor('gifts')).querySelector('[data-offer-kind="gifts"]');
  assert.equal(gift.style.getPropertyValue('--offer-variant-size'), '13px');
  assert.equal(gift.style.getPropertyValue('--offer-variant-weight'), '400');
});

test('bundle receipt sale keeps the same legacy text fallback as its card on both devices', () => {
  const props = propsFor();
  const module = props.selection.groups[0].module;
  module.style.desktop.colors = { text: '#176b8f' };
  module.style.mobile.colors = { text: '#8f176b' };
  for (const [device, color] of [['desktop', 'rgb(23, 107, 143)'], ['mobile', 'rgb(143, 23, 107)']]) {
    const row = render(OfferReceipt, { ...props, device });
    assert.equal(row.querySelector('[data-offer-receipt-sale]').style.color, color);
  }
  module.style.mobile.colors.price = '#123456';
  assert.equal(render(OfferReceipt, props).querySelector('[data-offer-receipt-sale]').style.color, 'rgb(18, 52, 86)');
});


test('bundle discounted price and savings share a group separate from the original price', () => {
  const props = propsFor();
  for (const showSavings of [true, false]) {
    props.selection.groups[0].module.display.showSavings = showSavings;
    const document = render(OfferPreview, props);
    const row = document.querySelector('[data-offer-price-row]');
    const sale = row.querySelector('[data-offer-discounted]');
    const savings = row.querySelector('[data-offer-savings]');
    assert.equal(sale.parentElement.tagName, 'DIV');
    assert.notEqual(sale.parentElement, row);
    if (showSavings) assert.equal(savings.parentElement, sale.parentElement);
    else assert.equal(savings, null);
    assert.equal(row.querySelector('del').parentElement, row);
    assert.equal(row.firstElementChild.textContent, showSavings ? '$10.00Save $10.00' : '$10.00');
  }
});
