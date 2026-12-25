import test from 'node:test';
import assert from 'node:assert/strict';
import { setupOffers, offerCampaign, changeOfferSelection } from './helpers/offer-fixture.mjs';

test('native bundle selector follows main variant styles while retaining per-device overrides', async () => {
  const campaign = offerCampaign();
  campaign.bundles.style.desktop.colors = { variant: '#123456' };
  campaign.bundles.style.desktop.typography = { variant: { sizePx: 19, weight: 500 } };
  const h = setupOffers({ campaign, mobile: true });
  await h.theme.mountBlock(h.block);
  const section = () => h.block.querySelector('[data-offer-module="bundles"]');
  assert.equal(section().style.getPropertyValue('--qb-offer-variant-color'), 'var(--qb-variant-value, #262626)');
  assert.equal(section().style.getPropertyValue('--qb-offer-variant-size'), 'var(--qb-variant-value-size, 12px)');
  assert.equal(section().style.getPropertyValue('--qb-offer-variant-weight'), 'var(--qb-variant-value-weight, 700)');
  h.resize();
  assert.equal(section().style.getPropertyValue('--qb-offer-variant-color'), '#123456');
  assert.equal(section().style.getPropertyValue('--qb-offer-variant-size'), '19px');
  assert.equal(section().style.getPropertyValue('--qb-offer-variant-weight'), '500');
});

test('native bundle receipt sale shares card legacy color fallback after device switches', async () => {
  const campaign = offerCampaign();
  campaign.bundles.style.desktop.colors = { text: '#176b8f' };
  campaign.bundles.style.mobile.colors = { text: '#8f176b' };
  const h = setupOffers({ campaign });
  await h.theme.mountBlock(h.block); changeOfferSelection(h, 'c');
  const row = () => h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"]');
  assert.equal(row().style.getPropertyValue('--qb-offer-receipt-bundle-price-color'), '#176b8f');
  h.resize();
  assert.equal(row().style.getPropertyValue('--qb-offer-receipt-bundle-price-color'), '#8f176b');
});
