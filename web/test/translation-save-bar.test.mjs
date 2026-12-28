import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { createServer } from 'vite';
import english from '../src/locales/en.json' with { type: 'json' };

test('translation SaveBar confirms discarding edits before restoring the draft and switching languages', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/quantity-breaks/translations' });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement, ResizeObserver: globalThis.ResizeObserver, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  class ResizeObserverStub { observe() {} disconnect() {} }
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, ResizeObserver: ResizeObserverStub, IS_REACT_ACT_ENVIRONMENT: true });
  try {
    const i18n = i18next.createInstance();
    await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: english } } });
    const { I18nextProvider } = await vite.ssrLoadModule('react-i18next');
    const { Translations } = await vite.ssrLoadModule('/src/prototype/Translations.tsx');
    const fetcher = async (url) => url.includes('store-languages')
      ? { ok: true, json: async () => ({ defaultLanguage: 'en', languages: ['en', 'fr'] }) }
      : { ok: true, json: async () => ({ translations: {} }) };
    let root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(Translations, { shopId: 'shop-1', notify: () => {}, fetcher }))); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    assert.equal(document.body.textContent.includes('Unsaved changes'), false);
    const field = document.querySelector('textarea');
    await act(() => { Simulate.change(field, { target: { value: 'Buy more today' } }); });
    assert.match(document.body.textContent, /Discard changes/);

    const selector = document.querySelector('select');
    await act(() => { Simulate.change(selector, { target: { value: 'fr' } }); });
    assert.equal(selector.value, 'en');
    assert.doesNotMatch(document.body.textContent, /Unsaved changes\s*Switch languages/);

    const discard = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Discard changes');
    await act(() => discard.click());
    assert.match(document.body.textContent, /Discard current changes\?/);
    assert.equal(selector.value, 'en');
    const confirm = [...document.querySelectorAll('button')].filter((button) => button.textContent === 'Discard changes').at(-1);
    await act(() => confirm.click());
    assert.equal(selector.value, 'fr');
    await act(() => root.unmount());
  } finally {
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});

test('translation page revalidates the selected locale on remount and preserves conflicts until reviewed', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/quantity-breaks/translations' });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement, ResizeObserver: globalThis.ResizeObserver, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  class ResizeObserverStub { observe() {} disconnect() {} }
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, ResizeObserver: ResizeObserverStub, IS_REACT_ACT_ENVIRONMENT: true });
  try {
    const i18n = i18next.createInstance();
    await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: english } } });
    const { I18nextProvider } = await vite.ssrLoadModule('react-i18next');
    const { Translations } = await vite.ssrLoadModule('/src/prototype/Translations.tsx');
    let translations = { 'widget.title': 'Old' };
    const writes = [];
    const fetcher = async (url, options) => {
      if (url.includes('store-languages')) return Response.json({ defaultLanguage: 'en', languages: ['en', 'ja'] });
      if (options?.method === 'PUT') {
        const patch = JSON.parse(options.body);
        writes.push(patch);
        if (writes.length === 1) return Response.json({ error: 'Conflict', translations }, { status: 409 });
        translations = { ...translations, ...patch.changes };
      }
      return Response.json({ translations });
    };
    let root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(Translations, { shopId: 'shop-1', notify: () => {}, fetcher }))); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const selector = document.querySelector('select');
    await act(() => { Simulate.change(selector, { target: { value: 'ja' } }); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    await act(() => root.unmount());
    translations = { 'widget.title': 'Last saved' };
    root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(Translations, { shopId: 'shop-1', notify: () => {}, fetcher }))); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.equal(document.querySelector('select').value, 'ja');
    const title = () => document.querySelector('textarea');
    assert.equal(title().value, 'Last saved');
    const click = async (label) => act(async () => [...document.querySelectorAll('button')].find(button => button.textContent === label).click());
    await act(() => Simulate.change(title(), { target: { value: 'My draft' } }));
    translations = { 'widget.title': 'Other edit', 'widget.total': 'Server total' };
    await click('Update');
    assert.deepEqual(writes[0], { expected: { 'widget.title': 'Last saved' }, changes: { 'widget.title': 'My draft' } });
    assert.equal(title().value, 'My draft');
    assert.ok([...document.querySelectorAll('textarea')].some(el => el.value === 'Server total'));
    assert.match(document.body.textContent, /Other edit/);
    await act(() => root.unmount());
    root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(Translations, { shopId: 'shop-1', notify: () => {}, fetcher }))); });
    assert.equal(title().value, 'My draft');
    assert.match(document.body.textContent, /Other edit/);
    await click('Keep my draft');
    await click('Update');
    assert.deepEqual(writes[1], { expected: { 'widget.title': 'Other edit' }, changes: { 'widget.title': 'My draft' } });
    assert.doesNotMatch(document.body.textContent, /Discard changes/);
    await act(() => root.unmount());
  } finally {
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});

