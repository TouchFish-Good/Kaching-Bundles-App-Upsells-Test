## 商品范围

`product-scope.ts` 负责四个选项、16 种应用语言和范围转换。`all` 配空的 `excludedProductIds` 表示全部商品，配非空数组表示排除指定商品。商品 ID 始终用字符串。指定商品和分类沿用 `products`、`collections`。兼容读取旧版本自动生成的附加商品排除记录。

`CampaignProductPicker` 复用搜索、分页、全选和回显。预览的隐藏商品列表与普通选择器的禁选列表分离。`collection-pages.ts` 仅在同一编辑器共享进行中的分类分页请求。所有读取方都取消时终止请求。

## 赠品标签安全分段渲染（最新补充）

共享 `formatGiftLabelParts` 一次解析赠品模板，保留价格变量身份；React与原生运行时仅为价格片段生成 `del`，其余使用安全文本节点。旧 `formatGiftLabel` 保留纯文本返回值。标题下方、角标、锁定标签复用同一分段结果，生成组件资源保持同步。无 `innerHTML` 或递归变量替换，不新增API／存储字段或Function协议。

## 赠品标签与选择器（本批确认）

OfferModulePanel为赠品标签提供三个变量按钮；OfferPreview和原生runtime共用formatGiftLabel单次文本替换。StorefrontTranslations及Worker白名单新增widget.gifts.discount_text，原公开翻译机制保持。OfferPreviewVariant新增可选compareAtPrice金额对象，原生模板新增data-compare-at-price；都是展示字段，不进入Function配置。原生款式选择器增加qb-offer-variant-field父容器，对齐React的variantDropdown父级fit-content／select100%结构，保留多列顺序和单款式文本。

## 2026-12-18 档位内赠品组件与数据

`OfferStyleEditor`移除赠品／捆绑的list选项，赠品额外提供tiered图标及16语言名称。共享`OfferLayout.cardLayout`新增`tiered`，严格校验仅允许gifts使用；默认值、历史list兼容及Function投影保持既有规则。后台／D1与公开接口沿用原`gifts.style.desktop.layout.cardLayout`、`gifts.style.mobile.layout.cardLayout`字段，无数据库迁移、额外API请求或新Function金额字段。

`StorefrontWidget`在每档内传入候选数量，`OfferPreview`先按候选档位过滤每条规则，锁定状态与展示价格沿用实际选中数量，原`useOfferSelection`仍是明细与合计来源。原生`createOffers`复用可信目录校验与已有规则，档位视图共享款式选择但不参与主控制器的quote累加。渲染及卸载清理各视图观察器／定时器，重建后恢复当前赠品款式下拉框的键盘焦点。

2.1与3.0共用生成后的运行时与样式；保留2.1独有轮播箭头外观。新配置需配合新版主题运行时，不能用本地模拟验证替代商家主题发布后的实际验收。

## 2026-12-08：赠品／捆绑板块换位与单款式展示（本批本地更新）

OfferModuleSorter通过DndContext与稳定kind键保留子面板状态，排序手柄作为OfferModulePanel的sortControl标题插槽；使用独立样式文件。共享offerModuleOrder处理默认顺序、模块序号与严格校验的公开排列；displayOrder为可选显示字段，不进入OfferFunctionModule。Worker公开投影移除模块displayOrder，另给campaign.offerModuleOrder数组，避免旧主题的严格模块校验拒绝配置。OfferPreview与两代生成主题读取对应顺序，OfferVariantPicker使用售罄标签；单规格卡片使用原规格字体变量和布局顺序。

## 2026-12-08：市场提示、捆绑编号与空分类反馈（本批本地更新）

MarketCombinationNotice 按档位汇总市场和来源，捆绑来源包含ruleId与当前items索引；OfferModulePanel 的legend使用相同顺序编号。CampaignEditor与捆绑共享两列／三列市场行类。useCampaignPreviewProduct区分未选分类和首分类为空；collection-scope-feedback维护16语言反馈与非持久化保存上下文，父页在保存成功后发送空分类草稿提示。

# Component Inventory

## 2026-12-03 商品行身份与当前商品过滤（本批规则）

