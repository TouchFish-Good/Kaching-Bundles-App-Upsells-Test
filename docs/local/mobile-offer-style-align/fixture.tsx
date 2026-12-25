import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { StorefrontWidget } from '../../../web/src/prototype/StorefrontWidget';
import { OfferStyleEditor } from '../../../web/src/prototype/OfferStyleEditor';
import { defaultCampaignWidgetConfig } from '../../../web/src/prototype/widget-config';

const params = new URLSearchParams(location.search);
const campaign = await fetch('/data.json' + location.search).then(response => response.json());
const device = params.get('device') === 'desktop' ? 'desktop' : 'mobile';
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" rx="8" fill="#ccc"/></svg>');
const products = ['gifts', 'bundles'].flatMap(kind => campaign[kind].items.map(rule => ({
  id: rule.productId, title: 'Product ' + rule.ruleId, available: true, identityVerified: true, imageUrl: image,
  variants: rule.allowedVariantIds.map((id, i) => ({ id, title: i ? 'L' : 'S', available: true, availability: 'available', imageUrl: image, price: params.has('unready') && i === 0 ? null : { amountMinor: (i + 1) * 2000, currencyCode: 'USD', currencyDecimals: 2 } })),
})));
const mainProduct = { id: 'main', title: 'Main product', optionNames: ['Size'], variants: [{ id: 'v-main', title: 'S', options: [{ name: 'Size', value: 'S' }], price: 10, available: true }] };
const defaults = defaultCampaignWidgetConfig();
const source = device === 'mobile' ? campaign.widget.mobile : campaign.widget;
const widget = { ...defaults, ...source, colors: { ...defaults.colors, ...source.colors }, typography: { ...defaults.typography, ...source.typography } };
function Fixture() {
  const [bundles, setBundles] = useState(campaign.bundles);
  return <main style={{ width: Number(params.get('width') || 342), maxWidth: '100%', margin: '24px auto', fontFamily: 'Arial,sans-serif' }}>
    <p>Actual StorefrontWidget · {device}</p>
    <StorefrontWidget device={device} accent="#171717" locale="en" previewOnly compact autoSelectPreviewVariant
      notify={() => {}} campaignProduct={mainProduct} campaignConfig={widget} tiers={campaign.tiers.map(tier => ({ ...tier, label: `${tier.quantity} items`, discountPercent: 0 }))}
      gifts={campaign.gifts} bundles={bundles} offerCurrencyCode="USD" offerPreview={{ state: 'ready', products }}
      config={{ allowMixed: true, showSelectors: true, selectorStyle: 'Dropdown', imageTileSize: 48, imageTileRadius: 6, showImageColorValue: false, widgetFontSize: 14, showStock: false, showPricing: true }} />
    <section data-audit-editor>
      <label><input type="checkbox" checked={bundles.display.showSavings} onChange={event => setBundles({ ...bundles, display: { ...bundles.display, showSavings: event.target.checked } })} />Show bundle savings</label>
      <OfferStyleEditor value={bundles.style[device]} kind="bundles" locale="en" showSavings={bundles.display.showSavings} onChange={value => setBundles({ ...bundles, style: { ...bundles.style, [device]: value } })} />
    </section>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
