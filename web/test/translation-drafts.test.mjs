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
    const result = finishTranslationSave('en', { ...state, draft: sent }, edited, { ...sent, 'widget.original': 'Updated' });
    assert.equal(result.saved['widget.title'], 'First');
    assert.equal(result.draft['widget.title'], 'Second');
    assert.equal(result.draft['widget.original'], 'Updated');
    const { renderStorefrontCopy } = await vite.ssrLoadModule('/src/prototype/storefront-copy.ts');
    assert.equal(renderStorefrontCopy('widget.tier_items', {}, { quantity: 1 }), '1 item');
    assert.equal(renderStorefrontCopy('widget.tier_items', {'widget.tier_items':'Choose {quantity}'}, {quantity: 1}), 'Choose 1');
  } finally { await vite.close(); }
});

test('refreshing a dirty cache keeps local edits, detects divergent values, and sends only stored overrides as a baseline', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { createTranslationDraft, refreshTranslationDraft, translationPatch } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const state = createTranslationDraft('en', { 'widget.title': 'Old' });
    state.draft['widget.title'] = 'New';
    state.draft['widget.gifts.title'] = '';
    const merged = refreshTranslationDraft('en', state, { 'widget.title': 'Old', 'widget.total': 'Sum' });
    assert.equal(merged.draft['widget.total'], 'Sum');
    assert.deepEqual(merged.conflicts, []);
    assert.deepEqual(translationPatch(merged), {
      changes: { 'widget.title': 'New', 'widget.gifts.title': '' }, expected: { 'widget.title': 'Old' },
    });
    const conflict = refreshTranslationDraft('en', merged, { 'widget.title': 'Another edit', 'widget.gifts.title': '' });
    assert.deepEqual(conflict.conflicts, ['widget.title']);
    assert.equal(conflict.draft['widget.title'], 'New');
    assert.equal(conflict.saved['widget.title'], 'Another edit');
    assert.deepEqual(translationPatch(conflict).changes, { 'widget.title': 'New' });
  } finally { await vite.close(); }
});

test('a rejected save preserves edits made while waiting, including a revert to the old title', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { createTranslationDraft, refreshTranslationDraft } = await vite.ssrLoadModule('/src/prototype/translation-drafts.ts');
    const current = createTranslationDraft('en', { 'widget.title': 'Original' });
    const submitted = { ...current.draft, 'widget.title': 'Pending' };
    const conflict = refreshTranslationDraft('en', current, { 'widget.title': 'Another editor' }, submitted);
    assert.equal(conflict.draft['widget.title'], 'Original');
    assert.deepEqual(conflict.conflicts, ['widget.title']);
  } finally { await vite.close(); }
});
