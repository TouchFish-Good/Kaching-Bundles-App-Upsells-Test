# 测试应用固定出口接入核验记录

更新时间：2026-12-08。当前阶段：**测试网关与测试 Worker 已部署，真实业务读取核验通过；Git 尚未提交或推送，正式环境未切换。**

## 范围与隔离

- 用户要求先在测试环境验证。
- 起始提交 `3b309e52393dd5acfeaafba1c2633ca6c3086256`，分支 `codex/gifts-bundles-test`。
- 目标 Worker `shopline-quantity-breaks-test`，域名 `app-test.vswwy.cn`，沿用独立测试 D1。
- 网关 HTTPS `shopline-egress.vswwy.cn`，已验证 VPS IPv4 出口 `107.173.170.151`，证书通知邮箱 `hncodex@gmail.com`。
- 正式应用 Worker 和数据库均不切换。
- 任务期间用户／其他工作产生的金额反馈 UI、共享金额匹配、Go 测试和产品文档改动均保留，不包含在本次发布包。
- 前端资产从起始提交的源码单独构建，不发布工作区中其他前端改动。

## 本次实现

1. 新增独立 Node.js 网关：本机监听、固定 SHOPLINE 主机/路径、公共 IPv4 DNS 固定与 TLS 主机验证、禁止跳转、必要请求头筛选。
2. HMAC 校验在读取 body 前完成，包含显式 body digest；读取后再验证实际摘要。未知／未签名客户端无法占用上游请求槽位。
3. SQLite 持久化 nonce，在转发前原子占用，保留 180 秒，覆盖最大时钟偏移窗口；全局信封预留预算 64 MiB、并发 32、单 body 16 MiB、信封 24 MiB。
4. Worker 显式注入请求传输，覆盖 Token 创建/刷新、商品分类市场、GraphQL/折扣、Partner 订阅、定时任务、原始 D1 session 的活动索引和 Webhook 修复。
5. 保留 Link、Retry-After、TraceID、上游状态和 UTF-8 字节；网关 401 属于基础设施失败，不能误触发商家重新授权；失败不绕过网关。
6. Nginx 配置合并只针对匹配域名的 TLS 站点，保留证书和 HTTP 跳转；遇到自定义根路由或匹配歧义时拒绝自动覆盖。
7. systemd 使用无登录权限专用用户。更新明确重启，健康检查后进行读取真实凭证的签名探测，再启用外部路由，防止旧进程继续持有旧密钥。

## 验证证据

- Node 22.22.3：网关、Nginx 合并、签名就绪探测及实际 Worker 适配器→真实本地 HTTP 网关互操作，共 **26 项通过**。
- Worker 新增适配器单元检查 **15 项通过**。
- Worker 完整回归：**609 通过、4 失败**。4 个失败均为原提交中已存在的 `offer-storefront.test.ts` 的 reference/currency/market/variant 等待时间断言，原提交在相同 ASCII 路径及运行器下也复现：预期 3600、实际 1；本次未改动相关业务规则或掩盖失败。
- 原中文路径的 Workers Vitest 在运行时启动阶段存在 node:vm 导入失败；使用同一依赖的 ASCII 独立源码快照完成上述回归，不声称修复了原路径运行器问题。
- TypeScript 检查通过；隔离发布包前端构建、Worker 部署预检均通过。新建 ASCII 发布目录的完整回归再次确认 609 通过、相同 4 项基线失败。
- 浏览器只读核验：当前测试应用首页可正常显示，线上入口 `/assets/index-AGC48GDK.js` 与起始提交构建一致；本地工作区另一个构建已发生变化，本次不使用该工作区构建。
- 部署前只读记录：测试 Worker 当前部署版本 `edc4acbe-6ce0-40f4-817c-3e55e45a099c`；尚未变更。
- 独立只读代码审查报告的 D1 原始 session 遗漏、批量 Webhook 遗漏、16 MiB 正则栈溢出、未签名上传内存占用及更新不重启问题均已修正，并补充相应回归。
- 检查时任务源文件与隔离发布清单哈希一致，发布包没有真实 clients.json、私钥或商家 Token。

## 待执行

