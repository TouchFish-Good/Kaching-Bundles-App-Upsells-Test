# 捆绑自定义档位全宽换行

用户要求自定义触发条件的指定档位独占整行、超出后自动换行；捆绑标签变量按钮“优惠文案”改为“优惠类型”。用户已明确授权推送本批改动并部署测试前端／Worker，实际结果以交付回执为准。

## 实现与范围

- OfferTriggerEditor.tsx：可选fullWidthTiers只控制布局，捆绑自定义档位作为条件框的同级元素渲染。
- OfferModulePanel.tsx：仅捆绑开启全宽，赠品原结构及选择逻辑保持。
- offers.module.css：捆绑档位grid-column:1 / -1，flex-wrap:wrap，移除该列表的强制不换行／横向滚动。
- offer-ui-copy.ts：16种后台语言同步变量按钮名，英文Discount type、简体优惠类型、繁体優惠類型。赠品优惠文案名称、discount_text变量、商家保存内容和实际Save／优惠文案不改。
- docs/DESIGN_SPEC.md、docs/APP_PROGRESS.md：记录最新规则及验收。
- 本目录新增README、用户参考图、前后桌面／手机截图和测量JSON。

开始任务时另有三份CSS的既有改动：offers.module.css、theme-app-extension/public/app-block.css、compatibility/assets/app-block.css均已删除带锁定标签时的动态min-height规则。本次将这些已列明的原有CSS改动一并提交；两份主题CSS仅包含该规则删除，组件仍由用户自行发布。

## 验证

Browser技能插件不可用，使用本地Chrome／Playwright；http://127.0.0.1:4203，1440px和390px。使用真实编辑组件及模拟商品数据，无真实店铺操作。标题／非空内容／无框架覆盖／浏览器错误／交互均检查。

8个自定义档位：桌面区域从半宽298px变为全宽608px，共3行；手机从半宽125px变为全宽262px，共7行。列表scrollWidth等于clientWidth，无横向滚动及整页溢出。实际勾选可更新；切换到仅档位1时列表隐藏，切回自定义恢复该档位选择。变量按钮显示优惠类型。已查看桌面与手机结果。

web生产构建通过。现有两份编辑器回归共12项，11项通过；唯一失败是原先已在原HEAD确认的merchant variant labels缺货括号旧断言，期望Variant 0 (Sold out)，实际Variant 0Sold out。本次未改缺货逻辑，也未写重复实现的新增测试。无接口／金额计算／数据库／Function变化，无新增或修改焦点CSS。

- [用户参考](reference-user.png)
- [桌面修改前](before-1440.png)／[桌面修改后](after-1440.png)
- [手机修改前](before-390.png)／[手机修改后](after-390.png)
- [修改前测量](before.json)／[修改后测量](after.json)

拟提交：`fix: wrap bundle trigger tiers across full width`。本批已取得用户“推送并部署”的明确授权，暂存范围包含上述文件及已列明的三份CSS改动。临时脚本和日志在/tmp/qb-wrap-trigger/。
