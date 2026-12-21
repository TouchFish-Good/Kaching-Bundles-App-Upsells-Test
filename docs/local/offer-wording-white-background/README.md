# 捆绑文案区分与已达条件卡片默认白色

用户已明确授权本批推送并部署测试前端／Worker，实际提交和线上版本以交付回执为准。

- 捆绑标签变量{discount_text}的按钮名恢复“优惠文案”，复用赠品既有16语言标题；翻译页的捆绑变量说明随之恢复。实际可编辑优惠文案和变量本身保持原值。
- 捆绑优惠类型下拉框的配置标题由“优惠”改为“优惠类型”，复用原16语言Discount type标题，简体优惠类型、繁体優惠類型。
- 赠品／捆绑缺少eligibleBackground配置时，样式面板、React预览和两代原生组件统一使用#ffffff。档位内赠品CSS兜底同步。已保存的自定义色通过原有??优先级继续生效，不迁移或重写商家配置。

## 文件

修改10个产品文件：
- web/src/prototype/OfferModulePanel.tsx
- web/src/prototype/offer-ui-copy.ts
- web/src/prototype/OfferStyleEditor.tsx
- web/src/prototype/OfferPreview.tsx
- web/src/prototype/offers.module.css
- scripts/theme-offer-runtime.js
- theme-app-extension/public/app-block.js
- theme-app-extension/public/app-block.css
- theme-app-extension/compatibility/assets/app-block.js
- theme-app-extension/compatibility/assets/app-block.css

另更新docs/DESIGN_SPEC.md和docs/APP_PROGRESS.md，新增本目录说明、截图与测量。无删除文件、业务金额／API／Function／数据库变动或焦点CSS修改。

## 验证

Browser技能插件不可用，使用本地Chrome／Playwright，http://127.0.0.1:4206。真实编辑组件、模拟商品／目录／原生接口，未操作真实商家活动。

1440px／390px与简中／英语组合共4组React检查：配置标题优惠类型／Discount type，变量按钮优惠文案／Discount text，点击插入变量保留已有文本。赠品和捆绑实际预览背景rgb(255,255,255)，颜色输入默认#ffffff；自定义改为#123456后预览变量沿用该值。无整页横向溢出、框架覆盖或pageerror。两代原生、桌面／手机、普通／档位内赠品共8组，均确认--qb-offer-eligible-background默认#ffffff且无pageerror。已查看桌面设置和手机默认白色预览。

现有前端两文件39项、原生两文件30项均通过，共69项。web生产构建、theme:check和git diff --check通过。默认值／文案的低影响调整未新增重复测试，未重跑无关全量回归。实际商家主题需发布对应组件后验证。

## 参考与结果

- [设置修改前](before-settings-1440.png)／[设置修改后](after-settings-1440.png)／[手机设置](after-settings-390.png)
- [默认预览修改前](before-default-preview.png)／[桌面默认白色](after-default-preview-1440.png)／[手机默认白色](after-default-preview-390.png)
- [自定义颜色仍生效](after-custom-preview-390.png)
- [修改前结果](before.json)／[修改后结果](after.json)

拟提交：style: clarify bundle labels and use white offer backgrounds。临时夹具和日志在/tmp/qb-offer-label-white/。本批已获独立推送部署授权，原生组件仍由用户自行发布。
