# 赠品／捆绑排序修复：本地验证

使用真实 OfferModulePanel 的本地模拟页面，数据为虚构商品 A／B，不访问真实商家接口。

- reference.png：两种模块初始为 A:0 → B:1。
- result.png：分别在 A 的排序手柄按向下方向键后，两种模块都为 B:0 → A:1；可见排列和保存字段同步。
- review.tsx／review.html／server.mjs：可复现的本地组件环境。运行 node docs/local/offer-order/server.mjs，访问输出的网址。

修复前，arrayMove 只变更数组，displayOrder 仍为原值，前台再次排序后恢复原序。统一 replaceItems 现在按新数组顺序重编 displayOrder，供拖拽、键盘调序和移除共用。规则 ID 和草稿关联保持。

本轮 React 编辑测试50/50、主题／跨层48/48、前端构建、Worker 类型检查、主题同步和差异检查通过。真实商家活动没有被调序或修改；此前保存的顺序需在新版编辑器调整并保存。此截图不代表真实平台编辑器或结账验收。
