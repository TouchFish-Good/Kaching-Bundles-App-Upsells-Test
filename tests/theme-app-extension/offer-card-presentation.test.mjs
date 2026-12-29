import test from 'node:test';
import assert from 'node:assert/strict';
import { setupOffers, offerCampaign, offerMarkup, changeOfferSelection } from './helpers/offer-fixture.mjs';

// The selected variant must supply the card image; CDN URLs without a scheme
// must not disappear, and an image-less variant must not retain a sibling image.
test('gift and bundle images follow variant selection including protocol-relative CDN URLs', async () => {
  for (const id of ['a', 'c']) {
    const h = setupOffers();
    h.block.querySelector(`[data-offer-variant="v-${id}"]`).dataset.image = `https://cdn.example.com/${id}-small.jpg`;
    h.block.querySelector(`[data-offer-variant="v-${id}-2"]`).dataset.image = `//cdn.example.com/${id}-large.jpg`;
    await h.theme.mountBlock(h.block);
    if (id === "c") changeOfferSelection(h, id);
    const card = () => h.block.querySelector(`[data-offer-rule="${id}"]`);
    assert.equal(card().querySelector('img')?.getAttribute('src'), `https://cdn.example.com/${id}-small.jpg`);
    const select = card().querySelector('select');
    Array.from(select.options).forEach(option => option.selected = option.value === `v-${id}-2`);
    select.dispatchEvent(new h.window.Event('change'));
    assert.equal(card().querySelector('img')?.getAttribute('src'), `https://cdn.example.com/${id}-large.jpg`);
    assert.equal(card().querySelector('select').value, `v-${id}-2`);
    h.resize();
    assert.equal(card().querySelector('img')?.getAttribute('src'), `https://cdn.example.com/${id}-large.jpg`);
  }
});

test('image-less selected offers use their own product image and respect hidden-image settings', async () => {
  const h = setupOffers();
  for (const id of ['a', 'c']) {
    h.block.querySelector(`[data-offer-product="p-${id}"]`).dataset.image = `//cdn.example.com/${id}-product.jpg`;
    h.block.querySelector(`[data-offer-variant="v-${id}"]`).dataset.image = `https://cdn.example.com/${id}-small.jpg`;
  }
  await h.theme.mountBlock(h.block);
  for (const id of ['a', 'c']) {
    if (id === "c") changeOfferSelection(h, id);
    const select = h.block.querySelector(`[data-offer-rule="${id}"] select`);
    Array.from(select.options).forEach(option => option.selected = option.value === `v-${id}-2`);
    select.dispatchEvent(new h.window.Event('change'));
    assert.equal(h.block.querySelector(`[data-offer-rule="${id}"] img`)?.getAttribute('src'), `https://cdn.example.com/${id}-product.jpg`);
  }
  const campaign = offerCampaign();
  campaign.gifts.display.showImage = false;
  const hidden = setupOffers({ campaign });
  hidden.block.querySelector('[data-offer-product="p-a"]').dataset.image = 'https://cdn.example.com/product.jpg';
  hidden.block.querySelector('[data-offer-variant="v-a"]').dataset.image = 'https://cdn.example.com/variant.jpg';
  await hidden.theme.mountBlock(hidden.block);
  assert.equal(hidden.block.querySelector('[data-offer-rule="a"] img'), null);
});

function lockedCampaign() {
  const campaign = offerCampaign();
  campaign.bundles.items[0].trigger.quantity = 5;
  campaign.bundles.items[0].label = 'Best value';
  campaign.gifts.items[0].trigger.quantity = 5;
  campaign.tiers.push({ tierId: 't6', quantity: 6, discountType: 'none' });
  return campaign;
}

test('locked native card displays the reachable discount without adding it to the current quote', async () => {
  const h = setupOffers({ campaign: lockedCampaign() });
  await h.theme.mountBlock(h.block);
  const card = h.block.querySelector('[data-offer-rule="c"]');
  assert.equal(card.querySelector('.qb-offer-label')?.textContent, 'Best value');
  assert.equal(card.querySelector('.qb-offer-prices b')?.textContent, '$10.00');
  assert.equal(card.querySelector('.qb-offer-prices del')?.textContent, '$20.00');
  assert.equal(card.querySelector('.qb-offer-savings')?.textContent, 'Save $10.00');
  assert.equal(card.dataset.included, 'false');
  assert.equal(h.block.querySelector('[data-bundle-total]').textContent, '$40.00');
});

