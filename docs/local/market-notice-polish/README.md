# 市场提示、捆绑编号与空分类反馈

2026-12-08，测试仓库本地更新，基线 `cd5f83f`。本批已于2026-12-08获得用户明确的推送并部署授权；下述为部署前本地验收记录，实际发布结果以任务回执为准。

## 本批行为

| 用户要求 | 实现与验证 |
| --- | --- |
| 零优惠文案 | “以下捆绑商品在本活动中的优惠金额为 0，可叠加主站商品折扣、订单折扣及运费折扣。”仅列出已开启的叠加类型，关闭全部类型则隐藏。 |
| 每档位一条 | 按档位合并受限市场，以顿号分隔；来源为“当前档位优惠配置、捆绑商品：#1、#2”。来源为这些市场的并集；不同市场来源不同可悬停查看对应关系。 |
| 捆绑编号 | 每张捆绑设置卡片标题前显示当前 #序号。重排、删除后按当前数组重新编号，来源表同时更新；不更改商品真实标题或规则ID。 |
| 指定金额叠加说明 | “来源优惠使用指定市场金额时，对应市场内的档位及捆绑商品优惠不可叠加主站商品折扣、订单折扣及运费折扣。”只显示已开启的类型，市场和触发条件仍按已有规则判定。 |
| 主档位市场说明 | 追加“指定市场金额优惠在对应市场不可叠加主站折扣活动。” |
| 中文空金额 | 切到指定金额以及填写后清空时显示“请填写市场金额。”保存校验不再直接显示英文必填错误。 |
| 捆绑金额选项 | “金额方式／按店铺金额自动换算／指定市场金额”。保留跟随实际生效档位的金额说明，未更改计算规则。 |
| 金额行布局 | 实际存在金额输入时三等列，否则两等列；移除默认固定列模板。≤700px维持单列。 |
| 空分类 | 未选分类提示选择；首个已选分类为空时显示专用预览空态，不使用无关目录样例。保存读取全部已选分类当前商品；全部为空可创建草稿，成功后提示先添加商品再启用；启用／更新阻止。首空但后续非空不阻止，请求失败不判空。 |

本批未修改 Function、主题扩展、SHOPLINE 请求或活动持久化结构。保存上下文只用于父页成功反馈。API 返回空范围启用错误时也转为中文。

## 检查结果

- 本批定向回归74/74通过：预览来源、空分类创建草稿及启用阻止、部分分类非空、网络失败、市场提示汇总、停用市场、来源编号、捆绑重排及共享面板交互。
- 额外错误提示／市场配置／文案5/5通过；最终来源汇总与保存错误6/6复跑通过；原混合档位保存1/1通过。这些结果含重复案例，不合并为不重复总数。
- 编辑器结构整文件28项：25通过，3项失败；均与既有基线记录名称相同，未将其标为本批通过：
  - `campaign editor separates the internal and checkout discount names and renders coverage detail rows`
  - `duplicate quantities in an unsaved draft keep preview radio IDs unique`
  - `style editor exposes badge placement and separate variant, cart, savings and button controls`
- web TypeScript、web生产构建、`git diff --check`通过。构建保留既有>500kB分块提示。
- 独立只读代码审阅未发现新增确定正确性问题；审阅代理未正常结束的部分测试不计作通过，采用主任务上述已退出运行的结果。
- 测试生成的过期Vite临时缓存已清理，未删除源文件或安装依赖。

关键命令从web目录运行：`node --test --test-concurrency=2 ...`、`node ../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`node ../node_modules/vite/bin/vite.js build`。日志位于`/tmp/qb-market-polish-{tests,extra-tests,final-logic,editor-structure,build}.log`。

## 实际浏览器检查

Browser plugin not available，使用现有Playwright和Chromium；界面加载真实React组件，商品／分类／市场API使用本地响应夹具。

地址 `http://localhost:5184/__qa.html`，标题 `Editor sync QA`，桌面1440×1050、手机390×844。验证路径：打开编辑页 → 市场汇总提示 → 展开捆绑 → 键盘调整顺序 → 捆绑和档位切换金额方式 → 清空金额 → 手机布局 → 空分类预览 → 提交并观察启用阻止。

