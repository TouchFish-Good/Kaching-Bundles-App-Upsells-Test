# 测试应用固定出口实施计划

> **For agentic workers:** Use superpowers:executing-plans inline. Preserve this plan and its progress ledger across continuation. No Git push without approval for this change set.

**Goal:** 通过已有 VPS 的受信任 HTTPS 入口，在测试应用验证全部 SHOPLINE 服务端请求使用 107.173.170.151 出口。

**Architecture:** Nginx 终止 HTTPS，Node.js 网关只监听 127.0.0.1:3100。Worker 显式传入鉴权传输配置，保留业务调用、状态码和响应头语义，未配置时保持现有本地测试行为，已配置后失败不绕过网关。

**Tech Stack:** Node >=22.22.1、node:https、node:crypto、node:sqlite；Cloudflare Worker TypeScript/WebCrypto；Nginx/systemd。

**Spec:** ../specs/2026-12-07-shopline-fixed-egress-design.md

## Global Constraints

- 仅测试分支 codex/gifts-bundles-test；测试域名与 D1 不变；正式 Worker 不部署。
- HTTPS 已配置；证书联系邮箱 hncodex@gmail.com。
- 网关 HMAC 时间窗口 60 秒，持久 nonce 保留至少 120 秒；上游 25 秒，Worker 传输 30 秒。
- 原始业务 body/response 各最多 16 MiB；base64 信封传输上限 24 MiB；上游并发 32。读取 body 前验证签名，上传/请求信封总预留预算为 64 MiB。
- 仅精确 SHOPLINE 主机与必要路径；固定公共 IPv4，正确验证 TLS 主机名；禁止重定向跟随。
- 保留 Link、Retry-After、traceId；店铺 Admin 继续用 shoplineAdminHeaders()。
- 不自动重试中转请求；密钥不进入源码、Git、URL、终端输出或日志。
- 不修改用户 CSS、应用 UI、App-block、Function 或折扣/订阅业务判定。

## Review Focus

- 篡改 body、未知客户端、重复 nonce、过期签名不能发出上游请求。
- 网关异常不能伪装成 SHOPLINE 401，触发无谓重新授权。
- 204/304/HEAD、非 ASCII JSON、分页头及 429 的状态必须完整保留。
- Token 创建/刷新、只读前台查询和定时任务不能遗漏出口切换。
- 同一进程并发请求、nonce 跨重启、目标 DNS 返回私网必须安全拒绝。

## Task 1: 可独立运行的受限中转网关

