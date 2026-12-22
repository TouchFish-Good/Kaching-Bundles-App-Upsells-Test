# 移除未达条件字体色

本批仅测试仓库本地修改，尚未提交、推送或部署。

## 原因与结果

先前已移除锁定遮罩的Locked文字，但OfferStyleEditor仍提供lockedText颜色控件。锁图标使用独立lockedIcon，赠品标签使用badgeText；这个文字配色入口已不对应可见文字。

现将赠品、捆绑的该控件及其16种后台语言名称移除，保持其他颜色的相对顺序。未达条件背景、图标颜色、背景模糊及既有开关继续可用。PC／移动端和全部布局共用此规则。旧配置中的lockedText继续兼容保存，不批量清理历史数据；本次不改变原生组件、折扣、库存、API或数据库。

## 验证

- 17项既有样式／布局／颜色相关定向测试通过；按本次确认的界面更新既有颜色顺序断言。web TypeScript检查和生产构建通过。
- Chrome／Playwright128个场景通过：16种后台语言×1440／390px×PC／移动端×赠品／捆绑。没有该颜色入口，背景色、图标色和模糊标题仍正确；旧lockedText值保留。实际更改图标颜色可更新其值且不影响旧文字色，无pageerror、框架错误覆盖或横向溢出。
- 修改前16个参考场景确认该控件残留。使用真实OfferStyleEditor和隔离的本地状态，不代表线上商家活动的保存验收，无真实商家数据写入。
- 扩大到锁定行为的检查23／27通过，4项旧测试失败；在未修改HEAD归档中对这4项运行，得到相同失败。没有为本次配置删除修改旧交互测试或宣称全量通过。[名称及结果](verification.json)。

四项历史失败分别仍要求Locked文字，或要求当前已移除的单列嵌套checkbox；与本批删除配置控件无关。对照脚本、日志、HEAD归档在 `/tmp/qb-remove-locked-text/`。

## 截图

| 范围 | 参考 | 结果 |
| --- | --- | --- |
| 赠品桌面 | [修改前](before-gifts-1440.png) | [修改后](after-gifts-1440.png) |
| 赠品手机 | [修改前](before-gifts-390.png) | [修改后](after-gifts-390.png) |
| 捆绑桌面 | [修改前](before-bundles-1440.png) | [修改后](after-bundles-1440.png) |
| 捆绑手机 | [修改前](before-bundles-390.png) | [修改后](after-bundles-390.png) |

已实际查看手机赠品和桌面捆绑结果。完整浏览器数据见[修改前](before.json)／[修改后](after.json)。无新增CSS或焦点伪类规则、依赖、数据库迁移。原生2.1／3.0及Function无需因本次后台控件删除重新发布。

完整待提交范围见[changed-files.txt](changed-files.txt)。拟提交：`fix: remove obsolete locked text color control`。
