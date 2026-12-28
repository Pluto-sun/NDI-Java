# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-revenue-region-scope`
- **是否涉及界面改动**：否（标准闭环无 UI，**高危路径**：涉及权限数据范围与 Flyway DDL/历史回填；确认后直转 `@Developer`）

## A. 界面与交互改动清单
- 无界面改动（计收列表、详情、导出、编辑/认定及关联消息均由后端统一按数据范围过滤，前端无角色或地市硬编码逻辑）。

## B. 功能与业务逻辑清单

### 1. 数据模型与历史回填（顺延当前最新 Flyway 版本号）
- **`revenue_entry` 最小增量字段与索引**（迁移文件顺延当前最新 Flyway 版本号）：
  - 新增 `city_id BINARY(16) NULL`：记录归一化后的标准地市 ID（关联 `organization_city.id`）。当 `specific_organization = TRUE` 或 `province_id IS NULL` 时强制为 `NULL`。
  - 新增 `recognized_province_id BINARY(16) NULL`：对应 `recognition` JSON 中的 `$.integratedProvinceId`（36 位 UUID 字符串，无字节交换 `UUID_TO_BIN`）。优先采用 MySQL 8.4 `STORED` 生成列 `UUID_TO_BIN(NULLIF(JSON_VALUE(recognition, '$.integratedProvinceId'), ''))` 自动维护，确保 `RevenueMapper.recognize`、`RevenueSourceMapper.fillProvince` 及历史数据零漂移；若隔离库迁移演练中 MySQL 拒绝生成列内调用 `UUID_TO_BIN`，则降级为应用层随 `recognition` 同步写入并由 Flyway 一次性回填。
  - 新增复合索引 `ix_revenue_province_city_active (province_id, city_id, active_key)` 与 `ix_revenue_recognized_province_active (recognized_province_id, active_key)`。
  - 查询侧禁止在隔离条件中使用 JSON 函数提取或 `LIKE` 扫描。
- **一次性幂等历史回填**：
  - 随 Flyway 迁移对 `revenue_entry` 中 `specific_organization = FALSE` 且 `province_id IS NOT NULL` 的历史记录，按与写入期完全一致的三级归一化规则回填 `city_id`（幂等可重入；未命中或歧义置 `NULL`）。

### 2. 写入期三级智能归一化落库 `city_id`
- **公共组件复用**：将“省内地市三级智能归一化”抽为 `organization`（或 `shared`）公共工具类，供本期计收与后续 `2026-12-formal-region-scope` 直接复用，保证两域匹配口径完全一致。
- **触发入口**：计收单条新增、批量导入、来源编辑（`RevenueMapper.insert`、`RevenueSourceMapper.update`）及 Flyway 历史回填。
- **匹配前提**：仅当 `specific_organization = FALSE` 且 `province_id` 非空，且原始字段 `source_fields.$."地市/组织名称"` 去除首尾空白后非空（且非 `--`）时，在目标 `province_id` 下启用地市字典（`organization_city`，现网仅含 `city_name` 列）中执行内存匹配；否则 `city_id = NULL`。
- **三级匹配顺序**（逐级命中即止）：
  1. **一级精确匹配**：输入值与省内启用地市的 `city_name` 全称或标准简称（剥离行政后缀如“市”“地区”“自治州”“盟”等）完全一致。
  2. **二级前后缀剥离匹配**：剥离输入值中的本省省名/省简称及常见组织前后缀（如“分公司”“市公司”“地市公司”“联通”“中国联通”“本部”等）后，再与省内启用地市全称/简称精确匹配。
  3. **三级省内包含匹配**：在目标省内启用地市简称集合中做子串包含匹配，**仅当唯一命中 1 个地市**时绑定该 `city_id`；命中 0 个或 ≥2 个（歧义）一律置 `NULL`。
- **兜底与保留原值**：如“省本部”“具体组织”或无法唯一识别的自由文本，省级/全国角色及历史回填落库 `city_id = NULL`（地市角色写入时的本市兜底见 B.3），原始 `source_fields.$."地市/组织名称"` 文本保持不变。

### 3. 省/市角色可见性与写操作隔离规则
- **角色范围分级**（`RevenueAccessService.Access` 拆清全国 / 接口人 / 省级 / 地市四类范围，多角色按权限实时授权取并集 OR）：
  - **全国角色**（`SYSTEM_ADMIN`、`GROUP_REVIEWER`、`DS_TECH`、`DS_INTELLIGENCE`、`GD_DPASS`）：保持全量可见（`TRUE`）。
  - **接口人角色**（`INTERFACE_REVIEWER`）：保持既有 `reviewerScope`（责任省来源 + 未归属 + 数科 + 未映射或责任省映射的具体组织）不变。
  - **省级角色**（`PROVINCE_REPORTER`、`PROVINCE_DIGITAL_LEADER`、`PROVINCE_INTELLIGENT_LEADER`，需 `provinceId != null`）：满足以下三者之一即可见：
    1. 来源省为本省：`e.specific_organization = FALSE AND e.province_id = :province`；
    2. 具体组织映射到本省：`EXISTS (SELECT 1 FROM revenue_organization_province m WHERE m.organization_key = e.source_organization_key AND m.province_id = :province)`；
    3. 认定归属省为本省：`e.recognized_province_id = :province`。
    （无地市记录及具体组织记录归省级可见。）
  - **地市角色**（`CITY_REPORTER`，需 `provinceId != null AND cityId != null`）：仅见 `e.specific_organization = FALSE AND e.province_id = :province AND e.city_id = :city`（不含 `city_id IS NULL` 的无地市/省本部记录、不含具体组织、不含跨省认定归属记录）。若地市账号缺失 `cityId` 或 `provinceId`，该角色范围恒为 `FALSE`。
