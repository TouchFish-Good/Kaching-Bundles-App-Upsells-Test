# 商品范围检查缓存：本地验收

范围缓存先完成本地验证，用户随后明确授权连同新标题及CSS一起推送部署测试环境；实际发布结果以交付回执为准。API全部为夹具，没有读取或写入真实店铺。

## 行为

- 指定商品／分类来回切换，目标已有选择时自动处理检查；相同范围、有效排期与上下文在30秒内直接恢复完整结果。
- ID集合排序／去重后匹配，保留长字符串ID精度；缓存最多20条，不随读取续期，不跨编辑器实例持久化。
- 变更选择或排期后按新键处理；店铺／认证fetcher或已加载活动的状态、修订、名称、范围等上下文改变后清空重查。
- 手动检查和保存／创建总是重新请求。保存发现新冲突时阻止保存，即使此前缓存无冲突。
- 失败及已取消请求的迟到响应不能缓存；失败刷新删除旧结果。空分类结果可缓存，但保存前重新读取，保留原草稿／启用规则。
- 缓存命中只省略覆盖检查及其分类成员读取，商品预览仍可能独立请求目录；其他窗口的远端变化在数据未同步时可能最多滞后30秒，保存不使用缓存。

## 验证

`node --test --test-concurrency=1 test/coverage-check-cache.test.mjs test/editor-auto-coverage.test.mjs test/editor-coverage-collapse.test.mjs test/collection-empty-feedback.test.mjs`：22／22通过。

`npx tsc --noEmit`、`npm run build`、`git diff --check`通过。构建存在原有大chunk提示，不影响构建成功。

Chrome真实React页面在1440×960、390×960下执行，修改前／后各两组。商品与分类首次各请求一次；修改后反复切换与再次确认相同选择不再增加覆盖请求，冲突表格和优先提示恢复；手动请求、快进30秒、失败与排期变更均按预期增加请求。结果见[results.json](results.json)，浏览器脚本为[browser-check.mjs](browser-check.mjs)。夹具目录 `/tmp/qb-coverage-cache-ui`，before端口4368、after端口4369；before使用本批开始时HEAD中的编辑器源文件。测试期间没有真实商家认证或保存。

截图：`before-initial-*`／`after-initial-*`为首次检查；`before-restored-*`／`after-restored-*`为切回分类后的对照（旧版清空，新版恢复）；`after-rechecked-*`为强制与自动重新检查后。后缀1440／390为视口宽度。已实际查看桌面／手机恢复截图及手机旧版截图，无横向溢出、页面异常0。此处截图保留工作区现有样式，不重新设计UI。

## 文件与边界

[changed-files.txt](changed-files.txt)列出本批新增／修改文件，以及用户随后批准一同发布的CSS改动。无删除文件、Worker／Function／主题扩展修改，无线上环境变化。不是全应用或真实SHOPLINE集成验收。
