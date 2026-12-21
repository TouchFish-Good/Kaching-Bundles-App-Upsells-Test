# 单列赠品／捆绑商品图片垂直居中

实际单列布局的图片与右侧商品资料上下居中。编辑预览将单列图片及空图片占位由align-self:start改为center；原生两代组件补上单列qb-offer-image的显式居中规则。捆绑的价格／勾选顶行不算作图片对应的商品资料区域。

仅修改web/src/prototype/offers.module.css、theme-app-extension/public/app-block.css和生成的compatibility/assets/app-block.css；无JS／Worker改动、无焦点CSS修改、无删除文件。

Chrome／Playwright实测1440px与390px、36px／140px两种图片尺寸、赠品／捆绑、React预览及2.1／3.0运行时，共24组，其中18组有可见图片并完成中心测量，6组原生赠品为隐藏状态，不计入居中验证。可见图片与商品资料垂直中心最大差0.008px，无页面横向溢出或pageerror。实际查看手机赠品及捆绑结果；模拟接口和目录，没有操作真实商家活动。现有图片相关两项原生测试、主题同步检查及web构建通过；此次可逆CSS调整未新增测试，未重跑无关全量回归。

| 场景 | 修改前 | 修改后 |
| --- | --- | --- |
| 单列赠品 | [参考](before-preview-gifts-390.png) | [结果](after-preview-gifts-390.png) |
| 单列捆绑 | — | [结果](after-preview-bundles-390.png) |
| 2.1组件 | — | [赠品](after-theme-2.1-gift-390.png) |
| 3.0组件 | — | [捆绑](after-theme-3.0-bundle-390.png) |

测量见[after.json](after.json)。临时夹具、其他参考截图和日志在`/tmp/qb-single-column-image/`。同时更新docs/DESIGN_SPEC.md和docs/APP_PROGRESS.md，新增本目录README、五张截图及测量JSON。

用户已明确授权推送本批改动并部署测试前端／Worker。发布结果以交付回执为准。提交：`style: vertically center single-column offer images`。后续组件仍由用户发布。
