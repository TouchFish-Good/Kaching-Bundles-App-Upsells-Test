# 商家校验提示验收

2026-12-04，真实CampaignEditor与合成商品／市场响应，不操作商家数据。

- 新增本地页面review.html／review.tsx；启用空捆绑模块并保存，顶部显示“捆绑商品：请至少添加一个商品，或关闭此模块。”。
- error-desktop.png验证中文摘要和展开的捆绑区域；module-desktop.png是对应模块截图。evidence.json记录锚点#offer-bundles-panel、expanded=true及空页面异常列表。
- 参考沿用既有[编辑器模块截图](../offer-delete-bridge/variants-1280.png)，无界面重新设计。
- Browser插件不可用，使用已有Playwright及隔离无头Chrome。页面中“市场价格暂不可用”源于合成空市场数据，与本次校验无关；未操作真实店铺。
- offer-validation.test.mjs验证16种后台语言、8类配置校验与免费赠品提示、序号、未知错误保留及语言回退；offer-editor.test.mjs验证保存被阻止、提示无技术路径、锚点及自动展开。
- 完整64项中62通过，2项因本机ENOSPC未运行；停止遗留测试、清理可再生缓存后补跑2项均通过。最终构建与diff检查通过。未将该环境中断标记为产品失败或已通过的完整单次运行。
- 后端校验协议保持稳定，仅在后台UI边界翻译。真实平台与API失败通知尚未浏览器实测。
