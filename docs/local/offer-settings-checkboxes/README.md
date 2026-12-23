# 赠品与捆绑设置重排及复选框

用户明确授权将本批改动与现有CSS一起推送并部署到测试环境。

## 最终确认

用户先要求移动轮播，随后明确“轮播继续放在样式里面”，再补充“背景模糊程度也是跟随显示锁定时的商品信息的”。本批以最后确认实施：

- 样式页保留轮播，使用原生复选框，PC／Mobile分别保存；第四种赠品布局不提供轮播。
- 隐藏商品、显示锁定商品信息移至设置，使用与显示图片相同的原生复选框。
- 背景模糊程度也移至设置，位于商品信息配置之后；打开显示锁定信息时隐藏，关闭恢复原值。模糊值仍分设备，原有设备切换同时在设置页显示。
- 捆绑：添加商品 → 选择方式 → 显示图片 → 标签位置 → 解锁前隐藏商品 → 显示锁定时的商品信息 → 背景模糊程度。
- 赠品：添加商品 → 标签位置 → 显示图片 → 解锁前隐藏商品 → 显示锁定时的商品信息 → 背景模糊程度。第四布局继续隐藏标签位置。
- 两种模块商品信息复选框都单独占满一行，模糊滑块在下一行。主模块启用开关保持原Toggle。

沿用原display、style.desktop／mobile.layout.mode、lock.blurPx保存字段，没有API、数据库、Function或原生主题变化，不需发布主题组件。保存格式未变，本次未访问商家店铺或写入线上活动。

## 用户CSS

按本次明确要求一起纳入：quantity-breaks.module.css中订阅提示使用渐变并移除旧阴影、紧急提示原背景及阴影；offer-style-editor.module.css中原有对齐改为center。两份文件与任务开始留存的用户版本字节一致，未代为重写。订阅判断逻辑未改；本批浏览器仅验收设置界面，不把用户提供的订阅提示CSS视作订阅页面重新验收。

## 验证

- Offer编辑控件／预览两文件41项、编辑器两项定向测试，共43／43通过；覆盖复选框写入及字段保留、轮播设备隔离、模糊显隐／数值／设备隔离、第四布局、标签位置、颜色和字体配置。
- web TypeScript及生产构建通过。没有新增或修改焦点伪类规则。
- Chrome／Playwright24个场景通过：1440px／390px、中英文、PC／Mobile、赠品普通／第四布局及捆绑。校验控件顺序、单独全宽行、原生checkbox、轮播仅在样式、滑块仅在设置、显示信息开关隐藏／恢复滑块、两个设备的轮播和模糊值独立、无pageerror、框架错误覆盖或横向溢出。
- 实际浏览器使用真实OfferModulePanel配合隔离目录响应与本地状态，不代表真实SHOPLINE保存或店铺发布后的验收；无线上商家数据写入。
- 4组参考场景来自任务开始时留存的源文件及用户CSS，已实际查看手机赠品／捆绑设置和样式结果。[参考数据](before.json)／[结果数据](after.json)。

## 截图

| 范围 | 参考 | 结果 |
| --- | --- | --- |
| 赠品桌面设置 | [修改前](before-gifts-settings-1440.png) | [修改后](after-gifts-stacked-settings-1440.png) |
| 赠品手机设置 | [修改前](before-gifts-settings-390.png) | [修改后](after-gifts-stacked-settings-390.png) |
| 捆绑桌面设置 | [修改前](before-bundles-settings-1440.png) | [修改后](after-bundles-stacked-settings-1440.png) |
| 捆绑手机设置 | [修改前](before-bundles-settings-390.png) | [修改后](after-bundles-stacked-settings-390.png) |
| 第四布局设置 | — | [结果](after-gifts-tiered-settings-390.png) |
| 手机样式 | [修改前](before-gifts-style-390.png) | [赠品](after-gifts-stacked-style-390.png)／[捆绑](after-bundles-stacked-style-390.png) |

本地脚本和日志在 `/tmp/qb-offer-settings-move/`。完整变更范围见[changed-files.txt](changed-files.txt)。拟提交：`feat: reorganize gift and bundle display settings`。用户已明确推送部署授权，无需再次确认；最终提交与部署版本以交付回执为准。
