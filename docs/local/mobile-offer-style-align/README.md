# 赠品／捆绑移动端样式对齐

本记录为测试目录发布前验证结果。用户已授权本批推送并部署测试Worker，实际提交及部署版本见交付回执；主题扩展仍由用户发布。正式环境、Worker API、数据库和 Discount Function 未修改。

## 修改内容

1. 将旧商品展示标题选择器收窄到 `.productInfo > h3`，避免移动预览把赠品／捆绑区域标题强制设成23px。区域标题按各设备的字号、字重、颜色配置显示。
2. app-block 的赠品／捆绑购物车明细文字使用主 `cartLine` 颜色、字号与字重，不再固定12px或继承价格汇总样式；捆绑售价和原价仍保留各自独立配置。
3. React配件规格下拉框背景／边框沿用主规格的相应配置，与两代app-block一致。
4. React及原生配件的价格／库存未知提示使用主组件 `status` 颜色、字号与字重。
5. OfferModulePanel显式传入模块级showSavings。关闭后隐藏金额以及对应颜色、字号／字重配置，重新打开保留原值。无需存储迁移。
6. 捆绑明细售价的回退链统一为price → text → 默认色，兼容只保存通用文字颜色的历史活动。
7. 未设置独立variant配置时，捆绑规格字体沿用主档位variantValue；旧活动已保存的variant或text颜色、variant排版优先，赠品独立规格配置保持。

按用户追加要求，将捆绑折扣价与优惠金额放入同一个div，gap:5px；该组与原价使用justify-content:space-between。单列／多列及隐藏优惠金额时保持分组；窄多列换行后的原价仍靠右。此布局取代先前价格行自动外边距调整，未新增或修改任何focus／focus-visible规则。

## 本地浏览器验收

使用真实StorefrontWidget和OfferStyleEditor，原生侧加载实际app-block资源。目录、价格、活动配置均为合成数据，无真实店铺写入。PC故意使用红色11px／900，Mobile使用各项独立颜色和字号，检查getComputedStyle。

390px移动视口中，React与2.1／3.0逐项对照的11组元素，字号、字重、文字色、背景及边框计算值相同。另验证了第四种赠品布局、单规格、异常提示、捆绑规格继承、已保存独立配置、旧text回退、关闭／重开优惠额配置，以及PC独立配置。截图中黄色背景／粉色边框是测试配置，并非更改默认配色。

| 测试项 | 修复后结果 |
| --- | --- |
| 区域标题 | 21px／300／#123456，移动预览不再被23px覆盖 |
| 赠品／捆绑明细名称和规格 | 两端19px／500／#008877 |
| 捆绑明细售价／原价 | 两端分别24px／600／#852369、25px／700／#395b71 |
| 下拉背景／边框 | 两端#fff2ae／#cc1177 |
| 未配置独立捆绑规格字体 | 两端继承主规格18px／500／#146782 |
| 保留旧独立规格字体 | 两端27px／400／#613e8d |
| 异常提示 | 两端17px／600／#386f89 |
| 优惠额关闭 | 金额、颜色及排版配置均0个；重开恢复字号26 |
| 仅通用text色的旧活动 | 卡片及明细售价均#176b8f |
| PC独立设置 | 标题仍使用PC的11px／900／红色 |

实际浏览器中应用脚本无报错；React验收页观察到一条来自浏览器扩展chrome-extension://的M_ID错误，并非来自应用脚本。截图为本地Chrome，尚未验证真实iPhone、店铺主题全局样式或主题发布后的API链路。

## 验证命令与结果

- `npx tsc --noEmit -p web/tsconfig.json`：通过。
- `npm --prefix web run build`：通过；存在原有动态导入／大chunk提示。
- `npm run theme:check`：通过，41文件／36语言。
- 49项定向原生测试通过：offer-mobile-style、offer-refinement、offer-card-presentation、offer-card-layout、offer-single-variant、offer-locked-presentation。
- 新增React规格继承、明细回退及价格分组3项通过；编辑器显隐／移动字体／赠品设置3项通过。
- 首次红灯验证中，新增原生2项与React2项均因旧回退值错误失败，修复后通过。
- 相关web两文件完整运行：6项中5项通过，1条旧款式标签测试失败；未修改HEAD隔离副本重现同一失败。
- 主题全量：284项，277通过、7失败。未修改HEAD隔离副本为282项、275通过、同样7失败。差异为本批新增2项通过，没有新增全量失败。
- 并行全量复跑曾被进程终止，降低并发至2后完成。未将被终止的运行计为通过。

