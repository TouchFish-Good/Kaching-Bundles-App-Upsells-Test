# 翻译 key 全链路审查与修复

本记录为测试环境发布前验证，已获本批推送部署授权，实际提交与版本见交付回执。主题由用户发布；正式环境和真实商家译文未写入。

## 保存失败的根因

翻译页保存时会从storefrontCopy生成整份27个key的请求，包含21个可编辑字段及6个隐藏兼容字段。前端新增了widget.tier_discount_text，Worker的允许列表漏了它；因此即使编辑的是别的文案，整份请求也会被Unknown translation key拒绝。不是商家输入错误，也不是SHOPLINE语言接口的问题。

Worker现在接受该已定义字段，并继续拒绝任意未知key、非文本及超长文本。没有删除旧译文，也没有把校验改为放行所有key。公开campaign接口原本就完整传递copy，本批未更改其授权或租户隔离。

## 已修复的断链

1. 后端补齐widget.tier_discount_text保存／读取校验。
2. 2.1／3.0主档位标签原本直接显示tier.tag，未解析变量。现在和预览一样解析discount_text、saving_amount、discount_value，固定金额使用当前市场配置，金额不可用时不编造价格。档位优惠文案支持显式留空。
3. 预览在没有自定义档位标题时使用widget.tier_items。翻译页示例档位主动使用默认标题及优惠变量，让编辑效果可见；商家活动的自定义标题保持优先。
4. 预览价格汇总金额不可计算时使用widget.calculated_at_checkout，预计节省占位不再带负号。价格不可用时不展示不可信明细，加载中的单款式省略号仍可作为加载指示。
5. 带赠品／捆绑的组合加购原本没有库存拒绝识别，Out of stock会落到通用失败／未知结果文案。现在复用纯档位的识别逻辑，使用widget.no_stock；未增加写请求或自动重试。
6. 英文主题资源与运行时的总价默认文案统一为Discounted subtotal。

## 当前翻译页21个字段逐项结果

“通过”表示实际渲染测试在对应状态观察到了该key的唯一替换标记，不仅是源代码字符串搜索。保存校验覆盖36种语言的完整27项草稿。

| key | 用途 | 预览 | 2.1 | 3.0 | 显示条件／关联说明 |
| --- | --- | --- | --- | --- | --- |
| `widget.title` | 区域标题 | 通过 | 通过 | 通过 | 主组件标题；显式空值隐藏 |
| `widget.gifts.title` | 赠品标题 | 通过 | 通过 | 通过 | 赠品开启且有可显示商品；前端动态key，原生由Worker.offerTitles传入 |
| `widget.bundles.title` | 捆绑标题 | 通过 | 通过 | 通过 | 捆绑开启且有可显示商品；前端动态key，原生由Worker.offerTitles传入 |
| `widget.tier_discount_text` | 档位优惠文案 | 通过 | 通过 | 通过 | 档位标签模板包含{discount_text}；本批修复后端校验、原生变量与空值 |
| `widget.gifts.discount_text` | 赠品优惠文案 | 通过 | 通过 | 通过 | 赠品标签模板包含{discount_text} |
| `widget.bundles.discount_text` | 捆绑优惠文案 | 通过 | 通过 | 通过 | 捆绑标签模板包含{discount_text} |
| `widget.tier_savings_badge` | 优惠金额标签 | 通过 | 通过 | 通过 | 档位优惠标签开关打开且有优惠；也被捆绑显示优惠金额复用 |
| `widget.gifts.cart_label` | 赠品购物车规格明细 | 通过 | 通过 | 通过 | 开启明细且赠品实际纳入；动态格式化商品和款式 |
| `widget.bundles.cart_label` | 捆绑购物车规格明细 | 通过 | 通过 | 通过 | 开启明细且捆绑被勾选并实际纳入 |
| `widget.original` | 价格汇总原价 | 通过 | 通过 | 通过 | 开启价格汇总 |
| `widget.savings` | 价格汇总预计节省 | 通过 | 通过 | 通过 | 开启价格汇总 |
| `widget.total` | 价格汇总折扣总价 | 通过 | 通过 | 通过 | 开启价格汇总；英文主题默认值同步Discounted subtotal |
| `widget.calculated_at_checkout` | 无法计算金额占位 | 通过 | 通过 | 通过 | 金额未知、市场价格不可用或组合报价不安全；本批补齐预览 |
| `widget.add_to_cart` | 加购按钮 | 通过 | 通过 | 通过 | 正常可销售状态；替换商品数量和折后金额 |
| `widget.cart_failure` | 加购失败反馈 | 通过 | 通过 | 通过 | 明确失败且不是库存拒绝 |
| `widget.cart_success` | 加购成功反馈 | 通过 | 通过 | 通过 | 确认成功后按钮下方显示 |
| `widget.cart_uncertain` | 加购结果未知反馈 | 通过 | 通过 | 通过 | 写入结果未能确认；不重复写入 |
| `widget.tier_items` | 档位默认标题 | 通过 | 通过 | 通过 | 活动没有自定义档位标题时；本批补齐预览回退 |
| `widget.no_stock` | 库存／规格不足反馈 | 通过 | 通过 | 通过 | 无可用选择或接口返回Out of stock／stock not enough；本批补齐组合加购分支 |
| `widget.sold_out` | 缺货 | 通过 | 通过 | 通过 | 已选款式缺货时按钮及相应明细；商品整体不可用的隐藏规则保持 |
| `widget.choose_option` | 请选择规格 | 通过 | 通过 | 通过 | 下拉框未预选、尚未选择时；部分配件下拉无障碍名称也使用此key |

