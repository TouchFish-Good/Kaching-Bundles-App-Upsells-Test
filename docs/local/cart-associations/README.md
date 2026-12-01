# 主商品删除后的关联清理（2026-12-01，本地）

用户确认：同次组合全部主商品行移除后，自动删除对应赠品／捆绑；任一主商品规格行仍存在时保留；不影响独立购买和其他组合。

## 实现与启用

- `theme-app-extension/public/cart-associations.js` 为全站单例。按 `_qb_protocol=gift-bundles-v1`、campaign/source/context精确分组，只处理gift／bundle角色。完整购物车GET读取后，删除前再次读取核验；通过 `POST /cart/update` 的 `id`、`groupId`、`quantity:0` 精确删除。
- 监听同源fetch／XHR购物车写入，以及主题刷新事件、页面恢复／回到前台。序列化清理，加购未结束或快照过期时不清理；写入结果不确定时只读取确认，不盲目重发。
- groupId缺失、重复行身份、非字符串款式ID、关联标记错误等场景采取保留策略。普通购物车商品不会仅因同款而被识别为赠品。
- 使用现有 `app-embed-block.html` 承载无可见UI的 `Cart offer linking` App Embed，OS3／OS2.1各一个入口；商品块也加载同一脚本作为回退。**发布主题扩展后，还需在主题编辑器启用此App Embed，才能覆盖独立购物车页。仅部署Worker不会使这批主题脚本生效。**
- OS3已打开抽屉通过 `cart:open` + `refresh:true`刷新；购物车页／旧主题默认整页刷新以更新商品和总额。自定义主题可处理并取消 `quantity-breaks:cart-cleaned` 事件，自行刷新UI。
- 多个附件逐行删除，不是原子操作。网络失败可能保留部分附件；现有服务端折扣函数继续校验主商品资格。JS未加载、禁用或跨标签页并发时不能靠此功能保证结账安全。本批不修改折扣函数，也不声称解决此前重叠活动测试失败。

## 官方依据（通过SHOPLINE AI Suite检索）

- https://developer.shopline.com/docs/ajax-api/cart/edit-cart-product.md ：quantity=0删除商品行；同款式不同属性需groupId。
- https://developer.shopline.com/docs/ajax-api/cart/query-cart-details.md ：完整购物车及商品行属性。
- https://developer.shopline.com/docs/online-store-3-0-themes/integrate-apps-with-themes/theme-app-extension/structure.md ：body App Embed及商家需手动启用。
- https://developer.shopline.com/docs/online-store-3-0-themes/best-practice/theme-events.md ：cart:opened／closed及cart:open refresh。
- OS2.1资源沿用仓库既有Handlebars asset_url／schema格式；新embed尚未在真实编辑器加载验收，不将JSON解析测试等同平台验收。

## 验证

- 新增联动20项测试：先观察缺少实现失败，再实现通过。覆盖最后一行主商品、部分规格删除、其他组合、普通同款、groupId冲突、无效快照、in-flight add、写入不确定、重复bootstrap、fetch／XHR及drawer事件。
- 定向主题回归56/56通过；完整主题193项中192通过，保留既有默认圆角10px／期望8px失败，无新增失败。
- JavaScript语法检查、theme:check、git diff --check通过；本批不涉及Web／Worker构建。
- 浏览器在无商品块的本地HTTP购物车fixture中运行真实生产脚本。before.png为动作前参考；partial-main.png显示剩一行主商品时附件保留；page-after.png、drawer-after.png显示组合A附件自动移除，独立同款及组合B保留。
- 本地服务器模拟SHOPLINE接口；抽屉为事件桥fixture，购物车页通过取消清理事件原位渲染，默认整页刷新另有自动测试。**没有连接真实店铺，没有真实加购、删除或结账验收。**
- 复现：从仓库运行 `node docs/local/cart-associations/review-server.mjs`，打开 `http://127.0.0.1:5193/cart`，依次删除组合A两行主商品。可重置并切换抽屉视图重试。

## 变更范围

新增cart-associations运行时、两代全局embed、运行时兼容副本及联动测试。修改两代商品块脚本加载、兼容同步脚本与同步测试。补充计划、进度和本目录验收证据。无删除、无focus CSS变化，无推送／部署／主题发布。

## 2026-12-01：合并嵌入入口

