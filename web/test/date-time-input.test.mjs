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

test('Today uses the campaign time zone, keeps the clock and requires confirmation', async () => {
  const vite = await createServer({ server:{middlewareMode:true,hmr:false,ws:false}, appType:'custom' });
  const dom = new JSDOM('<div id="root"></div>');
  const keys=['window','document','HTMLElement','IS_REACT_ACT_ENVIRONMENT'];
  const previous=Object.fromEntries(keys.map(key=>[key,globalThis[key]]));
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const ActualDate=globalThis.Date;
  let instant='2026-12-16T17:30:00Z';
  globalThis.Date=class extends ActualDate {
    constructor(...args){super(...(args.length?args:[instant]));}
    static now(){return ActualDate.parse(instant);}
  };
  let root;
  try {
    const {createRoot}=await import('react-dom/client');
    const {ScheduleTimePicker}=await vite.ssrLoadModule('/src/prototype/ScheduleTimePicker.tsx');
    const {editorSaveBarText}=await vite.ssrLoadModule('/src/prototype/editor-save-bar-messages.ts');
    const {APP_LOCALES}=await vite.ssrLoadModule('/src/prototype/admin-locale.ts');
    root=createRoot(document.getElementById('root'));
    const confirmed=[];
    const render=async(props={})=>act(()=>root.render(React.createElement(ScheduleTimePicker,{
      key:JSON.stringify(props),field:'startsAt',value:'2027-01-20T11:22:33',timeZone:'Asia/Shanghai',locale:'en',
      onClose:()=>{},onConfirm:value=>confirmed.push(value),...props,
    })));
    const today=()=>document.querySelector('[data-picker-today]');
    const clock=()=>[...document.querySelectorAll('select')].map(el=>el.value);
    await render();
    assert.deepEqual([...document.querySelectorAll('footer button')].map(el=>el.textContent),['Cancel','Today','Confirm']);
    assert.equal(document.querySelector('[class*="selectionDialogBody"] small'),null);
    await act(()=>today().click());
    assert.ok(document.querySelector('[data-day="2026-12-17"][aria-pressed="true"]'),'Shanghai is already on the next day');
    assert.deepEqual(clock(),['11','22','33']);
    assert.deepEqual(confirmed,[]);
    await act(()=>document.querySelector('footer button:last-child').click());
    assert.deepEqual(confirmed,['2026-12-17T11:22:33']);
    await render({field:'endsAt',minimum:'2026-12-18T10:00:00'});
    assert.equal(today().disabled,true);
    instant='2026-12-17T17:30:00Z';
    await act(()=>document.dispatchEvent(new window.Event('visibilitychange')));
    assert.equal(today().disabled,false);
    instant='2026-12-18T17:30:00Z';
    await act(()=>today().click());
    assert.ok(document.querySelector('[data-day="2026-12-19"][aria-pressed="true"]'));
    instant='2026-12-16T17:30:00Z';
    await render({field:'endsAt',minimum:'2026-12-17T14:25:40'});
    await act(()=>today().click());
    assert.deepEqual(clock(),['14','25','40']);
    for(const locale of APP_LOCALES){
      await render({locale});
      assert.equal(today().textContent,editorSaveBarText(locale).today);
      assert.ok(today().textContent.trim());
    }
  } finally {
    if(root)await act(()=>root.unmount());
    globalThis.Date=ActualDate;
    Object.assign(globalThis,previous);
    dom.window.close();
    await vite.close();
  }
});
