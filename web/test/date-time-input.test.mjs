import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

test('schedule fields use only SelectionDialog, including before a start is set', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const dom = new JSDOM('<div id="root"></div>');
  const keys = ['window', 'document', 'HTMLElement', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  let root;
  try {
    const { createRoot } = await import('react-dom/client');
    const { DateTimeInput } = await vite.ssrLoadModule('/src/prototype/DateTimeInput.tsx');
    const calls = [];
    dom.window.HTMLInputElement.prototype.showPicker = function () { calls.push(this.id); };
    root = createRoot(document.getElementById('root'));
    const changes = [];
    const render = disabled => act(() => root.render(React.createElement(React.Fragment, null,
      ...['startsAt', 'endsAt'].map(field => React.createElement(DateTimeInput, {
        key:field, id:field, field, required:true, disabled:field === 'endsAt' && disabled,
        locale:'en', timeZone:'Asia/Shanghai', value:'',
        onValueChange:value => changes.push([field,value]),
      })))));
    await render(false);
    const dialog = () => document.querySelector('[role=dialog]');
    const start = document.getElementById('startsAt');
    const end = document.getElementById('endsAt');
    assert.equal(start.type, 'text');
    await act(() => start.click());
    assert.match(dialog().className, /selectionDialog/);
    assert.equal(dialog().getAttribute('aria-label'), 'Starts at');
    assert.equal(start.getAttribute('aria-expanded'), 'true');
    assert.equal(dialog().querySelector('[data-day]:disabled'), null);
    assert.equal(dialog().querySelector('option:disabled'), null);
    await act(() => dialog().querySelector('footer button').click());
    assert.equal(start.value, '');
    assert.equal(dialog(), null);
    await act(() => end.click());
    assert.equal(dialog().getAttribute('aria-label'), 'Ends at');
    assert.equal(dialog().querySelectorAll('select').length, 3);
    await act(() => document.dispatchEvent(new dom.window.KeyboardEvent('keydown', {key:'Escape'})));
    assert.deepEqual(changes, []);
    await act(() => start.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowDown',altKey:true,bubbles:true})));
    await act(() => dialog().querySelector('footer button:last-child').click());
    assert.equal(changes[0][0], 'startsAt');
    assert.match(changes[0][1], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    await render(true);
    await act(() => end.click());
    assert.equal(dialog(), null);
    assert.deepEqual(calls, []);
  } finally {
    if (root) await act(() => root.unmount());
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});
