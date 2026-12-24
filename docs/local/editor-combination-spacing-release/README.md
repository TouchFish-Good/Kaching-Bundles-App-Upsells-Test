# 编辑器叠加区域间距发布检查

发布用户当前代码修改：移除设置区叠加标题前分隔线；标题margin-top为16px，开关区域margin-top为7px。变更限于测试应用后台，未改优惠规则、Worker逻辑、主题或Function。

验证：`npx tsc --noEmit`、`npm run build`和`git diff --check`通过。`node --test --test-concurrency=1 test/production-inline-css.test.mjs test/campaign-editor-messages.test.mjs test/market-combination-notice.test.mjs`共8项通过，包括内联CSS与本次构建资源一致。

真实Chrome渲染实际React编辑器，1440×960／390×960、修改前后共4组通过。检查标题及开关区域计算边距、分隔线移除、三种开关开启／关闭、页面异常0及无横向溢出。接口使用本地目录／市场夹具，未连接或写入真实商家。已人工查看桌面前后和手机结果截图；见results.json、before／after截图及browser-check.mjs。临时夹具为`/tmp/qb-spacing-release-ui`，4398为HEAD参考、4399为当前代码。

本批用户已明确要求推送并部署测试环境；实际提交和线上资源校验以交付回执为准。
