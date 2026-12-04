# 锁定卡片与选品本地验收

2026-12-04。使用真实编辑／预览组件和合成商品数据；没有写入商家购物车或活动。

- gift-grid.png：最终两列grid与模糊标题／数值同行。
- legend-icon.png：legend中的自绘编辑图标，按钮title／aria-label保留“更换商品”。
- replacement-existing.png：同模块已选商品整行opacity .45、cursor:not-allowed、已存在标签及禁用勾选。
- 通过浏览器计算样式检查：默认blur(5px)、透明背景rgba(...,0)仍保持blur；信息开关开启变为none并隐藏滑块，内容opacity为1；滑块End为20px；隐藏卡片为display:none，主数量1→2后恢复flex。
- 浏览器实际截图包含本地操作前后状态，沿用既有应用设计；未使用外部参考重新设计。
- 前端主回归96项通过，最终补充布局／stale2项和更换／删除6项通过；共享规则／主题定向93项通过；持久化、投影、Go跨层与主题补充39项通过。首次Go测试因PATH缺失失败，加入现有Go路径后已通过。过期刷新使用模拟时钟验证，未等待实店5分钟。
- Worker类型检查、web构建、theme:check、共享ESM同步、语法与diff检查通过。未验证发布后的真实平台保存和渲染。

本地服务：在仓库运行 node docs/local/offer-order/server.mjs，访问 /docs/local/offer-locked-styles/review.html，?bundles切换捆绑。

## 本批文件清单

- `docs/APP_PROGRESS.md`
- `docs/REQUIREMENTS.md`
- `scripts/theme-offer-runtime.js`
- `shared/offer-core.cjs`
- `shared/offer-core.d.cts`
- `shared/offer-core.mjs`
- `tests/offer-modules/core.test.cjs`
- `tests/offer-modules/integration.test.mjs`
- `tests/theme-app-extension/offer-refinement.test.mjs`
- `theme-app-extension/compatibility/assets/app-block.css`
- `theme-app-extension/compatibility/assets/app-block.js`
- `theme-app-extension/public/app-block.css`
- `theme-app-extension/public/app-block.js`
- `web/src/prototype/CampaignProductPicker.tsx`
- `web/src/prototype/OfferModulePanel.tsx`
- `web/src/prototype/OfferPreview.tsx`
- `web/src/prototype/OfferStyleEditor.tsx`
- `web/src/prototype/SelectionDialog.tsx`
- `web/src/prototype/offer-preview-client.ts`
- `web/src/prototype/offer-selection.ts`
- `web/src/prototype/offer-style-editor.module.css`
- `web/src/prototype/offers.module.css`
- `web/test/offer-editor-controls.test.mjs`
- `web/test/offer-editor.test.mjs`
- `web/test/offer-preview-refinement.test.mjs`
- `web/src/prototype/offer-lock-messages.ts`
- `docs/local/offer-locked-styles/（本地复现页、验收记录及截图）`

新增多语言文案与本地验收文件；修改上述实现、测试、需求及进度记录；无文件删除。用户原有 quantity-breaks.module.css 变更不在本批提交中。
