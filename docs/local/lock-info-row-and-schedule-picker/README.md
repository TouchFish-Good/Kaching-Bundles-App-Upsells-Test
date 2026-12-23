# 锁定信息与背景模糊同行及时间输入框

用户已明确要求本批连同最新CSS、CampaignEditor修改推送并部署测试环境。

## 最终行为

- 赠品、捆绑设置中的“显示锁定时的商品信息”与“背景模糊程度”处于同一行，左右排列并居中对齐；第四种赠品布局也一致。
- 开启显示商品信息时隐藏模糊滑块，关闭恢复原值。模糊程度继续按当前PC／Mobile设备保存，轮播与其他设置的行为不改。
- 时间框整体点击即可打开原生日期时间选择器；结束时间仅在永不过期未勾选时启用。清空／填写时间、必填约束及时间值格式沿用现有逻辑。
- 保留并纳入用户的.styleTypeGrid间距10px／去除margin-top，以及CampaignEditor两个名称框占位文案去掉e.g.前缀。

## 实现及兼容

DateTimeInput用于原来的两个datetime-local字段，转发值、required、disabled和onChange；点击时尝试浏览器showPicker，API不存在或受限时不产生页面异常。保留原生日历图标，并将WebKit原生日期按钮的可点击区域扩展至整个输入框。实际Chrome探查确认，跨域iframe内showPicker会抛SecurityError；原生日期按钮在正常用户点击下仍可打开，因此本批同时处理这两条路径。

使用原生控件，没有另建日期格式、时区转换或弹窗组件。未新增或修改focus／focus-visible规则，无API、数据库、Function或原生主题资源变化。SHOPLINE主题组件无需因本批后台修改重新发布。

## 验证

- 编辑控件／预览41项、日期组件及真实CampaignEditor时间字段结构3项，共44／44通过。验证原生API调用、缺少API、受限API、禁用输入、默认开始时间及永不过期的结束字段状态。
- web TypeScript及生产构建通过。
- Chrome设置页24个场景：1440／390px、中英文、PC／Mobile、赠品普通／第四布局及捆绑。检查同行几何布局、正确顺序、开关和滑块显隐、设备值隔离、轮播及字体配置10px间距／0上边距，无页面异常和横向溢出。[设置结果](after.json)／[修改前](before.json)。
- Chrome日期输入28个检查：1440／390px，独立页面／跨域iframe，开始和结束时间左侧／中间／图标位置点击后真实匹配:open；永不过期禁用结束时间、取消后可重新弹出、修改值正确传回状态。没有pageerror。使用实际DateTimeInput及项目日期字段样式。[日期结果](picker.json)。
- 已实际查看手机赠品／捆绑同行截图以及独立／跨域嵌入下的原生日历弹出截图。浏览器页面为隔离夹具，不代表已访问真实SHOPLINE商家后台或保存真实活动；CampaignEditor的实际集成另以现有结构测试核验。

## 截图

| 范围 | 参考 | 结果 |
| --- | --- | --- |
| 赠品桌面 | [原布局](before-gifts-settings-1440.png) | [同行](after-gifts-stacked-settings-1440.png) |
| 赠品手机 | [原布局](before-gifts-settings-390.png) | [同行](after-gifts-stacked-settings-390.png) |
| 捆绑桌面 | [原布局](before-bundles-settings-1440.png) | [同行](after-bundles-stacked-settings-1440.png) |
| 捆绑手机 | [原布局](before-bundles-settings-390.png) | [同行](after-bundles-stacked-settings-390.png) |
| 第四种赠品布局 | — | [同行](after-gifts-tiered-settings-390.png) |
| 日期独立页面 | — | [桌面](picker-direct-1440.png)／[手机](picker-direct-390.png) |
| 日期跨域嵌入 | — | [桌面](picker-embedded-1440.png)／[手机](picker-embedded-390.png) |

完整待提交清单见[changed-files.txt](changed-files.txt)。临时日志和浏览器脚本位于 `/tmp/qb-offer-lock-same-row/`。拟提交：`feat: align lock controls and open schedule pickers on click`。本批推送部署已获明确授权，实际结果见交付回执。
