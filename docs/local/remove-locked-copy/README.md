# 移除锁定文案与翻译项

用户已授权本批连同上一批labelVariables标题右侧位置和自行修改的CSS一起推送测试分支、部署测试Worker／前端。两代主题代码提交后仍由用户发布；正式环境无变更。

## 修改

- React编辑／翻译预览及2.1／3.0原生组件移除可见Locked文案节点，不再读取widget.offer_locked；已存Locked55、空值及其他自定义旧文案都不显示。
- 从storefrontCopy清单和各语言新建翻译默认值中删除该项，翻译页不再提供Locked输入框。Worker继续接受历史字段，避免已存翻译整体解析失败或影响其他文案；没有清空真实商家数据库记录。
- 保留锁图标、按各赠品解析后的标签、点击解锁及无障碍操作名称。原生按钮使用原有Unlock with {quantity} items／Unavailable操作文案作为aria-label，不依赖已移除字段。赠品优惠文案、原价／售价变量仍可编辑使用。
- 保留商家本轮去掉固定高度和底部预留的CSS。第四布局显示锁定商品信息时，将锁行放进商品资料后面的自然grid行，不加回128px／176px固定最小高度或48px留白；避免紧凑卡片上锁图标／标签盖住标题。继续允许点击商品标题或锁行切换对应档位，锁定背景颜色仍只叠加一次。
- 上批labelVariables按钮已在标签标题右侧，输入框在下一行，唯一label／input关联和窄屏右侧换行继续保留。

## 检查

先验证移除可见旧文案／翻译项的测试失败，再实现转绿；随后补充显示信息时点击标题解锁的回归检查。相关前端50项通过，最后布局修改后相关4项定向复测通过；原生相关18项最终通过，Worker翻译校验3项、Worker类型检查、web构建、Worker dry-run和主题同步检查通过。

主题全量274／277通过，三项失败与上批已确认的基线相同：OS2.1语言资源含embed编辑器键的两项旧断言、默认card-gap的8px旧断言。没有声称全量全绿。Cloudflare集成运行器的node:vm限制沿用此前记录，本批使用Node下校验测试，没有修改测试依赖或运行器配置。

Chrome／Playwright在1440px／390px、第四及普通布局、锁定商品信息开／关，实际检查React及两代原生运行时。夹具向组件及翻译页返回旧widget.offer_locked=Locked55，确认组件无旧文案、翻译页无Locked字段，保留图标／标签，点击锁及清晰商品标题均解锁；显示信息时锁行与资料不重叠。翻译页仍可保存其他文案。无页面横向溢出或pageerror。使用模拟接口／目录，没有修改真实活动或线上D1。

## 截图

已查看手机结果，保留参考与结果：

| 场景 | 修改前 | 修改后 |
| --- | --- | --- |
| 锁定行 | [参考](before-preview-0-390.png) | [结果](after-preview-0-390.png) |
| 清晰商品信息 | — | [自然布局](after-preview-1-390.png) |
| 翻译页 | [旧字段](before-translations-1440.png) | [移除后](after-translations-1440.png) |
| 2.1组件 | — | [结果](after-theme-2.1-390.png) |
| 3.0组件 | — | [结果](after-theme-3.0-390.png) |

浏览器结果见[after.json](after.json)，完整临时截图、夹具和日志保留在`/tmp/qb-remove-locked/`。标题变量按钮参考与结果见[上批记录](../gift-label-header/README.md)。

完整合并审阅文件见[changed-files.txt](changed-files.txt)。无删除文件、无焦点CSS改动、无数据库迁移。拟提交：`fix: remove locked storefront copy and align label controls`。实际推送与部署版本以交付回执为准。
