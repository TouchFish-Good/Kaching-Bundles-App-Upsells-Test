# 统一分类和选择表头（2026-12-08）

仅测试仓库。用户在同一条“推送并部署”指令中列出本批列表优化范围；完成检查后按该范围发布。上一批30文件已单独推送为5bf60a6，测试后台版本f767a95b-1f54-4a86-aadb-1ff7dd4422d4。

## 实现

- 分类不再分手动／智能页签，统一collections分页搜索，标题后显示标签，商品数量右对齐；配色按用户提供值。
- 0数量可选，未知显示“—”。全部草稿选择确认为空时提示“所选分类暂无商品，添加商品后可启用活动。”保留原发布保护，不承诺全空分类可立即启用。
- 商品弹窗表头：全选／商品信息；分类：全选／商品分类／商品数量。全选只影响当前页，跨页保留、支持部分状态，排除商品跳过；单商品预览及只读已选项不提供全选。
- Collection GID类型核验后保持原始字符串，兼容既有活动与REST商品读取；不转Number。使用完整Admin文档确认的productsCount、ruleSet和image.url，不使用未经证实的collectionType。旧kind REST列表分支只作旧客户端兼容。
- 新增Admin请求均使用requestWithSession和shoplineAdminHeaders，无D1迁移，不发布Function／主题扩展。

## 验证

- Worker服务与Hono路由：6/6通过。覆盖长ID、GID详情／商品路由、类型、0与null、搜索转义、必要请求头、错误及分页。
- 前端选择器／预览定向19/19，共享赠品捆绑选择消费者68/68通过。旧测试改为定位li内复选框，避免把新表头复选框当作第一件商品。
- 前端及Worker类型检查、web构建、Worker dry-run、git diff --check通过。未重复已有全量基线；前次11项既有失败见上一批记录，不宣称全应用测试全绿。
- 独立只读审阅未发现重要问题。

## 浏览器

Browser plugin not available，使用现有Playwright和真实React编辑器，受控商品／分类响应。URL：http://localhost:5186/__qa.html；标题：Unified selectors QA；1440×1050及390×844。

实际执行：两类型与0／127计数展示、颜色核验、部分状态和本页全选、确认后保留、空首分类预览、取消、商品全选。无横向溢出、框架遮罩或pageerror。单位测试另验证跨页取消、排除商品及单选预览。

独立夹具起初缺少appShell变量，启用按钮白字无底色；坐标核验没有裁切。补齐真实appShell变量后重新验证确认按钮，没有改产品footer代码。后续将夹具Vite缓存单独隔离，避免并行单测取消共享依赖构建。浏览器与临时服务已关闭；脚本/tmp/qb-selector-visual.mjs，记录/tmp/qb-selector-final-visual.log。

## 平台边界

字段经[SHOPLINE AI Suite](plugin://shopline-ai-suite@shopline-ai-suite)完整Admin文档核实，来源见docs/SHOPLINE_API_RESEARCH.md。本批未使用真实商家会话读取分类，也未执行真实活动保存、发布或结账；本地响应合同和浏览器夹具不代替真实平台验收。

## 发布

已部署测试Worker shopline-quantity-breaks-test，活动版本`d2bebdd8-c2c8-4a60-a83a-b54754168106`，回读100%。域名https://app-test.vswwy.cn；health200，未认证分类接口401；入口及业务JS的SHA-256与本批构建一致，新表头及分类计数代码均存在。Git结果以交付回执为准。

## 文件范围

拟提交：`feat(catalog): unify collection picker and add page selection headers`。无删除，排除Function两份用户交接文件。

- `docs/APP_PROGRESS.md`
- `docs/COMPONENTS.md`
- `docs/DESIGN_SPEC.md`
- `docs/REQUIREMENTS.md`
- `docs/SHOPLINE_API_RESEARCH.md`
- `docs/USER_FLOWS.md`
- `web/src/pages/quantity-breaks.module.css`
- `web/src/prototype/CampaignCollectionPicker.tsx`
- `web/src/prototype/CampaignProductPicker.tsx`
- `web/test/campaign-product-picker.test.mjs`
- `web/test/offer-editor.test.mjs`
- `worker/src/routes/catalog.ts`
- `docs/local/unified-collection-selector/README.md`
- `docs/local/unified-collection-selector/before-collections.png`
- `docs/local/unified-collection-selector/before-products.png`
- `docs/local/unified-collection-selector/collections-desktop.png`
- `docs/local/unified-collection-selector/collections-mobile.png`
- `docs/local/unified-collection-selector/empty-collection.png`
- `docs/local/unified-collection-selector/products-desktop.png`
- `docs/local/unified-collection-selector/products-mobile.png`
- `web/src/prototype/SelectorListHeader.tsx`
- `web/test/selector-list-header.test.mjs`
- `worker/src/services/collection-catalog.ts`
- `worker/test/collection-catalog-route.unit.test.ts`
- `worker/test/collection-catalog.unit.test.ts`

## 截图

![原分类弹窗](before-collections.png)

![统一分类桌面](collections-desktop.png)

![统一分类手机](collections-mobile.png)

![空分类提示](empty-collection.png)

![原商品弹窗](before-products.png)

![商品表头桌面](products-desktop.png)

![商品表头手机](products-mobile.png)