- 浏览器工具要求：新增持久鉴权凭证和安全敏感访问，需在实际启用时取得用户当次确认。
- 获准后部署仅 test 身份的网关与凭证，验证未签名拒绝、受信任 HTTPS、签名探测、系统自动启动和固定出口。
- 将测试 Worker 四项配置完整设置后再发布；不得在缺密钥状态启用必经网关。
- 配合测试应用白名单启用，验证真实商品分页、订阅读取；Token 创建/刷新与活动写操作采用明确受控场景，未执行的项目保持未验证。
- 用户尚未批准本次变更推送；不创建或推送本次提交，不把其他任务文件加入本次提交。


## 2026-12-08 部署尝试记录

- 用户已明确回复“确认部署测试”，本次网关安装、测试身份凭证及测试 Worker 切换已获授权，无需重复索取相同授权。
- 本地已创建 test 身份私有密钥，位于仓库外权限 0700 的 activation-private 目录，凭证文件权限 0600；未输出或提交密钥。
- 使用 VPS 现有受信任 TLS 证书公钥进行 ECDH + HKDF-SHA256 + AES-GCM 加密部署包。临时传输 Worker 只提供加密包和无秘密的引导脚本；未公开明文凭证。
- 网页控制台长命令/Shift 组合键输入异常，输入的压缩脚本解码校验失败，未运行安装器。随后改用 HTTPS 下载脚本，首版下载 SHA256 与本地一致。Python urllib 获取加密包返回 403，已在临时引导脚本中改用 curl 下载。
- 重试下载时 Chrome 扩展连接中断；库存中已无 Chrome 浏览器，桌面 Chrome 控制也超时。无法确认最后一次下载命令是否全部输入，但安装器从未被执行。
- 临时 Worker shopline-egress-test-transfer 已通过 Wrangler 成功删除。
- 结束前公开检查 /healthz 返回 HTTP 404，网关未启用。四项测试 Worker 配置尚未上传，也未执行测试应用部署；正式环境未变更。
- 保留私有发布快照与测试密钥，连接恢复后继续部署；新一轮传输应重新创建临时传输服务。
- 真实签名转发、商品分页、订阅以及 Token 创建/刷新均未在新网关上完成线上验证。不得将其标记为完成。


### 浏览器恢复后的继续尝试

用户回复“已恢复”。浏览器库存可见 Chrome 与 noVNC 标签页，但获取控制返回 debugger unattached，后续 Chrome 标签控制、桌面控制均超时。已重新建立临时 shopline-egress-test-transfer，只提供 TLS 证书公钥加密包与无秘密引导脚本；curl 下载引导脚本 SHA256 已确认一致。准备一条带摘要验证的 VPS 安装命令，待用户执行后继续通过 HTTPS 验证及命令行部署测试 Worker。测试 Worker 密钥尚未配置，Worker 尚未发布，正式环境未变更。临时传输 Worker 当前保留供这一步下载，安装完成后删除。


## 最终上线核验

- 最终测试 Worker 版本：`5e80e0db-1e75-4083-ba1d-ae267a43a0f8`，标签 `fixed-egress-test-verified`。
- HTTPS健康200；未签名拒绝401；签名探测得到真实SHOPLINE无效Token401（预期连通性证据）。安装器25项检查通过，服务active/enabled。
- 已修复真实Workers运行时不支持redirect:error的问题。新增测试在修复前复现原生TypeError；修复后使用manual，拒绝网关3xx且不跟随Location、不回退直连。
- SHOPLINE测试应用白名单由用户确认配置为107.173.170.151。
- 通过正常认证GET核验：商品第一页50、第二页15、无重复且游标最终为空；商品分类3、市场3；活动2条，status与platformStatus均active。
- 订阅access=true/state=active，lastVerifiedAt=1796698896693，在本次部署后更新；后台Partner订阅核验已完成，不能只把缓存200当成上游验证证据。
- 测试数据无创建、删除或付费操作；OAuth新安装、真实到期刷新Token和活动写操作未实测。
- 浏览器曾能打开测试首页；修复后最终UI核验时Chrome再次不可用，因此不声称最终页面显示/页面分页已验收。业务读取以真实HTTPS结果为证据。
- 适配器17/17；网关+真实互操作26/26；TypeScript通过。最终全套615项：610通过、5失败，其中4项已确认原提交基线失败（offer-storefront.test.ts reference/currency/market/variant的等待时间3600与1不符），另1项storefront-os21.test.ts的商品间隔实际438ms低于450ms，单独重跑该文件11/11通过。未为变绿而修改不相关业务规则。
- 临时传输Worker shopline-egress-test-transfer已删除；真实凭证只在仓库外私有文件、Cloudflare Secrets与VPS私有配置，不进入Git。
- 正式Worker、生产数据库和商家应用前端/Function/App-block未发布此变更；测试前端仍使用起始提交的构建，排除其它任务并行编辑。