test('native lock overlay omits status text and unlocks the reachable tier with the bundle selected', async () => {
  const h = setupOffers({ campaign: lockedCampaign() });
  await h.theme.mountBlock(h.block);
  const card = () => h.block.querySelector('[data-offer-rule="c"]');
  const overlay = card().querySelector('button.qb-offer-lock');
  assert.ok(overlay);
  assert.equal(overlay.textContent, '');
  assert.match(overlay.getAttribute('aria-label'), /6/);
  assert.doesNotMatch(card().querySelector('.qb-offer-select').textContent, /Unlock|6/);
  assert.equal(!!card().querySelector('select'), false);
  assert.doesNotMatch(card().textContent, /Choose an option|#1/);
  overlay.click();
  assert.equal(card().querySelector('select').getAttribute('aria-label'), 'Choose an option 1');
  assert.equal(h.block.querySelector('[data-tier-id="t6"] .qb-tier-header').getAttribute('aria-pressed'), 'true');
  assert.equal(card().querySelector('[data-offer-select]').checked, true);
  assert.equal(card().querySelector('.qb-offer-lock'), null);
  changeOfferSelection(h, 'c');
  assert.equal(card().dataset.included, 'false');
});

test('native gift lock overlay unlocks an automatic gift with no cancellation control', async () => {
  const h = setupOffers({ campaign: lockedCampaign() });
  await h.theme.mountBlock(h.block);
  const overlay = h.block.querySelector('[data-offer-rule="a"] .qb-offer-lock');
  assert.ok(overlay);
  overlay.click();
  const gift = h.block.querySelector('[data-offer-rule="a"]');
  assert.equal(gift.dataset.included, 'true');
  assert.equal(gift.querySelector('[data-offer-select]'), null);
  assert.equal(gift.querySelector('button'), null);
});

test('native lock cannot turn unknown prices into a selectable or advertised offer', async () => {
  const campaign = lockedCampaign();
  const h = setupOffers({ campaign, markup: offerMarkup(campaign).replaceAll('data-price="2000"', 'data-price=""').replaceAll('data-price="4000"', 'data-price=""') });
  await h.theme.mountBlock(h.block);
  const card = h.block.querySelector('[data-offer-rule="c"]');
  assert.equal(card.querySelector('.qb-offer-lock')?.disabled, false);
  card.querySelector('.qb-offer-lock').click();
  const unlocked = h.block.querySelector('[data-offer-rule="c"]');
  assert.equal(unlocked.dataset.included, 'false');
  assert.equal(unlocked.querySelector('[data-offer-select]').disabled, true);
  assert.equal(card.querySelector('.qb-offer-prices'), null);
  assert.equal(card.querySelector('.qb-offer-savings'), null);
  assert.equal(card.dataset.included, 'false');
});

test('native carousel remeasures mounted bounds and makes room for a tall corner badge', async () => {
  const pending = new Map();
  let timerId = 0;
  const campaign = offerCampaign();
  campaign.bundles.style.desktop.layout.mode = 'carousel';
  campaign.bundles.items[0].label = 'A long configured promotional badge';
  const h = setupOffers({ campaign, timers: {
    setTimeout(fn) { pending.set(++timerId, fn); return timerId; },
    clearTimeout(id) { pending.delete(id); },
  } });
  await h.theme.mountBlock(h.block);
  const section = h.block.querySelector('[data-offer-module="bundles"]');
  const grid = section.querySelector('.qb-offer-grid');
  Object.defineProperties(grid, { clientWidth: { value: 300 }, scrollWidth: { value: 900 }, scrollLeft: { value: 0, writable: true } });
  section.querySelector('.qb-offer-label').getBoundingClientRect = () => ({ height: 80 });
  for (const fn of [...pending.values()]) fn();
  const buttons = section.querySelectorAll('.qb-offer-nav button');
  assert.equal(buttons[0].disabled, true);
  assert.equal(buttons[1].disabled, false);
  assert.ok(parseFloat(grid.style.getPropertyValue('--qb-offer-badge-clearance')) >= 40);
  grid.scrollLeft = 600;
  grid.dispatchEvent(new h.window.Event('scroll'));
  assert.equal(buttons[0].disabled, false);
  assert.equal(buttons[1].disabled, true);
});

test('empty offer titles omit the whole native heading without hiding cards', async () => {
 for (const title of ['', '   ']) {
  const campaign=offerCampaign();campaign.offerTitles={gifts:title,bundles:title};
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  assert.equal(h.block.querySelector('.qb-offer-heading'),null);
  assert.ok(h.block.querySelector('[data-offer-rule="a"]'));
  assert.ok(h.block.querySelector('[data-offer-rule="c"]'));
 }
});

test('native legacy lock translation stays hidden while retaining unlock control',async()=>{
 const campaign=lockedCampaign();campaign.copy={'widget.offer_locked':'Locked55'};
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const lock=h.block.querySelector('[data-offer-rule="c"] .qb-offer-lock');
 assert.ok(lock);assert.ok(lock.querySelector('svg'));assert.equal(!!lock.querySelector('span'),false);
});

test('native offer receipt labels use saved translations and omit blank labels',async()=>{
 const campaign=offerCampaign();campaign.copy={'widget.gifts.cart_label':'Bonus','widget.bundles.cart_label':'Extras'};
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 changeOfferSelection(h,'c');
 assert.equal(h.block.querySelector('.qb-offer-receipt[data-offer-role="gift"] span').textContent,'Bonus');
 assert.equal(h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"] span').textContent,'Extras × 1');
 const blank=offerCampaign();blank.copy={'widget.gifts.cart_label':'','widget.bundles.cart_label':' '};
 const b=setupOffers({campaign:blank});await b.theme.mountBlock(b.block);
 changeOfferSelection(b,'c');
 assert.equal(b.block.querySelector('.qb-offer-receipt[data-offer-role="gift"] span').textContent,'');
 assert.equal(b.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"] span').textContent,' × 1');
});

test('native receipt templates interpolate variants independently from product names and quantity',async()=>{
 const campaign=offerCampaign();campaign.copy={'widget.gifts.cart_label':'🎁 {product_title} {variant_name}','widget.bundles.cart_label':'{variant_name} {product_title} ✨'};
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);changeOfferSelection(h,'c');
 const gift=h.block.querySelector('.qb-offer-receipt[data-offer-role="gift"]');
 const bundle=h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"]');
 assert.match(gift.textContent,/🎁 Product a S/);
 assert.match(bundle.textContent,/S Product c ✨ × 1/);
 assert.doesNotMatch(gift.textContent+bundle.textContent,/\{variant_name\}/);
});

test('native receipts retain bundle prices and omit gift savings with historical styles on both devices',async()=>{
 const campaign=offerCampaign();
 campaign.gifts.style.desktop.colors={receiptSavings:'#123456'};campaign.gifts.style.desktop.typography={receiptSavings:{sizePx:19,weight:800}};
 campaign.gifts.style.mobile.colors={receiptSavings:'#654321'};campaign.gifts.style.mobile.typography={receiptSavings:{sizePx:15,weight:500}};
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);changeOfferSelection(h,'c');
 const row=()=>h.block.querySelector('.qb-offer-receipt[data-offer-role="gift"]');
 assert.equal(Boolean(row().querySelector('.qb-offer-receipt-savings')),false);
 assert.match(row().textContent,/Product a/);
 const bundle=h.block.querySelector('.qb-offer-receipt[data-offer-role="bundle"]');
 assert.equal(bundle.querySelector('.qb-product-price').textContent,'$10.00');
 assert.equal(bundle.querySelector('.qb-product-original').textContent,'$20.00');
 h.resize();
 assert.equal(Boolean(row().querySelector('.qb-offer-receipt-savings')),false);
 assert.match(row().textContent,/Product a/);
});

// Catches literal tokens and stale prices after a variant changes.
test('gift badge templates use the current variant prices and merchant discount wording', async () => {
  const campaign = offerCampaign();
  campaign.copy = {'widget.gifts.discount_text': '优惠'};
  campaign.gifts.items[0].label = '{discount_text} {original_price} / {price}';
  const h = setupOffers({campaign});
  h.block.querySelector('[data-offer-variant="v-a"]').dataset.compareAtPrice = '3000';
  h.block.querySelector('[data-offer-variant="v-a-2"]').dataset.compareAtPrice = '6000';
  await h.theme.mountBlock(h.block);
  const badge = () => h.block.querySelector('[data-offer-rule="a"] .qb-offer-label');
  assert.equal(badge().textContent, '优惠 $30.00 / $20.00');
  assert.deepEqual([...badge().querySelectorAll('del')].map(node => node.textContent), ['$30.00', '$20.00']);
  const select = h.block.querySelector('[data-offer-rule="a"] select');
  Array.from(select.options).forEach(option => option.selected = option.value === 'v-a-2');
  select.dispatchEvent(new h.window.Event('change'));
  assert.equal(badge().textContent, '优惠 $60.00 / $40.00');
  assert.deepEqual([...badge().querySelectorAll('del')].map(node => node.textContent), ['$60.00', '$40.00']);
});

test('gift badges strike only price variables and keep merchant markup and translated tokens literal', async () => {
  const campaign = offerCampaign();
  campaign.copy = {'widget.gifts.discount_text': '<b>Free</b> {price}'};
  campaign.gifts.items[0].label = '<img src=x> {discount_text} {price} / {price}';
  const h = setupOffers({campaign});
  await h.theme.mountBlock(h.block);
  const badge = h.block.querySelector('[data-offer-rule="a"] .qb-offer-label');
  assert.equal(badge.textContent, '<img src=x> <b>Free</b> {price} $20.00 / $20.00');
  assert.equal(badge.querySelector('img, b'), null);
  assert.deepEqual([...badge.querySelectorAll('del')].map(node => node.textContent), ['$20.00', '$20.00']);
});

test('missing gift prices do not advertise zero amounts in badges', async () => {
  const campaign = offerCampaign();
  campaign.gifts.items[0].label = '{discount_text} {original_price}';
  const h = setupOffers({campaign});
  h.block.querySelector('[data-offer-variant="v-a"]').removeAttribute('data-price');
  h.block.querySelector('[data-offer-variant="v-a-2"]').removeAttribute('data-price');
  await h.theme.mountBlock(h.block);
  assert.equal(!!h.block.querySelector('[data-offer-rule="a"] .qb-offer-label'), false);
});

test('bundle badges resolve percent and market amounts and refresh after variant changes', async () => {
 for (const [type,value,marketAmount,want,after] of [
  ['percentage',1000,undefined,'优惠 $2.00 / 10%','优惠 $4.00 / 10%'],
  ['fixed_amount',500,undefined,'优惠 $5.00 / $5.00','优惠 $5.00 / $5.00'],
  ['fixed_price',500,undefined,'优惠 $15.00 / $5.00','优惠 $35.00 / $5.00'],
  ['fixed_price',500,1200,'优惠 $8.00 / $12.00','优惠 $28.00 / $12.00'],
 ]) {
  const campaign=offerCampaign();campaign.copy={'widget.bundles.discount_text':'优惠'};
  const rule=campaign.bundles.items[0];rule.label='{discount_text} {saving_amount} / {discount_value}';rule.discountType=type;rule.discountValue=value;
  if(marketAmount!==undefined){campaign.marketId='test-market';rule.marketOverrides={'test-market':{mode:'specified_amount',currencyCode:'USD',amountMinor:marketAmount}};}
  const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
  const card=()=>h.block.querySelector('[data-offer-rule="c"]');
  assert.equal(card().querySelector('.qb-offer-label').textContent,want);
  changeOfferSelection(h,'c');const select=card().querySelector('select');Array.from(select.options).forEach(o=>o.selected=o.value==='v-c-2');select.dispatchEvent(new h.window.Event('change'));
  assert.equal(card().querySelector('.qb-offer-label').textContent,after);
 }
});

test('bundle badge wording stays literal and unknown prices hide only templates needing amounts',async()=>{
 const campaign=offerCampaign();campaign.copy={'widget.bundles.discount_text':'<b>{discount_value}</b>'};campaign.bundles.items[0].label='{discount_text} {discount_value}';
 const h=setupOffers({campaign});await h.theme.mountBlock(h.block);
 const badge=h.block.querySelector('[data-offer-rule="c"] .qb-offer-label');assert.equal(badge.textContent,'<b>{discount_value}</b> 50%');assert.equal(badge.querySelector('*'),null);
 const missing=offerCampaign();
 missing.bundles.items[0].label='{saving_amount}';
 const other=setupOffers({campaign:missing});
 for (const variant of other.block.querySelectorAll('[data-offer-product="p-c"] [data-offer-variant]')) variant.removeAttribute('data-price');
 await other.theme.mountBlock(other.block);
 assert.equal(Boolean(other.block.querySelector('[data-offer-rule="c"] .qb-offer-label')),false);
});

for (const version of ['2.1', '3.0']) test('receipt separates actual offer options and follows changes on ' + version, async () => {
  const h = setupOffers();
  h.block.dataset.themeVersion = version;
  const variant = id => h.block.querySelector(`[data-offer-variant="${id}"]`);
  Object.assign(variant('v-a').dataset, { title: 'Default Title', option1: 'Blue', option2: 'XL' });
  Object.assign(variant('v-c').dataset, { title: 'Black / S' });
  Object.assign(variant('v-c-2').dataset, { title: 'Default Title' });
  await h.theme.mountBlock(h.block);
  const receipt = role => h.block.querySelector(`.qb-offer-receipt[data-offer-role="${role}"]`);
  assert.equal(receipt('bundle'), null);
  assert.equal(receipt('gift').querySelector('[data-receipt-variant]').textContent, 'Blue / XL');
  changeOfferSelection(h, 'c');
  assert.equal(receipt('bundle').querySelector('[data-receipt-variant]').textContent, 'Black / S × 1');
  const select = h.block.querySelector('[data-offer-rule="c"] select');
  select.querySelector('[value="v-c-2"]').selected = true;
  select.dispatchEvent(new h.window.Event('change'));
  assert.equal(receipt('bundle').querySelector('[data-receipt-variant]'), null);
  assert.equal(receipt('bundle').firstElementChild.textContent, 'Bundled products · Product c × 1');
  assert.equal(receipt('bundle').querySelector('.qb-product-price').textContent, '$20.00');
});

for (const version of ['2.1', '3.0']) {
  test('gift original uses a valid compare-at or the same SKU selling price on OS ' + version, async () => {
    for (const [sale, compare, expected] of [
      ['2000', '0', '$20.00'], ['2000', '0.00', '$20.00'], ['2000', '', '$20.00'],
      ['2000', 'invalid', '$20.00'], ['2000', '1200', '$20.00'], ['2000', '3000', '$30.00'],
      ['0', '0', '$0.00'], ['0', '3000', '$30.00'],
    ]) {
      const campaign = offerCampaign();
      campaign.gifts.items[0].label = '{discount_text} {original_price}';
      const h = setupOffers({campaign});
      h.block.dataset.themeVersion = version;
      Object.assign(h.block.querySelector('[data-offer-variant="v-a"]').dataset, {price: sale, compareAtPrice: compare});
      await h.theme.mountBlock(h.block);
      const badge = h.block.querySelector('[data-offer-rule="a"] .qb-offer-label');
      assert.equal(badge?.textContent, 'FREE ' + expected, 'compare-at ' + compare);
      assert.equal(badge.querySelector('del').textContent, expected);
    }
  });
}

test('multi-unit gift sums per-SKU fallback prices after changing just one slot', async () => {
  const campaign = offerCampaign();
  Object.assign(campaign.gifts.items[0], {quantity: 2, label: '{original_price} {price}'});
  const h = setupOffers({campaign});
  h.block.querySelector('[data-offer-variant="v-a"]').dataset.compareAtPrice = '3000';
  h.block.querySelector('[data-offer-variant="v-a-2"]').dataset.compareAtPrice = '0';
  await h.theme.mountBlock(h.block);
  const select = h.block.querySelectorAll('[data-offer-rule="a"] select')[1];
  for (const option of select.options) option.selected = option.value === 'v-a-2';
  select.dispatchEvent(new h.window.Event('change'));
  const label = h.block.querySelector('[data-offer-rule="a"] .qb-offer-label');
  assert.deepEqual([...label.querySelectorAll('del')].map(node => node.textContent), ['$70.00', '$60.00']);
});
