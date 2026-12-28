const assert = require('node:assert/strict');
const { test } = require('node:test');
const core = require('../../shared/offer-core.cjs');
const { moduleConfig } = require('./fixture.cjs');

test('legacy order stays gifts first; saved display order swaps modules without changing their rules', () => {
 const gifts = moduleConfig('gifts'), bundles = moduleConfig('bundles');
 assert.deepEqual(core.offerModuleOrder(gifts, bundles), ['gifts', 'bundles']);
 gifts.displayOrder = 1; bundles.displayOrder = 0;
 const snapshot = structuredClone({ gifts, bundles });
 const normalized = core.normalizeOfferModules(JSON.parse(JSON.stringify(snapshot)));
 assert.deepEqual(core.offerModuleOrder(normalized.gifts, normalized.bundles), ['bundles', 'gifts']);
 assert.deepEqual(normalized, snapshot);
 assert.deepEqual(core.offerModuleOrder(undefined, undefined), ['gifts', 'bundles']);
});

test('module positions accept only the two supported slots, including zero', () => {
 for (const kind of ['gifts', 'bundles']) {
  for (const displayOrder of [0, 1]) assert.deepEqual(core.validateOfferModule(moduleConfig(kind, { displayOrder }), kind), []);
  for (const displayOrder of [-1, 2, 0.5, '0', null]) assert.throws(() => core.normalizeOfferModule(moduleConfig(kind, { displayOrder }), kind), /displayOrder/);
 }
});


test('public presentation order accepts only a complete pair and otherwise uses module or legacy order',()=>{
 assert.deepEqual(core.offerModuleOrder(undefined,undefined,['bundles','gifts']),['bundles','gifts']);
 for(const value of [null,[],['bundles'],['bundles','bundles'],['other','gifts'],['gifts','bundles','gifts']])assert.deepEqual(core.offerModuleOrder(undefined,undefined,value),['gifts','bundles']);
});

test('legacy unordered offer items follow their stored positions without mutating the source', () => {
  const config = moduleConfig();
  config.items.unshift({ ...config.items[0], productId: 'second', ruleId: 'second', displayOrder: 1 });
  const normalized = core.normalizeOfferModule(config, 'gifts');
  assert.deepEqual(normalized.items.map(r => r.displayOrder), [0, 1]);
  assert.equal(config.items[0].displayOrder, 1);
});

test('the editor and theme normalize historical product order identically', async () => {
  const editor = await import('../../shared/offer-core.mjs');
  const config = moduleConfig('bundles');
  config.items.unshift({ ...config.items[0], productId: 'second', ruleId: 'second', displayOrder: 1 });
  assert.deepEqual(editor.normalizeOfferModule(config, 'bundles'), core.normalizeOfferModule(config, 'bundles'));
});