## 本次待推送文件（仅此清单）

建议提交信息：`feat: route test SHOPLINE requests through fixed egress gateway`

新增受鉴权VPS网关、部署模板与测试，修改Worker出站传输注入及相关回归，新增设计/实施/核验文档。没有删除文件；不包含当前工作区其他任务的UI、CSS、共享金额匹配、Function或App-block修改。

| 操作 | 文件 |
|---|---|
| 新增 | `docs/audits/2026-12-08-test-fixed-egress.md` |
| 新增 | `docs/superpowers/plans/2026-12-07-shopline-test-fixed-egress.md` |
| 新增 | `docs/superpowers/specs/2026-12-07-shopline-fixed-egress-design.md` |
| 新增 | `gateway/.gitignore` |
| 新增 | `gateway/deploy/configure-nginx.py` |
| 新增 | `gateway/deploy/install.sh` |
| 新增 | `gateway/deploy/probe.mjs` |
| 新增 | `gateway/deploy/shopline-egress-limits.conf` |
| 新增 | `gateway/deploy/shopline-egress.conf` |
| 新增 | `gateway/deploy/shopline-egress.service` |
| 新增 | `gateway/package.json` |
| 新增 | `gateway/src/nonce-store.mjs` |
| 新增 | `gateway/src/protocol.mjs` |
| 新增 | `gateway/src/server.mjs` |
| 新增 | `gateway/src/upstream.mjs` |
| 新增 | `gateway/test/gateway.test.mjs` |
| 新增 | `gateway/test/nginx-config.test.mjs` |
| 新增 | `gateway/test/probe.test.mjs` |
| 修改 | `worker/src/auth/oauth.ts` |
| 修改 | `worker/src/auth/session.ts` |
| 修改 | `worker/src/env.ts` |
| 修改 | `worker/src/jobs/campaign-operations.ts` |
| 修改 | `worker/src/jobs/subscription-operations.ts` |
| 修改 | `worker/src/jobs/subscription-reconciliation.ts` |
| 修改 | `worker/src/jobs/subscription-snapshots.ts` |
| 修改 | `worker/src/routes/catalog.ts` |
| 修改 | `worker/src/routes/internal-admin.ts` |
| 修改 | `worker/src/routes/subscription.ts` |
| 修改 | `worker/src/services/collection-metafield-definition.ts` |
| 修改 | `worker/src/services/collection-publication.ts` |
| 修改 | `worker/src/services/discounts.ts` |
| 修改 | `worker/src/services/market-price-request.ts` |
| 修改 | `worker/src/services/offer-index.ts` |
| 修改 | `worker/src/services/offer-preview.ts` |
| 修改 | `worker/src/services/scope-handle-snapshots.ts` |
| 修改 | `worker/src/services/shopline-admin.ts` |
| 新增 | `worker/src/services/shopline-egress.ts` |
| 修改 | `worker/src/services/shopline-oauth.ts` |
| 修改 | `worker/src/services/storefront-collections.ts` |
| 修改 | `worker/src/services/storefront-market.ts` |
| 修改 | `worker/src/services/webhooks.ts` |
| 新增 | `worker/test/fixed-egress-interop.mjs` |
| 修改 | `worker/test/offer-index.test.ts` |
| 修改 | `worker/test/session-auth.test.ts` |
| 新增 | `worker/test/shopline-egress.unit.test.ts` |
| 修改 | `worker/test/subscription-webhook-backfill.test.ts` |