商品标题、规格名称／值来自商品目录，不属于这些语料，也不被应用翻译覆盖。活动内商家手写档位标题、商品标签模板也不是另一个全局翻译key；只有相应模板变量读取这里的优惠文案。

## 6个隐藏的旧字段

它们已经不在当前21项翻译编辑列表内，本批没有重新放回。历史数据和允许保存能力保留，避免旧草稿／旧版本读写失败。

| key | 当前情况 |
| --- | --- |
| widget.description | 仅非previewOnly的旧演示说明；当前编辑／翻译预览与店铺组件不展示 |
| widget.tier_rule | 同上，旧“最高档位”说明 |
| widget.adding | 不再展示Adding bundle...，当前加购使用旋转图标 |
| widget.checkout_note | 旧通用税费说明，不等于仍有效的calculated_at_checkout |
| widget.gift_property_label | 当前展示不消费；隐藏来源属性不再走商家翻译 |
| widget.gift_property_value | 同上，保留旧数据 |

后端另外兼容6个不在27项前端目录中的字段：widget.add_to_cart_quantity、widget.stock_shortage、widget.color、widget.size、widget.offer_locked为旧字段；widget.item_option仍用于原生规格控件的无障碍名称。Locked旧文案不会因此重新显示。

## 主题内部语料与动态key

不能因为app-block.js没有直接写出完整key就判定它无效：

- 赠品／捆绑标题在预览按模块kind动态拼接，原生经Worker的offerTitles投影使用。
- 赠品／捆绑购物车明细也按kind或角色动态选择key。
- cart_gift_badge／cart_bundle_badge／cart_multi_badge由cart-associations.js按kind拼接读取，并由app-embed提供配置；它们不是当前应用翻译页字段。
- check_cart、offer_unavailable、offer_previous、offer_next、offer_select、offer_unlock等是原生内部交互／无障碍语料，不应作为当前21个可编辑字段的“丢失关联”。
- 旧资源offer_included、offer_quantity、adding等仍存在于语言包或兼容模板中，存在资源不代表当前界面会展示它们。未批量删除兼容语言资源。

