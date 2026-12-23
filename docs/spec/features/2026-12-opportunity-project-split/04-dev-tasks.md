# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-opportunity-project-split/`
- **最高层测试接缝（理想 1 个）**：`POST /api/v1/opportunities/{id}/convert-to-project → 原审批通过 → GET /api/v1/formal-projects/{id}`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` 商机 | d621716 + 本设计 | AC-01、AC-02、AC-09、AC-11 · listOpportunities / createOpportunity / editOpportunity / getOpportunity / opportunitySummary / deleteOpportunities / opportunityTemplate / previewOpportunities / exportOpportunities | V86 project_project、权限两表；projects、shared/projects、opportunities、app，替换 opportunitiesMockApi | 阶段迁移及默认筛选、督办、Excel 往返、旧标杆不变、撤权 | [OK] |
| `SLICE-02` 正式单条 | SLICE-01 | AC-04、AC-05、AC-06、AC-07、AC-09、AC-11 · listFormalProjects / getFormalProject / formalReference / formalKpis / checkFormalConflict / saveFormalProject / editFormalProject / lockFormalName / exportFormalProjects / listFormalApprovals / getFormalApproval / decideFormalApproval | V87、V91 formal_project、formal_approval、formal_approval_item、权限；formal-projects、approvals、admin，替换 formalProjectsMockApi 单条与 formalProjectApprovalsMockApi | 异省来源和归属、免审与单审、重号覆盖、越权、KPI | [OK] |
| `SLICE-03` 批次 | SLICE-02 | AC-04、AC-05、AC-07、AC-08、AC-09 · formalTemplate / previewFormalImport / confirmFormalImport / deleteFormalProjects / getFormalApproval / decideFormalApproval | V88 formal_import_preview，复用 V87；FormalProjectImportPage、FormalProjectsPage、FormalProjectApprovalsPanel，清完 formalProjectsMockApi | 多行一单、通过前抢号、锁定与释放、批中失败回滚 | [OK] |
| `SLICE-04` 转签 | SLICE-03 | AC-01、AC-02、AC-03、AC-04、AC-09 · convertOpportunity / getConversionApproval / decideConversion / getOpportunity | V89 formal_pending_reference、project_approval_request、两主表；ConvertToFormalProjectModal、双向详情、原审批 | 旧签再转、连续两号、拒绝与重放、继承后独立 | [OK] |
| `SLICE-05` 标杆及映射 | SLICE-04 | AC-09、AC-10、AC-11 · listBenchmarks / assignBenchmarks / benchmarkAudit / listDigitalMappings / createDigitalMapping / editDigitalMapping / toggleDigitalMapping / deleteDigitalMapping | V90 digital_product_mapping、权限、两主表及审计；benchmarks、digital-mappings、admin，替换 benchmarksMockApi、digitalMappingsMockApi | 混合批改、撤权、别名并发、停用、软删复用及审计 | [OK] |

## 4. 实施边界与顺序

- 本树已含 V85 计收精度迁移。包 1 顺序执行 V86–V91，结构见 03，权限数据迁移见下文。禁止开启乱序迁移。
- 每片一个独立短 Worker，同树串行，起始验前片干净 SHA，结束只本地提交本片并交下片。DDL、identity、SecurityConfig 按高危上报审批。只做包 1，计收模块、页面、表、驾驶舱切源、历史回填与合并治理均不动。
- 以 01b §2–4 为视觉基准，仅替换数据、事件、权限和缺失能力。保留菜单顺序、操作列详情、URL/返回、视图工具栏、个性列、分页及抽屉。统一客户端与 CSRF，禁跨 feature 内部引用、静态假成功、预览桩及远程资源。
- 每片以测试断言真实提交后重查、刷新与错误态，按钮依实时响应更新。先把共享类型、枚举、引用数据移出 mock；SLICE-01 同步解除 benchmarksMockApi 对 opportunitiesMockApi 的依赖，SLICE-02 解除其对 formalProjectsMockApi 的依赖，过渡仅留标杆自有夹具，SLICE-05 删除。转换弹窗省分用共享字典。结束限定 frontend/src 扫 TODO(API/DEV)、MockApi 和硬编码示例。

### SLICE-01 首片交接

- 从 ProjectStage、ProjectController、ProjectApprovalService、IdentityPermissionService、shared/projects/api.ts 切入。V86 补 03 注释中的数据迁移，不生成正式记录。历史枚举仅解码，现行只允许 Stage；旧待签/待计收在途不得绕过转签，保留驳回/撤回并提示重提；存量历史读模型兼容，原快照不改。
- 关闭旧签约推进、导入和普通编辑绕写入口，保留交流到招投标审批、重大变更与终止。更新阶段元数据、查询/导出任务、进展与督办选择条件，核验历史导出及草稿兼容。行业版贯穿 DTO、实体、列表、详情、筛选、草稿、模板、预检、修正和导出。任一普通写路径均不得清空已有标杆。
- 商机新别名限 02 列明项，未改接口复用 /api/v1/projects 下参考、查重、人员、草稿、进展、里程碑、资料、审批意见、审计、导入任务/修正/确认、导出下载、督办。复用原真实组件逻辑完整接回四 Tab、列表 KPI 和筛选。原删除两入口与别名共用鉴权。旧业务链接、审批通知与导入返回指向 /opportunities，区分 API 前缀和 PC 路由。
- V86 将原 projects 六动作键在 identity_role_permission_default/grant 等值迁至 opportunities（含软删授权），同步 RolePermissionKey、服务 Scope、矩阵、会话快照刷新及所有旧端点，保留 cockpit.projects 和原 approval 键。取消 routes 等处 projects 权限兜底。按方法显式匹配新增路径，勿开放 dev/actors 别名。
- 每片同步前端 permissions.ts、菜单、路由、后端目录与保存/重置校验。新权限仅在对应片生效，默认授权与现行授权分写，避免重置定制角色。会话重登前旧 projects 快照不可映射为正式权，切换时令旧快照失效。

### SLICE-02 至 05 数据与事务接缝

- V87 projects 六键专供正式台账，默认按商机同动作角色矩阵初始化，现行取同动作有效授权交集；approval.formal_project:initiate 默认给有写权的非免审角色，approve 默认集团审核与管理员，配 approvals:view。免审只跳过审批，仍验动作。第六组使用独立待办、发起和记录接口，保留原五组，按权限回退可用组。
- 正式 Scope 依 AC-07，后端实时按角色取并集，编辑前后、查重、关联跳转、导出、批次每行均校验；KPI 例外见 AC-06。来源组织原文、来源省分规范名与归属 UUID 分开，前端字典解析及回显，拒绝地市错配。空项按零归一后验金额，人工写入不生成计收，预留累计为零、年份空。名称优先级与锁定按 AC-05，覆盖保留关联、锁、来源历史、标杆及累计。
- 单批共用事务服务。按目标 ID 稳定顺序锁行验版本，新建占编号、编辑占项目与拟用编号，审批头与明细同事务写；直通、转签、标杆也须检查在途锁。通过锁单后重验申请人、审批人全范围、目标版本及编号，写主表、审计、终态并释放全部明细；驳回只记决定并释放。唯一冲突返回 409，整单保持待审可驳回。直通同样审计，重放不得二次生效。
- V88 草稿绑定操作者和过期时间，确认只认服务端快照和逐行选择，覆盖验编辑权，选中删除不接受筛选全删。审批详情读冻结差异和批次行，审批通过前不写业务数据。批次确认重试复用结果。
- V89 转签用原 approval.project_stage 选人、证据、通知和决策，新增独立转换类型，沿用一商机一在途，办结可再提。发起及通过锁源验版本、阶段、权限、金额与编号；审批通过同事务创建、写关联、更新商机阶段/里程碑/审计，不覆盖旧合同列，不再走第六组。继承字段服务端读取，关联按可见范围回查。
- V90 benchmarks:view/edit、digital_mappings:view/create/edit/delete 按 AC-09、AC-10 初始化并可配置；管理路径不套仅管理员页面锁。标杆写入两域各自服务，审计含对象、前后值、操作者与时间。别名与名称共用唯一空间，启停走 edit。listBenchmarks 的 data.provinces 按标杆查看范围独立返回，不调用 formalReference。
- V91 对 AC-07 补齐四个默认授权组合，即 GROUP_REVIEWER 的 projects:edit/delete 与 SYSTEM_ADMIN 的 projects:create/edit。现行授权仅在 projects:view 有效、正式同动作无任何授权记录且商机同动作未被软删撤权时补入，按角色记录 MIGRATED 审计。已有正式撤权不恢复。验证见 FormalPermissionMigrationIT。

## 5. 最低成本验证与收尾

- 每片执行 `./mvnw -q test -Dtest=<本片测试类>`，优先服务单测及 DTO/控制器边界。迁移用 SharedMySqlIT，唯一键、锁与原子性用 ApplicationMySqlIT 定点验证，隔离临时库，禁止全量集成。前端定点测适配器、路由和筛选，并执行 `npm run format:check && npm run build`。长日志落盘只回摘要。
- 每片静态同步受影响 frontend/e2e 与 fixtures/support，不开浏览器。01 对应 project-*、import-projects、inactivity、module-navigation；02 对应 role-permission-local-actor、session、ledger-*、export-fields；03 对应 batch-delete-and-topbar、import-preview-pagination；04 对应 lifecycle、approval-records、major-change；05 对应权限、标杆与映射。保留原业务断言，避免全局替换 /projects。
- 五片后另开空会话，按冻结 SHA 用 scripts/run-project-e2e.sh 隔离环境，仅 Chromium desktop，精确选例并先列清单，总用例数 ≤15。建议商机 3、正式单条 3、批次 2、转签 2、标杆和映射各 1、SESSION 权限首页 1，共 13 例，覆盖 1920×1080 与 1440×850。失败修复重验，全绿再交 QA，证据仅放主仓 .orca-artifacts/2026-12-opportunity-project-split/。
