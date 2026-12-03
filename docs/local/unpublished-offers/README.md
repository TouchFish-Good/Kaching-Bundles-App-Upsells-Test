# 下架赠品／捆绑商品展示

本地模拟使用真实 OfferModulePanel，商品 A 的 Admin 状态为 draft。reference.png 未提供状态，result.png 提供 draft；后者在规则标题后显示（下架），商品配置仍保留。截图不代表已部署店铺。

Worker 商品目录及预览传递 Admin status，React 预览隐藏 draft/archived 卡片。状态未知不按下架处理。两代主题在实际 all_products 查询未返回商品时输出隐藏标记；运行时仅在目录摘要和上下文可信且商品/handle 匹配时隐藏卡片，不再显示 Unavailable 占位。OS2.1 超出 20 个 handle 上限未执行查询时不输出该标记。

验证：编辑器/预览现有 51 项及新增标题测试通过；主题运行时 39 项通过（包含真实 OS2.1 模板的下架单规格回归）；Worker 状态传递单测及 typecheck 通过；web build 和 theme:check 通过。OS3 语法检查未报告模板语法错误，但独立检查器无法解析当前目录的三个 public 资源引用。真实 SHOPLINE OS3 渲染、扩展发布后的页面与结账未验收。

## 追加：选择弹窗及图片居中

picker.png：真实 OfferModulePanel 内打开的选择弹窗，商品 A（下架）仍可选择；浏览器 computed style 确认两行 flex-direction 均为 row。共用选择器同时覆盖折扣与赠品／捆绑入口。

multicolumn.png：本地原生 CSS 三列卡片样式模拟，图片中心相对卡片中心误差为 0、-0.0078125、0px。使用简化原生结构，不代表 SHOPLINE 平台截图。两代主题共用该样式修复，React 预览也补充 Grid 水平居中声明。

追加自动化弹窗回归通过；前端构建与主题同步校验通过。

## 追加：边框颜色与区域标题

border-style.png 使用真实 OfferStyleEditor 和原生 CSS 模拟区：颜色控件为三个 266px 列；“常规卡片边框”紧邻且位于“选中卡片边框”左边。模拟设置 #9664cc，浏览器读取卡片边框与标题 ::before/::after 背景均为 rgb(150,100,204)，content 为正常空字符串。真实店铺需发布扩展后验收。

当前验证结果：54 项编辑器／预览测试、40 项主题运行时测试、1 项 Worker 状态测试全部通过，web build、Worker typecheck、theme:check 通过。
