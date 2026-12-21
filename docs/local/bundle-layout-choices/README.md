# 捆绑样式布局选项三列（用户澄清后的实际目标）

用户明确指定styleLayoutChoices，即样式面板的布局图标选择区。捆绑只有三个布局选项，原先复用四列网格导致右侧剩余空白；现在三个选项等宽占满整行，使用grid-template-columns:repeat(3,minmax(0,1fr))。赠品继续四列。此前070737d误改的后台配置表单恢复原两列及360px单列规则。商品卡片本身的列数／单列两列三列选项／响应式规则均未改动。

## 文件范围

- web/src/prototype/OfferStyleEditor.tsx：仅捆绑的styleLayoutChoices增加局部bundleLayoutChoices样式类。
- web/src/prototype/offer-style-editor.module.css：该局部类指定三列。
- web/src/prototype/offers.module.css：撤回误加的配置表单三列规则及对应多余媒体选择器。
- docs/DESIGN_SPEC.md、docs/APP_PROGRESS.md：修正目标及验收记录。
- docs/local/bundle-three-columns/README.md：标记原误改记录已撤回，保留历史截图。
- 新增本目录参考／结果截图、测量及说明。无文件删除。

无商家活动数据／金额／接口／Function／2.1或3.0主题代码变动，无焦点CSS增改。用户已明确授权推送并部署测试前端／Worker，实际提交和线上版本以交付回执为准。

## 验收

Browser技能插件不可用，继续使用本地Chrome／Playwright。http://127.0.0.1:4205/form.html，真实编辑组件＋模拟商品目录，无真实店铺操作。1440px、390px各验证捆绑／赠品布局区：原来均4列，现在捆绑3列、赠品4列；选项同一Y坐标，末项右边缘与网格右边缘相同，单选切换生效。配置表单重新打开后均为2列。无pageerror、框架覆盖或整页横向溢出。已查看两种宽度的三列结果截图。

现有offer-editor-controls.test.mjs共9项通过，web生产构建及diff检查通过。未给低影响CSS修改新增重复测试，未扩大无关全量回归。

- [桌面修改前](before-choices-1440.png)／[桌面修改后](after-choices-1440.png)
- [手机修改前](before-choices-390.png)／[手机修改后](after-choices-390.png)
- [修改前测量](before-choices.json)／[修改后测量](after-choices.json)

拟提交：fix: apply three columns to bundle layout choices。临时夹具／日志位于/tmp/qb-bundle-card-columns/。本批已获单独推送部署授权，正式环境不改。
