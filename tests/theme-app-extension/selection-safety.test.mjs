import test from 'node:test';
import assert from 'node:assert/strict';
import { offerCampaign, setupOffers, offerMarkup, changeOfferSelection } from './helpers/offer-fixture.mjs';
const wait = () => new Promise((r) => setTimeout(r, 30));
function caseFor(opts = {}) {
  const campaign = offerCampaign();
  campaign.tiers = [
    { tierId: 'two', quantity: 2, discountType: 'percentage', discountValue: 2000, recommended: true },
  ];
  if (!opts.withOffers) {
    campaign.gifts.enabled = false;
    campaign.bundles.enabled = false;
  }
  if (opts.unpriced)
    campaign.tiers = [
      { tierId: 'two', quantity: 2, discountType: 'fixed_price', discountValue: 500, recommended: true },
    ];
  campaign.widget = {
    variants: { defaultSelection: opts.manual ? 'none' : 'first_available', showSelectors: !opts.hide },
    ...opts.widget,
  };
  const prices = [
    ['Black', 'S', '1000'],
    ['Black', 'M', '900'],
    ['White', 'L', '1300'],
  ];
  const markup = offerMarkup(campaign)
    .replace(
      '<span data-product-option="Size"></span>',
      '<span data-product-option="Colour"></span><span data-product-option="Size"></span>',
    )
    .replace(
      /<span data-variant-id="v-main"[^>]*><\/span>/,
      prices
        .map(
          ([color, size, price], i) =>
            '<span data-variant-id="sku' +
            i +
            '" data-option1="' +
            color +
            '" data-option2="' +
            size +
            '" data-available="true" data-price="' +
            price +
            '"></span>',
        )
        .join(''),
    );
  const writes = [];
  const fetcher = async (url, init) => {
    if (url === '/cart/add') {
      writes.push(JSON.parse(init.body).items.map((i) => [i.id, i.quantity]));
      if (opts.uncertain) throw new Error('lost response');
      return Response.json(JSON.parse(init.body));
    }
    if (String(url).includes('/api/carts/ajax-cart')) return Response.json({ items: [] });
    return Response.json({ version: 2, clientFeatures: 'gift-bundles-v1', campaign });
  };
  const h = setupOffers({ campaign, markup, fetcher });
  if (opts.unpriced) h.block.dataset.shopCurrency = 'EUR';
  const q = (s) => h.block.querySelector(s);
  const change = (i, name, v) => {
    const sel = q('select[data-slot-index="' + i + '"][data-option-name="' + name + '"]');
    sel.querySelector('option[value="' + v + '"]').selected = true;
    sel.dispatchEvent(new h.window.Event('change'));
  };
  return { ...h, q, change, writes, campaign, mount: () => h.theme.mountBlock(h.block) };
}

test('manual slots retain partial choices across hidden mobile and desktop selectors', async () => {
  const h = caseFor({ manual: true, hide: true });
  await h.mount();
  assert.equal(h.q('.qb-add').disabled, true);
  h.change(0, 'Colour', 'Black');
  assert.equal(h.q('[data-option-name="Size"]').value, '');
  h.change(1, 'Colour', 'White');
  assert.match(h.q('.qb-add').textContent, /0\/2/);
  h.change(1, 'Size', 'L');
  h.resize();
  h.resize();
  assert.match(h.q('.qb-add').textContent, /1\/2/);
  h.change(0, 'Size', 'M');
  h.q('.qb-add').click();
  await wait();
  assert.deepEqual(h.writes, [
    [
      ['sku1', 1],
      ['sku2', 1],
    ],
  ]);
});
test('manual partial choice shows localized stock feedback', async () => {
  const h = caseFor({ manual: true });
  h.q('[data-variant-id="sku1"]').dataset.available = 'false';
  h.block.insertAdjacentHTML('beforeend', '<span data-qb-copy="widget.sold_out">売り切れ</span>');
  await h.mount();
  assert.equal(h.q('option[value="M"]').textContent, 'M (売り切れ)');
  h.change(0, 'Size', 'M');
  assert.equal(h.q('.qb-add').textContent, '売り切れ');
});
test('plain uncertain cart is read-only across rerenders', async () => {
  const h = caseFor({ uncertain: true });
  await h.mount();
  h.q('.qb-add').click();
  await wait();
  h.resize();
  assert.equal(h.q('.qb-add').textContent, 'Check cart');
  h.q('.qb-add').click();
  await wait();
  assert.equal(h.writes.length, 1);
});
test('verified accessory lines survive a deferred main market total', async () => {
  const h = caseFor({ manual: true, unpriced: true, withOffers: true });
  await h.mount();
  changeOfferSelection(h, 'c');
  for (const i of [0, 1]) {
    h.change(i, 'Colour', 'Black');
    h.change(i, 'Size', 'S');
  }
  assert.equal(h.q('[data-offer-rule="c"]').dataset.included, 'true');
  assert.equal(h.q('.qb-add').textContent, 'Add 4 to cart');
  assert.equal(h.q('.qb-total').textContent, '');
  h.q('.qb-add').click();
  await wait();
  assert.deepEqual(h.writes, [
    [
      ['sku0', 2],
      ['v-a', 1],
      ['v-c', 1],
    ],
  ]);
});
test('large tiers page their selectors and submit the exact quantity', async () => {
  const h = caseFor();
  h.campaign.tiers[0].quantity = 101;
  await h.mount();
  assert.equal(h.block.querySelectorAll('.qb-slot').length, 100);
  h.q('[data-slot-page="1"]').click();
  assert.equal(h.q('.qb-slot legend').textContent, '#101');
  h.q('.qb-add').click();
  await wait();
  assert.deepEqual(h.writes, [[['sku0', 101]]]);
});

test('a hanging plain cart request expires and only checks the original write', async () => {
  const timers = new Set();
  const { theme } = setupOffers({
    timers: {
      setTimeout(fn) {
        timers.add(fn);
        return fn;
      },
      clearTimeout(fn) {
        timers.delete(fn);
      },
    },
  });
  let posts = 0;
  const pending = theme.addBundle(
    ['one'],
    [{ id: 'one', available: true }],
    async () => {
      posts++;
      return new Promise(() => {});
    },
    async () => ({ items: [] }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(timers.size, 1);
  for (const expire of [...timers]) expire();
  const result = await pending;
  assert.equal(result.status, 'uncertain');
  assert.equal((await result.resolve()).status, 'uncertain');
  assert.equal(posts, 1);
  assert.equal(timers.size, 0);
});
test('disabling receipt details also hides early gifts', async () => {
  const h = caseFor({ manual: true, withOffers: true, widget: { showCartVariantDetails: false } });
  await h.mount();
  changeOfferSelection(h, 'c');
  assert.equal(h.q('.qb-summary').hidden, true);
  assert.equal(h.q('.qb-add').disabled, true);
});
test('unverified offers do not enter a market-deferred payload', async () => {
  const h = caseFor({ unpriced: true, withOffers: true });
  h.campaign.offerCapability.functionVerified = false;
  await h.mount();
  h.q('.qb-add').click();
  await wait();
  assert.deepEqual(h.writes, [[['sku0', 2]]]);
});
