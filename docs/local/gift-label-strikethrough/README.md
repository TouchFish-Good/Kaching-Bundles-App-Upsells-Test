# 赠品标签价格划线与英文默认 FREE

仅测试仓库本地修改，尚未提交、推送或部署。正式工作区未修改。

## 行为与范围

- `{original_price}` 与 `{price}` 生成的赠品标签金额均划线，继续使用当前款式、当前市场及配置数量的金额；变量含义和金额计算不变。
- 标签颜色、字号、粗细由原标签样式继承，优惠文案和手写内容不划线。四种赠品布局、右上／标题下／锁定标签统一；捆绑标签不改变。
- 英文默认优惠文案改为 `FREE`，翻译页、源语言资源及2.1／3.0回退一致。已保存的自定义文案（包括旧 `Free`）及空文案保留；中文仍为“优惠”。
- 共享解析保留变量身份，使用文本节点和 `del` 渲染，不解析商家HTML，不递归替换译文内的变量。缺价时继续隐藏依赖价格的标签。
- 无API请求、数据库、Function、资格和实际优惠规则变更；无新增或修改焦点CSS规则。

## 验证

先增加价格节点和FREE默认值断言，确认旧实现失败，再完成实现：

- React预览与翻译默认值定向测试38／38通过，包括锁定标签、款式更新、缺价和自定义／空译文。
- 主题定向测试27／27通过，包括只给价格变量划线、商家HTML及译文变量按字面显示、锁定解锁和生成资源同步。
- web TypeScript检查、生产构建、共享core和两代主题生成资源一致性、git diff检查通过。
- Chrome／Playwright实际运行25个场景：1440px／390px、四种赠品布局、React及2.1／3.0，各价格随款式更新并划线，颜色／字号／字重与标签一致；无横向溢出或pageerror。实际Translations组件默认FREE，可保存GIFT并更新预览。明细见[browser.json](browser.json)。

这些浏览器场景使用真实组件和隔离模拟目录／保存接口，不代表真实店铺发布后已验收；未写入线上商家数据。未声称全量测试通过。

## 截图

| 范围 | 修改前 | 修改后 |
| --- | --- | --- |
| 桌面预览 | [参考](before-preview-1440.png) | [结果](after-preview-stacked-1440.png) |
| 手机预览 | [参考](before-preview-390.png) | [结果](after-preview-stacked-390.png) |
| 档位内布局 | — | [结果](after-preview-tiered-390.png) |
| 2.1／3.0组件 | — | [2.1](after-theme-2.1-390.png)／[3.0](after-theme-3.0-390.png) |
| 翻译页 | — | [保存自定义文案](after-translations-1440.png) |

日志及浏览器夹具保留于 `/tmp/qb-gift-label-strike/`。完整待提交清单见[changed-files.txt](changed-files.txt)。拟提交：`style: strike gift label prices and uppercase default FREE`。用户发布原生组件，Function无需因本次展示调整重新发布。
