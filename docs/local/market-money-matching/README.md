# 捆绑跟随生效档位：本地交付（2026-12-08）

本批仅修改测试仓库 `/Users/SL/Desktop/多件折扣-测试环境/duojianzhekou-test`。用户已明确授权本批其余40个配套文件推送及部署；已部署测试Worker与后台前端，Git提交／推送结果以本次交付回执为准。其他任务的网关变更已单独提交为`341ecdd`，不是本批内容。

用户明确自行处理`product-discount-customizations`发布。本批将Function源码／测试列为交接范围，其余配套列为拟推送范围；没有擅自发布Function或操作真实购物车。

本批其余配套提交信息：`feat: follow active tier for bundle market amounts`。

## 测试环境部署（2026-12-08）

- Worker：`shopline-quantity-breaks-test`；域名：`https://app-test.vswwy.cn`。
- 活动版本：`b018a274-9c1d-4763-9f77-4845649c6808`，部署列表回读为100%。
- web构建、前端／Worker类型检查、Worker dry-run通过；从web目录运行金额交互等20项通过。起初从根目录启动的4项Vite测试因工作目录错误无法加载页面，改正目录后通过。共享核心／主题与匹配规则23项通过（上次交接复核）。
- 自定义域名及workers.dev的首页／health均200；线上入口和业务JS的SHA-256与本地本批构建一致，旧档位不一致文案不存在，新补充金额文案存在。
- 本次仅发布Worker及后台静态资源；Function与SHOPLINE主题扩展未发布，真实结账仍待配套发布后验收。Function源码／测试继续留给用户处理；两代主题JS纳入Git推送。无D1迁移，无正式环境部署。

## 实际规则

主档位各自独立。捆绑同时保留店铺基础金额与市场补充金额：命中固定自动换算档位A时用基础金额，命中固定指定市场档位B时用捆绑自己的市场金额。不会用主商品金额覆盖捆绑金额，也不会因保存了市场金额就让A也使用市场金额。

缺少所需补充金额时只在捆绑对应市场行提示填写；不再要求触发档位统一方式。市场选择改称“市场金额设置”，表示补充金额的保存。切档不会清除已填金额，新增金额独立输入。16种后台语言同步。

固定减免示例：基础减免CNY20，美国减免USD3。A使用CNY20并由SHOPLINE换算，B使用USD3，不再换算USD3，不采用主商品减免额。每件实际减免仍不超过商品价格。

百分比／无优惠主档位保持旧有捆绑计价语义；百分比捆绑和免费规则仍按实际统一上下文计算。真正非中立的混合Function输出保护保留，不能宣称任意多主商品／多活动混合方式均可同时生效。

## 实现

- 共享`offerMarketOverrideForTier`解析有效金额来源；React预览和原生主题／收据使用相同结果。
- Go按可信来源Product的实际最高档位解析金额，配额只在兼容金额上下文间合并，中立来源继续共享中立池；免费／百分比中立候选不依赖最终不用的市场价格。
- 同规则中立与非中立行分别保留有效金额，统一计算后，单选按规则合计选择并保留全部获胜分组，保持合计溢出保护。
- 保存校验只要求可达指定固定档位需要的捆绑市场金额，保留基础值及其他市场，不强制自动档位改为指定方式。
- OS3／OS2.1仅同步JS，无CSS、焦点规则、语言资源或完整主题覆盖。

[完整场景与运算说明](SCENARIOS.md)。

## 验证

| 检查 | 实际结果 |
| --- | --- |
| 前端定向（匹配、交互、错误、预览） | 42/42通过；最新另复核固定价格／固定减免切换测试通过 |
| Worker发布投影 | 8/8通过 |
| 共享核心／原生跟随与生成JS一致性 | 最终补充8/8通过 |
| 模块全量 | 补充最后一个零金额测试前57/57通过 |
| 最终真实跨层D1→Worker→主题→Go codec | 11/11通过 |
| Go TestV2 | 全部通过，包含固定价、固定减免、缺金额、错误款式、跨上下文配额、中立来源和免费＋市场价的单选／多选 |
| 前端、Worker类型检查及web构建 | 通过；既有大分块提示保留 |
| 前端全量 | 521项：510通过、11项既有失败，无新增失败名称 |
| 主题全量 | 260项：257通过、3项既有失败；从HEAD归档复跑为258项、255通过、同样3项失败 |
| Go全量 | 仍有1项既有活动重叠测试失败，之前已在HEAD归档复现 |
| 独立审阅 | 修复中立场景后复审通过，无剩余重要问题 |

Function WASM未完成构建／发布。本机Go1.20不支持临时TinyGo0.34所需WASI目标；准备的工具仅在临时目录，没有修改全局环境。按用户最新分工，Function发布由用户自行操作。本地Go测试不能作为真实平台结账验收。

前端全量既有失败名称：

