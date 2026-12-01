# 赠品商品图左上角专属角标

用户确认将标签移动到赠品商品图左上角，避免其他插件类名和变量影响。

## 实店结构

Sparrow只读检查Fashion2商品预览，图片为 `.cart-item__picture > a > img`，容器140×140、position:static。未对实店购物车写入。

## 实现

- 外层 `.qb-cart-gift-badge`，文字 `.qb-cart-gift-badge__text notranslate`，定位辅助 `.qb-cart-gift-badge-anchor`。
- 仅使用专属 `--qb-cart-gift-badge-background`、`--qb-cart-gift-badge-color`；默认#fff1e8与#b83b00。
- 左上6px、11px字、600字重、3px 6px内边距、4px圆角，pointer-events:none；最多占图片宽度减12px。
- 只精确匹配本应用gift的item.key；主商品、捆绑、独立同款不加角标，缺失图片容器不放置到其他位置。保留数量增加限制。
- 其他插件标签不参与本应用判断，也不会被移除或重设样式。行复用时清理本应用角标与辅助类。
- 不新增API调用、后台配置或焦点伪类规则。

## 本地浏览器验证

- `before-desktop.png`：f57b399版本，在规格下方的旧标签。
- `after-desktop.png`、`after-mobile.png`：实际新运行时，桌面及390px窄屏。
- 图片加载成功；角标左上偏移各6px。窄屏图片80px，图标与Gift文字位于图片内，页面无横向溢出。
- 重绘后仅1个角标，赠品加号仍禁用；角标位置elementFromPoint命中图片链接 `/products/test`，未实际导航。

仓库根目录运行 `node docs/local/gift-image-badge/review-server.mjs`，访问 `http://127.0.0.1:5197/cart`；`?before=1`读取固定旧提交作为参考。仅模拟购物车GET，未连接真实购物车。

## 检查结果与边界

新行为测试先失败再通过；购物车66/66通过。全主题214项213通过，既有默认圆角实际10px预期8px失败1项；theme:check、JS语法和diff检查通过。真实店铺新版本尚未发布验收，其他主题图片结构需单独适配。

## 追加礼物图标与Gift文案

根据用户明确要求，在文字前加入其提供的完整礼物SVG路径，图标14px、rgb(151,100,21)，使用专属 `.qb-cart-gift-badge__icon`，不引入通用图标组件属性。SVG为装饰用途，aria-hidden=true、focusable=false；文字改为Gift。使用inline-flex水平居中、间距3px。

测试先观察Free Gift不等于Gift的失败再修改；66项购物车测试通过。Chrome本地390px验证SVG实际颜色与字号准确，文字为Gift，图片左上偏移6px且无溢出；after-desktop.png与after-mobile.png更新为此最终效果。真实店铺仍未发布验收。
