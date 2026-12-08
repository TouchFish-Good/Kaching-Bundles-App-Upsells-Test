# SHOPLINE 固定出口 HTTPS 中转部署方案

日期：2026-12-07。状态：HTTPS 证书已安装并完成外部校验；中转代码、独立网关站点与 Worker 出口切换尚未实施。

## 目标与已核验条件

保留现有 Cloudflare Workers、D1、应用入口、OAuth 回调和 Webhook 地址，仅将 SHOPLINE 服务端 API 请求经用户自己的 VPS 转发，以满足出口 IP 白名单要求。

- VPS：dedirock-1123579767，Ubuntu 26.04，2 GB RAM。
- 实测 IPv4 出口：107.173.170.151，与服务商主要 IP 一致；是否长期保持不变仍以服务商承诺为准。
- 域名：shopline-egress.vswwy.cn，DNS 已解析至上述 IPv4。
- Node.js v22.22.1、Certbot 4.0.0 已安装；Nginx 配置检查通过，服务 active。
- 2026-12-07 初始检查：HTTP 返回 200；HTTPS 443 拒绝连接。随后已通过 Certbot 为现有 Nginx 站点安装证书。
- 证书通知邮箱：用户指定 hncodex@gmail.com；证书由 Let's Encrypt 签发，SAN 为 shopline-egress.vswwy.cn，2027-03-07 09:09:59 UTC 到期。
- 安装后外部校验：系统受信任证书链与主机名验证通过，TLS 1.3；HTTPS 返回 200；HTTP 返回 301 到相同域名的 HTTPS。
- 安装后服务器校验：nginx -t 成功；certbot.timer 为 enabled、active。尚未执行续期演练，不以定时器状态替代演练结果。
- 未携带凭证从 VPS 请求店铺商品接口已返回 HTTP 401，证明该请求网络可达，不代表已验证业务 API 或 Token 刷新。
- 正式 Worker：shopline-quantity-breaks，app.vswwy.cn。
- 测试 Worker：shopline-quantity-breaks-test，app-test.vswwy.cn，独立测试数据库。

## 采用的结构

```text
正式 Worker（独立签名密钥） ─┐
                           ├─ HTTPS /v1/forward ─ Nginx :443 ─ Node 127.0.0.1:3100 ─ IPv4 ─ SHOPLINE
测试 Worker（独立签名密钥） ─┘
```

HTTPS 入口由 Nginx 和 Certbot 管理。Node 仅监听本机，不公开 3100 端口；使用 systemd 非 root 专用用户运行、自动重启。D1、SHOPLINE 应用密钥与 Token 的持久化继续在 Worker，不复制数据库到 VPS。

不采用开放 HTTP CONNECT 代理，也不以请求中的任意 URL 直接设置 Nginx proxy_pass。仅安装证书和启动 Nginx，不会自动改变现有 Worker 的出口。

## HTTPS 配置操作

实施前检查 `/etc/nginx/sites-available/shopline-egress` 和对应 enabled 链接是否已存在，保留已有配置，不覆盖不相关站点。初次部署的 HTTP 站点内容：

```nginx
server {
    listen 80;
    server_name shopline-egress.vswwy.cn;

    location = /healthz {
        default_type application/json;
        return 200 '{"ok":true,"phase":"https-bootstrap"}';
    }

    location / {
        return 404;
    }
}
```

将该站点启用后，依次执行配置检查与平滑重载：

```sh
nginx -t
systemctl reload nginx
```

从外部验证 HTTP 主机匹配，再执行：

```sh
certbot --nginx --redirect -d shopline-egress.vswwy.cn
```

Certbot 使用交互模式，由用户本人填写证书联系邮箱并决定是否接受 Let's Encrypt 服务条款；不使用 `--agree-tos` 替用户接受协议。若工具代为操作，遇到服务条款步骤交还用户。不得使用跳过证书校验的方式确认 HTTPS。

签发后检查正确域名、完整证书链、有效期、HTTP 到 HTTPS 重定向；检查 `certbot.timer` 及续期演练。HTTP 80 保留给重定向和 HTTP-01 续期。是否需要放行端口，根据主机与服务商现有防火墙核验，不关闭整套防火墙。

业务中转准备完成之前，除健康检查外维持 404。Certbot 签发成功不等于中转已部署成功。

## 中转协议与鉴权

固定入口：`POST https://shopline-egress.vswwy.cn/v1/forward`，请求采用版本化 JSON 信封。

