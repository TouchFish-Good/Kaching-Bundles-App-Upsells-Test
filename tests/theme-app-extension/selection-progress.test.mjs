import assert from 'node:assert/strict';
import test from 'node:test';
import { changeOfferSelection, offerCampaign, setupOffers } from './helpers/offer-fixture.mjs';

function fixture(mobile = false) {
  const campaign = offerCampaign();
  campaign.widget = { variants: { defaultSelection: 'none' } };
  campaign.tiers = [{ tierId: 'three', quantity: 3, discountType: 'percentage', discountValue: 2000, tag: 'Save {discount_value}' }];
  return setupOffers({ campaign, mobile });
}

for (const mobile of [false, true]) test('main progress excludes gifts and preserves an early bundle choice on ' + (mobile ? 'mobile' : 'desktop'), async () => {
  const h = fixture(mobile);
  const { block, theme, window } = h;
  block.dataset.locale = 'ja';
  block.querySelector('[data-offer-native-catalog]').dataset.locale = 'ja';
  block.insertAdjacentHTML('beforeend', '<span data-qb-copy="widget.choose_option">オプションを選択</span>');
  await theme.mountBlock(block);
  const button = block.querySelector('.qb-add');
  const pick = index => {
    const field = block.querySelector('select[data-slot-index="' + index + '"]');
    field.querySelector('option[value="S"]').selected = true;
    field.dispatchEvent(new window.Event('change'));
  };
  assert.equal(button.textContent, 'オプションを選択（0/3）');
  assert.equal(block.querySelector('.qb-summary').hidden, false);
  assert.equal(block.querySelectorAll('.qb-offer-receipt').length, 2);
  assert.equal(block.querySelector('.qb-badge')?.textContent, 'Save 20%');
  changeOfferSelection(h, 'c');
  pick(2);
  assert.equal(button.textContent, 'オプションを選択（1/3）');
  assert.equal(button.disabled, true);
  assert.equal(block.querySelector('.qb-summary').hidden, false);
  assert.equal(block.querySelector('.qb-product-row').textContent, 'S × 1$10.00');
  assert.equal(block.querySelectorAll('.qb-offer-receipt').length, 3);
  assert.equal(block.querySelector('.qb-checkout-note').hidden, true);
  pick(0);
  assert.equal(block.querySelector('.qb-product-row').textContent, 'S × 2$20.00');
  assert.equal(block.querySelector('.qb-product-row del'), null);
  assert.equal(block.querySelector('.qb-original').parentElement.hidden, true);
  assert.equal(button.getAttribute('aria-label'), 'オプションを選択（2/3）');
  pick(1);
  assert.equal(button.disabled, false);
  assert.equal(block.querySelector('.qb-product-price').textContent, '$24.00');
  assert.equal(block.querySelectorAll('.qb-offer-receipt').length, 3);
  assert.equal(block.querySelector('.qb-total').textContent, '$34.00');
  assert.equal(button.textContent, 'Add 6 to cart · $34.00');
  assert.equal(h.calls.length, 1);
});

test('a product without option controls does not require manual input', async () => {
  const { block, theme } = fixture();
  block.querySelector('[data-product-option]').remove();
  await theme.mountBlock(block);
  assert.equal(block.querySelector('.qb-add').disabled, false);
  assert.equal(block.querySelector('.qb-product-price').textContent, '$24.00');
});

test('an unfinished single SKU remains selectable if mobile hides controls', async () => {
  const campaign = offerCampaign();
  campaign.widget = { variants: { defaultSelection: 'none' }, mobile: { variants: { showSelectors: false } } };
  const h = setupOffers({ campaign });
  await h.theme.mountBlock(h.block);
  h.resize();
  assert.ok(h.block.querySelector('select[data-slot-index="0"]'));
  assert.equal(h.block.querySelector('.qb-add').disabled, true);
});
