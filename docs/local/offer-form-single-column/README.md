# 配置对齐、顺序与单列捆绑

本次作为已授权测试推送／部署任务的追加范围一起发布。正式环境不改，原生组件由用户自行发布。合并提交：`feat: refine offer controls and bundle labels`，实际结果以发布回执为准。

- 赠品数量与标签、捆绑标签与触发条件对齐；变量按钮右侧单行容器内滚动。
- 捆绑顺序：优惠类型、优惠值、标签、触发条件，随后市场配置。
- 捆绑自定义档位一行显示，超宽在局部容器内滚动。
- 单列移除嵌套复选框，通过卡片点击／键盘选择，保留原生下拉行为与禁用规则。多列行为不变，响应式切换更新选择语义。
- 单列价格grid-row:1，图片和商品信息grid-row:2，corner标签第二行定位，below_title标签随商品资料。无图保持一整行，图片上下居中。

代码：OfferModulePanel.tsx、OfferPreview.tsx、offers.module.css、scripts/theme-offer-runtime.js、两代app-block.js／app-block.css；更新对应现有DOM与原生回归测试、测试夹具changeOfferSelection支持单列整卡切换。

真实Chrome／Playwright，1440px与390px，http://127.0.0.1:4201/layout.html及两代原生模拟页，检查配对输入坐标、字段顺序、档位标签同一Y坐标、checkbox不存在、Space／Enter／下拉选择、原生重绘焦点及行位置。8组检查通过，无页面异常和整页横向溢出。修正手机触发条件下拉框的grid隐式最小宽度导致的撑页。测试目录／接口使用本地模拟，不等于真实店铺验证。Browser技能插件不可用，使用本地Chrome。

参考使用[上批编辑界面](../bundle-label-variables/after-editor-390.png)及[上批原生单列](../bundle-label-variables/after-theme-3.0-390.png)。结果：
- [编辑器桌面](after-editor-1440.png)、[编辑器手机](after-editor-390.png)
- [2.1桌面](after-theme-2.1-1440.png)、[2.1手机](after-theme-2.1-390.png)
- [3.0桌面](after-theme-3.0-1440.png)、[3.0手机](after-theme-3.0-390.png)
- [坐标与交互记录](browser.json)

已实际查看手机编辑器和3.0截图。原生单列／响应式／键盘新断言在旧行为失败，改动后通过。最终相关自动检查及线上资源校验见APP_PROGRESS／交付回执。无数据库迁移或Function计算改动，无焦点CSS增改。临时脚本／日志在/tmp/qb-offer-form-layout/。
