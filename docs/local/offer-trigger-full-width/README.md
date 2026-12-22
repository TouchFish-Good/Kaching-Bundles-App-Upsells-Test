# 赠品／捆绑触发条件下拉框占满列宽

本地将web/src/prototype/offers.module.css中的.panel .triggerEditor select由width:max-content改为width:100%，保留max-width:100%。两种模块共用规则，选择器仅作用于编辑器触发条件。无JS、业务规则、主题组件、接口、数据或焦点CSS修改。另更新DESIGN_SPEC和APP_PROGRESS，新增本目录参考／结果截图及测量，无文件删除。用户已明确授权本批推送并部署测试前端／Worker，实际提交和线上版本以交付回执为准。

Browser技能插件不可用，使用本地Chrome／Playwright。http://127.0.0.1:4207，真实组件与模拟商品目录，未操作真实店铺。桌面1440px／手机390px，赠品／捆绑×仅档位1／档位2及以上／自定义，共12组宽度和切换检查通过。下拉框左右边缘与父label一致，无整页横向溢出、框架覆盖或pageerror；已查看桌面捆绑结果。生产构建和git diff --check通过。低影响CSS调整未新增重复测试或重跑无关全量回归。

| 视口 | 模块 | 修改前宽度 | 修改后／所在列宽度 |
| --- | --- | --- | --- |
| 1440px | 赠品 | 229px | 608px |
| 1440px | 捆绑 | 229px | 298px |
| 390px | 赠品 | 229px | 262px |
| 390px | 捆绑 | 125px | 125px |

- [桌面赠品前](before-gifts-1440.png)／[后](after-gifts-1440.png)
- [桌面捆绑前](before-bundles-1440.png)／[后](after-bundles-1440.png)
- [手机赠品前](before-gifts-390.png)／[后](after-gifts-390.png)
- [手机捆绑前](before-bundles-390.png)／[后](after-bundles-390.png)
- [修改前测量](before.json)／[修改后测量](after.json)

拟提交：style: make offer trigger selects fill their columns。临时夹具和日志在/tmp/qb-trigger-select-width/。本批已获用户单独推送部署授权。