存量失败保留记录：

- offer-module-order：desktop／mobile两项仍查找已移除的选框节点。
- offers：OS2.1原生赠品标题／价格与档位内赠品明细两项仍断言赠品展示金额。
- os21：资源locale对等和所有locale渲染两项断言已与当前语言文件组织不符。
- widget-mount：默认间距仍期望8px，当前默认10px。
- web/offer-editor-refinement：merchant variant labels mark only confirmed sold out variants and remain selectable in both lists，当前选择器中未找到旧测试期待的label。

这些失败在原始HEAD同样出现，未为使全量通过而修改本批以外的业务规则。

## 文件范围

修改：

- `web/src/pages/quantity-breaks.module.css`
- `web/src/prototype/OfferPreview.tsx`
- `web/src/prototype/OfferModulePanel.tsx`
- `web/src/prototype/OfferStyleEditor.tsx`
- `web/src/prototype/offers.module.css`
- `scripts/theme-offer-runtime.js`
- `theme-app-extension/public/app-block.js`、`app-block.css`
- `theme-app-extension/compatibility/assets/app-block.js`、`app-block.css`（生成同步）
- `web/test/offer-editor-refinement.test.mjs`
- `tests/theme-app-extension/offer-card-layout.test.mjs`（检查折扣价／优惠额共享div，原价独立）
- `tests/theme-app-extension/offer-refinement.test.mjs`（捆绑默认字重断言随主规格继承规则更新）
- `docs/APP_PROGRESS.md`

新增：

- `web/test/offer-mobile-style.test.mjs`
- `tests/theme-app-extension/offer-mobile-style.test.mjs`
- 本目录的验收夹具、README、计算值JSON和前后截图。

删除：无。

建议提交信息：`fix: align offer styles and group bundle prices`

## 重现与证据

运行 `node docs/local/mobile-offer-style-align/review-server.mjs`，仅监听127.0.0.1:5349。打开 `/react?width=342` 和 `/native?width=342&theme=2.1` 或 `theme=3.0`，将浏览器设为390px。

附加参数：`inherit`检查主规格继承，`single`检查单规格，`tiered&single&info`检查第四种赠品布局，`unready`检查异常提示，`legacy`检查旧颜色回退；PC预览使用`device=desktop`，原生使用大于750px浏览器视口。

- [修复前移动预览](reference-react-mobile.jpg)
- [修复前原生](reference-native-mobile.jpg)
- [修复后移动预览](react-mobile.jpg)
- [修复后3.0](native-3-mobile.jpg)
- [修复后2.1](native-21-mobile.jpg)
- [隐藏优惠金额及对应配置](savings-hidden.jpg)
- [第四种布局预览](react-tiered-mobile.jpg)
- [第四种布局原生](native-tiered-mobile.jpg)
- [移动端计算值](computed-mobile.json)
- [异常提示计算值](computed-status.json)
- [捆绑规格继承计算值](computed-inherited-variant.json)

下拉框修复前／后：

![修复前](reference-react-dropdown.jpg)

![修复后](after-dropdown.jpg)

## 追加价格布局验收

移动端单列与两列均已在实际React及原生组件验证：内层DIV间距实际为5px、外层justify-content为space-between、原价独立且右对齐、无横向溢出。关闭显示优惠金额仍保留售价与原价布局。新增与更新的React／原生分组用例先复现失败，修改后通过。

- [单列测量值](bundle-price-row.json)
- [多列测量值](bundle-price-grid.json)

![预览价格分组](bundle-price-row-react.jpg)

![原生价格分组](bundle-price-row-native.jpg)
