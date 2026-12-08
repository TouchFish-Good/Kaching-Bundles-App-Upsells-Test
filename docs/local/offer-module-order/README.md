# 赠品／捆绑顺序、售罄标签与单款式卡片

2026-12-08，测试仓库本地更新，基线 `e5eb4de`。用户已于2026-12-08明确授权本批推送并部署；以下为发布前本地验收记录，实际结果以任务发布回执为准。

## 已实现

- 两个板块标题左侧提供排序手柄。支持指针拖动、点击菜单上移／下移、键盘上下方向键；首尾菜单项按位置禁用，Escape关闭菜单并返回手柄。仅调整赠品与捆绑两板块，其他编辑区不参与排序。
- 稳定kind键保留各自展开状态、设置／样式页签、开关及配置。PC／Mobile共用当前活动的板块顺序，折扣预览即时同步；保存后读取保留顺序。各模块内部商品排序仍独立。
- 使用可选模块字段displayOrder（0／1），旧配置无字段时赠品在前。Worker公开响应剥离模块中的新字段，另提供campaign.offerModuleOrder完整排列；旧主题忽略新数组后仍正常显示，新主题按保存顺序展示。无数据库迁移。
- 调整顺序前后生成的Function折扣载荷完全一致，不修改用户的Function文件或优惠金额计算。
- 款式弹窗及内联列表中的 `(Sold out)` 改为独立标签，使用用户指定渐变与#bd002a文字。继续只标记已确认售罄库存，保留商家勾选能力。
- 商品规则只配置一个款式时，React预览与两代主题卡片仅显示一次规格值文本，不显示选择器；赠品数量多于1也不重复规格文本。配置多个款式仍保留选择器，即使过滤售罄后只剩一个可售款式。字体颜色、字号和字重沿用原规格值变量，垂直捆绑卡片沿用原规格区域的排列位置。
- 排序交互文案支持现有16种后台语言。未新增或修改focus／focus-visible等焦点伪类。

## 验证

| 范围 | 结果 |
| --- | --- |
| 编辑器共享面板及新排序整文件 | 67／67通过，含开关保留、适配器保存回读、内部商品排序、单款式、标签、菜单及键盘 |
| 核心／主题专项及修订后规则选择 | 9／9通过 |
| 实际D1 SQL保存 → Worker公开响应 | 2／2通过；覆盖新顺序、旧配置、单模块启用、Function载荷完全一致 |
| 主题与共享规则较广回归 | 290项，287通过，3项既有基线失败，见下文 |
| web与Worker TypeScript | 通过 |
| web生产构建 | 通过，保留既有大分块提示 |
| JS语法、共享ESM同步、主题生成JS同步 | 通过，两代生成JS字节一致 |
| git diff --check及焦点样式检查 | 通过 |
| 独立只读审阅 | 两项问题已修正并定向复审通过：高低面板拖拽、规格排列位置；公开投影旧主题兼容通过 |

较广主题回归的3项失败均已用HEAD `e5eb4de`的隔离导出复现，未修改其历史语言／样式断言，也未将完整套件标为全绿：

- `OS2.1 assets and storefront locales preserve the shared source without OS3 editor locale files`
- `renders every storefront locale and a product with a single option and no compare price`
- `unchanged default desktop and mobile configuration renders a usable widget`

关键命令为 `node --test`（按文件／name-pattern及低并发运行）、前端／Worker `tsc --noEmit`、web单独Vite build、`node shared/sync-offer-core.mjs --check`、`node scripts/sync-theme-offer-core.mjs --check`及两代JS的cmp。未运行根目录SHOPLINE build或发布命令，未改写主题语言文件。保留两代CSS原有差异，仅增加本批规则。

日志：`/tmp/qb-module-{web-regression,theme-regression,theme-final,order-persistence,baseline-tests,web-build}.log`。

## 浏览器实测

Browser plugin not available，使用现有Playwright和Chromium。编辑器运行真实React组件；商品、市场、价格及保存回调为本地夹具。原生主题使用两代真实生成JS／CSS，公开活动响应由本地拦截提供，未调用真实商家购物车或保存接口。

| 检查 | 证据 |
| --- | --- |
| 编辑页身份、非空、无框架错误层 | http://localhost:5187/__qa.html，Offer modules QA |
| 桌面／手机 | 1440×1050、390×844；高低面板拖动另以1440×2200实测 |
| 高低面板双向指针拖拽 | 展开赠品540px、折叠捆绑58px；向下／向上都成功 |
| 键盘／菜单／状态保留 | 换位后样式页签、展开状态、开关保留；菜单手机操作通过 |
| 编辑器与预览同步、保存payload | 两处顺序相同；保存包含gifts.displayOrder=0、bundles.displayOrder=1 |
| 售罄标签 | rgb(189,0,42)，linear-gradient(rgb(250,105,133), rgb(255,248,249) 199%) |
| 单规格样式与位置 | 测试自定义规格色rgb(18,95,170)、15px、700；React垂直捆绑order=6；多款式仍有下拉框 |
| 原生两代主题 | 桌面与手机共4组：顺序bundles／gifts、单规格各1条、多款式选择器保留，字体变量正确 |
| 页面异常／控制台错误警告 | 编辑器及4组原生主题均为0 |
| 手机横向溢出 | 编辑器与两代主题均无溢出 |

