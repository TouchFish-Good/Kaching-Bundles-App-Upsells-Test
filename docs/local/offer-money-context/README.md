# 免费赠品与指定市场金额兼容

2026-12-03，用户创建请求含 6 个主商品档位、7 条免费赠品规则，固定金额档位分别指定 USD／CNY／JPY。赠品全为 fixed_price=0，百分比档位没有固定币种金额。

原 Worker 仅在 hasEnabledOffers=true 时执行额外校验，将百分比与零金额规则的缺省模式也计为 auto，与指定市场金额混合，因而报 Unsafe mixed currency/money modes in gift/bundle publication。关闭赠品后 schemaVersion=1，不经过此校验，故能创建。原 V2 Function 也会将各行按不同价格上下文生成固定金额，不能仅删除 Worker 校验。

## 修改

- Worker 按每个市场的实际金额（指定金额优先于基础值）检查正固定金额规则；百分比与零金额不独立约束币种。真正正金额的自动换算／指定币种冲突仍拒绝。
- V2 Function 的百分比／零金额规则沿用该市场正金额规则的价格上下文；百分比数值和免费价 0 保持不变。没有正金额规则时保持店铺金额上下文。
- 使用真实 ShopMoney／PresentmentMoney 和对应小数位计算并输出；继续核验价格币种，保留跨行与跨节点输出兼容限制、赠品额度、来源身份和单选捆绑规则。

## 验证

用户附件中解析出的原始 JSON（未重放请求、未使用其中 Token）通过本地 buildDiscountRule：schemaVersion=2，6 档位、7 赠品。未保存或发布真实活动。

Worker 三项单元测试通过：合法组合可发布、正金额混合仍拒绝、基础为 0 但市场覆盖为正金额仍参与校验。Go 全部 TestV2 测试通过，新增 EUR／JPY 零小数市场覆盖主商品百分比／固定金额、免费赠品、百分比捆绑实际优惠。既有跨层 11 项和 Worker typecheck 通过。

本机没有 TinyGo，尚未生成和发布新 Function WASM，不能声称结账已验收。发布顺序必须是先推送源码并在 SHOPLINE 构建发布新版 Function，确认后再部署 Worker 放宽校验。当前仅本地修改，Worker 未部署，线上仍保留原有拦截。

## 发布授权与 Function 状态

用户于 2026-12-03 明确确认“我已发布function 推送并部署worker”。据此推送本批源码并部署测试 Worker；Function 发布为用户确认，尚未代替真实结账验收。本次再次运行 Worker typecheck、3 项金额模式单测及 Go TestV2，全通过。实际提交和 Worker 部署版本见本次交付消息。
