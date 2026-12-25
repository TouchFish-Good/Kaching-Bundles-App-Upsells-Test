# app-block轮播箭头SVG

- 原生赠品／捆绑轮播按钮由字符 `‹`／`›` 改为16×16 SVG chevron，`currentColor`继承按钮颜色，与后台预览的图标风格一致。
- 保留按钮的多语言aria-label，图标标记aria-hidden和focusable=false。翻页距离、首尾隐藏／禁用、键盘与选择逻辑不变。
- 两代主题资源同步；2.1按钮继续30×30，图标居中，内边距改为6px以避免旧12px横向内边距挤压图标。3.0按钮实测38×36，图标均为16×16且居中偏移为0。
- 本地Chrome真实点击2.1标识的Next／Previous，验证末尾只显示Previous、返回开头只显示Next；3.0标识检查SVG尺寸及居中。使用本地模拟商品／主题运行时，没有访问真实商家主题或加购。
- 31项相关主题测试和主题生成／2.1同步检查通过；已获用户本批Git推送授权；本次不部署或发布主题。
- before-21.jpg为HEAD字符箭头参考；after-21.jpg、after-30.jpg为本地修改后截图。
- 复用 `node docs/local/bundle-single-column/review-server.mjs`，访问 `/native?carousel=1&theme=2.1&width=342` 或 `theme=3.0`；加`before=1`查看启动时HEAD基线。

修改文件：scripts/theme-offer-runtime.js、theme-app-extension/public/app-block.js与app-block.css、theme-app-extension/compatibility/assets/app-block.js与app-block.css、tests/theme-app-extension/offer-refinement.test.mjs、docs/local/bundle-single-column/review-server.mjs、docs/APP_PROGRESS.md及本目录证据。无文件删除。
