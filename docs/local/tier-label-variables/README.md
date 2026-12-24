# 档位标签变量验收

本批在档位标签文案右侧增加 `{discount_text}`、`{saving_amount}`、`{discount_value}` 三个变量按钮，并将赠品／捆绑字段名称改为“标签文案”。用户最新 `web/src/prototype/offers.module.css` 已纳入本批，正式环境未修改。下架商品 legend 使用缺货徽标样式；只有至少两个可售款式时才显示款式选择控件。代码已推送测试分支，Worker 版本为 `34a5b2f9-469a-4647-ae82-34d57949d2b5`。

本批新增翻译两行布局、缺货说明和下架状态兼容。档位标签变量会在 storefront 中替换为实际文案和金额；下架商品 legend 使用缺货徽标样式；只有至少两个可售款式时才显示款式选择控件。代码已推送，Worker 版本为 `b5bf442a-42b6-4a99-9863-e3b61bac6a5e`。

验证覆盖：

- CampaignEditor 的每个档位均输出三个 `data-tier-label-token` 按钮。
- 点击变量追加到 `tier.tag`，保留原有文案并自动补空格。
- 赠品和捆绑继续使用各自的三个变量集合，字段名称由 `offerText(locale, 'label')` 按应用语言返回“标签文案”语义。
- 翻译页七个板块和 21 项文案保持上一批顺序及多语言行为。

定向验证命令：

```bash
cd web
npx tsc --noEmit
node --test --test-concurrency=1 test/editor-structure.test.mjs test/offer-editor-controls.test.mjs test/translation-preview.test.mjs test/storefront-translation-defaults.test.mjs test/storefront-copy.test.mjs
npm run build
```

本地定向中，新增档位变量断言通过；当前工作树仍有既有编辑器样式／结构基线测试失败，未将其归因于本批变量改动。