```json
{
  "version": 1,
  "url": "https://example.myshopline.com/admin/openapi/v20260901/products/products.json?limit=50",
  "method": "GET",
  "headers": {
    "Authorization": "Bearer <runtime-only>",
    "Accept": "application/json",
    "Content-Type": "application/json; charset=utf-8",
    "User-Agent": "SHOPLINE-Quantity-Breaks-App/1.0"
  },
  "bodyBase64": null
}
```

示例中的凭证只是占位说明，不写入源码、Git、文档实例、URL 或日志。

正式和测试各生成独立随机签名密钥。Worker Secrets 与 VPS 的受限配置文件分别保存，前端不可见。网关鉴权使用独立头，不覆盖原始 SHOPLINE Authorization：

- `X-Egress-Client`：production 或 test。
- `X-Egress-Timestamp`：Unix 秒字符串。
- `X-Egress-Nonce`：每次调用独立随机值。
- `X-Egress-Signature`：HMAC-SHA256，小写十六进制。
- `X-Egress-Body-SHA256`：原始信封 body 的 SHA-256 十六进制摘要，包含在签名中。先验证摘要签名再读取 body，读取后重新计算摘要核对。
- 签名输入固定为 `v1\n{client}\n{timestamp}\n{nonce}\n{SHA256(rawRequestBodyHex)}`；以收到的原始 HTTP body 字节计算，不重排 JSON。

常量时间比较签名；时间窗口 60 秒；验证签名后原子占用 nonce，拒绝重放；nonce 在读取 body 前原子占用，保留 180 秒，覆盖完整时钟偏移窗口；到期清理并限制总数。服务重启后的内存重放窗口需要在实现评审中明确：单进程内存缓存不足以覆盖重启，应采用本机持久 nonce 存储，保留至少 120 秒，并在转发前成功写入。存储失败时拒绝转发。

限制请求和响应体积（初始各 16 MiB）、并发（初始 32）及时间（上游总计 25 秒，Worker 到网关总计 30 秒）。超过限制返回明确网关错误，不能截断后当作 SHOPLINE 成功响应。网关不自动重试请求，特别是创建、删除和 Token 刷新。

## 上游限制与请求语义

只允许 HTTPS、默认 443、无用户名密码、无 URL fragment。店铺 handle 必须匹配现有应用允许的命名规则；主机必须是该 handle 的单层 `*.myshopline.com`。Partner 固定为 partner.myshopline.com。

正式初始允许的路径族来自现有代码：

- `/admin/openapi/vYYYYMMDD/...`
- `/admin/api/vYYYYMMDD/...`
- `/admin/graph/vYYYYMMDD/graphql.json`
- 精确的 `/admin/oauth/token/create`、`/admin/oauth/token/refresh`
- Partner `/v20260901/app_subscribe/...`

实现时逐条审计实际折扣状态路径，只有已使用且必要的路径才扩展白名单。测试分支额外的赠品业务请求也独立审计，不用模糊 `/admin/*` 放宽代替。

仅允许 GET、POST、PUT、PATCH、DELETE、HEAD；不允许 CONNECT、TRACE。禁止自动跟随重定向，避免凭证被带往其他目标。DNS 解析和建立连接使用同一已验证的 IPv4 地址；拒绝回环、内网、链路本地、组播及其他特殊用途地址，保留正确的 TLS SNI 与证书校验。不能仅验证初始 URL 后允许 Node 再自行解析不同地址。

请求剔除 Host、Connection、Transfer-Encoding、Content-Length、Cookie、X-Forwarded-*、CF-* 和网关签名头等；显式允许原有 Admin/OAuth/Partner 所需头。店铺 Admin 继续由 shoplineAdminHeaders() 生成原有四项头，不把 Partner 的 X-Shopline-Access-Token 套用到 Admin。

## 返回语义

网关已收到上游响应时，传输层返回协议成功信封：`{version:1,status,statusText,headers,bodyBase64}`。上游 401/422/429/500 仍保留原始状态与 body，不能改成业务成功。网关鉴权失败、协议错误、目标拒绝、网络异常或超限使用独立的非 2xx 网关错误；Worker 必须区分网关错误和 SHOPLINE 错误。

Worker 解码后重建 Response，保留 Link、Retry-After、traceId、X-Trace-Id、Content-Type 及现有调用者实际使用的响应头。响应头比较不区分大小写。剔除 hop-by-hop、原 Content-Length 以及因解压而不再对应 body 的 Content-Encoding；不将上游 Set-Cookie 返回浏览器。

