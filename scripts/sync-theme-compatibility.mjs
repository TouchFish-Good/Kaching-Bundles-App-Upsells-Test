// i18n/ and public/ are shared sources; OS2.1 has its own localization format.
// Do not run generate-theme-i18n.mjs here: it would overwrite edited copy.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../theme-app-extension/', import.meta.url);
const check = process.argv.includes('--check');
const read = path => readFile(new URL(path, root));
const optionalRead = path => read(path).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
const list = path => readdir(new URL(path, root)).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
const outputs = new Map();
const locales = {};
const templatePath = 'compatibility/blocks/app-block.html';
const template = (await read(templatePath)).toString('utf8');
const schemaPattern = /{{#schema}}([\s\S]*?){{\/schema}}/;
const schemaMatch = schemaPattern.exec(template);
if (!schemaMatch) throw new Error(`${templatePath}: missing schema block`);
const schema = JSON.parse(schemaMatch[1]);
const embedPath = 'compatibility/blocks/app-embed-block.html';
const embed = (await optionalRead(embedPath))?.toString('utf8');
const embedKeys = [...(embed || '').matchAll(/{{\s*t\s+'([^']+)'\s*}}/g)].map(([, key]) => key);
// Editor t: references are resolved from locales/<language>.schema.json.
// Inline schema.locales and the regular locale JSON supply storefront copy.
const editorKeys = new Set();
function collectEditorKeys(value) {
  if (typeof value === 'string' && value.startsWith('t:')) editorKeys.add(value.slice(2));
  else if (value && typeof value === 'object') Object.values(value).forEach(collectEditorKeys);
}
for (const source of [embed, (await optionalRead('blocks/app-embed-block.html'))?.toString('utf8')]) {
  if (!source) continue;
  const { name, settings } = JSON.parse(schemaPattern.exec(source)[1]);
  collectEditorKeys({ name, settings });
}
const keys = [...template.matchAll(/{{\s*t\s+'([^']+)'\s*}}/g)].map(([, key]) => key);
const sources = (await list('i18n/')).filter(name => name.endsWith('.json') && !name.endsWith('.schema.json')).sort();
for (const name of sources) {
  const content = await read(`i18n/${name}`);
  const locale = name.slice(0, -5);
  const copy = JSON.parse(content.toString('utf8'));
  for (const key of [...keys, ...embedKeys]) {
    if (typeof key.split('.').reduce((value, part) => value?.[part], copy) !== 'string') {
      throw new Error(`${locale}: missing storefront translation ${key}`);
    }
  }
  if (editorKeys.size) {
    const editorName = `${locale}.schema.json`;
    const editor = await read(`i18n/${editorName}`);
    const editorCopy = JSON.parse(editor.toString('utf8'));
    for (const key of editorKeys) {
      const value = key.split('.').reduce((entry, part) => entry?.[part], editorCopy);
      if (typeof value !== 'string' || !value.trim()) throw new Error(`${locale}: missing editor translation ${key}`);
    }
    outputs.set(`compatibility/locales/${editorName}`, editor);
  }
  locales[locale] = copy;
  outputs.set(`compatibility/locales/${name}`, content);
}
if (!locales.en) throw new Error('i18n/en.json is required as the shared English source');
const editorEnglish = JSON.parse((await read('i18n/en.schema.json')).toString('utf8'));
const name = editorEnglish.appBlock?.block?.name;
if (typeof name !== 'string' || !name.trim() || name.startsWith('t:')) throw new Error('Missing literal English app block name');
// Preserve the existing literal root block name and legacy inline runtime locales.
const generatedSchema = { ...schema, name, settings: schema.settings ?? [], locales };
// Use a callback so merchant copy containing $& or $1 is never interpreted as
// a String.replace substitution. Preserve placeholder strings verbatim.
// Both OS2.1 blocks share 100 KiB. Keep one compact line per locale.
const schemaJson = JSON.stringify(generatedSchema, null, 2);
const compactSchema = schemaJson.replace(JSON.stringify(locales, null, 2).replaceAll('\n', '\n  '), () =>
  '{\n' + Object.entries(locales).map(([key, copy]) => '    ' + JSON.stringify(key) + ': ' + JSON.stringify(copy)).join(',\n') + '\n  }');
const generatedTemplate = template.replace(schemaPattern, () => `{{#schema}}\n${compactSchema}\n{{/schema}}`);
if (embed && embedKeys.length) {
  const embedSchema = JSON.parse(schemaPattern.exec(embed)[1]);
  const embedLocales = {};
  for (const [locale, copy] of Object.entries(locales)) {
    const translated = embedSchema.locales?.[locale]?.name ? { name:embedSchema.locales[locale].name } : {};
    for (const key of new Set(embedKeys)) {
      const parts = key.split('.'); let target = translated;
      for (const part of parts.slice(0, -1)) target = target[part] ||= {};
      target[parts.at(-1)] = parts.reduce((value, part) => value[part], copy);
    }
    embedLocales[locale] = translated;
  }
  outputs.set(embedPath, Buffer.from(embed.replace(schemaPattern, () => `{{#schema}}\n${JSON.stringify({...embedSchema, locales:embedLocales}, null, 2).replace(JSON.stringify(embedLocales, null, 2).split("\n").join("\n  "), () => JSON.stringify(embedLocales))}\n{{/schema}}`)));
}
let blockBytes = Buffer.byteLength(generatedTemplate);
for (const block of await list('compatibility/blocks/')) {
  if (block !== 'app-block.html' && block.endsWith('.html')) blockBytes += (outputs.get(`compatibility/blocks/${block}`) || await read(`compatibility/blocks/${block}`)).length;
}
if (blockBytes > 102400) throw new Error(`OS2.1 blocks exceed 100 KiB (102400 bytes): ${blockBytes}`);
outputs.set(templatePath, Buffer.from(generatedTemplate));
for (const asset of ['app-block.js', 'app-block.css', 'cart-associations.js']) outputs.set(`compatibility/assets/${asset}`, await read(`public/${asset}`));

const blocked = [];
for (const name of await list('compatibility/locales/')) {
  const path = `compatibility/locales/${name}`;
  if (outputs.has(path)) continue;
  blocked.push(`${path} (not generated; review and remove manually)`);
}
if (blocked.length) {
  console.error(`Unmanaged OS2.1 locale files preserved:\n${blocked.join('\n')}`);
  process.exitCode = 1;
} else {
  const stale = [];
  for (const [path, content] of outputs) {
    if (!(await optionalRead(path))?.equals(content)) stale.push(path);
  }
  if (check) {
    if (stale.length) {
      console.error(`Outdated OS2.1 resources. Run npm run theme:sync:\n${stale.join('\n')}`);
      process.exitCode = 1;
    } else console.log(`OS2.1 resources verified (${outputs.size} files, ${sources.length} languages, ${blockBytes} block bytes).`);
  } else {
    for (const [path, content] of outputs) {
      if (!stale.includes(path)) continue;
      await mkdir(new URL('.', new URL(path, root)), { recursive: true });
      await writeFile(new URL(path, root), content);
    }
    console.log(`OS2.1 resources synchronized (${outputs.size} files, ${sources.length} languages, ${blockBytes} block bytes).`);
  }
}
