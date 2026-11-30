# 规格明细模板 · 本地验证

## 行为

- 赠品默认：`🎁 {product_title} {variant_name}`。
- 捆绑默认：`Bundled products · {product_title} · {variant_name}`，默认前缀随语言变化。
- `{product_title}` 为商品标题，`{variant_name}` 为所选规格。可自由排序、重复或删除；全部删除时显示商家保留的常量，清空则隐藏名称文字。数量和价格仍按原规则显示。
- 沿用原翻译存储键，已有译文原样保留；不会擅自给商家译文添加变量。纯文字旧译文会作为完整模板显示，如需标题／规格应手动添加变量。
- 变量单次替换，商品文字中的 `$&`、HTML样式文本或占位符不被再次解释。
- `Gift` 和 `Received with {product_title}` 是赠品购物车行属性名／值，未改变。

## 截图

- `reference.png`：用户当前测试后台翻译页，只读取并截图，未改动其未保存内容。
- `local-prefix.png`：本地真实 OfferReceipt 组件、示例商品；赠品默认组合、捆绑规格在前。
- `local-suffix.png`：同一组件交互后，赠品删除商品标题、捆绑删除全部变量。
- 本地临时验证页面已删除；截图证明组件渲染，不代表完整后台保存或真实店铺验收。

## 已执行验证

- Web 定向测试77项通过：编辑预览、翻译提示与默认值、字典一致性、草稿和翻译API。
- 主题卡片／显示定向测试18项通过；共享ESM／CJS模板和实际SQLite翻译仓库读写3项通过。
- Web及Worker TypeScript、前端构建、两代主题生成一致性检查通过。
- 最终全量Web回归：# tests 440, # pass 429, # fail 11。与基线对照没有新增失败。全量回归另有失败；已使用提交 `5ebff61` 的临时源码归档对照复现，未修改原始工作区以进行对照：
  - Web：campaign-adapter 的详细样式默认色；editor-structure 的覆盖冲突背景、重复档位radio、Variant price 控件；feedback-board 的Node22 JSON import assert语法；variant-display 的desktop/mobile compact、窄屏角标、slot header price、Recommended宽度、默认tier labels；widget-layout 的active device savings控件。
  - Theme：widget-mount 的默认圆角10px与断言8px不一致。
- 上述失败位于本次未修改的实现中；不将全量套件标记为通过。全量日志在 `/tmp/qb-receipt-final-full-web.txt`；基线日志 `/tmp/qb-receipt-baseline-web.txt` 和 `/tmp/qb-receipt-baseline-theme.txt`。

## 待验收

尚未推送或部署。完整测试后台的保存／重新加载、真实主题规格明细及购物车属性显示未验证。用户自行发布app-block；Worker／前端部署不会自动更新主题组件。

## 本批文件清单

- `docs/APP_PROGRESS.md`
- `docs/local/receipt-templates/README.md`
- `docs/local/receipt-templates/local-prefix.png`
- `docs/local/receipt-templates/local-suffix.png`
- `docs/local/receipt-templates/reference.png`
- `shared/offer-core.cjs`
- `shared/offer-core.d.cts`
- `shared/offer-core.mjs`
- `tests/offer-modules/receipt-templates.test.mjs`
- `tests/theme-app-extension/offer-card-presentation.test.mjs`
- `theme-app-extension/compatibility/assets/app-block.js`
- `theme-app-extension/public/app-block.js`
- `web/src/locales/de.json`
- `web/src/locales/en.json`
- `web/src/locales/es.json`
- `web/src/locales/fr.json`
- `web/src/locales/id.json`
- `web/src/locales/it.json`
- `web/src/locales/ja.json`
- `web/src/locales/ms.json`
- `web/src/locales/nl.json`
- `web/src/locales/pt-BR.json`
- `web/src/locales/sv.json`
- `web/src/locales/th.json`
- `web/src/locales/tr.json`
- `web/src/locales/vi.json`
- `web/src/locales/zh-Hans.json`
- `web/src/locales/zh-Hant.json`
- `web/src/prototype/OfferPreview.tsx`
- `web/src/prototype/storefront-copy.ts`
- `web/src/prototype/storefront-translation-defaults.ts`
- `web/src/prototype/translation-preview.ts`
- `web/test/offer-editor.test.mjs`
- `web/test/storefront-translation-defaults.test.mjs`