body 使用 base64 避免 JSON 字符串转码改变字节。正常网络出口与 Token 的签名内容必须保持不变。若已有 AbortSignal 取消，应在网关连接和上游请求中尽快取消；不能让取消被重试逻辑吞掉。

## Worker 接入范围

新增集中 SHOPLINE 请求适配器，显式注入环境，不覆盖全局 fetch。所有网络出口经过适配器；其他请求如 ASSETS 与内部管理服务绑定保持原有处理。

当前已定位的调用位置：

- auth/session.ts：Token 自动刷新。
- services/shopline-oauth.ts：Token 创建。
- services/shopline-admin.ts、routes/catalog.ts：商品及通用 Admin 请求。
- services/market-price-request.ts、storefront-market.ts、storefront-collections.ts。
- services/collection-metafield-definition.ts、collection-publication.ts、scope-handle-snapshots.ts。
- services/discounts.ts：多版本 REST、GraphQL 及状态查询。
- services/webhooks.ts：Webhook 查询及注册。
- services/subscriptions.ts、jobs/subscription-snapshots.ts：Partner 订阅查询与后台任务。

鉴权错误、429 处理、订阅判定、活动租约和结果核验逻辑不随网络出口改写。所有定时任务与失败补偿也必须接入，防止页面请求已固定出口、后台任务仍直接访问。

## 部署与权限

- 网关程序和部署模板纳入代码审查；实际密钥及配置不进入 Git。
- 服务目录 `/opt/shopline-egress`；仅本机监听 `127.0.0.1:3100`。
- systemd 配置非 root 运行、只读系统目录、只允许写入 nonce 状态目录；日志不包含 Token、签名、请求体或完整查询参数。
- Nginx 在 HTTPS 站点只代理精确 `/v1/forward` 到本机服务，其余业务路径 404；仅 `/healthz` 暴露不含敏感数据的存活状态。配置与程序体积、超时限制保持一致。
- 正式和测试配置独立密钥；未准备好正式切换时，可以暂不配置 production 客户端，默认拒绝该身份。
- 在公开中转路由和新增持久鉴权凭证之前，核对并取得对应部署授权；如通过浏览器操作遇到新增安全敏感访问确认或法律条款，按工具要求由用户确认或手动完成。

## 切换顺序

1. 签发 HTTPS，部署已验证网关，不切换业务应用。
2. 本地测试协议、签名、目标限制、nonce、防重放、IPv4 与错误转发。
3. 测试 Worker 接入同一适配器；保留测试分支已有功能和用户未提交 CSS。
4. 配合测试应用白名单配置与出口切换，验证授权、Token 刷新、分页、订阅、活动操作及定时任务。不能仅凭无 Token 的 HTTP 401 宣称这些通过。
5. 形成测试结果后，再审查和批准正式发布；正式白名单启用与出口切换在同一维护窗口协调，避免先启用白名单后旧 Worker 被拦截。
6. 白名单生效后，网关不可达必须报告可恢复的网络错误，不能静默回退至直接调用 SHOPLINE。

只填写 VPS IP，不改 Worker，不会完成切换。签发证书也不会替代业务联调。

## 验收与回滚边界

自动检查覆盖签名变更、过期时间、重复 nonce、未知客户端、密钥轮换、私网地址、恶意主机/端口、重定向、超大消息、超时，以及 Link/Retry-After/traceId 和非 ASCII JSON body 的往返。

联调确认所有出站路径都从 107.173.170.151 发出，包括定时任务、Token 创建与刷新。未鉴权网关请求必须在发出上游请求之前被拒绝。

本次只规划单台 VPS，存在单点依赖。后续备用出口需拥有明确公网 IP、独立健康检测，并在切换前加入白名单。正式白名单已强制生效时，回滚到绕过中转的老 Worker 不构成有效恢复；应回滚网关或 Worker 适配器到兼容版本，或按平台允许的流程协调白名单变更。

## 当前未完成项

- 独立网关 Nginx 路由配置及证书续期演练；证书签发、安装与外部 HTTPS 校验已完成。
- 网关及 Worker 适配器的实现与测试。
- VPS 受限服务部署和独立签名凭证配置。
- 测试和正式应用白名单设置及真实业务验证。

以上均不得标为已部署或已验证。