- **统一覆盖入口**：
  - 读隔离经 `RevenueMapper.readScope` 统一生效，覆盖：台账列表与小计、详情（`/{id}`）、导出（`export.csv`）、认定/编辑前置读取与审批人查询、审批单列表/待办/计数（`requestPage`/`assigned`/`pendingCount`）、计收消息与未读计数（`notices`/`read`/`unreadCount`）、统一消息/审批关联校验（`readableIds`）以及按账号范围统计的计收驾驶舱本域明细。
  - 写隔离同步收紧（`RevenueMapper.canWriteSource`、`RevenueSourceService.allowed`/`targetScope`、`RevenueService.create`/`import`/`delete`）：
    - **地市角色写校验与本市兜底**：
      - 保持「地市/组织名称」为选填字段，不强制地市用户填写；
      - 地市角色新增、导入或编辑来源时，若目标来源省为本省且「地市/组织名称」为空（或三级归一化未识别出其他地市），自动将 `city_id` 兜底绑定为当前账号所属本市（避免创建后自身不可见的幽灵数据）；省级与全国角色留空仍落库 `city_id = NULL`；
      - 仅当目标来源省非本省、具体组织、或「地市/组织名称」明确匹配到本省其他地市时拦截越权（导入预检阶段给出清晰可修正的错误提示，而非生硬 403）；
      - 地市角色编辑既有记录或删除时，原记录须满足 `specific_organization = FALSE AND province_id = 本省 AND city_id = 本市`。
    - 省级角色新增、导入、编辑来源或删除仍限于本省来源或映射到本省的具体组织；仅因 `recognized_province_id = 本省` 跨省可见的他省来源记录为**只读可见**，不得越权修改来源或删除。
    - 按筛选批量删除（`delete-preview`/`delete-filtered`）维持仅 `SYSTEM_ADMIN` 可用。
- **全国汇总例外保留**：
  - `GET /api/v1/revenue/national-summary`（列表全国指标）、`GET /api/v1/revenue/cockpit/annual-overview` 中的 `nationalProvinces`（全国 31 省地图/排行）及 `RevenueSchedulingReport` 保持既有全国汇总例外，不受省/市行级隔离限制。

## C. 业务验收标准（AC）
- [ ] `AC-01`：Flyway 新迁移在空库及含历史数据的隔离 MySQL 8.4 库中可幂等执行；`revenue_entry` 新增 `city_id`、`recognized_province_id` 及两张复合索引，且 `recognized_province_id` 与 `recognition->>'$.integratedProvinceId'` 始终一致。
- [ ] `AC-02`：历史回填及新增/导入/编辑链路中，标准地市全称/简称、含省名或“分公司/市公司/联通”等前后缀文本、省内唯一包含地市简称的文本均正确落库对应 `city_id`；“省本部”、具体组织、无地市、跨省同名或同省多地市歧义文本的 `city_id` 均为 `NULL`。
- [ ] `AC-03`：地市角色（`CITY_REPORTER`）在列表、详情、导出、审批单与关联消息中，仅可见 `来源省 = 本省 AND city_id = 本市` 的记录；访问本省其他地市、`city_id IS NULL`（含省本部）、具体组织或异省记录均不可见/返回 403。
- [ ] `AC-04`：地市角色新增、导入或编辑来源时，「地市/组织名称」保持选填，留空或未识别出其他地市时自动将 `city_id` 兜底绑定为本市（省级/全国角色留空仍落库 `NULL`）；当目标来源省非本省、具体组织或明确匹配到本省其他地市时被拦截（导入预检返回可修正错误提示而非生硬 403）；删除或编辑既有记录仍校验原记录属于本省本市。
- [ ] `AC-05`：省级角色（`PROVINCE_REPORTER` / `PROVINCE_DIGITAL_LEADER` / `PROVINCE_INTELLIGENT_LEADER`）在列表、详情、导出、审批单与关联消息中，可见“来源省 = 本省”、“具体组织映射到本省”、“认定归属省 = 本省”三者并集（含无地市与省本部记录）；仅因“认定归属省 = 本省”跨省可见的他省记录不可被省级角色编辑来源或删除。
- [ ] `AC-06`：全国角色与接口人角色（`INTERFACE_REVIEWER`）原有可见与办理范围保持不变；同一账号兼具多个角色（如省级+地市、接口人+地市）时按授予当前权限的角色范围取并集生效。
- [ ] `AC-07`：省级与地市角色访问 `/api/v1/revenue/national-summary` 及计收驾驶舱 `nationalProvinces` 时，仍返回完整全国汇总口径，不受行级隔离影响。
- [ ] `AC-08`：编辑/变更记录的来源地市或认定归属省后，`city_id` 与 `recognized_province_id` 实时同步更新，省/市可见性立即按最新归属生效；读隔离 SQL 零 JSON 提取与零 `LIKE` 扫描。

## D. 本期不做（Out of Scope）
- 不修改前端页面、筛选控件或交互文案（不新增地市筛选器）。
- 不调整 `organization_city` 表结构，不引入地市别名配置页。
- 不改变 `INTERFACE_REVIEWER` 的既定办理范围，不放宽地市角色对具体组织或跨省认定归属记录的可见性。
- 不改变 `revenue` 唯一键判重逻辑与正式项目实时同步规则。
