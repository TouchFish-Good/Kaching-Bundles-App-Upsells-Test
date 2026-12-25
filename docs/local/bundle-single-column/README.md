# 捆绑商品单列布局验收

用户已授权本批推送并部署测试环境；实际提交和部署结果以发布回执为准。主题扩展由用户另行发布。测试数据为本地模拟商品，没有访问商家购物车或执行实际加购。

- 单列捆绑卡片左图右文，右侧顺序为商品标题、标题下方标签（选择此位置时）、折后价／优惠金额／原价、规格下拉框或单规格值。
- 右上角标签定位于卡片上边框；后台位置名称在16种应用语言中说明“右上角边框上”。存储仍沿用 `corner`／`below_title`。
- React 预览在单列时将价格行放入商品信息区域；主题运行时按实际列数移动价格行，窄容器转单列与重新转多列均保留选择状态。
- 单列图片修复旧 `max-width:35%` 嵌套限制，与赠品使用相同96px默认尺寸，按已有图片配置缩放。用户已有三份CSS的 `grid-auto-rows:1fr` 修改保留。
- 关闭图片、锁定资格、勾选、隐藏下拉框、优惠金额开关、实际折扣计算继续沿用现有逻辑。

## 验证

- 主题布局、卡片展示、锁定与refinement测试：45项通过（见执行回执）。React定向测试：1项通过，覆盖两种标签位置 × 单规格／多规格。
- 主题生成源与2.1资源同步检查、前端生产构建通过。
- 实际Chrome查看：React560px内容宽度；390px移动视口的React角标／隐藏图片；本地原生3.0单列、两列及2.1标识的390px移动视口。
- 实际点击捆绑选择、切换React款式，确认价格更新；两列保留多列价格容器。原生单列测量图片96×96，价格与下拉框位于右侧，角标跨越上边框，移动视口无水平溢出。
- 原生2.1验证使用同一运行时加2.1标识，未在SHOPLINE真实2.1主题运行；不代表平台发布后商家联调已通过。

## 截图

- `reference-native.jpg`：修改前HEAD版本的本地原生参考。
- `native-3-below-title.jpg`：更新后3.0标识，标题下方标签和选中后下拉框。
- `native-21-corner-mobile.jpg`：2.1标识移动视口，上边框右侧标签。
- `react-below-title.jpg`、`react-corner-mobile.jpg`、`react-no-image-mobile.jpg`：后台预览的正常／角标／关闭图片。
- `preview.jpg`：裁剪后的最终React卡片预览。

## 复现

在仓库根目录执行 `node docs/local/bundle-single-column/review-server.mjs`，打开输出的本地地址 `/native` 或 `/react`。
支持参数 `label=corner`／`below_title`、`image=false`、`layout=stacked`／`grid`／`horizontal`、`width=342`／`560`。`/native?before=1`读取启动时Git HEAD中的原生脚本与CSS作为参考，因此提交后参考基线会随HEAD改变；已保存的reference截图不变。

## 本批文件

- `web/src/prototype/OfferPreview.tsx`：单列价格行进入商品信息区。
- `web/src/prototype/offers.module.css`：移除单列价格顶行和角标第二行定位，保留用户等高行CSS。
- `web/src/prototype/offer-ui-copy.ts`：标签边框位置多语言名称。
- `scripts/theme-offer-runtime.js`：按实际列数放置价格行。
- `theme-app-extension/public/app-block.js`、`theme-app-extension/compatibility/assets/app-block.js`：同步运行时。
- `theme-app-extension/public/app-block.css`、`theme-app-extension/compatibility/assets/app-block.css`：原生左图右文、图片宽度及价格对齐，保留用户等高行CSS。
- `tests/theme-app-extension/offer-card-layout.test.mjs`、`web/test/offer-preview-refinement.test.mjs`：价格／标签／规格顺序及响应式回归。
- `docs/APP_PROGRESS.md`及本目录：进度、本地复现夹具、参考和结果截图。

本批没有删除文件。
