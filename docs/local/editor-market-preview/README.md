# 市场提示与活动范围预览：本地交付（2026-12-08）

仅测试仓库。用户已明确批准本批30个文件推送及部署；测试Worker／后台已部署，活动版本`f767a95b-1f54-4a86-aadb-1ff7dd4422d4`。线上入口及业务JS与本批构建SHA-256一致，health为200。Git结果以本次交付回执为准。本批不包含用户自行处理的Function两个文件，不发布SHOPLINE主题扩展。

## 变更

- 叠加设置表头为档位名称／市场／来源。按有效金额来源及触发数量区间计算；支持百分比主档位＋捆绑指定金额，只列对应市场，多个捆绑来源用“、”分开，主档位来源显示“当前档位优惠配置”。自动换算档位不因捆绑保存了补充金额而误报。
- 已加载市场列表后，仅展示已启用市场，历史停用／删除市场不以原始ID进入提示。
- 捆绑表为商品标题／市场，提示“以下捆绑商品无本活动优惠，可参与主站{{已开启的类型}}”。百分比0与有效固定减免0可列入；全市场为0显示全部市场，部分档位为0在市场后标注。免费固定价0不列为零优惠。免费价的零金额来源本身不驱动市场排他，仍遵循既有Function中立金额归一化。
- 创建未选择范围时显示目录首项；已选择商品显示第一项；编辑页直接使用已保存范围；选择分类后读取首个已选分类的第一个商品，再取完整规格。修改／移除／切换范围实时同步。独立手动预览选择保留，范围变化后重新跟随范围。空分类／缺失商品不回退无关商品，失败可重试；请求取消和范围键避免旧响应覆盖。
- 搜索结果、已选商品行和查看已选项共用标题后的独立已下架标签；渐变和文字颜色完全按用户提供值，长标题省略时保留标签。三列表格使用30%／20%／50%宽度，修复旧两列50%规则造成的来源竖排。未改focus／focus-visible规则。
- 16种后台语言同步提示；未更改优惠计算、活动持久化结构或SHOPLINE接口。

## 验证

- 定向回归49/49通过：范围预览、并发旧响应／手动预览保护、空分类／缺失商品、产品／分类选择、市场／语言预览、叠加来源和零优惠条件。
- 旧两列表头及括号下架文本断言同步后，原编辑器市场模式／保存叠加开关和下架商品可选性回归单独复跑2/2通过。
- 前端TypeScript与web构建通过；构建保留既有大分块提示；git diff --check通过。
- 初次全量测试受磁盘耗尽（ENOSPC）阻塞；仅清理Vite生成的临时依赖缓存及本次遗留时间戳文件，没有删除源文件或安装依赖。低并发全量524项：511通过、13失败，其中2项旧界面断言更新后单独2/2通过；其余11项失败与前次全量失败名称完全相同。没有将全量标为全部通过。独立只读审阅及停用市场过滤复审均无重要问题。

## 浏览器实测

Browser plugin not available，使用现有Playwright及真实React编辑器。本地只读商品／分类／市场响应夹具，不操作真实店铺或购物车。

- 页面地址http://localhost:5184/__qa.html，标题Editor sync QA；桌面1440×1050，手机390×844。
- 编辑页预览首个已选商品；切至分类、确认选择后切换到分类首件完整商品；创建页默认目录首项、确认添加商品后更新、移除后恢复默认。
- 叠加表按中国市场合并两个捆绑来源，百分比档位也列出；美国未误列为受限。零优惠表显示部分档位范围和全部市场。
- 已下架标签位置、色值及手机布局已截图检查；三列来源不会压成竖排，390px无横向溢出，未出现pageerror或框架错误层。
- 临时浏览器与Vite服务在检查后关闭；脚本/tmp/qb-editor-sync-visual.mjs，运行记录/tmp/qb-editor-sync-before.log及/tmp/qb-editor-sync-after.log。

## 尚未验证

未执行真实商家保存回读、真实SHOPLINE购物车／结账或线上部署验收。本地浏览器夹具不能替代平台联调；本次不代表整个应用验收完成。

## 全量既有失败名称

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

## 拟推送范围

新增预览来源hook、16语言提示、回归测试和本记录／截图；修改编辑器、选择器、提示计算／表格与CSS，更新规范及进度；无删除。Function用户交接文件排除。

拟提交：`feat(editor): clarify market notices and sync preview products`。共30个文件。

- `docs/APP_PROGRESS.md`
- `docs/COMPONENTS.md`
- `docs/DESIGN_SPEC.md`
- `docs/REQUIREMENTS.md`
- `docs/USER_FLOWS.md`
- `web/src/pages/quantity-breaks.module.css`
- `web/src/prototype/CampaignEditor.tsx`
- `web/src/prototype/CampaignProductPicker.tsx`
- `web/src/prototype/MarketCombinationNotice.tsx`
- `web/src/prototype/OfferModulePanel.tsx`
- `web/src/prototype/combination-policy.ts`
- `web/test/campaign-product-picker.test.mjs`
- `web/test/combination-policy.test.mjs`
- `web/test/editor-structure.test.mjs`
- `web/test/market-combination-notice.test.mjs`
- `web/test/offer-editor.test.mjs`
- `docs/local/editor-market-preview/README.md`
- `docs/local/editor-market-preview/after-desktop.png`
- `docs/local/editor-market-preview/after-dialog.png`
- `docs/local/editor-market-preview/after-mobile-dialog.png`
- `docs/local/editor-market-preview/before-desktop.png`
- `docs/local/editor-market-preview/before-dialog.png`
- `docs/local/editor-market-preview/bundle-notice.png`
- `docs/local/editor-market-preview/collection-desktop.png`
- `docs/local/editor-market-preview/tier-notice-mobile.png`
- `docs/local/editor-market-preview/tier-notice.png`
- `web/src/prototype/campaign-preview-product.ts`
- `web/src/prototype/combination-notice-messages.ts`
- `web/test/campaign-preview-source.test.mjs`
- `web/test/combination-context.test.mjs`

## 截图

修改前编辑器与原下架文本：

![修改前](before-desktop.png)

![原列表](before-dialog.png)

修改后：

![编辑页预览与来源表](after-desktop.png)

![零优惠适用市场](bundle-notice.png)

![手机来源表](tier-notice-mobile.png)

![已下架标签](after-dialog.png)

![手机商品列表](after-mobile-dialog.png)

![分类范围预览](collection-desktop.png)