| 检查 | 结果 |
| --- | --- |
| 页面身份／非空／框架错误层 | 通过 |
| 按档位合并市场和编号来源 | 通过 |
| 零优惠文案及叠加类型 | 通过 |
| 键盘重排及卡片／来源同步 | 通过 |
| 主档位和捆绑两列／三列切换 | 通过 |
| 中文空金额及手机单列 | 通过 |
| 手机无横向溢出 | 通过 |
| 空分类预览及启用阻止 | 通过 |
| 页面异常与控制台错误／警告 | 见最终浏览器日志；结果为0 |

参考使用HEAD版本源码及任务前用户CSS快照，在相同夹具和AppShell内实际渲染。参考与结果均保留：

- [参考桌面](reference-desktop.png)／[结果桌面](desktop.png)
- [参考叠加提示](reference-tier-notice.png)／[结果叠加提示](tier-notice.png)／[手机叠加提示](tier-notice-mobile.png)
- [参考零优惠提示](reference-bundle-notice.png)／[结果零优惠提示](bundle-notice.png)
- [捆绑金额三列](bundle-market-3.png)／[档位中文必填](tier-market-required.png)
- [参考手机](reference-mobile.png)／[手机金额单列](mobile-market.png)
- [空分类手机预览](empty-mobile.png)／[空分类启用阻止](empty-blocked.png)

脚本：`/tmp/qb-market-polish-{reference,visual}.mjs`。运行后浏览器和临时服务均关闭。

未验证：真实店铺保存回读、原生后台Toast、真实SHOPLINE购物车／结账与线上部署。草稿成功提示的触发位置已审查，编辑器回调用例已执行；浏览器夹具不替代真实平台验收。

## 拟提交与文件清单

建议提交：`fix(editor): clarify market notices and empty collection feedback`

新增／修改如下，无删除业务文件。所有截图都在本记录目录中。

| 文件 | 内容 |
| --- | --- |
| `web/src/pages/quantity-breaks.tsx` | 成功保存空分类草稿后提醒 |
| `web/src/pages/quantity-breaks.module.css` | 两列／三列金额行，市场表旧列宽移除及自动表头宽度 |
| `web/src/prototype/CampaignEditor.tsx` | 金额必填、市场行、空分类预览与保存校验 |
| `web/src/prototype/OfferModulePanel.tsx` | 捆绑序号、金额选项与市场行 |
| `web/src/prototype/MarketCombinationNotice.tsx` | 汇总来源编号、类型连接词 |
| `web/src/prototype/combination-policy.ts` | 按档位汇总、规则身份及当前索引 |
| `web/src/prototype/combination-notice-messages.ts` | 16语言叠加文案 |
| `web/src/prototype/campaign-editor-messages.ts` | 16语言市场金额说明 |
| `web/src/prototype/campaign-preview-product.ts` | 分类未选及首项为空状态 |
| `web/src/prototype/collection-scope-feedback.ts`（新增） | 16语言分类反馈、保存上下文类型 |
| `web/src/prototype/offer-money-conflict-details.ts` | 后端空分类启用错误提示 |
| `web/test/campaign-preview-source.test.mjs` | 分类空态／未选回归 |
| `web/test/collection-empty-feedback.test.mjs`（新增） | 空分类创建草稿、启用、非空后续分类和失败回归 |
| `web/test/combination-context.test.mjs` | 多市场汇总与序号身份 |
| `web/test/combination-policy.test.mjs` | 一档位一行断言 |
| `web/test/market-combination-notice.test.mjs` | 新零优惠文案 |
| `web/test/offer-editor.test.mjs` | 实际键盘重排后的标题编号 |
| `web/test/offer-money-conflict-details.test.mjs` | 空分类后端错误中文 |
| `docs/REQUIREMENTS.md`、`docs/DESIGN_SPEC.md`、`docs/USER_FLOWS.md`、`docs/COMPONENTS.md` | 本批规则与交互说明 |
| `docs/APP_PROGRESS.md` | 当前页面进度及验证边界 |
| `docs/local/market-notice-polish/`（新增） | 本记录与13张参考／结果截图 |

推送前只暂存上述已审阅范围。用户原有`product-discount-customizations/internal/discount/accessory.go`及`accessory_test.go`不纳入。本批CSS只纳入金额行和市场表宽度调整；先前的分类选择器样式删除继续保留本地，不纳入本批。未新增或修改focus／focus-visible伪类。用户已按AGENTS.md明确确认本批推送并部署，仅执行上述已审阅范围。
