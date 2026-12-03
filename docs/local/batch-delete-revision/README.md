# 批量删除自身状态同步引发版本冲突

## 复现

使用真实 Worker 路由和真实仓储 SQL，运行于本地 SQLite D1 适配器。所有店铺会话、订阅、活动和上游响应均为合成数据；未发送真实删除。

创建一条本地 active、平台返回 expired 的活动，以及一条两边都 active 的活动，二者请求版本均为 2。批量删除先调用 reconcileCampaignList，expired 活动同步为 paused 并更新结束时间，版本变为 3；原实现随后直接比对 expectedRevision=2，错误返回 failed：Campaign revision has changed. Refresh and retry. active 活动应返回 requires_pause。

## 修复

reconcilePlatformStates 只在其 CAS UPDATE 实际影响 1 行时记录 before/after 版本。批量删除只承接本次同步产生且 before 与请求版本一致的变更，并要求当前版本仍等于 after。异步删除队列使用这个确认后的版本。

不接受任意“版本加一”；请求前编辑、平台查询期间编辑、同步完成后的编辑均保留版本冲突。未关闭乐观锁，不改变生效中活动需先暂停的删除规则。后台执行仍会重新检查版本。

## 验证

`node --test tests/campaign-batch-delete.test.mjs`：4 项通过，覆盖同步产生的版本变更、active 仍需暂停、旧版本编辑、查询期间编辑、同步后编辑。

`node --test tests/offer-modules/cross-layer.test.mjs`：11 项通过。Worker typecheck 通过。

没有执行真实店铺批量删除；当前修改尚未推送部署。
