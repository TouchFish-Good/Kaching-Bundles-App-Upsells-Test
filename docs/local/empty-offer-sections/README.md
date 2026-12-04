# 空赠品／捆绑模块隐藏验收

2026-12-04，复用 /docs/local/offer-locked-styles/review.html（?bundles切换捆绑），真实React组件、合成数据。

- before-hide.png：开关关闭的原展示；hidden.png／bundle-hidden.png：开关开启且数量1时，整个区域（含标题）隐藏。
- unlocked.png：主数量改为2后区域与两张商品卡片恢复。
- 浏览器读到display:none、hidden:true、宽高0；恢复后display:block、hidden:false；页面无错误。未隐藏可调整的主商品数量。
- 21项预览测试、14项主题测试覆盖两个模块独立控制、全部锁定、部分解锁、反复切档、主档位保留及售罄过滤后零卡片。
- web构建、JS语法、生成运行时检查、两代JS比较和diff检查通过。保留2.1专属CSS，不运行会覆盖CSS的全量同步。
- 没有操作真实商家购物车；真实发布后效果未验收。本批用户授权仅推送，未部署。
