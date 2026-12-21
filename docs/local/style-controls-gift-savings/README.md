# 样式条件显示与赠品优惠金额移除

用户已明确授权本批与捆绑标签变量一起推送并部署测试环境。正式环境未改。合并提交：`feat: add bundle label variables and streamline style controls`，实际发布结果以交付回执为准。原生组件代码同步到2.1／3.0，后续仍需用户自行发布。

- 第四种赠品布局隐藏卡片圆角；其他布局恢复且保留旧值。
- 关闭购物车规格明细，隐藏折扣cartLine和捆绑receiptSavings样式项；赠品自动优惠文案功能整项移除，不再提供对应样式。
- 关闭价格汇总，隐藏折扣预计节省文字／金额、汇总文字／金额的颜色和字体项。
- 赠品设置中移除显示优惠金额；卡片和购物车明细不显示自动Save金额。用户自定义标签不受影响，Estimated savings仍计入实际赠品优惠。历史字段保持兼容读取。

## 验证

Chrome／Playwright，http://127.0.0.1:4201，1440px与390px；Browser技能插件不可用，使用本地Chrome。真实组件配合模拟产品数据，无真实店铺操作。入口标题／有内容／无框架错误覆盖／浏览器错误／交互均检查。16组购物车明细／价格汇总开关、设备组合通过，包含布局切换、保存值保留和设备隔离；无页面错误或横向溢出。另12组React／2.1／3.0、普通／档位内布局、桌面／手机运行时通过：赠品明细不显示金额，捆绑仍显示价格，合计仍包括赠品。

现有回归测试更新到新业务规则。新断言先在旧行为上失败，随后通过；原生相关三文件36项通过。Web相关四文件40/41通过，唯一失败是既有缺货标记测试的断言不一致；原HEAD单独执行同样失败，期望Variant 0 (Sold out)，实际Variant 0Sold out。无新增依赖、数据库迁移、Function变动、焦点CSS变动。构建和主题同步检查通过。临时检查脚本和日志在/tmp/qb-style-visibility/。

## 参考与结果

- [修改前赠品样式](before-gifts.png)／[修改后手机赠品样式](after-gifts-390.png)
- [修改前折扣样式](before-discount.png)／[修改后手机折扣样式](after-discount-390.png)
- [React结果](after-preview-390.png)、[2.1结果](after-theme-2.1-390.png)、[3.0结果](after-theme-3.0-390.png)
- [开关测量](results.json)、[组件检查](runtime.json)

截图已实际查看赠品配置、React预览和2.1结果。2.1／3.0样例的目录和接口均为本地模拟，不等于商家主题验证。

## 本批文件

修改：
- web/src/prototype/CampaignEditor.tsx：传入当前设备购物车明细开关。
- web/src/prototype/CampaignStyleEditor.tsx：按明细／汇总开关过滤颜色和字体项。
- web/src/prototype/OfferModulePanel.tsx：透传开关，移除赠品显示优惠金额配置。
- web/src/prototype/OfferStyleEditor.tsx：第四布局隐藏圆角、移除赠品金额样式项，捆绑明细颜色按开关显示。
- web/src/prototype/OfferPreview.tsx：移除赠品卡片和明细自动优惠金额。
- scripts/theme-offer-runtime.js：原生赠品卡片移除自动优惠金额。
- theme-app-extension/public/app-block.js：同步原生运行时并移除赠品明细优惠金额。
- theme-app-extension/compatibility/assets/app-block.js：生成的2.1同步文件。
- web/test/offer-editor-refinement.test.mjs
- web/test/offer-preview-refinement.test.mjs
- tests/theme-app-extension/offer-card-layout.test.mjs
- tests/theme-app-extension/offer-card-presentation.test.mjs
- tests/theme-app-extension/offer-refinement.test.mjs
- docs/DESIGN_SPEC.md
- docs/APP_PROGRESS.md

新增：本目录README、七张截图、两个测量JSON。无文件删除。
