import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const script = readFileSync(new URL('../../scripts/sync-theme-compatibility.mjs', import.meta.url));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'qb-compat-sync-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'theme-app-extension/public', 'theme-app-extension/i18n', 'theme-app-extension/compatibility/blocks', 'theme-app-extension/compatibility/locales']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  writeFileSync(join(root, 'scripts/sync-theme-compatibility.mjs'), script);
  const file = path => join(root, 'theme-app-extension', path);
  const copy = { app_block: { widget: { title: 'Merchant edited title $& $1 $$', add: 'Add {quantity}' } } };
  writeFileSync(file('i18n/en.json'), JSON.stringify(copy));
  writeFileSync(file('i18n/zh-hans-cn.json'), JSON.stringify({ app_block: { widget: { title: '多件折扣', add: '添加 {quantity} 件' } } }));
  writeFileSync(file('i18n/en.schema.json'), JSON.stringify({ appBlock: { block: { name: 'Multi-item Discounts' } } }));
  writeFileSync(file('public/app-block.js'), '// shared js');
  writeFileSync(file('public/cart-associations.js'), '// cart associations');
  writeFileSync(file('public/app-block.css'), '/* shared css */');
  writeFileSync(file('compatibility/blocks/app-block.html'), "<h2>{{t 'app_block.widget.title'}}</h2>\n{{#schema}}\n" + JSON.stringify({ name: 't:appBlock.block.name', target: 'section', templates: ['products/detail'] }) + '\n{{/schema}}\n');
  const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts/sync-theme-compatibility.mjs'), ...args], { encoding: 'utf8' });
  return { file, run, copy };
}

