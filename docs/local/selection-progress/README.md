# 不预选规格时的购买进度

仅在测试仓库本地修改。Chrome 使用合成商品和本地接口，未写真实店铺或发布主题。

| 状态 | 桌面 | 手机 |
| --- | --- | --- |
| 修改前 | [未选](before-desktop-0.jpg) | [未选](before-mobile-0.jpg) |
| 初次访问 | [0/3](after-desktop-0.jpg) | [0/3](after-mobile-0.jpg) |
| 选一件 | [1/3](after-desktop-1.jpg) | [1/3](after-mobile-1.jpg) |
| 选齐 | [3/3](after-desktop-3.jpg) | [3/3](after-mobile-3.jpg) |

桌面使用 3.0 资源，手机宽度使用 2.1 资源。日语三件档位依次选择 S、M、S，选齐前仅显示已选款式的正常售价，不重复显示结账提示，选齐后原价 ¥4,000、节省 ¥800、合计 ¥3,200。另测过乱序选择、相同款式合并、提前选择捆绑商品、无规格控件及真实库存不足。

[翻译预览](preview-1.jpg)点击规格占位或进度输入框可预览未选齐状态。选择进度字段 widget.select_options_progress 支持 {selected_quantity} 和 {quantity}。未保存过的字段复用 36 种主题语言的默认规格提示和本地标点，英语使用 Select options，商家译文独立保存。编辑器说明已覆盖 16 种应用语言。选择数量只统计主商品，完整加购数量包含参加的赠品和捆绑商品。真实翻译页经本地接口、Worker 仓储与内存 SQLite 保存自定义文案后刷新回读成功。

## 改动文件

- theme-app-extension/public 和 theme-app-extension/compatibility/assets 下的 app-block.js、app-block.css。CSS 本批仅含隐藏空汇总与按钮间距，原有 .qb-offer-prices del 外边距修改独立保留。
- web/src/prototype 下的 CampaignEditor.tsx、StorefrontWidget.tsx、Translations.tsx、storefront-copy.ts、storefront-translation-defaults.ts、translation-editor-labels.ts，以及 web/src/pages/quantity-breaks.module.css。
- worker/src/db/translations.ts 增加进度字段白名单，无需数据库迁移。
- 新增 tests/theme-app-extension/selection-progress.test.mjs，更新同目录 widget-mount.test.mjs 和 web/test 下的 translation-key-contract.test.mjs、translation-preview.test.mjs、widget-layout.test.mjs。
- docs/APP_PROGRESS.md 和本目录的记录、9 张截图。未删除原有文件。

## 测试范围

本批选择进度和翻译测试通过，22 个可编辑字段可在预览和两代运行时找到，36 种语言的完整草稿通过校验和存取。Web、Worker 类型检查、前端构建和主题同步通过。2.1 区块为 101979 字节。

相关 web 回归 82/85 通过。其他 3 项在未修改的 HEAD 上复现，涉及旧优惠标签控件、样式表网格与字体字段数量。主题回归 283/290 通过，7 项与上批记录相同，涉及旧捆绑选择框、赠品价格、主题语言资源和默认间距，见[原记录](../translation-key-audit/README.md)。未将全量测试标为通过。
