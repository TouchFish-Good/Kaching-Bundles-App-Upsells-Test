import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

test('storefront translation drafts start in the selected language and preserve merchant edits', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { initialTranslationDraft } = await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
    assert.equal(initialTranslationDraft('zh-Hans', {})['widget.savings'], '预计节省');
    assert.equal(initialTranslationDraft('de', {})['widget.savings'], 'Voraussichtliche Ersparnis');
    assert.equal(initialTranslationDraft('zh-hant-tw', {})['widget.savings'], '預計節省');
    assert.equal(initialTranslationDraft('ar', {})['widget.savings'], 'الوفورات المتوقعة');
    assert.equal(initialTranslationDraft('de', { 'widget.savings': 'Meine Ersparnis' })['widget.savings'], 'Meine Ersparnis');
  } finally { await vite.close(); }
});

test('all supplied storefront defaults retain the required placeholders', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { initialTranslationDraft } = await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
    const { storefrontCopy, validateTranslation } = await vite.ssrLoadModule('/src/prototype/storefront-copy.ts');
    for (const locale of ['en', 'fr', 'de', 'es', 'it', 'nl', 'sv', 'tr', 'pt-BR', 'zh-Hans', 'zh-Hant', 'ar']) {
      const draft = initialTranslationDraft(locale, {});
      for (const entry of storefrontCopy) {
        assert.ok(draft[entry.key], `${locale}: ${entry.key} is missing`);
        assert.equal(validateTranslation(entry.key, draft[entry.key]), '', `${locale}: ${entry.key}`);
      }
    }
  } finally { await vite.close(); }
});

test('non-English drafts localize established copy and preserve confirmed English offer title sources', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { initialTranslationDraft } = await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
    const { storefrontCopy } = await vite.ssrLoadModule('/src/prototype/storefront-copy.ts');
    const { STOREFRONT_LOCALES } = await vite.ssrLoadModule('/src/prototype/storefront-locales.ts');

    for (const locale of STOREFRONT_LOCALES.filter((locale) => locale !== 'en')) {
      const draft = initialTranslationDraft(locale, {});
      const offerTitles = { 'widget.gifts.title': '🎁 Free gifts with your order', 'widget.bundles.title': 'Frequently Bought Together', 'widget.gifts.cart_label': '🎁 {product_title} {variant_name}' };
      for (const entry of storefrontCopy) {
        if (Object.hasOwn(offerTitles, entry.key)) {
          assert.equal(entry.source, offerTitles[entry.key]);
          assert.equal(draft[entry.key], offerTitles[entry.key], `${locale}: confirmed title default`);
          assert.equal(initialTranslationDraft(locale, { [entry.key]: 'Merchant title' })[entry.key], 'Merchant title');
          assert.equal(initialTranslationDraft(locale, { [entry.key]: '' })[entry.key], '', 'explicit empty is not missing');
        } else if (entry.key === 'widget.gift_property_value' && locale.startsWith('zh-')) {
          assert.equal(draft[entry.key], '{product_title}');
        } else assert.notEqual(draft[entry.key], entry.source, `${locale}: ${entry.key} fell back to English`);
      }
    }
  } finally { await vite.close(); }
});

test('every non-English theme language localizes the tier savings badge', () => {
  const i18nDirectory = path.resolve(import.meta.dirname, '../../theme-app-extension/i18n');
  const localeFiles = fs.readdirSync(i18nDirectory).filter((file) => file.endsWith('.json') && !file.endsWith('.schema.json') && file !== 'en.json');

  for (const file of localeFiles) {
    const translations = JSON.parse(fs.readFileSync(path.join(i18nDirectory, file), 'utf8'));
    assert.notEqual(translations.app_block.widget.tier_savings_badge, 'Save {saving_amount}', `${file}: tier savings badge fell back to English`);
  }
});

