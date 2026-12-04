# 原生删除确认与控件排版本地验收

2026-12-04，合成商品与真实编辑组件，无商家写操作。

- 入口：`http://127.0.0.1:5211/docs/local/offer-locked-styles/review.html`。
- 参考：上一批[商品规则截图](../offer-locked-styles/legend-icon.png)。本批`variants-1280.png`／`variants-390.png`验证删除移到可选款式同行。
- `sliders-1280.png`／`sliders-390.png`：7个布局滑块的标题与数值同行，未解锁提示700字重，保留用户颜色四列等CSS。
- `delete-fallback-*.png`仅为非嵌入本地回退弹窗，不能代表SHOPLINE原生弹窗。`evidence.json`保存计算样式、无溢出与页面异常检查结果。
- CUA浏览器不可用：iab不存在，原生服务退出；使用已安装Playwright和隔离无头Chrome验收，没有控制用户现有浏览器会话。初次预览因Vite过期依赖504未加载，重启本地服务后检查通过。
- `offer-delete-bridge.test.mjs`通过实际App Bridge SDK和模拟父端验证赠品／捆绑／档位均使用danger Modal，不在嵌入页面生成本地dialog，取消不删、确认删除。
- 相关前端88/88、主题11/11、web构建、主题同步与diff检查通过。首次完整测试因磁盘ENOSPC中断，删除可再生Vite临时缓存后重跑通过。
- 真实SHOPLINE父窗口中的视觉与发布后店铺展示未验收。

官方文档：[App Bridge Modal](https://developer.shopline.com/docs/apps/development-tool/app-bridge/actions/modal.md)。本批采用SHOPLINE AI Suite的shopline-dev技能检索核对。

## 新增档位解锁回归

先配置t2／t3及以上（当时末档t4），再新增t5、t6，原先显式tierIds不会包含新ID。新增reconcileOfferTierPresets在编辑器档位变化时同步原有连续后缀预设；覆盖面板关闭时新增档位、两模块分别从t2／t3开始、选择5／6解锁、低档不解锁、单档和非连续自定义不扩展。仍发布显式tierIds，无Function协议变化。不能识别已保存旧活动最初的意图；已漏档者需重新选择条件并保存。