widget.tier_discount_text的主题默认文案复用现有bundle_discount_text语言资源，但持久化key和商家编辑值独立，不与捆绑优惠文案混存。此方式避免向36份2.1内联语言重复添加字段；两代模板均已增加独立data-qb-copy映射。2.1区块合计101979字节，通过102400字节上限检查。

## 验证

- web/test/translation-key-contract.test.mjs：36语言草稿通过实际Worker校验和仓储代码，在内存SQLite中保存、读取并核对店铺隔离；任意未知key仍拒绝。
- 使用21个唯一标记覆盖真实StorefrontWidget的正常、未预选、缺货、金额不可用、成功／失败／未知／库存不足反馈。
- 对OS2.1和OS3.0实际原生运行时同样逐项覆盖21个标记，并验证组合加购库存拒绝。目录和接口返回为合成数据，没有真实加购。
- 浏览器访问真实Translations组件，编辑档位优惠文案及数量标题，通过页面Update按钮调用实际翻译API客户端，服务端复用生产D1TranslationRepository加内存SQLite；保存后Update消失，刷新保留，另独立读取本地接口确认27个key及修改值。此处未模拟认证链路，也未写真实D1。
- 浏览器另核对两代原生标签的三个变量均被替换；组合加购返回Out of stock时按钮下方显示自定义缺货文案。
- 32项翻译相关web测试通过；前后端类型检查、前端生产构建通过。构建仅现有动态导入／大chunk提示，SQLite测试运行有Node实验性提示。
- 原生新增3项变量测试通过；主题全量287项，280通过、7条原有失败保持。失败列表如下，不标记全量通过。

- saved module order renders on desktop without changing gift or bundle selection
- saved module order renders on mobile without changing gift or bundle selection
- OS2.1 rendered index resolves a native gift through nested scopes and mounts its title and price
- OS2.1 native gift tier layout uses minor-unit prices and a single selected-tier receipt
- OS2.1 assets and storefront locales preserve the shared source without OS3 editor locale files
- renders every storefront locale and a product with a single option and no compare price
- unchanged default desktop and mobile configuration renders a usable widget


本批尚未在真实SHOPLINE商家后台保存或发布主题。真实平台端验证需部署Worker并由用户发布对应主题组件后进行。

## 修改范围与待推送清单

- worker/src/db/translations.ts
- web/src/prototype/StorefrontWidget.tsx、Translations.tsx、storefront-copy.ts、storefront-translation-defaults.ts
- scripts/theme-offer-runtime.js
- theme-app-extension/public/app-block.js、compatibility/assets/app-block.js
- theme-app-extension/blocks/app-block.html、compatibility/blocks/app-block.html
- theme-app-extension/i18n/en.json、compatibility/locales/en.json
- web/test/translation-key-contract.test.mjs、tests/theme-app-extension/translation-key-contract.test.mjs（新增）
- docs/APP_PROGRESS.md、本目录夹具、逐项覆盖JSON与截图（新增／更新）

另检测到用户现有public/app-block.css的原价自动外边距取消，以及同步的compatibility/assets/app-block.css变更；已保留，未作为本批翻译修复改动，推送时应单独区分。没有删除文件，没有更改focus伪类。

建议提交：fix: validate and connect all storefront translation keys

## 复现与截图

运行node docs/local/translation-key-audit/review-server.mjs（仅127.0.0.1:5350）。/translations是真实翻译页，使用合成商品；本地保存端点/local-copy使用内存SQLite，停止服务后清空。/native?theme=2.1或3.0用于检查原生变量及缺货反馈。

- [字段覆盖JSON](key-coverage.json)
- [浏览器保存后独立读取](browser-save-readback.json)
- [初始翻译页](reference-editor.jpg)
- [编辑后预览](edited-preview.jpg)
- [移动预览](edited-mobile-preview.jpg)
- [保存后页面](saved-editor.jpg)
- [原生2.1](native-21-translations.jpg)
- [原生3.0](native-3-translations.jpg)
- [组合加购缺货语料](native-stock-translation.jpg)

![原生档位变量已关联](verified-tier-translation.jpg)