Worker 活动匹配及 catalogScope/buildDiscountRule 不再自动将配件 Product 加入主商品排除。createOffers/useOfferSelection 在渲染前过滤当前 Product。Go mainRequest/evaluateOffersV2 依据商品行协议身份隔离主商品与配件；配件额度排除与其自身同 Product 的主商品来源。组合加购防止同 Product 自我组合的校验保留。


## 2026-11-26 测试环境界面与预览修订（本批最新规则）

新增OfferVariantPicker（≤5内联/>5复用SelectionDialog）、OfferTriggerEditor（动态tierId预设/自定义）、OfferColorPicker（共用色谱算法及弹层样式）；OfferStyleEditor复用折扣布局/颜色/字体控件。OfferPreview将模拟checked与可信included分开。Worker预览添加available/sold_out/unknown及不可用原因，保留REST核验后的款式标题与选项；价格仍仅在已验证主市场/默认币种上下文返回。共享layout新增可选cardLayout，旧配置保持兼容。

本节取代下方历史段落中“关闭隐藏配置”和“预览缺价禁用勾选”的约定；赠品自动加入、捆绑每规则1件、原生目录及实际优惠校验不变。实现与本地证据见[本批验收记录](local/gifts-bundles-refinement/README.md)。本批未推送或部署，真实平台验收另列。


**用户最新交互裁定（Task7已本地验证，取代此前冲突展示约定）：** 捆绑每规则固定1件，新旧配置统一为 `quantity=1`，商家和买家均无捆绑数量选择器，每规则只提供一个款式槽位；赠品配置数量仍可设置。每个合格主Product为捆绑规则贡献1件额度的既有独立额度池语义保持。赠品卡片不显示 Included/已包含/随单加入等重复状态文案；捆绑选择与取消使用原生 `input type="checkbox"`，保留单选/多选配置及锁卡点击解锁并选择。此裁定已在Task7完成本地实现与验证：共享规范化、SQLite/D1读写、公开与Function投影、Go执行、React和两代主题一致；实际本地截图与测试见 `docs/local/gifts-bundles-task7/`。全分支独立审阅已完成；整合修复的一次定向复审及真实平台验收仍未完成。

## 测试环境双模块组件（2026-11-25，本地已实现）

翻译字段清单增加`widget.gifts.title`和`widget.bundles.title`，源文本分别为「🎁 Free gifts with your order」「Frequently Bought Together」。复用现有店铺/locale翻译仓储、草稿和预览，不为两个模块维护会覆盖翻译的标题副本；商家配置面板名称与前台标题分开。

模块标题行复用独立展开控件和启用 Switch：左侧箭头/图标/标题，右侧开关，按用户参考还原。`enabled` 进入活动草稿，`expanded` 仅管理配置显示；两种操作不互相触发。关闭保留模块配置，开关事件不折叠标题行；开关不嵌套于展开按钮，使用现有焦点样式。

在样式面板之后依次增加赠品与捆绑商品面板，各自管理配置、商品规则和设备样式。共用卡片/款式选择/网格与单行轮播展示、条件判定和金额工具；赠品纳入引擎自动包含全部达标规则且不提供取消，捆绑选择器支持多选/取消；共享展示实现不共享模块选择限制或编辑状态。购物车映射和 Function 计算需区分 main/gift/bundle 三种角色，防止同款式误合并与重复触发。完整边界与验收以 [测试双模块设计](superpowers/specs/2026-11-25-test-gifts-bundles-design.md) 为准，额度按合格主商品分别贡献，实际数量少于上限仍优惠，跨行不得重复发放。

已完成测试目录内的共享规则、持久化、Worker 原生索引/公开投影、编辑器/翻译页、双主题和复合购物车实现及本地验证；当前状态与截图见[交付审计](audits/2026-11-25-gifts-bundles-local-integration.md)。真实商家模板、元字段、Function ID/金额能力与购物车/结账仍未验收，未推送或部署。

