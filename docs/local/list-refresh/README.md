# 折扣与需求建议局部刷新

2026-12-03：两个列表页在 adminLanguage 右侧添加刷新按钮，直接复用翻译页 translationRefreshButton、RefreshCw 及已覆盖全部后台语言的 translationRefresh 文案，没有新增 CSS 或焦点规则。

折扣页触发现有 campaignRefresh，只读活动列表及关联商品标题，保留当前表格、筛选、分页和选择；不刷新整个页面，不重新请求 bootstrap／订阅／店铺身份。请求期间按钮禁用，完成或失败后解除。

需求与建议保留搜索、状态和排序，重新读取第一页及计数。刷新请求期间保留旧卡片并禁用按钮；失败保留列表并用原有错误通知。刷新期间阻止滚动自动加载打断请求。

## 验证

新增两个真实工作区挂载测试通过：挂起列表请求时保留旧行／卡片且禁用按钮，释放响应后显示新内容，不发 bootstrap、订阅或店铺身份请求。

startup-resilience、admin-i18n、home-layout 共 49 项通过。feedback-board 在 Node 22 下原有 JSON import assert 无法加载，改为现有 readFile/JSON.parse 方式；31 项执行后 30 项通过，1 项既有失败为反馈卡片状态背景 CSS 文本断言，已核对 HEAD CSS 同样不匹配。没有修改其背景规则。

Worker typecheck、web build 通过。与本批合并的删除修复 4 项回归、既有跨层 11 项通过，详见 ../batch-delete-revision/README.md。

本地浏览器使用真实 Dashboard／FeedbackBoard 和合成数据，保存 campaign-reference/result、feedback-reference/result 截图。Dashboard 演示刷新通过本地回调更新数据，完整请求链由工作区测试覆盖；不代表真实店铺列表或真实删除验收。

已收到用户推送部署授权。实际 Git 提交与测试 Worker 版本以本次交付消息为准。