**Files:** Create gateway/{package.json,src/*.mjs,test/*.test.mjs,deploy/*}.
**Interfaces:** POST /v1/forward 使用设计中的版本 1 信封与 X-Egress-* HMAC 头；GET /healthz 提供无敏感数据健康状态。

- [x] 先编写真实 HTTP handler 测试：401 不发上游、签名篡改/过期/重放、持久 nonce、401/429/Link 字节往返、SSRF 与 redirect、消息超限。
- [x] 执行 `node --test gateway/test/*.test.mjs`，确认缺少实现而失败。
- [x] 实现分离的 protocol.mjs、nonce-store.mjs、upstream.mjs、server.mjs；依赖只使用 Node 内置模块。
- [x] 同命令验证绿色；生成 Nginx、systemd 模板与只接入 test 身份的安装脚本。

## Task 2: Worker 适配器和显式请求上下文

**Files:** Create worker/src/services/shopline-egress.ts; modify env.ts/auth/session.ts; create worker/test/shopline-egress.unit.test.ts.
**Interfaces:** createShoplineFetch(env): typeof fetch；withShoplineTransport(session,env) 添加不可枚举的 shoplineFetch；requestWithSession(session,input,init) 调用该传输。

- [x] 先写接口测试，错误网关不得回退直连；保留 body/Link/Retry-After/状态；配置部分缺失必须失败；调用取消生效。
- [x] 执行 `vitest run --config vitest.unit.config.ts test/shopline-egress.unit.test.ts`，确认失败。
- [x] 实现签名、受限 body 编码/解码、30 秒上限与独立网关错误；不覆盖全局 fetch。
- [x] 验证适配器测试、TypeScript。

## Task 3: 所有出站业务与后台任务接入

**Files:** auth/{session,oauth}.ts；services/{shopline-oauth,shopline-admin,collection-publication,collection-metafield-definition,scope-handle-snapshots,market-price-request,storefront-market,storefront-collections,offer-preview,offer-index,discounts,webhooks}.ts；routes/{catalog,subscription}.ts；jobs/subscription-*.ts。
**Interfaces:** 有 AuthContext 的消费者统一继承 session.shoplineFetch；已有 Env 的消费者显式 createShoplineFetch(env)；已有 fetcher 参数保留可注入性。

- [x] 为 Token 创建、刷新、商品分页与 Partner 查询编写跨适配器的回归用例，避免只断言源码字符串。
- [x] 修改调用位置，检查所有 AuthContext 构造点，确保刷新前后和 OAuth 完成后都有传输。
- [x] 运行 Worker 全套测试、unit tests、TypeScript 与 Wrangler dry run；失败分别调查，记录已有问题。
- [x] 复查全部 fetch 调用：只允许内部服务绑定、静态资源及适配器底层直接 fetch。

## Task 4: 部署准备和真实验证

**Files:** docs/audits/2026-12-08-test-fixed-egress.md；部署包与实际凭证仅保存在 Git 忽略目录。

- [x] 生成可审查的精确部署包、哈希、服务配置；只创建 test 凭证。
- [x] 在公开鉴权服务/新增持久凭证的浏览器操作前，按工具要求请求当次确认，说明只有测试 Worker 经过 VPS，正式不切换。
- [x] 获准后部署服务，校验无签名请求被拒、受信任 TLS、出口 IP、服务自动启动和持久 nonce。
- [x] 测试 Worker 使用当前已提交前端资产，避免混入其他改动；设置测试 Secrets 并部署，记录版本。
- [ ] 协调测试应用白名单；通过真实页面验证商品分页和订阅读取；授权/刷新采用不破坏当前安装的受控验证，未执行项如实记录。
- [ ] 最后检查改动与秘密泄漏，报告实际结果；按 AGENTS.md 请求本次变更推送批准。

## Progress

- 2026-12-07：用户要求“现在测试环境上测试”；当前测试 HEAD 3b309e5，起始工作区干净。生产仅有之前的方案文档，不纳入测试代码发布。
- 当前网关及测试 Worker 已部署，最终版本和验证范围见下方最新记录。

## 2026-12-08 续接记录

- Tasks 1–2：本地实现、测试与独立审查已完成。Node 22 的网关／配置／探测／互操作26项通过，适配器15项通过。
- Task 3：所有已发现的出站调用已接入；Worker完整回归609项通过，4项原有赠品预览等待时间断言失败已对照基线证实，详情见 ../../audits/2026-12-08-test-fixed-egress.md。
- Task 4：已准备只包含本次文件的独立发布包与已提交前端源码。尚未创建实际密钥、部署网关或切换测试 Worker，正式不切换。
- 待确认项：实际启用鉴权中转及测试凭证，须按浏览器工具新增安全敏感访问的当次确认要求执行。
- 当前工作区另有用户／其他任务并行修改，发布清单不包含这些文件；Git推送仍须单独批准。


## 最终部署结果（2026-12-08）

- 用户已确认部署测试，并报告测试应用 IP 白名单已配置为 `107.173.170.151`。
- VPS 安装器25项检查通过，systemd active/enabled；HTTPS health 200，未签名401，真实签名转发可用。
- 最初线上验证发现 Workers 不支持 redirect:error。通过真实 Workers Request 构造复现明确 TypeError，改为 manual 并保持拒绝3xx；新增回归验证重定向不会带着凭证被跟随。
- 最终 Worker：`5e80e0db-1e75-4083-ba1d-ae267a43a0f8`，只绑定测试域名和独立测试 D1；前端沿用起始提交构建。正式未切换。
- 真实认证 HTTPS：商品分页50＋15且无重复，分类3，市场3，活动2且 platformStatus/status均active，订阅access=true/state=active；lastVerifiedAt在本次验证期间更新，确认后台Partner核验完成。
- 新增适配器17项、Node22网关/互操作26项、TypeScript通过。完整回归610通过/5失败：4项已知基线赠品预览等待时间断言；另一项2.1市场请求间隔断言438ms低于450ms，单独重跑该文件11项全部通过，保留此时间敏感失败记录。
- 浏览器最终重验时Chrome再次不可用；UI最终显示/页面分页未标记为已验证。OAuth新安装、真实到期Token刷新、折扣写操作未实测；未为测试强制刷新商家Token或更改活动。
- 临时传输Worker已删除。源码已同步本任务两个运输层修正文件，其它并行改动保留；尚未提交/推送。
- Ruling：浏览器连接反复不可用，最终以实际认证HTTPS请求及后台订阅核验时间验证业务读取；成本是UI最终显示和完整安装链路仍需补验，不把它们标记完成。
