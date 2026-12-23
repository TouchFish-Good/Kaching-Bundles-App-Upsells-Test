import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

test('date-time inputs open the picker on click and tolerate disabled or unavailable native pickers', async () => {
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
    const render = disabled => act(() => root.render(React.createElement(React.Fragment, null,
      React.createElement(DateTimeInput, { id: 'start', required: true, defaultValue: '2026-12-24T09:30' }),
      React.createElement(DateTimeInput, { id: 'end', required: !disabled, disabled }))));
    await render(false);
    await act(() => { document.getElementById('start').click(); document.getElementById('end').click(); });
    assert.deepEqual(calls, ['start', 'end']);
    assert.equal(document.getElementById('start').type, 'datetime-local');
    assert.equal(document.getElementById('start').value, '2026-12-24T09:30');
    await render(true);
    await act(() => document.getElementById('end').click());
    assert.deepEqual(calls, ['start', 'end']);
    delete dom.window.HTMLInputElement.prototype.showPicker;
    await act(() => document.getElementById('start').click());
    dom.window.HTMLInputElement.prototype.showPicker = () => { throw new dom.window.DOMException('Embedded picker restriction', 'SecurityError'); };
    await act(() => document.getElementById('start').click());
    assert.equal(document.getElementById('end').disabled, true);
    assert.equal(document.getElementById('end').required, false);
  } finally {
    if (root) await act(() => root.unmount());
    Object.assign(globalThis, previous);
    dom.window.close();
    await vite.close();
  }
});
