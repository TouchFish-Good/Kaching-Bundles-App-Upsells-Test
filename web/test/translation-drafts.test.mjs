import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('translation draft baseline includes the initial fallback copy', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { createTranslationDraft } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const state = createTranslationDraft('fr', {});

    assert.deepEqual(state.draft, state.saved);
  } finally {
    await vite.close();
  }
});

test('translation draft cache restores an unsaved locale after remounting', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { restoreTranslationDrafts, saveTranslationDrafts } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const storage = new Map();
    const session = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
    const drafts = { fr: { saved: { 'widget.title': 'Acheter' }, draft: { 'widget.title': 'Acheter plus' } } };

    saveTranslationDrafts('shop-1', drafts, session);
    assert.deepEqual(restoreTranslationDrafts('shop-1', session), drafts);
  } finally {
    await vite.close();
  }
});

test('translation locale cache restores the selected storefront language for a shop', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { restoreTranslationLocale, saveTranslationLocale } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const storage = new Map();
    const session = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };

    saveTranslationLocale('shop-1', 'ja', session);
    assert.equal(restoreTranslationLocale('shop-1', session), 'ja');
  } finally { await vite.close(); }
});

test('translation language cache restores the storefront language configuration after remounting', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { restoreStoreLanguages, saveStoreLanguages } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const storage = new Map();
    const session = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
    const languages = { defaultLanguage: 'en', languages: ['en', 'zh-Hant'] };

    saveStoreLanguages('shop-1', languages, session);
    assert.deepEqual(restoreStoreLanguages('shop-1', session), languages);
  } finally { await vite.close(); }
});

test('a delayed save updates the baseline without losing later changes in the same field', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { createTranslationDraft, finishTranslationSave } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const state = createTranslationDraft('en', {});
    const sent = { ...state.draft, 'widget.title': 'First' };
    const edited = { ...sent, 'widget.title': 'Second' };
    const result = finishTranslationSave('en', sent, edited, { ...sent, 'widget.original': 'Updated' });
    assert.equal(result.saved['widget.title'], 'First');
    assert.equal(result.draft['widget.title'], 'Second');
    assert.equal(result.draft['widget.original'], 'Updated');
    const { renderStorefrontCopy } = await vite.ssrLoadModule('/src/prototype/storefront-copy.ts');
    assert.equal(renderStorefrontCopy('widget.tier_items', {}, { quantity: 1 }), '1 item');
    assert.equal(renderStorefrontCopy('widget.tier_items', {'widget.tier_items':'Choose {quantity}'}, {quantity: 1}), 'Choose 1');
  } finally { await vite.close(); }
});
