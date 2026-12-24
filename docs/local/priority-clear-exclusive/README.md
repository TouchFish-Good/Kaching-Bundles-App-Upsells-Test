# 优先提示与无冲突提示互斥

- 有指定商品优先提示、覆盖接口返回clear时，仅显示优先提示及其详情，不显示“未发现冲突”。
- 没有优先提示时，clear结果继续显示“未发现冲突”；真实冲突与优先提示仍可同时显示为独立提示框。
- 仅修改创建／编辑折扣页的渲染条件，不更改服务端冲突判断、折扣优先级、保存／发布或CSS。

验证：相关11项测试全部通过，TypeScript检查通过。覆盖测试包括无优先提示时显示clear、有优先提示时隐藏clear、真实分类冲突与优先提示同时保留。修正原有折叠检查测试的模拟覆盖接口返回结构。

Chrome桌面1440px和手机390px实测前后显示变化，无pageerror。真实CampaignEditor配合模拟目录／覆盖接口，未访问真实SHOPLINE商家接口。before截图为当前HEAD实现，after截图为本地修改。已查看桌面前后及手机结果。results.json为浏览器检查记录。

本批尚未提交、推送或部署。文件：CampaignEditor.tsx、editor-auto-coverage.test.mjs、editor-coverage-collapse.test.mjs、docs/APP_PROGRESS.md及本目录验收资料。无删除文件。
