# 叠加主站折扣标题验收

新增标题位于设置中三种折扣开关上方，简体中文“叠加主站折扣”，英文“Combine with store discounts”；支持全部16种应用语言。字体13px、700字重，开关组通过aria-labelledby引用标题。不改动开关状态和优惠规则，不添加焦点伪类。

真实Chrome／React编辑器本地夹具共36个场景通过：修改前中英文、修改后16语言，均覆盖1440px／390px；核验标题文案、计算字号／字重、三个开关及订单折扣切换、无横向溢出、页面异常0。接口为模拟目录／市场数据，没有真实店铺操作。截图before／after为中英文桌面／手机，结果见results.json，脚本见browser-check.mjs，夹具 `/tmp/qb-coverage-cache-ui`。

28项范围缓存／编辑器／多语言／空分类定向测试、web／Worker TypeScript及web生产构建通过。用户明确要求将本标题、上一批范围检查缓存及用户最新CSS一起推送并部署测试环境。正式环境、Function及主题扩展不变；发布状态以交付回执为准。
