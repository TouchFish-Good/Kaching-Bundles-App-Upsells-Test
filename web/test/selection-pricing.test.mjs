import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
});
test('preview matches tier units and item allocations', async () => {
  try {
    const { StorefrontWidget: Widget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    const { defaultCampaignWidgetConfig } = await vite.ssrLoadModule('/src/prototype/widget-config.ts');

    const product = {
      id: 'test',
      title: 'Test',
      optionNames: ['Size'],
      variants: [
        {
          id: 'v-main',
          price: 10,
          compareAtPrice: null,
          available: true,
          inventory: 20,
          options: [{ name: 'Size', value: 'S' }],
        },
      ],
    };
    const campaignConfig = {
      ...defaultCampaignWidgetConfig(),
      showPriceSummary: true,
      showCartVariantDetails: true,
    };
    const base = {
      offerCurrencyCode: 'USD',
      device: 'desktop',
      accent: '#111',
      locale: 'en',
      compact: true,
      previewOnly: true,
      notify() {},
      campaignProduct: product,
      campaignConfig,
      config: {
        allowMixed: true,
        showSelectors: true,
        selectorStyle: 'Dropdown',
        imageTileSize: 48,
        imageTileRadius: 5,
        showImageColorValue: true,
        widgetFontSize: 14,
        showStock: false,
        showPricing: true,
      },
    };

    for (const [type, value, expected, tag] of [
      ['percentage', 20, '$24.00', 'Save 20%'],
      ['bundle_fixed_amount', 600, '$24.00'],
      ['bundle_fixed_price', 1800, '$18.00'],
    ]) {
      const tier = {
        tierId: 'a',
        quantity: 3,
        label: 'Trio',
        discountType: type,
        discountValue: value,
        discountPercent: type === 'percentage' ? value : 0,
        tag: 'Save {discount_value}',
        recommended: true,
      };
      const d = new JSDOM(renderToStaticMarkup(React.createElement(Widget, { ...base, tiers: [tier] })))
        .window.document;
      if (tag) assert.equal(d.querySelector('[class*="tierTag"]').textContent, tag);
      assert.equal(d.querySelector('[class*="summarySalePrice"]').textContent, expected);
      assert.equal(
        d.querySelector('[class*="stockState"] b').textContent,
        expected === '$18.00' ? '$6.00' : '$8.00',
      );
    }

    const { allocateTierPrices } = await vite.ssrLoadModule('/src/prototype/tier-pricing.ts');
    assert.deepEqual(
      allocateTierPrices([0, 1000, 2000], { discountType: 'bundle_fixed_price', discountValue: 1000 }, 1000),
      [0, 334, 666],
    );
    const { chooseManualOptions } = await vite.ssrLoadModule('/src/prototype/slot-selection.ts');
    const variants = [
      { options: { Color: 'Black', Size: 'S' } },
      { options: { Color: 'Black', Size: 'M' } },
      { options: { Color: 'White', Size: 'L' } },
    ];
    const choose = (slot, patch) => chooseManualOptions(slot, patch, variants, ['Color', 'Size']);
    assert.deepEqual(choose(null, { Color: 'Black' }), { Color: 'Black' });
    assert.deepEqual(choose({ Color: 'Black', Size: 'S' }, { Color: 'White' }), { Color: 'White' });
    assert.deepEqual(choose({ Size: 'M' }, { Color: 'Black' }), { Color: 'Black', Size: 'M' });
  } finally {
    await vite.close();
  }
});
