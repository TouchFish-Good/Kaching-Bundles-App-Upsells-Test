# 多列商品下拉框与第四布局锁定区域居中

本批仅测试仓库CSS和文档更新；用户已明确授权推送并部署测试环境，实际提交和发布版本以交付回执为准。

- 赠品／捆绑实际响应式列数大于1时，商品款式下拉框父容器水平居中；保留父级fit-content、select100%，单列保留原排列。
- 第四赠品布局移除横向锁行及显示信息时的独立行排版，复用其他布局的absolute居中遮罩：上锁图标、下赠品标签。显示商品信息开／关均采用同一居中排列，不再为避免遮住资料而移动锁行；Locked文字不恢复。
- 锁定区仅图标时保留88px最小高度，含标签时按图标、间距及标签字号计算必要高度，防止矮卡片裁切图标／标签。没有重新添加底部48px避让留白。
- 对应修改web/src/prototype/offers.module.css、theme-app-extension/public/app-block.css和生成的compatibility/assets/app-block.css；没有JS、Worker或Function逻辑修改，没有焦点CSS改动。

Chrome／Playwright实际检查1440px和390px、两列／三列、赠品／捆绑、第四布局的商品信息开／关、React预览与两代原生主题。测量下拉框与卡片水平中心、父子宽度，图标／标签上下位置及中心／边界，验证解锁与选择后下拉框出现，无页面横向溢出或pageerror；模拟接口和商品目录，未操作真实店铺。实际查看手机多列卡片、第四布局及2.1结果。

已有四项原生锁定交互测试通过；theme:sync／theme:check和web构建通过。此次可逆样式调整未新增测试或重跑无关全量回归；先前全量基线限制记录仍适用。测量结果见[after.json](after.json)。

| 场景 | 修改前 | 修改后 |
| --- | --- | --- |
| 赠品两列 | [参考](before-preview-grid-gifts-390.png) | [结果](after-preview-grid-gifts-390.png) |
| 捆绑三列 | [参考](before-preview-horizontal-bundles-390.png) | [结果](after-preview-horizontal-bundles-390.png) |
| 第四布局信息开启 | [参考](before-preview-lock-1-390.png) | [结果](after-preview-lock-1-390.png) |
| 第四布局信息关闭 | — | [结果](after-preview-lock-0-390.png) |
| 2.1组件 | — | [结果](after-theme-2.1-lock-1-390.png) |
| 3.0组件 | — | [结果](after-theme-3.0-lock-1-390.png) |

完整临时夹具／日志在`/tmp/qb-centered-offers/`。本批同时更新docs/DESIGN_SPEC.md与docs/APP_PROGRESS.md，新增本目录README、九张参考／结果截图及测量JSON，无删除文件。

拟提交：`style: center offer dropdowns and tier gift locks`。本批已获用户单独授权推送并部署测试环境；后续主题组件仍由用户发布。