参考为本批修改前界面及HEAD版本主题实际渲染，结果截图已逐项检查：

- [编辑器参考](reference-desktop.png)／[编辑器结果](desktop.png)
- [款式弹窗参考](reference-variant-dialog.png)／[售罄标签结果](variant-dialog.png)
- [赠品预览参考](reference-gift-preview.png)／[单款式赠品结果](gift-preview.png)／[单、多款式捆绑对照](bundle-preview.png)
- [手机参考](reference-mobile.png)／[手机结果](mobile.png)／[手机排序菜单](mobile-menu.png)／[手机捆绑预览](bundle-preview-mobile.png)
- [展开板块向下拖动](drag-expanded-down.png)／[向上拖动](drag-expanded-up.png)
- [OS3桌面参考](reference-os3-desktop.png)／[结果](os3-desktop.png)；[OS3手机参考](reference-os3-mobile.png)／[结果](os3-mobile.png)
- [OS2.1桌面参考](reference-os21-desktop.png)／[结果](os21-desktop.png)；[OS2.1手机参考](reference-os21-mobile.png)／[结果](os21-mobile.png)

运行脚本：`/tmp/qb-module-ui-{visual,after}.mjs`及`/tmp/qb-module-theme-{visual,reference}.mjs`。浏览器和临时服务均在finally关闭。截图中的蓝色规格文字为验证可配置字体所用夹具，不是新增固定配色。

未验证：真实店铺保存回读、主题发布后的真实店铺前台和购物车／结账。前台新排序和单规格展示需同步发布更新后的主题JS／CSS；只部署Worker时，旧主题继续正常显示默认顺序。无需发布Function。

## 拟提交范围

建议提交：`feat(offers): reorder modules and simplify single-variant cards`

| 文件 | 变更 |
| --- | --- |
| `shared/offer-core.cjs`、生成的`offer-core.mjs`、`offer-core.d.cts` | 可选模块位置、严格顺序处理与类型 |
| `web/src/prototype/OfferModuleSorter.tsx`（新增） | 板块拖拽／菜单／键盘与占位浮层 |
| `web/src/prototype/offer-module-sorter.module.css`（新增） | 独立排序样式 |
| `web/src/prototype/offer-module-order-messages.ts`（新增） | 16语言排序交互文案 |
| `web/src/prototype/CampaignEditor.tsx` | 双模块排序容器与保存位置 |
| `web/src/prototype/OfferModulePanel.tsx` | 标题排序控件插槽 |
| `web/src/prototype/OfferPreview.tsx` | 预览排序、单规格文本 |
| `web/src/prototype/OfferVariantPicker.tsx` | 售罄标签 |
| `web/src/prototype/offers.module.css` | 标签、单规格字体与布局 |
| `worker/src/routes/storefront.ts` | 兼容旧主题的公开顺序投影 |
| `scripts/theme-offer-runtime.js` | 原生排序及单规格展示 |
| `theme-app-extension/public/app-block.js`、`compatibility/assets/app-block.js` | 同步生成两代JS |
| `theme-app-extension/public/app-block.css`、`compatibility/assets/app-block.css` | 单规格文本样式 |
| `web/test/offer-module-order.test.mjs`（新增）、`web/test/offer-editor.test.mjs` | 排序／状态／规格／标签及精确控件断言 |
| `tests/offer-modules/module-order.test.cjs`（新增）、`cross-layer.test.mjs` | 核心校验、持久化与公开投影 |
| `tests/theme-app-extension/offer-module-order.test.mjs`、`offer-single-variant.test.mjs`（新增）、`offers.test.mjs` | 原生顺序／规格与修订选择兼容 |
| `docs/REQUIREMENTS.md`、`DESIGN_SPEC.md`、`USER_FLOWS.md`、`COMPONENTS.md`、`APP_PROGRESS.md` | 本批规则与页面进度 |
| `docs/local/offer-module-order/`（新增） | 本记录及21张参考／结果截图 |

无业务文件删除。用户原有Function `accessory.go`、`accessory_test.go`及全局`web/src/pages/quantity-breaks.module.css`中的分类选择器样式删除保留本地，明确排除本批推送。用户已按AGENTS.md明确确认本批推送并部署。Function目录全部本地改动（含新增main_temp.go）均不纳入本批。