前台目录采用两代主题原生 `all_products`，读取测试专用 shop metafield `qb_test_offers.catalog_v1` 的引用索引。索引不含价格/库存；Worker 决定有效活动，客户端核对 campaign/digest/capability/ID 白名单与原生上下文。无额外 Storefront Token、目录代理或公开商品/价格端点；草稿预览使用认证 Admin 能力，未知价格/可售性关闭该附件。

| 已实现组件/层 | 职责 |
| --- | --- |
| `shared/offer-core` | 规范化、资格、整数金额、每Product额度与单选择优 |
| `OfferModulePanel` / `OfferStyleEditor` / `OfferPreview` | 原保存流程、双设备样式与模拟明细 |
| Worker `offer-config` / `offer-index` / `offer-preview` | 发布引用摘要、公共v2授权、认证草稿预览 |
| `scripts/theme-offer-runtime.js` | 两代主题共享原生目录、持久选择/事务、一次加购与只读确认；生成到既有资源 |
| Go `internal/discount/accessory.go` | 实际购物车身份、额度池、排除附件反向触发与统一金额输出 |

## 应用壳

| 组件 | 职责 | 关键状态 |
| --- | --- | --- |
| `AppShell` | 侧栏、顶部栏、内容容器、移动导航 | `activePage`、sidebar open |
| `PageHeader` | 标题、面包屑、页面操作 | 可选 secondary / primary action |
| `ToastRegion` | 异步成功、错误和撤销反馈 | message、tone、action |

## 活动管理

| 组件 | 职责 | 关键状态 |
| --- | --- | --- |
| `CampaignTable` | 搜索和筛选后的活动集合 | loading、empty、filtered |
| `StatusBadge` | 以文字和颜色显示派生状态 | active/scheduled/paused/ended/draft |
| `CampaignRowActions` | 编辑、停用、删除入口 | menu open |
| `ConfirmDialog` | 不可逆操作确认 | target、pending |
| `CampaignForm` | 创建与编辑活动 | draft、validation errors |
| `ProductScopePicker` | 范围模式和排除项选择 | mode、items、exclusions |
| `TierEditor` | 编辑排序、折扣、标签、推荐位 | tiers、recommended tier |
| `ScheduleFields` | 开始/结束时间与时区提示 | startsAt、endsAt |
| `CampaignOverlapGuard` | 将活动范围展开、与当前/将生效活动比较并显示阻断性冲突 | checking、conflicts、blocked |
| `CurrencyAndCombinationPolicy` | 默认店铺币种、市场金额模式及由金额模式驱动的叠加限制 | currencyMode、marketId、combinationIntent、capability |

## Widget studio

| 组件 | 职责 | 关键状态 |
| --- | --- | --- |
| `StyleControlPanel` | 配置视觉令牌 | style draft、dirty |
| `LocaleTranslationEditor` | 维护活动默认语言与 Widget 文案翻译 | activeLocale、defaultLocale、completion、dirtyLocales |
| `LocalePreviewSelector` | 让商家在同一预览中检查语言和 fallback | requestedLocale、resolvedLocale、fallbackSource |
| `DeviceSwitch` | 切换桌面/移动预览 | device |
| `StorefrontPreview` | 模拟商品页上下文 | device、style、selected tier |
| `QuantityBreaksWidget` | 买家选择档位并展示价格 | selected tier、adding |
| `TierOption` | 一个可访问的单选档位 | selected、recommended、tag |
| `VariantBundleComposer` | 在当前选中档位卡内管理按档位数量显示的独立 Variant 槽位 | slots、tier quantity、validation |
| `VariantSlot` | 一件商品的 option 选择和当前 SKU 摘要 | selected options、matched variant |
| `OptionSelector` | 从产品 option 元数据渲染可换行的 swatch/button/dropdown/Variant Image tiles | style、option values、disabled states、image size、image radius、color caption |
| `BundlePriceSummary` | 汇总不同 SKU 的原价、预计折扣和折后总价 | lines、tier、pricing preview |
| `BundleAddState` | 加购中、成功、部分失败、失败反馈 | pending、result items |

## 组件边界

业务数据以后通过 `CampaignRepository` 和 `WidgetConfigurationRepository` 注入。展示组件只接收明确定义的 view model，不直接读取 API 或 SHOPLINE 全局对象；优惠计算则属于独立的 `PriceEngine`，需以整数最小货币单位作为输入输出。

