# 商品范围确认后自动检查

本批已提交到测试分支 `codex/gifts-bundles-test`（`ec6c00e`）并部署测试 Worker `b5dde118-c51d-493d-9a38-72116a49ad21`。

## 行为

- 指定商品和指定商品分类：选择弹窗确认添加／更新立即检查最新选择；即使确认相同ID也重新检查。
- 移除已选项检查剩余范围；最后一项移除后取消请求、恢复未检查状态。
- 弹窗内草稿、取消、初次进入或仅切换范围不自动检查。手动按钮和保存前检查保留。
- 旧请求取消／迟到响应保护覆盖范围POST与分类成员分页；切换范围和页面卸载清理请求。
- 商品冲突显示“以下商品已参与其他折扣活动，无法重复添加。”，分类冲突显示“以下商品分类已参与其他折扣活动，无法重复添加。”；表格列为活动名称、折扣名称、商品名称／商品分类名称。
- 检查结果只负责预览，不自动保存、发布或修改其他活动。

## 验证和界限

- 相关功能回归9个文件37项全部通过；新增自动检查5项在HEAD编辑器参考实现下4项失败，当前5项通过。
- `npx tsc --noEmit`、`npm run build`通过。保留既有语言动态导入及chunk大小提示。
- `editor-structure.test.mjs`中对应结构检查仍有原有CSS颜色断言失败：预期#fff3f0，HEAD和当前实际#ffd9d9。本批不修改配色；仅将其中覆盖请求变量名断言更新到重构后的结构。
- Chrome：1440px、390px；创建页两类选择的添加／更新／取消／移除、编辑页更新及当前活动ID均验证。每种宽度新实现共7次覆盖检查，参考实现确认选择不触发请求。`browser-results.json`保存计数和pageerror结果。
- 直接加载真实CampaignEditor，目录、市场及覆盖接口为模拟响应；没有访问真实店铺／实际SHOPLINE覆盖数据，也未部署。无市场数据导致右侧价格预览显示不可用，与本次检查范围无关。
- `before-*`使用HEAD版本CampaignEditor，配合当前依赖及用户CSS；`after-*`为本地实现。已人工查看桌面前后及手机冲突图。

## 文件

见[changed-files.txt](changed-files.txt)。包括前端实现、功能测试、结构断言同步、设计／进度文档及本目录截图／测试摘要；无产品文件删除。

用户同时修改了`web/src/pages/quantity-breaks.module.css`及`web/src/prototype/offers.module.css`，本次按请求一并纳入提交。

拟提交：`feat: automatically check coverage after scope selection`。
