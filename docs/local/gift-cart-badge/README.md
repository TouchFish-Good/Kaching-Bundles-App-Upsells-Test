# 赠品购物车标签（2026-12-01，本地）

## 范围与主题证据

- 用户要求在赠品商品的 `.cart-item__options` 后添加 `slot-cart-item-info`，内含 `sales-gift-custom-tag notranslate` span，文案Free Gift；背景和文字分别使用 `--plugin-gift-color_discount_5`／`--plugin-gift-color_discount`。不新增翻译字段或重新设计标签。
- 通过CUA只读检查现有店铺预览标签页的实际DOM：商品行为 `.cart-item[data-key="款式ID:分组ID"]`，规格位于 `.cart-item__product-infos-text` 中。当前主题root变量分别为rgba(238,71,0,0.05)和rgb(238,71,0)。没有修改店铺主题、加购或执行删除；打开购物车仅为读取结构。
- 对照用户给定HTML及实店结构建立本地fixture；before.png为禁用本批脚本的本地参考，after.png为真实脚本挂载及点击重绘后的本地结果，不是真实店铺发布后的截图。

## 实现

- 复用cart-associations的完整快照，仅 `_qb_role=gift` 且协议标记有效、数量大于零的唯一variant:group行显示标签。同款普通行、主商品、捆绑不标记，不按0元猜测。
- 在规格后插入一个带本应用data标记的div；多次执行去重。购物车DOM增补／data-key改变时使用MutationObserver补回或清理本应用标签，不增加网络请求。已有其他插件gift标签时保留原内容，不叠加本应用标签。缺少规格节点时不猜位置。
- 使用用户要求的class、文案及颜色变量，`bis_skin_checked`为浏览器工具属性，不由本应用生成。未增加CSS／焦点规则，未修改购物车价格或删除语义。

## 验证与限制

- 四项回归：精确gift行插入及幂等；DOM重绘补回且无额外GET；行复用清理并保留第三方标签；无规格／重复身份不错误注入。基础挂载与重绘用例先失败后通过；与删除／抽屉刷新回归合计60/60通过。
- 浏览器fixture：`node docs/local/gift-cart-badge/review-server.mjs`，访问http://127.0.0.1:5195/cart；before参考参数为?before=1。使用实店相同关键结构、已观察色值和本地模拟购物车。按钮重绘后仅赠品显示Free Gift，其他三行无标签。保存before.png／after.png。
- 实际SHOPLINE发布后效果尚未验收；其他主题如不使用该cart-item/data-key/options结构，需要另行适配。颜色变量由主题现有赠品插件样式提供，本批沿用用户指定变量。
- 本批未推送、部署或发布主题扩展。完整主题208项207通过，唯一既有圆角10px／8px断言失败；JS语法、主题同步及diff检查通过。
