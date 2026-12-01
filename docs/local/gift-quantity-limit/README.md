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
