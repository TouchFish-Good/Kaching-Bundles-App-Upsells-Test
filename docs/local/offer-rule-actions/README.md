# 规则操作本地验收

2026-12-04，真实 OfferModulePanel + 合成 A/B/C 商品数据，不连接商家写接口。

- gift-reference.png：赠品规则基准界面。
- gift-remove-confirm.png：带商品标题的删除确认，取消后规则不变。
- gift-replaced.png：A 更换为 C，数量3、标签和档位条件保留；B 禁用避免重复。
- bundle-remove-confirm.png：捆绑删除确认；实际点击确认后仅 B 保留。
- 读取计算样式确认赠品触发条件 grid-column 为 1 / -1。
- 模拟页补齐应用 --sea 等主题变量，使用应用现有按钮样式。
- offer-editor.test.mjs：60/60通过，覆盖删除取消／Escape／确认、替换取消／重复保护／设置保留及按需请求。web npm run build 通过。

未验证线上保存及发布后的界面。此处截图是本地操作前后证据，不代表新增外部参考设计。