- `server campaign conversion restores missing detailed appearance defaults`
- `campaign editor separates the internal and checkout discount names and renders coverage detail rows`
- `duplicate quantities in an unsaved draft keep preview radio IDs unique`
- `style editor exposes badge placement and separate variant, cart, savings and button controls`
- `merchant variant labels mark only confirmed sold out variants and remain selectable in both lists`
- `editor preview presents desktop and mobile views with a compact product-only mode`
- `right corner badges stay in the tier header on narrow previews`
- `shows only the selected variant price in a bundle slot header`
- `reserves a readable Recommended column instead of shrinking its label`
- `editor preview presents desktop and mobile views and default tier labels`
- `campaign style editor keeps tier savings controls in the active device style`

主题全量既有失败名称：

- `OS2.1 assets and storefront locales preserve the shared source without OS3 editor locale files`
- `renders every storefront locale and a product with a single option and no compare price`
- `unchanged default desktop and mobile configuration renders a usable widget`

Go既有失败：`TestOverlappingDiscountNodesExcludeOnlyConflictedProduct`。Worker Cloudflare全量前次运行受node:vm运行器阻塞，本批未改运行器。不能标为所有测试全绿。

## 浏览器实测

使用本地固定商品／市场响应，未写入真实店铺。桌面1440×1050与手机390×844验证编辑器；另以1000×900和390×844验证真实React预览组件。Browser plugin not available，按技能使用本地Playwright，临时服务与浏览器检查后关闭。

- A与B独立设置、同一捆绑覆盖A／B并保留市场补充值可以保存；主档位无兼容提示。
- 缺少美国补充金额时保存被拦截，提示具体B档位；填写入口／来源跳转准确，独立填写后可保存且其他金额保留。
- 将触发条件扩至自动及指定档位后不再报方式冲突，已填补充值不会清除。
- 实际预览：固定测试汇率0.1，基础价CNY100、美国价USD12、美国原价USD20。A显示USD10／减免USD10，B显示USD12／减免USD8，再切回A恢复USD10，补充值仍为1200最小单位。
- 页面身份、非空、无错误层、无页面异常及移动横向溢出检查通过。

## Function交接文件（用户自行处理）

- `product-discount-customizations/internal/discount/accessory_test.go`
- `product-discount-customizations/internal/discount/accessory.go`

## 本批拟推送文件清单（其余配套）

修改校验、共享核心、预览／主题运行时、说明及回归，更新规范和进度；新增测试和证据。Function目录不包含在以下拟推送范围；其他已提交任务不重复纳入。

- `shared/offer-money-conflicts.mjs`
- `shared/offer-money-conflicts.d.mts`
- `web/src/prototype/CampaignEditor.tsx`
- `web/src/prototype/MarketMoneyFeedback.tsx`
- `web/src/prototype/OfferModulePanel.tsx`
- `web/src/prototype/offer-money-conflict-details.ts`
- `web/src/prototype/offer-money-messages.ts`
- `web/test/offer-money-matching.test.mjs`
- `web/test/market-money-feedback.test.mjs`
- `web/test/offer-money-conflict-details.test.mjs`
- `web/test/market-combination-notice.test.mjs`
- `worker/test/offer-money-context.unit.test.ts`
- `docs/REQUIREMENTS.md`
- `docs/DESIGN_SPEC.md`
- `docs/USER_FLOWS.md`
- `docs/COMPONENTS.md`
- `docs/APP_PROGRESS.md`
- `docs/local/market-money-matching/README.md`
- `docs/local/market-money-matching/SCENARIOS.md`
- `docs/local/market-money-matching/previous-reference.png`
- `docs/local/market-money-matching/single-valid.png`
- `docs/local/market-money-matching/conflict-desktop.png`
- `docs/local/market-money-matching/conflict-mobile.png`
- `docs/local/market-money-matching/source.png`
- `docs/local/market-money-matching/multi-product.png`
- `shared/offer-core.cjs`
- `shared/offer-core.d.cts`
- `shared/offer-core.mjs`
- `web/src/prototype/offer-selection.ts`
- `scripts/theme-offer-runtime.js`
- `theme-app-extension/public/app-block.js`
- `theme-app-extension/compatibility/assets/app-block.js`
- `tests/offer-money-conflicts.test.mjs`
- `tests/offer-modules/follow-tier-money.test.cjs`
- `tests/theme-app-extension/follow-tier-money.test.mjs`
- `web/test/offer-preview-refinement.test.mjs`
- `docs/local/market-money-matching/follow-triggers.png`
- `docs/local/market-money-matching/preview-auto.png`
- `docs/local/market-money-matching/preview-market.png`
- `docs/local/market-money-matching/preview-mobile.png`

## 截图

![此前参考](previous-reference.png)

![配套市场金额说明](single-valid.png)

![缺少所需补充值](conflict-desktop.png)

![手机说明与提示](conflict-mobile.png)

![不同触发方式共用补充值](follow-triggers.png)

![A按基础价](preview-auto.png)

![B按独立市场价](preview-market.png)

![手机预览](preview-mobile.png)

![来源定位](source.png)

![多主商品配置仍可独立保存](multi-product.png)
