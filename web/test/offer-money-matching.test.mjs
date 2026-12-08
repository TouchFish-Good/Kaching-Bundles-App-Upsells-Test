import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findOfferMoneyConflicts } from '../../shared/offer-money-conflicts.mjs';

const usd = { mode: 'specified_amount', currencyCode: 'USD', amountMinor: 200 };
const tier = (id, quantity, override) => ({ tierId: id, quantity, discountType: 'fixed_amount', discountValue: 100, ...(override ? { marketOverrides: { us: { ...override } } } : {}) });
const bundle = (id, trigger, override) => ({ ruleId: id, productId: id, discountType: 'fixed_amount', discountValue: 100, trigger, ...(override ? { marketOverrides: { us: { ...override } } } : {}) });
const at = (...tierIds) => ({ type: 'tiers', tierIds });
function campaign() {
  return { scope: { kind: 'products', productIds: ['main'], excludedProductIds: [] }, tiers: [tier('two', 2), tier('three', 3, usd)], gifts: { enabled: true, items: [{ ruleId: 'gift', productId: 'gift', discountType: 'fixed_price', discountValue: 0, trigger: at('two', 'three') }] } };
}

test('one main product may use independent market modes on mutually exclusive tiers with free gifts', () => {
  assert.deepEqual(findOfferMoneyConflicts(campaign()), []);
});

test('bundles match only their reachable tiers instead of every configured tier', () => {
  const c = campaign();
  c.bundles = { enabled: true, selectionMode: 'multiple', items: [bundle('a', at('two')), bundle('b', at('three'), usd)] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.bundles.items[0].trigger = at('three');
  const conflicts = findOfferMoneyConflicts(c);
  assert.ok(conflicts.some(c => c.rules.map(r => r.id).join(',') === 'a,three'));
  assert.ok(conflicts.every(c => c.rules.length === 2 && !c.rules.some(r => r.id === 'two')), 'unrelated tiers are not conflict sources');
});

test('tiers remain independent for multiple products, collections and unknown scopes', () => {
  for (const scope of [
    { kind: 'products', productIds: ['main', 'other'] },
    { kind: 'collections', collectionIds: ['collection'] }, { kind: 'all' }, undefined,
  ]) {
    const c = campaign(); c.scope = scope;
    assert.deepEqual(findOfferMoneyConflicts(c), []);
  }
});

test('a bundle compares only its own trigger tiers even when other products can reach unrelated tiers', () => {
  const c = campaign(); c.scope.productIds.push('other');
  c.bundles = { enabled: true, items: [bundle('a', at('three'), usd)] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
});

test('quantity triggers require prices only for reachable specified tier intervals', () => {
  const c = campaign();
  c.bundles = { enabled: true, items: [bundle('a', { type: 'quantity', operator: 'eq', quantity: 2 })] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.bundles.items[0].trigger = { type: 'quantity', operator: 'gt', quantity: 2 };
  assert.deepEqual(findOfferMoneyConflicts(c).map(c => c.rules.map(r => r.id)), [['a','three']]);
  c.bundles.items[0].marketOverrides = { us: { ...usd } };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
});

test('bundle market prices do not constrain other bundles or automatic tiers', () => {
  const c = campaign(); c.scope.productIds.push('other');
  c.bundles = { enabled: true, selectionMode: 'multiple', items: [bundle('a', at('two')), bundle('b', at('three'), usd)] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
});

test('single-choice bundles still require each reachable specified market amount', () => {
  const c = campaign(); c.bundles = { enabled: true, selectionMode: 'single', items: [bundle('a', at('three')), bundle('b', at('three'), usd)] };
  assert.deepEqual(findOfferMoneyConflicts(c).map(c => c.rules.map(r => r.id)), [['a', 'three']]);
});

test('self accessories and excluded source products cannot introduce unreachable conflicts', () => {
  const c = campaign(); c.tiers = [tier('two', 2, usd)];
  c.bundles = { enabled: true, items: [bundle('main', at('two'))] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.scope.productIds.push('other'); c.scope.excludedProductIds.push('other');
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.scope.excludedProductIds = [];
  assert.ok(findOfferMoneyConflicts(c).length > 0);
});

test('percentages and free prices are neutral, while a positive market override on a zero base is not', () => {
  const c = campaign();
  c.tiers = [{ ...tier('two', 2), discountType: 'percentage', discountValue: 1000 }];
  c.bundles = { enabled: true, items: [bundle('a', at('two')), { ...bundle('b', at('two'), usd), discountValue: 0 }] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.bundles.items[1].marketOverrides.us.amountMinor = 0;
  assert.deepEqual(findOfferMoneyConflicts(c), []);
});

test('compatible market amounts remain independent and different specified currencies conflict', () => {
  const c = campaign(); c.tiers = [tier('two', 2, usd)];
  c.bundles = { enabled: true, items: [bundle('a', at('two'), { ...usd, amountMinor: 999 })] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.bundles.items[0].marketOverrides.us.currencyCode = 'EUR';
  assert.equal(findOfferMoneyConflicts(c).length, 1);
});

test('source product uniqueness and tier order do not change matching', () => {
  const c = campaign(); c.scope.productIds.push('main'); c.tiers.reverse();
  assert.deepEqual(findOfferMoneyConflicts(c), []);
});

test('a quantity trigger above the largest supported quantity is unreachable', () => {
  const c = campaign(); c.tiers = [tier('two', 2, usd)];
  c.bundles = { enabled: true, items: [bundle('a', { type: 'quantity', operator: 'gt', quantity: Number.MAX_SAFE_INTEGER })] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
  c.bundles.items[0].trigger.operator = 'eq';
  assert.equal(findOfferMoneyConflicts(c).length, 1);
});


test('every market of a bundle is checked against all its trigger tiers, including default auto conversion', () => {
  const c = campaign();
  c.tiers = [tier('two', 2, usd), tier('three', 3, usd)];
  c.tiers[1].marketOverrides.jp = { mode: 'specified_amount', currencyCode: 'JPY', amountMinor: 300 };
  c.bundles = { enabled: true, items: [bundle('a', at('two', 'three'), usd)] };
  const conflicts = findOfferMoneyConflicts(c);
  assert.deepEqual(conflicts.map(c => c.marketId), ['jp']);
  assert.equal(conflicts[0].reason, 'bundle_market_amount_required');
  assert.deepEqual(conflicts[0].rules.map(r => r.id), ['a', 'three']);
});

test('mixed trigger modes require only the specified tier amount without constraining the automatic tier', () => {
  const c = campaign(); c.bundles = { enabled: true, items: [bundle('a', at('two', 'three'))] };
  const conflicts = findOfferMoneyConflicts(c);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].reason, 'bundle_market_amount_required');
  assert.deepEqual(conflicts[0].rules.map(r => [r.id, r.mode]), [['a','auto_convert'], ['three','specified_amount']]);
});

test('one bundle may follow auto and specified tiers while retaining its own US price', () => {
  const c = campaign(); c.bundles = { enabled: true, items: [bundle('a', at('two', 'three'), usd)] };
  assert.deepEqual(findOfferMoneyConflicts(c), []);
});
