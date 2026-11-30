# 购物车明细样式验收（2026-11-30）

仅测试仓库，本地实现，尚未推送或部署。

- 赠品样式新增“购物车明细优惠金额”颜色、字号、字重，PC／Mobile 独立，复用现有 style 读写通道。未进行真实店铺保存验收。
- 捆绑明细显示折扣价与划线原价（存在优惠时），继承折扣规格价格样式。
- 赠品／捆绑行允许标题和金额换行；翻译预览 receipt 网格显式占满可用宽度，避免父级 space-between 导致轨道收缩。
- OS3 与 OS2.1 同步；未修改焦点伪类。

## 浏览器记录

reference.png：现有线上翻译页参考，仅查看，未更改商家数据。
desktop.png、mobile.png：真实 OfferStyleEditor／OfferReceipt 组件及翻译预览相同父级 CSS 的本地示例数据验证，不代表真实店铺端到端验收。
computed-styles.json：PC 行宽506px、Mobile行宽296px（各自容器扣除内边距后的完整宽度）；flex-wrap 为 wrap。PC 赠品金额 #116644／17px／800，Mobile #aa3355／14px／500；捆绑 sale #2244aa／16px／800、original #aa5555／13px／400。

## 自动验证

- Web 目标测试71/71通过；主题目标测试19/19通过。
- Web TypeScript、Vite构建、theme:check、git diff --check通过。
- Web全量442项：431通过、11失败；主题全量172项：171通过、1失败。失败项与此前基线相同，涉及既有颜色／结构／variant布局断言、Node22 JSON import语法及主题默认圆角；本次无新增失败。未将全量测试标记通过。

## 改动文件

Web：OfferPreview.tsx、OfferStyleEditor.tsx、StorefrontWidget.tsx、offer-ui-copy.ts、offers.module.css、offer-preview-refinement.test.mjs。
主题：public/app-block.js、public/app-block.css及对应compatibility/assets文件；offer-card-presentation.test.mjs。
文档：docs/APP_PROGRESS.md、本目录验收记录与截图。
