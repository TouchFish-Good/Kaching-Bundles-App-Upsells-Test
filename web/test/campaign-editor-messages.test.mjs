import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';

for (const [key, chineseLabel] of [['variantSelectedText', '选中规格值'], ['variantSelectedBackground', '规格选中背景']]) {
test(`${key} color is editable on both devices in every application language`, async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { CampaignStyleEditor } = await vite.ssrLoadModule('/src/prototype/CampaignStyleEditor.tsx');
    const { defaultCampaignWidgetConfig } = await vite.ssrLoadModule('/src/prototype/widget-config.ts');
    const { campaignText } = await vite.ssrLoadModule('/src/prototype/campaign-editor-messages.ts');
    const { JSDOM } = await import('jsdom');
    for (const locale of ['en', 'fr', 'de', 'es', 'it', 'nl', 'sv', 'tr', 'pt-BR', 'zh-Hans', 'zh-Hant', 'id', 'ja', 'ms', 'th', 'vi']) {
      const name = campaignText(locale, `styleColor${key}`);
      assert.ok(name?.trim(), locale);
      if (locale !== 'en') assert.notEqual(name, campaignText('en', `styleColor${key}`), locale);
      if (locale === 'zh-Hans') assert.equal(name, chineseLabel);
      const instance = createInstance();
      await instance.init({ lng: locale, resources: { [locale]: { translation: {} } } });
      for (const device of ['desktop', 'mobile']) {
        const config = defaultCampaignWidgetConfig();
        config.colors[key] = device === 'desktop' ? '#123456' : '#ABCDEF';
        const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(CampaignStyleEditor, { device, value: config, onChange: () => {} })));
        const dom = new JSDOM(html);
        const input = dom.window.document.getElementById(`widget-color-${device}-${key}`);
        assert.ok(Boolean(input), `${locale}/${device}: missing color control`);
        assert.equal(input.value, config.colors[key]);
        assert.equal(input.getAttribute('aria-label'), `${name} hex`);
        dom.window.close();
      }
    }
  } finally { await vite.close(); }
});
}

test('campaign creation labels exist in all eleven application languages', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { campaignEditorMessages, campaignText } = await vite.ssrLoadModule('/src/prototype/campaign-editor-messages.ts');
    const locales = ['en', 'fr', 'de', 'es', 'it', 'nl', 'sv', 'tr', 'pt-BR', 'zh-Hans', 'zh-Hant'];
    const keys = Object.keys(campaignEditorMessages.en).sort();
    assert.ok(keys.length >= 50);
    for (const key of ['internalName', 'discountName', 'discountNameRequired', 'coverageConflictTitle', 'coverageConflictProductsTitle', 'coverageConflictCollectionsTitle', 'conflictActivityName', 'conflictDiscountName', 'conflictProductName', 'conflictCollectionName']) assert.ok(keys.includes(key), key);
    for (const key of ['marketAmounts', 'coverageUnavailable', 'saveError', 'tierRule', 'previewAuthority', 'endRequired', 'neverExpires']) assert.ok(keys.includes(key), key);
    for (const key of ['styleBadgePosition', 'styleBadgeBelow', 'styleColorvariantSelectedBorder', 'styleColoraddButtonBackground', 'styleTypecartLine']) assert.ok(keys.includes(key), key);
    for (const key of ['copyTier', 'deleteTier', 'deleteTierTitle', 'deleteTierBody', 'confirmDeleteTier', 'cancelDeleteTier']) assert.ok(keys.includes(key), key);
    for (const key of ['styleColorcardBorder', 'styleColorsavingsLabel', 'styleColoraddButtonBorder']) assert.ok(keys.includes(key), key);
    for (const locale of locales) {
      assert.deepEqual(Object.keys(campaignEditorMessages[locale]).sort(), keys, locale);
      for (const key of keys) assert.ok(campaignText(locale, key).trim(), `${locale}: ${key}`);
    }
    assert.equal(campaignText('zh-Hans', 'styleLayout'), '布局');
    assert.equal(campaignText('zh-Hans', 'styleBadgeBelow'), '副标题下方');
    assert.equal(campaignText('fr', 'campaignName'), 'Nom de la campagne');
    assert.equal(campaignText('zh-Hans', 'copyTier'), '复制档位');
    assert.equal(campaignText('zh-Hans', 'styleColorprice'), '档位售价');
    assert.equal(campaignText('zh-Hans', 'styleTypeprice'), '档位售价');
    assert.equal(campaignText('zh-Hans', 'endRequired'), '请填写结束时间。');
    assert.equal(campaignText('zh-Hans', 'neverExpires'), '永不过期');
    assert.equal(campaignText('zh-Hans', 'checking'), '检查商品范围中...');
    assert.equal(campaignText('zh-Hans', 'coverageButtonClear'), '所选商品未与其他折扣重叠');
    assert.equal(campaignText('zh-Hans', 'coverageButtonConflict'), '商品范围有折扣重叠');
    for (const locale of [...locales, 'id', 'ja', 'ms', 'th', 'vi']) {
      for (const key of ['coverageButtonClear', 'coverageButtonConflict', 'storeDiscountCombinationTitle']) {
        assert.ok(campaignText(locale, key).trim());
        if (locale !== 'en') assert.notEqual(campaignText(locale, key), campaignText('en', key), `${locale}/${key}`);
      }
    }
    for (const locale of ['id', 'ja', 'ms', 'th', 'vi']) {
      assert.notEqual(campaignText(locale, 'endsAt'), campaignText('en', 'endsAt'), locale);
      assert.notEqual(campaignText(locale, 'endRequired'), campaignText('en', 'endRequired'), locale);
      assert.notEqual(campaignText(locale, 'neverExpires'), campaignText('en', 'neverExpires'), locale);
    }
    assert.equal(campaignText('zh-Hans', 'styleColorborder'), '选中卡片边框');
    assert.equal(campaignText('zh-Hans', 'storeDiscountCombinationTitle'), '叠加主站折扣');
    assert.equal(campaignText('en', 'storeDiscountCombinationTitle'), 'Combine with store discounts');
    assert.equal(campaignText('unknown', 'storeDiscountCombinationTitle'), 'Combine with store discounts');
    assert.equal(campaignText('unknown', 'styleLayout'), 'Layout');
  } finally { await vite.close(); }
});

