# 捆绑商品标签变量

用户明确授权与上一批样式显示／移除赠品优惠金额一起推送并部署测试环境。正式环境不改动，2.1／3.0组件仍由用户发布。提交与部署结果以交付回执为准。

| 变量 | 含义 | 示例 |
| --- | --- | --- |
| {discount_text} | 翻译页独立配置的捆绑优惠文案 | Save／优惠 |
| {saving_amount} | 所选捆绑商品平时售价－折后价 | 售价$20、优惠10%，为$2.00 |
| {discount_value} | 当前市场适用的规则配置值 | 10%；固定价$5显示$5.00，实际节省$15.00 |

不改价格计算、不加API请求、不迁移数据库；不改普通标签，已保存标签按原内容显示。译文单次文本替换，不执行HTML；缺少可信金额时隐藏相应变量模板，避免显示假零价格。锁定时的优惠展示不进入当前订单金额。

实现：
- shared/offer-core.mjs、.cjs、.d.cts：共享标签替换。
- web/src/prototype/OfferModulePanel.tsx、offer-ui-copy.ts：16语言三个插入按钮。
- offer-selection.ts、OfferPreview.tsx：复用当前市场／档位已解析的配置值和优惠金额。
- storefront-copy.ts、storefront-translation-defaults.ts、Translations.tsx、translation-offers-preview.ts：独立可编辑文案及翻译页样例。
- worker/src/db/translations.ts：接受新翻译键，已通过真实SQLite仓储保存／读取验证。
- scripts/theme-offer-runtime.js、theme-app-extension/public/app-block.js、compatibility/assets/app-block.js：原生标签渲染。
- 两代blocks/app-block.html及36份i18n JSON、36份compatibility/locales JSON：主题本地化静态文案。
- 现有offer-card-presentation、offer-preview-refinement、storefront-translation-defaults、translation-offers-preview、receipt-templates测试及设计／进度文档。

本地Chrome／Playwright，1440px和390px，http://127.0.0.1:4201：6组真实组件测试通过，包含编辑器点击三个变量、保留原商家文案、切换款式时金额更新和原生2.1／3.0显示。无浏览器错误、框架覆盖或空白页面。目录／接口使用本地模拟，未操作真实店铺。Browser技能插件不可用，使用本地Chrome。

原生测试覆盖百分比、固定减免、固定价、指定市场金额、变体价格变化、缺少价格、译文HTML／占位符不递归；预览测试覆盖市场补充价与固定汇率切换。新增断言先在旧代码失败，再在实现后通过。最终构建／类型／测试结果记录在APP_PROGRESS及交付回执。未运行无关全量回归。

截图：
- [修改前](before-editor.png)
- [编辑器桌面](after-editor-1440.png)、[编辑器手机](after-editor-390.png)
- [2.1桌面](after-theme-2.1-1440.png)、[2.1手机](after-theme-2.1-390.png)
- [3.0桌面](after-theme-3.0-1440.png)、[3.0手机](after-theme-3.0-390.png)
- [浏览器结果](browser.json)

已实际查看手机编辑器和3.0截图。临时脚本／测试／构建／发布核验日志在/tmp/qb-bundle-labels/；本目录不保存凭据。新文案的原生展示需要用户发布对应组件；Function无需因本批展示变更发布。
