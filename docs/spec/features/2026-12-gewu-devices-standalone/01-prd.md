# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-gewu-devices-standalone`
- **是否涉及界面改动**：否（仅移除清单菜单/路由重定向与调整导入文案，明细页维持现状，跳过 UI 阶段直转 `@Developer`）

## A. 界面与交互改动清单
- **端别与路由**：
  - PC 端侧栏移除「已部署格物项目清单」导航项；旧路由 `/capability/gewu`、`/capability/gewu/import`、`/capability/gewu/:id` 统一重定向至 `/capability/gewu-devices`（无权限时沿用既有路由回退规则）。
  - PC 端 `/capability/gewu-devices`、`/capability/gewu-devices/import`、`/capability/gewu-devices/:id` 页面布局、列表列、筛选器、详情/编辑表单、导入字段与压缩包归档入口**全部维持现状**，不新增单条新建按钮或项目信息编辑控件。
- **改动明细**：
  - 明细导入模板（`GEWU_DEVICES`）说明行与导入页指引文案更新：移除「须精确匹配已有部署项目」「接口人和所属行业如填写须与项目一致」的旧限制提示，改为说明「按项目名称匹配已有项目，未命中时自动建档；同名项目须与已有项目的省分、地市、客户名称一致且在导入权限范围内」。
  - `/admin/permissions`（角色权限矩阵）移除「已部署格物项目清单」分组；`/admin/list-columns`（列表列配置与导入模板配置页签）移除「已部署格物项目清单」条目。

## B. 功能与业务逻辑清单
- **明细驱动自动建主项与同名项目规则**：
  - 保留 `capability_gewu_deployment` 物理表、存量数据与既有「有效记录下 `trim(项目名称)` 全站唯一」约束，不新增或放宽唯一索引。
  - 明细导入预检与确认落库沿用既有 `capability.gewu_devices:import` 权限及组织 Scope 校验（`所属省分`、`所属地市`、`客户名称`、`项目名称` 必填，`接口人`、`所属行业` 选填）。
  - 按 `trim(项目名称)` 查询 `capability_gewu_deployment`（`deleted_at IS NULL`）：
    1. **库中未命中**：预检通过；确认落库时在同事务中先自动新建主项（写入 `province_id`、`city_id` 及 `details` 中的 `项目名称`、`客户名称`、`接口人`、`所属行业`，其余清单独有字段留空），再写入 `capability_gewu_device` 并记审计。
    2. **同批次内重复新项目名**：若省分、地市、客户名称一致，确认落库时仅建 1 条主项并共享 `deployment_id`（`接口人`/`所属行业` 取首条非空值补齐）；若同批次内同名项目的省分、地市或客户名称互相冲突，预检拦截并指明冲突行。
    3. **库中已命中**：校验已有主项的省分、地市、客户名称均与导入行一致，且该主项位于当前账号 `capability.gewu_devices:import` 组织范围内；任一不符则预检报错拦截（超权限时不泄露他省/他市主项的客户或归属细节）。
    4. **已命中且省/市/客户一致**：直接复用主项，不再因 `接口人` 或 `所属行业` 与主项不同而阻断导入；若原主项对应字段为空且导入行非空，落库时补齐原主项字段，原主项非空则保留原值不覆盖。
  - 确认落库阶段需锁定/防并发重入，避免并发导入同名项目产生唯一键冲突或脏数据；单批异常全量回滚。
- **孤儿主项自动软删**：
  - 单条删除或批量删除（`GEWU_DEVICE`）软删 `capability_gewu_device` 时，在同一事务中锁定对应 `capability_gewu_deployment` 行并统计该主项下剩余未删除明细数；若剩余数为 `0`，自动将主项置 `deleted_at` 软删并写入审计日志，释放项目名称唯一约束以支持重导重建。
- **清单配置与接口收口**：
  - `RolePermissionKey` 移除 `capability.gewu:*` 6 个权限键（顺延当前最新 Flyway 版本号清理或无损隔离存量 `identity_role_permission_default`/`grant` 旧键，确保权限矩阵、防漏配单测与存量会话兼容）；严禁影响 `capability.gewu_devices:*` 与 `cockpit.gewu:view`。
  - `ListColumnCatalog` 移除 `GEWU`、`ImportTemplateCatalog`/`ImportTemplateKey` 移除 `GEWU_DEPLOYMENTS`、`RegisterDeletion` 移除 `GEWU`；同步下线清单独立台账读写/导入/导出接口（`/api/v1/capability/gewu-deployments` 及其导入导出子路径），**保留**明细详情页依赖的设备维护与附件接口（`/api/v1/capability/gewu-deployments/{parent}/devices/**`）及格物压缩包归档（`/api/v1/capability/gewu-archives/**`）。

## C. 业务验收标准（AC）
- [ ] `AC-01`：侧栏不再显示「已部署格物项目清单」；直接访问 `/capability/gewu`、`/capability/gewu/import`、`/capability/gewu/:id` 自动重定向至 `/capability/gewu-devices`；`/admin/permissions` 与 `/admin/list-columns`（列配置与导入模板）不再出现清单项。
- [ ] `AC-02`：具备 `capability.gewu_devices:import` 权限的账号导入全新「项目名称」的设备明细时，无需预先创建清单项目，预检通过且确认后自动在 `capability_gewu_deployment` 建档并生成明细，列表/详情/导出正常展示省、市、客户名称、项目名称、接口人、所属行业与全部设备字段。
- [ ] `AC-03`：同批次 Excel 中多行使用同一全新「项目名称」且省/市/客户一致时，确认后仅生成 1 条主项与多条明细；若同批次内同名项目的省、市或客户名称不一致，预检拦截并报错。
- [ ] `AC-04`：导入库中已存在的同名项目时，省/市/客户一致且在当前账号导入范围内可直接复用主项，即使 `接口人` 或 `所属行业` 与主项不同亦不阻断（原主项为空时自动补齐，非空时保留原值）；若省/市/客户不一致或已有主项超出当前账号导入范围，预检拦截报错且不泄露越权主项敏感信息。
- [ ] `AC-05`：在明细页单条删除或批量删除设备明细后，若所属主项仍有其他未删除明细，主项保持有效；若该主项下有效明细数归 `0`，同事务自动软删主项并写审计，随后使用修正后的省/市/客户重新导入同名项目可成功重建。
- [ ] `AC-06`：存量已导入的格物设备明细列表、详情编辑（设备字段与照片/材料附件）、Excel/CSV 导出、格物压缩包归档及外部格物驾驶舱入口（`cockpit.gewu:view`）全部保持正常。

## D. 本期不做（Out of Scope）
- 不在明细页新增「单条新建明细」表单/抽屉，不新增项目基础信息（省/市/客户/项目名称/接口人/所属行业）的在线编辑入口。
- 不删除 `capability_gewu_deployment` 物理表及存量主项数据，不放宽「项目名称」全站唯一约束。
- 不改动格物压缩包归档、外部格物驾驶舱代理逻辑及其他能力指标模块（万悟、智能体等）。
