# 高危变更确认

## 1. 命中文件
- 基准 origin/main，检查命令 `bash scripts/check-high-risk.sh main`。
- `src/main/java/com/pluto/ndi/identity/service/{CockpitProvinces,ProjectDataScope}.java` 和 `src/test/java/com/pluto/ndi/identity/service/CockpitProvincesTest.java` 命中 identity 路径。

## 2. 影响面
- 四舱读取本次获授权角色对应的组织范围，显式选省再与行权限相交，地市限制保留。计收全国柱图例外仅用于缺省请求。
- 无权限键、数据库结构、历史数据或部署变更，不涉及破坏性操作。

## 3. 可逆与回滚
- 若发现串省、越权或缺省口径异常，回退本片提交及依赖新契约的前端提交。复验四舱旧响应、地市隔离及全国列表。

## 4. 隔离验证实证
- 本工作树以 test-compact 运行 CockpitProvincesTest、RevenueProductsTest、RevenueNationalSummaryTest、ProjectActivityServiceTest、ProjectNationalSummaryTest、SchedulingOverviewServiceTest、WangwuCockpitServiceTest，共 18 项通过，0 跳过。
- 组织失效用例先失败再通过。证据见本地 target/surefire-reports 各类报告。四域 Nested IT 已编译，按派单未执行隔离 MySQL、架构测试、浏览器及全量门禁。

## 5. 结论
- 常规只读权限收窄，未降低鉴权或隔离强度。PR 需同步上述风险和后续隔离验证结果，当前不作验收结论。
