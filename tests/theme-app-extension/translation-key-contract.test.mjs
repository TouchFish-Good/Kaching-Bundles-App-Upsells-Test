import test from 'node:test';
import assert from 'node:assert/strict';
import { offerCampaign, setupOffers } from './helpers/offer-fixture.mjs';

for (const themeVersion of ['2.1', '3.0']) test(`OS${themeVersion} tier tag and savings badge resolve editable wording and amount variables`, async () => {
  const campaign = offerCampaign();
  campaign.tiers = [{ tierId: 'tier', quantity: 2, discountType: 'percentage', discountValue: 1000, tag: '{discount_text} {saving_amount} {discount_value}', recommended: true }];
  campaign.widget = { showTierSavingsBadge: true };
  campaign.copy = { 'widget.tier_discount_text': 'TIER_WORD', 'widget.tier_savings_badge': '{discount_text}|{saving_amount}|{discount_value}' };
  const h = setupOffers({ campaign }); h.block.dataset.themeVersion = themeVersion;
  await h.theme.mountBlock(h.block);
  const header = h.block.querySelector('.qb-tier-header');
  assert.equal(header.querySelector('.qb-badge').textContent, 'TIER_WORD $2.00 10%');
  assert.equal(header.querySelector('.qb-tier-savings-badge').textContent, 'TIER_WORD|$2.00|10%');
  assert.doesNotMatch(header.textContent, /\{(discount_text|saving_amount|discount_value)\}/);
});

test('tier tags use selected market fixed amounts', async () => {
  const campaign = offerCampaign();
  campaign.marketId = 'market';
  campaign.tiers = [{ tierId: 'tier', quantity: 2, recommended: true, discountType: 'fixed_amount', discountValue: 100, marketOverrides: { market: { mode: 'specified_amount', amountMinor: 250, currencyCode: 'USD' } }, tag: '{discount_text} {saving_amount} {discount_value}' }];
  campaign.copy = { 'widget.tier_discount_text': 'WORD' };
  const h = setupOffers({ campaign }); await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelector('.qb-tier-header .qb-badge').textContent, 'WORD $5.00 $2.50');
});