test('generates OS2.1 inline locales from edited storefront copy and leaves OS3 sources untouched', t => {
  const { file, run, copy } = fixture(t);
  const original = readFileSync(file('i18n/en.json'), 'utf8');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const template = readFileSync(file('compatibility/blocks/app-block.html'), 'utf8');
  const schema = JSON.parse(/{{#schema}}([\s\S]*?){{\/schema}}/.exec(template)[1]);
  assert.deepEqual(schema.locales.en, copy);
  assert.ok(template.includes(JSON.stringify(copy)), 'inline locales should not spend the block budget on indentation');
  assert.equal(schema.locales['zh-hans-cn'].app_block.widget.add, '添加 {quantity} 件');
  assert.equal(schema.name, 'Multi-item Discounts');
  assert.equal(schema.locales.en.app_block.widget.add, 'Add {quantity}');
  assert.deepEqual(readdirSync(file('compatibility/locales')).sort(), ['en.json', 'zh-hans-cn.json']);
  assert.equal(readFileSync(file('i18n/en.json'), 'utf8'), original);
  assert.ok(existsSync(file('i18n/en.schema.json')));
  assert.equal(readFileSync(file('compatibility/assets/cart-associations.js'), 'utf8'), '// cart associations');
  assert.equal(run('--check').status, 0);
});

test('check detects inline locale drift without changing files', t => {
  const { file, run } = fixture(t);
  assert.equal(run().status, 0);
  const path = file('compatibility/blocks/app-block.html');
  writeFileSync(path, readFileSync(path, 'utf8').replace('Merchant edited title', 'Stale title'));
  const before = readFileSync(path, 'utf8');
  const result = run('--check');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /compatibility\/blocks\/app-block\.html/);
  assert.equal(readFileSync(path, 'utf8'), before);
});

test('preserves unmanaged editor and storefront locale files when no embed is configured', t => {
  const { file, run } = fixture(t);
  const legacy = file('compatibility/locales/en.schema.json');
  writeFileSync(legacy, readFileSync(file('i18n/en.schema.json')));
  assert.notEqual(run('--check').status, 0);
  assert.ok(existsSync(legacy), 'check is read-only');
  assert.notEqual(run().status, 0);
  assert.ok(existsSync(legacy));
  writeFileSync(legacy, '{"custom":"preserve this"}');
  writeFileSync(file('compatibility/locales/custom.json'), '{"custom":"also preserve"}');
  const result = run();
  assert.notEqual(result.status, 0);
  assert.equal(readFileSync(legacy, 'utf8'), '{"custom":"preserve this"}');
  assert.equal(readFileSync(file('compatibility/locales/custom.json'), 'utf8'), '{"custom":"also preserve"}');
});

test('refuses missing template translations and oversized blocks before writing any artifacts', t => {
  const { file, run } = fixture(t);
  writeFileSync(file('i18n/zh-hans-cn.json'), '{}');
  const template = readFileSync(file('compatibility/blocks/app-block.html'), 'utf8');
  const result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /zh-hans-cn.*app_block.widget.title/);
  assert.equal(readFileSync(file('compatibility/blocks/app-block.html'), 'utf8'), template);
  assert.equal(existsSync(file('compatibility/assets/app-block.js')), false);
  writeFileSync(file('i18n/zh-hans-cn.json'), JSON.stringify({ app_block: { widget: { title: '字'.repeat(40000) } } }));
  const oversized = run();
  assert.notEqual(oversized.status, 0);
  assert.match(oversized.stderr, /102400|100\s*KiB/);
  assert.equal(readFileSync(file('compatibility/blocks/app-block.html'), 'utf8'), template);
});


test('sync generates embed-local translations for all locales and detects drift without copying unrelated widget text',t=>{
 const {file,run}=fixture(t);
 writeFileSync(file('compatibility/blocks/app-embed-block.html'),`<div data-label="{{t 'app_block.widget.title'}}"></div>\n{{#schema}}${JSON.stringify({name:'Cart offer linking',target:'body',settings:[],locales:{en:{name:'Cart offer linking'}}})}{{/schema}}`);
 assert.equal(run().status,0);
 const schema=JSON.parse(readFileSync(file('compatibility/blocks/app-embed-block.html'),'utf8').match(/{{#schema}}([\s\S]*?){{\/schema}}/)[1]);
 assert.equal(schema.locales.en.name,'Cart offer linking');assert.equal(schema.locales['zh-hans-cn'].app_block.widget.title,'多件折扣');assert.equal(schema.locales.en.app_block.widget.add,undefined);
 const path=file('compatibility/blocks/app-embed-block.html');writeFileSync(path,readFileSync(path,'utf8').replace('多件折扣','过期文案'));assert.notEqual(run('--check').status,0);
 assert.equal(run().status,0);writeFileSync(file('i18n/zh-hans-cn.json'),'{"app_block":{"widget":{"add":"添加"}}}');assert.notEqual(run().status,0);
});

test('embed editor translations are published in separate OS2.1 schema files', t => {
  const { file, run } = fixture(t);
  for (const locale of ['en', 'zh-hans-cn']) {
    writeFileSync(file(`i18n/${locale}.schema.json`), JSON.stringify({ appBlock: { block: { name: 'Multi-item Discounts' }, cartBadgeHelp: { title: `${locale} reminder`, message: 'Contact appideasbox@gmail.com $&' } } }));
  }
  writeFileSync(file('compatibility/blocks/app-embed-block.html'), '{{#schema}}' + JSON.stringify({ name: 'Cart offer linking', settings: [{ type: 'group_header', label: 't:appBlock.cartBadgeHelp.title', info: 't:appBlock.cartBadgeHelp.message' }, { type: 'group_header', label: '赠品标签' }] }) + '{{/schema}}');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const schema = JSON.parse(/{{#schema}}([\s\S]*?){{\/schema}}/.exec(readFileSync(file('compatibility/blocks/app-embed-block.html'), 'utf8'))[1]);
  assert.equal(schema.name, 'Cart offer linking');
  assert.equal(schema.settings[1].label, '赠品标签');
  for (const locale of ['en', 'zh-hans-cn']) {
    const editor = JSON.parse(readFileSync(file(`compatibility/locales/${locale}.schema.json`), 'utf8'));
    assert.equal(editor.appBlock.cartBadgeHelp.title, `${locale} reminder`);
    assert.equal(editor.appBlock.cartBadgeHelp.message, 'Contact appideasbox@gmail.com $&');
    const published = JSON.parse(readFileSync(file(`compatibility/locales/${locale}.json`), 'utf8'));
    assert.equal(published.appBlock, undefined);
    assert.ok(published.app_block.widget.title);
  }
  assert.equal(run('--check').status, 0);
});

test('legacy locale bootstrap cannot overwrite edited storefront or embed translations',t=>{
  const {file}=fixture(t);
  const path=file('../scripts/generate-theme-i18n.mjs');
  writeFileSync(path,readFileSync(new URL('../../scripts/generate-theme-i18n.mjs',import.meta.url)));
  const editor={appBlock:{cartBadgeHelp:{message:'custom help'},cartBadges:{gift:'custom gift'}}};
  writeFileSync(file('i18n/en.schema.json'),JSON.stringify(editor));
  const before=readFileSync(file('i18n/en.json'),'utf8');
  const result=spawnSync(process.execPath,[path],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(file('i18n/en.schema.json'))),editor);
  assert.equal(readFileSync(file('i18n/en.json'),'utf8'),before);
});