test('hidden source property fields are absent from translation UI while stored legacy copy is preserved', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { initialTranslationDraft } = await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
    const { translationUsageKeys, translationCopy } = await vite.ssrLoadModule('/src/prototype/translation-preview.ts');
    for (const [locale, name] of [['en','Gift Source'],['zh-Hans','赠品来源'],['zh-Hant','贈品來源']]) {
      const draft = initialTranslationDraft(locale, {});
      assert.equal(draft['widget.gift_property_label'], name);
      assert.equal(draft['widget.gift_property_value'], '{product_title}');
      for (const saved of [{ 'widget.gift_property_label':'Gift', 'widget.gift_property_value':'Received with {product_title}' }, { 'widget.gift_property_label':'', 'widget.gift_property_value':'' }]) {
        const retained = initialTranslationDraft(locale, saved);
        for (const key of Object.keys(saved)) assert.equal(retained[key], saved[key]);
      }
    }
    assert.equal(translationUsageKeys['widget.gift_property_label'], undefined);
    assert.ok(!translationCopy.some(entry=>entry.key.startsWith('widget.gift_property_')));
    assert.equal(translationUsageKeys['widget.gift_property_value'], undefined);
  } finally { await vite.close(); }
});

test('gift discount wording is editable, localized and can be intentionally empty', async () => {
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try {
  const {initialTranslationDraft}=await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
  const {renderStorefrontCopy}=await vite.ssrLoadModule('/src/prototype/storefront-copy.ts');
  const {translationCopy}=await vite.ssrLoadModule('/src/prototype/translation-preview.ts');
  assert.equal(initialTranslationDraft('en',{})['widget.gifts.discount_text'],'FREE');
  assert.equal(initialTranslationDraft('zh-Hans',{})['widget.gifts.discount_text'],'优惠');
  assert.equal(initialTranslationDraft('en',{'widget.gifts.discount_text':'Gift'})['widget.gifts.discount_text'],'Gift');
  assert.equal(initialTranslationDraft('en',{'widget.gifts.discount_text':'Free'})['widget.gifts.discount_text'],'Free');
  assert.equal(renderStorefrontCopy('widget.gifts.discount_text',{'widget.gifts.discount_text':''}),'');
  assert.ok(translationCopy.some(entry=>entry.key==='widget.gifts.discount_text'));
 } finally {await vite.close();}
});

test('retired locked copy has no translation control or new default and preserves other stored copy', async () => {
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try {
  const {initialTranslationDraft}=await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');
  const {translationCopy}=await vite.ssrLoadModule('/src/prototype/translation-preview.ts');
  assert.equal(translationCopy.some(entry=>entry.key==='widget.offer_locked'),false);
  assert.equal(Object.hasOwn(initialTranslationDraft('en',{}),'widget.offer_locked'),false);
  const draft=initialTranslationDraft('en',{'widget.offer_locked':'Locked55','widget.gifts.discount_text':'Gift'});
  assert.equal(draft['widget.gifts.discount_text'],'Gift');
 } finally {await vite.close();}
});

test('bundle discount wording has its own localized and editable translation',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{const{initialTranslationDraft}=await vite.ssrLoadModule('/src/prototype/storefront-translation-defaults.ts');const{renderStorefrontCopy}=await vite.ssrLoadModule('/src/prototype/storefront-copy.ts');const{translationCopy}=await vite.ssrLoadModule('/src/prototype/translation-preview.ts');assert.equal(initialTranslationDraft('en',{})['widget.bundles.discount_text'],'Save');assert.equal(initialTranslationDraft('zh-Hans',{})['widget.bundles.discount_text'],'优惠');assert.equal(initialTranslationDraft('en',{'widget.bundles.discount_text':'Special'})['widget.bundles.discount_text'],'Special');assert.equal(renderStorefrontCopy('widget.bundles.discount_text',{'widget.bundles.discount_text':''}),'');assert.ok(translationCopy.some(e=>e.key==='widget.bundles.discount_text'));}finally{await vite.close();}
});