test('specified market notices list each selected discount type once in every application language', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { campaignText } = await vite.ssrLoadModule('/src/prototype/campaign-editor-messages.ts');
    const notices = {
      "en": "When these tiers apply specified market discounts, products discounted by this campaign (including main products, gifts and bundles) cannot combine with these store discounts: {{types}}.",
      "fr": "Lorsque ces paliers appliquent des remises propres au marché, les produits remisés par cette campagne (produits principaux, cadeaux et lots compris) ne se cumulent pas avec ces remises de la boutique : {{types}}.",
      "de": "Wenn diese Staffeln marktspezifische Rabatte anwenden, sind die durch diese Aktion rabattierten Produkte (einschließlich Hauptprodukten, Geschenken und Bundles) nicht mit diesen Shop-Rabatten kombinierbar: {{types}}.",
      "es": "Cuando estos tramos aplican descuentos específicos del mercado, los productos descontados por esta campaña (incluidos productos principales, regalos y paquetes) no se combinan con estos descuentos de la tienda: {{types}}.",
      "it": "Quando queste fasce applicano sconti specifici per mercato, i prodotti scontati dalla campagna (inclusi prodotti principali, omaggi e bundle) non sono cumulabili con questi sconti del negozio: {{types}}.",
      "nl": "Wanneer deze staffels marktspecifieke kortingen toepassen, combineren producten met campagnekorting (inclusief hoofdproducten, cadeaus en bundels) niet met deze winkelkortingen: {{types}}.",
      "sv": "När dessa nivåer tillämpar marknadsspecifika rabatter kombineras kampanjens rabatterade produkter (inklusive huvudprodukter, gåvor och paket) inte med dessa butiksrabatter: {{types}}.",
      "tr": "Bu kademelerde pazara özel indirim uygulandığında, ana ürünler, hediyeler ve paketler dahil kampanyadan indirim alan ürünler şu mağaza indirimleriyle birleştirilemez: {{types}}.",
      "pt-BR": "Quando estas faixas aplicam descontos específicos do mercado, os produtos com desconto da campanha (incluindo produtos principais, brindes e pacotes) não acumulam estes descontos da loja: {{types}}.",
      "zh-Hans": "以下档位的指定市场金额优惠生效时，本活动的优惠商品（含主商品、赠品及捆绑商品）不可叠加主站{{types}}。",
      "zh-Hant": "以下檔位的指定市場金額優惠生效時，本活動的優惠商品（含主商品、贈品及捆綁商品）不可疊加主站{{types}}。",
      "ja": "以下の段階で市場指定金額の割引が適用される場合、本キャンペーンの割引商品（主商品、ギフト、セット商品を含む）は、次のストア割引と併用できません：{{types}}。",
      "id": "Saat tingkat ini menerapkan diskon khusus pasar, produk yang didiskon kampanye (termasuk produk utama, hadiah dan bundel) tidak digabungkan dengan diskon toko berikut: {{types}}.",
      "ms": "Apabila peringkat ini menggunakan diskaun khusus pasaran, produk yang didiskaun oleh kempen (termasuk produk utama, hadiah dan bundle) tidak digabungkan dengan diskaun kedai berikut: {{types}}.",
      "th": "เมื่อระดับต่อไปนี้ใช้ส่วนลดจำนวนเงินเฉพาะตลาด สินค้าที่ได้รับส่วนลดจากแคมเปญนี้ (รวมสินค้าหลัก ของขวัญ และชุดสินค้า) จะไม่สามารถรวมกับส่วนลดร้านค้าต่อไปนี้: {{types}}",
      "vi": "Khi các bậc này áp dụng giảm giá riêng theo thị trường, sản phẩm được chiến dịch giảm giá (gồm sản phẩm chính, quà tặng và gói) không cộng dồn với các giảm giá cửa hàng sau: {{types}}."
};
    for (const [locale, template] of Object.entries(notices)) {
      const separator = locale.startsWith('zh') ? '、' : ', ';
      const types = ['otherProductDiscounts', 'orderDiscounts', 'shippingDiscounts'].map((key) => campaignText(locale, key)).join(separator);
      assert.equal(campaignText(locale, 'marketCombinationNotice', { types }), template.replace('{{types}}', types), locale);
    }
  } finally { await vite.close(); }
});

