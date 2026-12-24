# 翻译页文案板块验收

本批实现翻译页七个文案板块、顺序和应用多语言字段说明。代码已推送并部署到测试 Worker，正式环境未修改。

页面只渲染 21 个 storefront 文案，并按以下顺序分组：

- 区域标题：多件折扣、赠品、捆绑商品。
- 标签文案：档位优惠文案、赠品优惠文案、捆绑商品优惠文案、档位优惠标签。
- 购物车规格明细：赠品、捆绑商品。
- 价格汇总：原价、预计节省金额、折扣总价、金额计算失败时替代文案。
- 购物车按钮：按钮文案、失败、成功、结果未知。
- 档位：档位商品数量。
- 规格选择：不可用提示、缺货、请选择档位规格。

字段描述由 `translation-editor-labels.ts` 提供 16 种后台应用语言；`translationGroupCartAction` 在各语言中显示为“购物车按钮”语义。旧使用说明、购物车反馈／结账提示板块不再渲染，历史存储字段仍由默认值兼容逻辑保留。

验证命令：

```bash
cd web
npx tsc --noEmit
node --test --test-concurrency=1 test/translation-preview.test.mjs test/storefront-translation-defaults.test.mjs test/translations-fallback.test.mjs test/storefront-copy.test.mjs
npm run build
```

结果：20 项定向测试、TypeScript 检查和生产构建通过。构建仅报告现有动态导入和大 chunk 提示。