- 将联动脚本集中到两代主题的 `app-embed-block.html`，删除重复的 `cart-associations-embed.html`；移除旧演示按钮及其无其他引用的JS／CSS。商品块回退及联动运行时不变。
- `cart-associations-embed.html` 是项目自定义文件名，并非官方提供的扩展。官方能力是 schema 的 `target: "body"` App Embed 机制，文件名不代表官方身份。
- 发布扩展后只启用 `Cart offer linking` 对应的现有嵌入入口；真实主题编辑器中旧入口移除和已有启用状态尚未验收，需发布后检查。
- 更新结构测试后先确认旧入口导致失败，合并后联动20/20通过，theme:check与diff检查通过。此批仅调整加载入口，无新增可见页面；沿用上面的运行时本地截图，不声称完成真实主题编辑器视觉验收。

## 2026-12-01：抽屉删除请求遗漏修复

- 用户确认附件删除请求仅在重新加载后发生，并提供实际主商品删除路径POST `/ajax/openapi/cart/change`。此路径不在原监听范围中；补齐同源POST监听，沿用fetch／XHR写入并发保护。未保存或重放用户Cookie／完整curl。
- fetch回归模拟该路径移除主商品，检查gift／bundle自动清理及 `cart:open` refresh:true，且不整页刷新；XHR回归覆盖同一路径。另检查跨域同路径与GET不触发监听。
- 两个用例在修复前失败；修复后联动及购物车刷新回归46/46通过，主题同步、JS语法、diff检查通过。本批无可见UI改动，未增加截图；模拟测试不等于真实主题抽屉验收。需要发布扩展后实测。

## 2026-12-01：附件清理请求优化

- 官方 `/cart/update` 返回完整items，成功且结构有效时复用返回购物车确认目标行消失，省去逐次写后的GET。写前核验、串行写入、模糊结果读取确认及统一刷新保持不变。
- 两个附件成功路径：原5 GET + 2 POST，现3 GET + 2 POST（不含主商品写入、主题渲染与并发触发的额外检查）。仍然不是一次原子删除，也未并行写同一购物车。
- 新增请求数量、不完整响应回退、中途主商品恢复用例；请求数量用例先失败后通过，相关回归49/49通过。未进行真实店铺计时或新增浏览器视觉验收，此批不改变可见UI。未推送或发布。

## 2026-12-01：按用户请求立即并行删除（本地试用）

- 用户明确要求不等主商品成功就请求删除附件，取代前述确认后清理时序。对已观察的同源POST `/ajax/openapi/cart/change` JSON字符串body，quantity必须为数值0，id必须精确匹配variant_id:group_id且唯一、角色为main。移除该行后仍有同组主商品则不提前清理；不删其他组合或独立同款。
- 使用最近30秒完整快照。缓存缺失／过期、其他写入或常规清理进行中、无法识别的请求形式时不猜测，保留确认后清理。支持fetch及XHR；不改源请求body、返回值或异常，也不读取／保存Cookie。
- 主请求发出后，附件POST `/cart/update` 同时启动；不等待主请求或相互等待。请求全结束后GET实际购物车，确认消失的附件并统一触发刷新。模糊结果不盲重发；主商品失败时附件可成功删除，不补回。并行请求不是原子事务，真实SHOPLINE是否存在并发覆盖仍未验证。
- 自动回归覆盖并行起点、主商品失败、附件失败、剩余主规格／未知id／附件删除／非零数量、XHR、无缓存回退及加购进行中；联动＋刷新56/56通过。完整主题203/204，唯一既有圆角10px／8px失败。语法、同步、diff检查通过。
- 浏览器fixture：`node docs/local/cart-associations/immediate-review-server.mjs`，访问127.0.0.1:5194/cart，切抽屉，删除组合A两行主商品。仅模拟接口，主写延迟1200ms，附件写延迟200ms，不连接店铺。`immediate-before.png`／`immediate-after.png`为操作前后截图；`immediate-timeline.json`为此浏览器操作的本地服务端时序：最后主请求at=1796106632724，两个附件请求at=1796106632725，附件结束2925/2926，主请求结束3925（同秒区段）。首次移除部分规格未产生附件写入，最终独立同款与组合B保留。不能将本地结果视为真实店铺性能或一致性承诺。
- 本批只改联动运行时、兼容副本、测试与要求／进度／验收记录及本地证据，无产品可见UI／CSS修改；未推送、部署、发布主题扩展或真实购物车／结账验收。
