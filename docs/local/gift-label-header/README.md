# 标签变量按钮位置

赠品编辑器的三个labelVariables按钮移到“标签”标题右侧，输入框位于标题行下方；窄屏时按钮在右侧区域内部换行。标签文字通过唯一id关联输入框，点击标题仍聚焦输入框，按钮继续追加对应变量。捆绑的普通标签输入保持可用，无前台组件／Worker修改。

Chrome／Playwright实际检查1440px、390px及中英两种语言，确认按钮位于标题右侧、输入框位于下方，无横向溢出和pageerror；实际点击三个变量并检查输入结果、点击标题检查焦点。未增加新测试，现有两项相关交互测试及web构建通过，存在既有构建分块大小提示。数据／接口为隔离的模拟夹具，没有操作真实店铺。

| 场景 | 修改前 | 修改后 |
| --- | --- | --- |
| 桌面 | [参考](before-zh-Hans-1440.png) | [结果](after-zh-Hans-1440.png) |
| 手机 | [参考](before-zh-Hans-390.png) | [结果](after-zh-Hans-390.png) |

已实际查看桌面和手机结果。其他临时语言截图、测量和日志保留于`/tmp/qb-label-header/`。

本批待审阅文件：web/src/prototype/OfferModulePanel.tsx、web/src/prototype/offers.module.css、docs/DESIGN_SPEC.md、docs/APP_PROGRESS.md，以及本目录README和四张截图。无删除文件、无焦点CSS伪类改动。本批已获用户授权，与[移除Locked文案](../remove-locked-copy/README.md)及用户CSS一起合并推送并部署测试环境，实际结果以交付回执为准。

拟提交：`style: place gift label variables beside the field title`。
