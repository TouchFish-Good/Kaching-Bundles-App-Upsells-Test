import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

test('receipt prefers real options, hides default titles and honors custom translations', async () => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom' });
  try {
    const { OfferReceipt } = await vite.ssrLoadModule('/src/prototype/OfferPreview.tsx');
    const render = (variant, translations = {}) => {
      const groups = ['gifts', 'bundles'].map(kind => ({
        kind, module: { style: { desktop: {} } },
        cards: [{
          included: true, rule: { ruleId: kind }, product: { title: 'Travel bag' },
          selected: [variant], original: 2000, savings: 1000,
        }],
      }));
      const html = renderToStaticMarkup(React.createElement(OfferReceipt, {
        selection: { groups }, locale: 'en', currencyCode: 'USD', translations,
      }));
      return new JSDOM(html).window.document;
    };
    const doc = render({ id: 'sku', title: 'Default Title', options: [{ value: 'Black' }, { value: 'L' }] });
    assert.deepEqual([...doc.querySelectorAll('[data-receipt-variant]')].map(el => el.textContent), ['Black / L', 'Black / L × 1']);
    assert.equal(doc.querySelector('[data-offer-receipt-sale]').textContent, '$10.00');
    for (const title of ['Default Title', '', 'sku']) {
      const empty = render({ id: 'sku', title });
      assert.equal(empty.querySelector('[data-receipt-variant]'), null);
      assert.equal(empty.querySelector('[data-offer-receipt-kind="bundles"] > span').textContent, 'Bundled products · Travel bag × 1');
    }
    const custom = render({ id: 'sku', title: 'Large' }, {
      'widget.gifts.cart_label': '{variant_name} · {product_title}',
      'widget.bundles.cart_label': 'Extra {product_title}',
    });
    assert.match(custom.body.textContent, /Large · Travel bagExtra Travel bag × 1/);
  } finally { await vite.close(); }
});