Variant 选择进一步依赖 `ProductVariantCatalog`：它提供 `options`、`variants`、可售状态、库存和本地货币价格。`VariantBundleComposer` 只输出已解析的 `BundleSelection[]`；`BundleCartMapper` 再按 `variantId` 分组为购物车行。Function 读取的 cart line 是最终权威输入，不能信任前端预览总价或隐藏字段。

`CampaignOverlapGuard` 只能对本应用持久化的活动做确定性阻止；它不能凭空检测未授权的第三方优惠规则。`CurrencyAndCombinationPolicy` 必须把平台能力状态传入 UI：市场金额未开通时禁用配置；`presentmentFixedAmount` 时所有叠加控件均为只读关闭；店铺币种模式下可将 Order / shipping 选择映射至已确认的 Function 自动折扣叠加配置。

翻译数据应以活动默认语言和 `WidgetTranslation[locale]` 分离存储，而不是复制整份活动配置。`WidgetTranslation` 只包含可见文案；价格、Product/Variant 数据和 Function 规则保持语言无关。`LocalePreviewSelector` 使用确定性的 locale 解析器，返回 `requestedLocale`、`resolvedLocale`、`fallbackSource`，使预览和 storefront 的回退语义一致。


## 最终独立审阅整合修复（2026-11-26）

本地补齐已确认行为：设置/样式页签；捆绑固定减免/固定价的既有认证市场金额配置及精确金额草稿校验；公共V1/V2跨已发布有效活动统一排除启用附件Product，React/主题主档位价格与Go保持原价；仅Product/Variant和市场上下文变化请求附件价格；轮播真实边界禁用、原生嵌套控件键盘安全、焦点可见与RTL/手动浏览。捆绑固定1件/原生checkbox、赠品数量/自动累计及一次POST/不确定事务规则保持。详见 [交付审计](audits/2026-11-25-gifts-bundles-local-integration.md) 与最终修复截图。全分支审阅已完成并提出上述修复；一次定向复审及真实平台验收仍待完成，不代表整应用完成。

## 2026-12-08 捆绑金额来源

`offerMarketOverrideForTier`在共享核心解析固定档位的有效捆绑金额：自动档位返回基础来源，指定档位返回对应补充金额，缺少金额返回不可报价状态。React `useOfferSelection`与主题运行时／收据复用该结果，OS3和OS2.1仅同步JS。

共享保存校验仅返回所需市场补充金额缺失／币种不符的`bundle_market_amount_required`，不再报告触发档位之间的方式冲突。`MarketMoneyFeedback`仅提示捆绑市场行补填；`OfferModulePanel`将市场选择表达为补充金额设置。

Go `bundleMoneyForSource`按实际主商品来源决定金额，保留中立规则归一化及配额池；同规则的不同有效金额分别分配，单选按规则合计选择，最终仍检查Function输出兼容。

## 2026-12-08 预览来源与叠加说明

`useCampaignPreviewProduct`统一管理活动范围首项和完整规格的只读加载，以范围键和AbortController隔离过期结果，也保护手动预览选择。`CampaignEditor`复用此状态，等待／缺失／失败时不显示无关模拟商品。

`combination-policy`按触发数量区间及共享有效金额解析计算市场来源和零优惠行，`MarketCombinationNotice`展示三列来源或两列零优惠表；`combination-notice-messages`包含16种语言的简短提示。`CampaignProductPicker`统一在搜索结果、已选行和查看已选项中渲染独立下架标签。
## 2026-12-08 统一分类目录与共享选择表头

Worker的collection-catalog使用Admin GraphQL、会话固定出口和shoplineAdminHeaders，验证GID、计数、类型、身份及分页。旧kind REST分支保留兼容；新分类选择不传kind。分类商品路由也接受类型核验后的Collection GID。

SelectorListHeader复用表头、本页全选和部分选中。两类Picker批量选择时缓存当前页资料，跨页不丢标题；分类数量未知显示“—”，类型未知不伪装手动。0数量可选，全部选中分类均为0时显示启用前提。