test('translation SaveBar is backed by the SHOPLINE App Bridge SaveBar', async () => {
  const source = await readFile(new URL('../src/prototype/Translations.tsx', import.meta.url), 'utf8');
  assert.match(source, /import \{ SaveBar, SaveBarAction \} from ['"]@shoplineos\/app-bridge['"]/);
  assert.match(source, /SaveBar\.create\(app\)/);
  assert.match(source, /saveBar\.show\(/);
  assert.match(source, /onCancel: handleDiscard/);
  assert.match(source, /const handleDiscard = useCallback[\s\S]*?setDiscardConfirmationOpen\(true\)/);
  assert.doesNotMatch(source, /exitConfirm/);
  assert.match(source, /saveBar\.hide\(\)/);
  assert.match(source, /!app && dirty/);
});

test('all admin languages localize translation warnings, failures and save actions independently of the storefront', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { APP_LOCALES } = await vite.ssrLoadModule('/src/prototype/admin-locale.ts');
    const { workspaceText, workspaceMessages } = await vite.ssrLoadModule('/src/prototype/admin-workspace-messages.ts');
    for (const locale of APP_LOCALES) {
      for (const key of ['translationConflict', 'translationUseSaved', 'translationKeepDraft', 'translationSaved', 'translationSaveFailed', 'translationSwitchConfirm', 'dialogTitle', 'copyReadError', 'discardChangesConfirm', 'translationUpdate', 'unsaved']) {
        const params = { language: 'FR' };
        const value = workspaceText(locale, key, params);
        assert.ok(workspaceMessages[locale][key] && value && !value.includes('{{'), locale + ' ' + key);
        if (locale !== 'en') assert.notEqual(value, workspaceText('en', key, params), locale + ' ' + key);
      }
    }
  } finally { await vite.close(); }
});

test('embedded translation dialogs use real Bridge actions, preserve drafts on close and never show server errors verbatim', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/quantity-breaks/translations' });
  const sent = [], handlers = new Map();
  const bridgeTestApp = {
    dispatch: (action, payload) => sent.push({ action, ...payload?.payLoad }),
    propsActionSubscribe: (action, fn) => handlers.set(action, fn),
    propsActionUnsubscribe: action => handlers.delete(action),
  };
  const globals = { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    ResizeObserver: class { observe() {} disconnect() {} }, IS_REACT_ACT_ENVIRONMENT: true, bridgeTestApp };
  const previous = Object.fromEntries(Object.keys(globals).map(name => [name, globalThis[name]]));
  Object.assign(globalThis, globals);
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', plugins: [{
    name: 'translation-bridge-test', enforce: 'pre',
    resolveId(source, importer) {
      if (source.endsWith('hooks/useAppBridge')) return '\0test-app';
      if (source === './embedded-context' && importer?.endsWith('admin-feedback.ts')) return '\0test-embedded';
    },
    load(id) {
      if (id === '\0test-app') return 'export const useAppBridge = () => globalThis.bridgeTestApp;';
      if (id === '\0test-embedded') return 'export const isEmbeddedContext = () => true;';
    },
  }] });
  const root = createRoot(document.getElementById('root'));
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  const fire = async action => { await act(async () => { await handlers.get(action)(); }); await settle(); };
  const modal = () => sent.filter(item => item.action === 'openModal').at(-1);
  try {
    const { I18nextProvider } = await vite.ssrLoadModule('react-i18next');
    const { Translations } = await vite.ssrLoadModule('/src/prototype/Translations.tsx');
    const { showAdminMessage } = await vite.ssrLoadModule('/src/prototype/admin-feedback.ts');
    const i18n = i18next.createInstance();
    const zh = JSON.parse(await readFile(new URL('../src/locales/zh-Hans.json', import.meta.url)));
    await i18n.use(initReactI18next).init({ lng: 'zh-Hans', resources: { 'zh-Hans': { translation: zh } } });
    let writes = 0;
    const fetcher = async (url, options) => {
      if (url.includes('store-languages')) return Response.json({ defaultLanguage: 'en', languages: ['en', 'ja'] });
      if (options?.method === 'PUT') {
        writes++;
        if (writes === 1) return Response.json({ error: 'Raw error', translations: { 'widget.title': 'Other' } }, { status: 409 });
        if (writes === 2) return Response.json({ error: 'Raw error' }, { status: 503 });
        return Response.json({ translations: { 'widget.title': 'Mine' } });
      }
      return Response.json({ translations: {} });
    };
    const notify = (message, tone) => showAdminMessage(bridgeTestApp, message, tone);
    await act(async () => root.render(React.createElement(I18nextProvider, { i18n }, React.createElement(Translations, { shopId: '42', notify, fetcher }))));
    await settle();
    const field = document.querySelector('textarea'), select = document.querySelector('select');
    const edit = () => act(() => Simulate.change(field, { target: { value: 'Mine' } }));
    await edit();
    await fire('savebarCancelAction');
    assert.equal(modal()?.content, '确认放弃当前已更改的内容？');
    assert.equal(document.querySelector('[role="dialog"]'), null);
    await fire('modalclose');
    assert.equal(field.value, 'Mine');
    await fire('savebarCancelAction');
    await fire('modalsave');
    assert.notEqual(field.value, 'Mine');
    await edit();
    const switchLanguage = async () => { await act(() => Simulate.change(select, { target: { value: 'ja' } })); await settle(); };
    await switchLanguage();
    assert.equal(modal().title, '未保存的修改');
    await fire('modalclose');
    assert.equal(writes, 0);
    await switchLanguage();
    await fire('modalsave');
    assert.equal(select.value, 'en');
    assert.match(modal().content, /最新保存/);
    await fire('modalclose');
    assert.equal(field.value, 'Mine');
    await act(() => [...document.querySelectorAll('button')].find(button => button.textContent === '保留我的草稿').click());
    await fire('savebarSaveAction');
    assert.doesNotMatch(JSON.stringify(sent), /Raw error/);
    assert.match(JSON.stringify(sent), /无法保存译文/);
    assert.equal(select.value, 'en');
    await switchLanguage();
    await fire('modalsave');
    assert.equal(select.value, 'ja');
    assert.match(JSON.stringify(sent), /已为当前店铺保存/);
  } finally {
    await act(() => root.unmount());
    await vite.close();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
