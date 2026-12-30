import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createServer } from 'vite';

test('campaign list timestamps include seconds in the campaign timezone', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { formatCampaignDateTime } = await vite.ssrLoadModule('/src/prototype/campaign-adapter.ts');
    assert.match(formatCampaignDateTime('2026-10-27T12:34:56Z', 'zh-Hans', 'Asia/Shanghai'), /20:34:56/);
    assert.equal(formatCampaignDateTime(undefined, 'zh-Hans'), '持续进行');
  } finally { await vite.close(); }
});

test('campaign list tiers show quantity, discount type, and configured major-unit value', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { formatTierSummary } = await vite.ssrLoadModule('/src/prototype/campaign-adapter.ts');
    assert.equal(formatTierSummary([
      { quantity: 1, discountType: 'none', discountPercent: 0 },
      { quantity: 2, discountType: 'percentage', discountValue: 10, discountPercent: 10 },
      { quantity: 3, discountType: 'bundle_fixed_amount', discountValue: 10000, discountPercent: 0 },
    ], 'zh-Hans', 'USD'), '1件 原价 · 2件 百分比折扣 10% · 3件 整单固定减免 US$100.00');
  } finally { await vite.close(); }
});

test('campaign list bulk cancellation is localized and the fallback pause dialog uses Cancel and Pause', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { workspaceText } = await vite.ssrLoadModule('/src/prototype/admin-workspace-messages.ts');
    assert.equal(workspaceText('zh-Hans', 'clearSelection'), '取消');
    assert.equal(workspaceText('en', 'clearSelection'), 'Cancel');

    const source = await readFile(new URL('../src/pages/quantity-breaks.tsx', import.meta.url), 'utf8');
    assert.match(source, /action === 'pause' \? wt\('pause'\) : wt\('enable'\)/);
    assert.match(source, /<Button variant="secondary" disabled=\{submitting\} onClick=\{onClose\}>\{t\('cancel'\)\}<\/Button><Button variant=\{action === 'delete' \? 'danger' : 'primary'\} disabled=\{submitting\} onClick=\{onConfirm\}>\{actionLabel\}<\/Button>/);
    assert.match(source, /type=\{action === 'delete' \? 'danger' : 'confirm'\}/);
  } finally { await vite.close(); }
});

test('campaign list checkbox column is input-sized and preserves the table layout', async () => {
  const css = await readFile(new URL('../src/pages/quantity-breaks.module.css', import.meta.url), 'utf8');
  const source = await readFile(new URL('../src/pages/quantity-breaks.tsx', import.meta.url), 'utf8');
  assert.match(css, /\.listCheckCol\s*\{\s*width:32px;\s*\}/);
  assert.match(css, /\.listCampaignCol\s*\{\s*width:calc\(\(100% - 32px\) \* \.12\);\s*\}/);
  assert.match(css, /\.listDiscountNameCol\s*\{\s*width:calc\(\(100% - 32px\) \* \.12\);\s*\}/);
  assert.match(css, /\.listCombinationsCol\s*\{\s*width:calc\(\(100% - 32px\) \* \.20\);\s*\}/);
  assert.match(css, /\.homeCampaignTable\{min-width:1160px;table-layout:fixed\}/);
  assert.match(css, /\.homeCampaignTable \.checkboxColumn\{width:32px;padding:0 0 0 16px;text-align:center\}/);
  assert.doesNotMatch(css, /\.homeCampaignTable thead,.homeCampaignTable tbody\{display:block\}/);
  assert.doesNotMatch(css, /\.homeCampaignTable tr\{display:grid/);
  assert.match(css, /\.mobileCampaignCard dd>span\{display:block\}/);
  assert.match(source, /<colgroup><col className=\{styles\.listCheckCol\}/);
});

test('campaign list shows the localized checkout discount name immediately after activity', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { workspaceText } = await vite.ssrLoadModule('/src/prototype/admin-workspace-messages.ts');
    const source = await readFile(new URL('../src/pages/quantity-breaks.tsx', import.meta.url), 'utf8');
    assert.equal(workspaceText('zh-Hans', 'discountName'), '折扣名称');
    assert.match(source, /<th scope="col">\{wt\('campaign'\)\}<\/th><th scope="col">\{wt\('discountName'\)\}<\/th>/);
    assert.match(source, /campaign\.discountName \|\| campaign\.name/);
    assert.match(source, /<dt>\{wt\('discountName'\)\}<\/dt><dd>\{campaign\.discountName \|\| campaign\.name\}<\/dd>/);
  } finally { await vite.close(); }
});

test('fixed prices follow currency precision and avoid guessing while currency is unavailable', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { formatTierSummary, formatCampaignDateTime } = await vite.ssrLoadModule('/src/prototype/campaign-adapter.ts');
    const tiers = [{ quantity: 2, discountType: 'fixed_price', discountValue: 1000 }];
    assert.match(formatTierSummary(tiers, 'en', 'JPY'), /1,000/);
    assert.match(formatTierSummary(tiers, 'en', 'KWD'), /1\.000/);
    assert.match(formatTierSummary(tiers, 'en', 'USD'), /10\.00/);
    assert.doesNotMatch(formatTierSummary(tiers, 'en'), /10/);
    for (const language of ['ja','vi','ms','id','th']) {
      assert.notEqual(formatCampaignDateTime(undefined, language), 'Ongoing');
      assert.doesNotMatch(formatTierSummary(tiers, language), / items/);
    }
  } finally { await vite.close(); }
});

test('mixed activation and scope conflicts use the selected admin language and preserve merchant names', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { activationCopy, scopeConflictMessage } = await vite.ssrLoadModule('/src/prototype/campaign-batch-feedback.ts');
    const { APP_LOCALES } = await vite.ssrLoadModule('/src/prototype/admin-locale.ts');
    const conflict = { campaignId: 'B', campaignName: '秋季 $&', conflictingCampaignId: 'A', conflictingCampaignName: '春季 {n}' };
    const outputs = new Set();
    for (const locale of APP_LOCALES) {
      const copy = activationCopy(locale);
      const confirmation = copy.confirm(2, 3);
      assert.match(confirmation, /2/);
      assert.match(confirmation, /3/);
      assert.match(copy.skipped(4), /4/);
      for (const type of ['products', 'collections', 'all']) {
        const overlap = { type, ids: type === 'all' ? [] : ['123'], names: type === 'products' ? ['Coat'] : [] };
        const message = scopeConflictMessage(locale, { ...conflict, overlap });
        assert.ok(message.includes(conflict.campaignName) && message.includes(conflict.conflictingCampaignName));
        assert.doesNotMatch(message, /undefined|: \.|：\s*$/);
        if (type !== 'all') assert.ok(message.includes(type === 'products' ? 'Coat' : '123'));
        outputs.add(message);
      }
    }
    assert.equal(outputs.size, APP_LOCALES.length * 3);
    assert.equal(activationCopy('zh-Hans').confirm(1, 1), '将立即启用 1 个活动，跳过 1 个已生效活动。');
    for (const [type, label] of [['products','冲突商品'], ['collections','冲突商品分类'], ['all','全部商品']]) {
      const message = scopeConflictMessage('zh-Hans', { ...conflict, overlap: { type, ids: [], names: ['外套'] } });
      assert.ok(message.includes(label));
      assert.doesNotMatch(message, /conflicts with/);
    }
  } finally { await vite.close(); }
});
