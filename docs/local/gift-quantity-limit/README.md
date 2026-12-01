# 赠品数量增加限制

用户确认设计：禁用本应用赠品行加号，手动增加被拦截，保留减少与删除。仅调整现有购物车运行时及OS2.1镜像，不增加网络请求或更改优惠规则。

## 证据

- 实店只读DOM检查确认 `.cart-item[data-key]` 下使用 `button[name="plus"]` 和数字 `input[name="quantity"]`。
- `before.png`：本地模拟购物车未加载运行时的参考。
- `after.png`：加载实际运行时，赠品加号禁用、其他行保持可编辑；重绘后限制恢复。
- Chrome实际交互将赠品输入9后回退1，主题更新提示仍为“等待数量操作”；捆绑增加可触发主题更新。
- 行身份模糊不限制，原生disabled与更严格max保留，复用为普通行时恢复本应用写入前属性。

## 复现

仓库根目录运行 `node docs/local/gift-quantity-limit/review-server.mjs`，打开 `http://127.0.0.1:5196/cart`；参考为 `?before=1`。服务使用模拟购物车，仅GET；不连接真实店铺。

## 验证与限制

购物车相关63/63通过，主题资源同步检查、JS语法及diff检查通过。全主题211项210通过；既有 `unchanged default desktop and mobile configuration renders a usable widget` 失败（实际10px、预期8px）。

限制匹配当前观察的主题结构；其他主题需单独适配。属于前端限制，直接API写入和结算保障不在本批范围。真实店铺发布后未验收。

## 实店行标识修正（2026-12-01）

Sparrow只读确认已发布脚本包含数量限制代码且运行时存在；但真实接口的 `group_id` 为数字字符串，而DOM `data-key` 与接口 `key` 对应，为 variant/hash 形式。此前将group_id与hash等同导致标签和数量限制同时未匹配，模拟数据漏掉该差异。

修正使用有效 `item.key` 精确匹配；缺失／异常key不猜测。主商品删除请求也用同一真实key识别，附件 `/cart/update` 仍发送独立groupId。复现服务现在模拟不同的数字group_id与hash key。

新增真实字段差异回归测试先失败后通过，及缺失／异常key保护测试；购物车65/65通过，主题213项212通过，仍有上方既有圆角失败。Chrome本地输入9回退1，未触发主题增加更新，重绘恢复标签与disabled；截图 `real-key-after.png`。实店仅做只读诊断，修复发布后的真实效果待验收。
