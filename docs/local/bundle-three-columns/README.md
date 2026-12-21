# 捆绑配置区三列（误改记录，现已撤回）

用户后续澄清实际目标为styleLayoutChoices。此处表单三列为误改，当前本地修正恢复两列；最新实现及结果见[布局选项三列](../bundle-layout-choices/README.md)。以下保留原发布历史记录。

按用户最新grid-template-columns:repeat(3,minmax(0,1fr))要求，将刚讨论的捆绑商品配置区由两列改为三列；DOM顺序继续为优惠类型、优惠值、标签、触发条件，因此前三项位于第一行，触发条件位于下一行。指定档位仍跨全部列并自动换行，市场定价仍跨全部列。沿用已有max-width:360px断点改为单列，没有新增响应式断点。赠品配置保持原列数。

本批产品代码仅web/src/prototype/offers.module.css，另外更新docs/DESIGN_SPEC.md及docs/APP_PROGRESS.md，新增本目录验收资料。无JS、API、数据模型、主题组件或焦点CSS改动；无文件删除。用户已明确授权推送并部署测试前端／Worker，实际提交和线上版本以交付回执为准。

本地Chrome／Playwright，http://127.0.0.1:4204，模拟目录、真实编辑组件。Browser技能插件不可用，使用本地Chrome。1440px／390px为三列，360px保留单列；验证前三项同一Y坐标、类型／值／标签顺序、触发条件下一行、指定档位全宽、输入优惠值和勾选正常。三种宽度无整页横向溢出、框架覆盖或pageerror。已查看桌面和390px结果。未操作真实商家活动。生产构建及git diff --check通过，低影响CSS改动未新增或重跑无关自动测试。

- [桌面前](before-1440.png)／[桌面后](after-1440.png)
- [390px前](before-390.png)／[390px后](after-390.png)
- [360px前](before-360.png)／[360px后](after-360.png)
- [修改前测量](before.json)／[修改后测量](after.json)

拟提交：style: use three columns for bundle configuration。临时夹具／脚本／日志在/tmp/qb-bundle-three-columns/。
