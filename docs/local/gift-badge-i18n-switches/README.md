# 赠品标签多语言及独立显示控制

覆盖OS3 i18n及OS2.1 locales现有36种语言。两套App Embed新增gift_badge_show_text、gift_badge_show_icon，均为默认true的switch。两个关闭时隐藏整个标签；gift_badge_enabled为总开关。数量限制与删除逻辑不受影响。

翻译键：app_block.widget.cart_gift_badge。嵌入模板通过平台t输出到data-label；商品块提供无嵌入配置时的本地化回退。缺失文案回退Gift，文本安全写入；图标单独展示时保留本地化aria-label。

OS2.1同步脚本只将嵌入块引用的翻译键写入其schema.locales，保留原有名称翻译，避免重复整套widget文案超出100KiB上限。

## 验证

- 回归测试先失败后通过：显示组合、动态文案、无嵌入的商品块回退、全部36种语言的实际兼容模板渲染、同步和漂移检查。相关测试53/53通过。
- 完整主题222项221通过；既有圆角测试失败：unchanged default desktop and mobile configuration renders a usable widget，10px实际/8px期望。
- npm run theme:check、node --check、git diff --check及官方SLine嵌入模板语法检查通过。OS2.1 blocks为82413字节。
- Chrome本地模拟购物车：简体/繁体/德语；四种开关组合及购物车重绘；全部关闭时加号仍禁用；390×844下20px字体/24px图标长译文宽度80px且无横向溢出。
- reference-before.png使用HEAD旧运行脚本；zh-desktop.png、icon-only.png、text-only.png、de-mobile.png使用新运行脚本。

## 范围限制

review-server.mjs渲染实际兼容模板，但配置控件和购物车为本地模拟，不能证明SHOPLINE主题编辑器的保存行为或平台的locale解析。实际3.0/2.1编辑器、平台回退及发布后实店仍需验收。截图发生在最终商品块回退补充之前；默认嵌入路径行为未改变。

运行：node docs/local/gift-badge-i18n-switches/review-server.mjs，然后打开http://127.0.0.1:5199/cart?locale=zh-hans-cn。