test('creation form and style controls follow the selected app language', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { CampaignEditor } = await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');
    const instance = createInstance();
    await instance.init({ lng: 'zh-Hans', resources: { 'zh-Hans': { translation: { createCampaign: '创建活动', campaignTitle: '多件优惠', saveDraft: '保存草稿', publish: '发布', cancel: '取消' } } } });
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(CampaignEditor, { campaign: null, campaigns: [], onCancel: () => {}, onSave: () => {}, notify: () => {} })));
    assert.match(html, /商品范围/);
    assert.match(html, /设置/);
    assert.match(html, /样式/);
    assert.match(html, /卡片圆角/);
    assert.match(html, /添加档位/);
  } finally { await vite.close(); }
});


test('savings label typography has a localized title in all sixteen application languages', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { campaignText } = await vite.ssrLoadModule('/src/prototype/campaign-editor-messages.ts');
    for (const locale of ['en', 'fr', 'de', 'es', 'it', 'nl', 'sv', 'tr', 'pt-BR', 'zh-Hans', 'zh-Hant', 'id', 'ja', 'ms', 'th', 'vi']) {
      const label = campaignText(locale, 'styleTypesavingsLabel');
      assert.ok(label.trim() && label !== 'styleTypesavingsLabel', locale);
      if (locale !== 'en') assert.notEqual(label, campaignText('en', 'styleTypesavingsLabel'), locale);
    }
    assert.equal(campaignText('zh-Hans', 'styleTypesavingsLabel'), '预计节省标题');
  } finally { await vite.close(); }
});

test('end time validation and its summary heading are localized in every app language', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { APP_LOCALES } = await vite.ssrLoadModule('/src/prototype/admin-locale.ts');
    const { campaignText } = await vite.ssrLoadModule('/src/prototype/campaign-editor-messages.ts');
    for (const locale of APP_LOCALES.filter(locale => locale !== 'en')) {
      for (const key of ['saveError', 'endAfterStart', 'endsAt', 'endRequired']) {
        assert.notEqual(campaignText(locale, key), campaignText('en', key), `${locale} / ${key}`);
      }
    }
  } finally { await vite.close(); }
});
