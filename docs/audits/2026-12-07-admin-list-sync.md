# 2026-12-07 商家端后台查询排序与活动数量同步

状态：用户已授权推送并部署本批同步结果。目标为当前 `codex/gifts-bundles-test`，没有切分支或合并整条生产分支。

## 来源与改动用途

来源为生产商家应用已发布提交38b1a30及本次活动数量增量。涉及以下源码：

| 文件 | 用途 |
| --- | --- |
| worker/src/domain/admin-list-sorting.ts | 店铺／活动排序字段白名单、升降序校验、缺失值置后和稳定次排序；加入campaignCount |
| worker/src/domain/store-subscription.ts | 从原有订阅摘要字段构建排序表达式，保持较新权益／快照／宽限期回退口径；不改变权益判定 |
| worker/src/db/campaigns.ts | listForAdmin在SQL分页前按指定列排序；保留测试分支normalizeOfferModules、赠品索引同步与租约校验 |
| worker/src/routes/internal-admin.ts | Owner签名只读店铺／活动接口接收排序参数；按shop_handle聚合全部保留活动，返回campaignCount并支持按其排序 |

同步 `worker/test/store-subscriptions.test.ts` 与 `worker/test/internal-campaign-admin.test.ts` 的相关回归，保留后者已有的测试URL与Function ID期望。活动数包含草稿、生效、已失效，不包含已经删除的记录；空店为0，不额外查询SHOPLINE。

## 合并与保留范围

- 对与原生产基线完全一致的订阅排序模块／测试，先逐字验证基线再同步；对仓储和路由只替换已经核对一致的列表方法，保留 `campaignRepository(c.env)` 工厂及其他赠品逻辑；活动管理测试只插入新增排序用例。
- 没有写入 `worker/wrangler.toml`、`shopline.app.toml`、`product-discount-customizations/shopline.function.extension.toml`、环境变量、凭据、数据库或用户CSS。三个TOML的SHA256与同步前一致。CSS在工作期间另有持续编辑，本批未写入或回退该文件，其最新改动不纳入本批。
- 商家页面、App-block、Discount Function、加购、授权、Token刷新、订阅权益与折扣计算没有被本批覆盖。

## 验证与限制

- 两套商家Worker TypeScript检查通过；生产相关42项、后台Worker53项和前端16项通过，后台生产构建通过。
- 原测试目录的Vitest/Workerd在启动阶段报 `node:vm` 模块加载错误，没有执行测试用例。已只读核对其Vitest配置、锁文件及运行器关键模块／二进制与生产依赖一致，没有为了测试修改仓库配置或安装依赖。
- 将测试分支当前 `worker/src`、`worker/test`、`worker/migrations`、`shared` 按原内容复制到 `/tmp/qb-admin-sync-check-7g_56rky`，复用锁文件一致的已安装依赖，在英文路径执行3个相关文件，共88项通过（店铺订阅与数量23、活动管理19、活动仓储46）。源文件SHA256清单保存在该临时目录qa-source-manifest.json，执行后核对仍与测试工作区一致；这不是对原目录运行器问题的修复。
- 用户随后明确授权推送并部署。发布前从已提交测试分支前端源码、加上本批批准的6个Worker源码／回归文件生成 `/tmp/qb-test-count-release-yj49sc93`，其中CSS与Git已提交版本一致，未包含工作区CSS；该副本重新通过88项相关回归及TypeScript检查，并构建测试前端资源。发布时只覆盖测试Worker资产目录参数，使用原测试域名／D1／Function配置。无新增迁移、无真实SHOPLINE写入，最终提交和版本以发布回执为准。
