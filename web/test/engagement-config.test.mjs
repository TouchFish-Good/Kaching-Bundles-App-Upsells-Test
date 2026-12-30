import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('engagement defaults keep both modules disabled and normalize missing legacy values', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { defaultCountdownConfig, defaultScratchCardConfig, normalizeCountdownConfig, normalizeScratchCardConfig } = await vite.ssrLoadModule('/src/prototype/engagement-config.ts');
    assert.equal(defaultCountdownConfig().enabled, false);
    assert.equal(defaultScratchCardConfig().enabled, false);
    assert.equal(normalizeCountdownConfig(undefined).style.desktop.fontSize, 14);
    assert.equal(normalizeScratchCardConfig({ enabled: true }).style.mobile.radiusPx, 10);
  } finally { await vite.close(); }
});

test('enabled countdown requires a valid end time and scratch card accepts only supported styles', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { validateCountdownConfig, validateScratchCardConfig } = await vite.ssrLoadModule('/src/prototype/engagement-config.ts');
    assert.match(validateCountdownConfig({ enabled: true, style: { desktop: {}, mobile: {} } }), /end time is required/i);
    assert.match(validateCountdownConfig({ enabled: true, endsAt: 'invalid', style: { desktop: {}, mobile: {} } }), /valid end time/i);
    assert.equal(validateCountdownConfig({ enabled: true, endsAt: '2030-01-01T00:00:00.000Z', style: { desktop: {}, mobile: {} } }), '');
    assert.equal(validateScratchCardConfig({ enabled: true, style: { desktop: {}, mobile: {} } }), '');
  } finally { await vite.close(); }
});

test('countdown and scratch copy are included in the translation editor with placeholders', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { allTranslationCopy } = await vite.ssrLoadModule('/src/prototype/translation-preview.ts');
    const { initialTranslationDraft } = await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
    const countdown = allTranslationCopy.find((entry) => entry.key === 'widget.countdown_label');
    const scratch = allTranslationCopy.find((entry) => entry.key === 'widget.scratch_card_title');
    assert.equal(countdown?.location, 'Countdown');
    assert.equal(scratch?.location, 'Scratch card');
    assert.equal(initialTranslationDraft('zh-Hans', {})['widget.countdown_label'], '优惠倒计时：{time}');
    assert.equal(initialTranslationDraft('zh-Hans', {})['widget.scratch_card_title'], '刮开查看优惠');
  } finally { await vite.close(); }
});
