# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-unified-contract-no-merge/`
- **最高层测试接缝（理想 1 个）**：`/projects → /projects/merges → /projects（含统一审批与计收反查）`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-01、AC-07 · createRevenueEntry、changeRevenueSource、previewRevenueImport、confirmRevenueImport、rerunFormalBackfill、getFormalGovernance、repairRevenueNumber | V97、formal_project、revenue_entry、formal_ref_alias、formal_revenue_backfill_run，后端 | V96 升级、碰撞、空白/超长、改来源双边、崩溃重跑与清零 | [ ] |
| `SLICE-02` | 01 | AC-02、AC-03、AC-04、AC-07 · listFormalProjects、getFormalProject、exportFormalProjects、createFormalProject、editFormalProject、checkFormalNumber、previewFormalImport、confirmFormalImport、convertOpportunity、decideFormalApproval、formalTemplate、revenueTemplate、listColumnConfiguration、getImportTemplateConfiguration | formal_approval_item、formal_pending_reference、formal_import_preview、project_approval_request，后端 | 两类改号、越权脱敏、四入口别名、覆盖/跳过、阶段审批、配置回读 | [ ] |
| `SLICE-03` | 02 | AC-05、AC-06 · previewFormalMerge、submitFormalMerge、getFormalApproval、decideFormalApproval、listFormalMerges、rollbackFormalMerge | V98、formal_project_merge、formal_merge_snapshot、formal_merge_opportunity、formal_approval，后端 | 0/1/20/21、重复/自并、跨省、拒审释放、链式逆撤、异常整批回滚 | [ ] |
| `SLICE-04` | 03 | AC-01～AC-07 · 复用 01～03 全部 operationId | frontend/src/features 下 formal-projects、projects、revenue、approvals、列与模板配置，静态检查及 E2E | 兜底视图、补号冲突双角色、转正导入、批次审批与撤销、治理修复 | [ ] |

## 4. 实施顺序与不变量
- 01 先扩展 FormalRulesTest、FormalRevenueSyncCalculatorTest、FormalMigrationIT，再落 03 的 V97。迁移前检查须可独立复跑，MySQL DDL 隐式提交，禁止靠事务回滚半套 DDL。DDL 走高风险审批。
- 在 formal 公开服务统一解析编号，revenue 经模块公开接口传递前后值。共用清洗测试向量覆盖 JSON null、全角/制表符、补充字符、100/101、双填、双空和占位符。先清洗后校验 DTO，SQL、Java、预检结果必须一致。
- 01 同步切换 FormalReferenceMapper 及旧单源合并/撤销读写至新边，旧 BIZ 经适配统一入锁。FormalRevenueSyncMapper/Service 合并主号与逆向闭包，按 entryId 去重、BigDecimal 元覆盖计算。直认、认定审批、导入、来源修改、删除与物理清理均同事务重算旧新终点。
- FormalRevenueBackfillRunner/Service 按 03 唯一键抢占，启动与手动互斥。停写至完成，失败或确认原进程退出后锁行重领，成功跳过。分批遍历有效键与所有存量有效项目并集，先建归集再扫空旧项目。无变化不重复写入，提交全部批次后才记成功，脏行列清单。
- 自动建项同键多条只要含真实合同即优先真实号。有效非零明细数为零仅软删纯自动未编辑项，其余保留置未计收。正负抵零保留、负净额异常。合并/补录标记人工维护；历史纯自动终点有入边时保留路由，后续来账锁内恢复同 ID，禁止误复活被并源。
- 共用锁序覆盖 01～03。先读旧新号与路由闭包，以数据库排序规则去重升序 upsert 并锁 mutex，再按二进制 UUID 升序锁项目，固定顺序锁边、审批占用、商机关联与计收。锁后当前读重验闭包、版本、归属和权限，有变化回滚重试整个事务或返回 409。计收写前先取号锁，禁止反序。
- 02 FormalService、FormalBatchService、FormalWorkbook、ConversionLedger 及 Conversion.validateSigning 去掉纯 5G 分支。查重、导入预检/确认、商机申请/通过、审批重放共用占用检查，导入同号按权限覆盖或跳过，转签保留原关联与锁名。旧缓存不得绕过校验。
- 改号按 AC-03 在锁内取库值，改号与普通编辑共用审核。pending item 锁项目，pending reference 同申请预占新旧号，其他申请或自动建项不得抢占。通过仅豁免本单，复核申请人、版本与范围，拒绝释放全部占用。直接生效和通过共用更新、永久边、manual_revision、重算、system_audit_event 事务。
- ApiExceptionHandler 输出 02 的 Conflict，范围外查重、提交、导入和审批均无目标摘要。ListColumnCatalog 迁移旧列偏好，模板 FORMAL_PROJECTS、REVENUE 联动配置、下载与校验，保留其他自定义字段。
- 03 FormalMergeService/Rules 逐项检查完成状态、待审、名称及金额边界。发起人逐项目有 edit 和组织权，免审按既有策略覆盖全批；否则冻结一份 FORMAL_PROJECT 策略及 merge_payload，N+1 个 item 和编号占用。统一中心列表、详情和决定均要求同一审批人覆盖所有组织，禁止按多人拼接。
- 通过复核申请人与冻结版本、商机归属、有效别名，按最新计收计算；拒绝全释放。直接或通过写一头 N 边，按 origin_id 迁移含间接商机，标杆取并集，软删源，主仅重算一次，追加 03 快照与审计。快照不更新，读时按商机及计收权限裁剪。
- FormalHistoryService 撤销锁整批、校验全范围与未决占用，检查后续有效单中主作为任一成员及人工版本。逆序撤后允许前批撤销。仅释放本批边，原传递边自动复归，恢复主源非计收字段、标杆、商机原属，版本递增，按实时明细分别重算；新增笔数仅提示。重复决定/撤销无二次副作用。
- 04 沿用 Antd 6 公共壳、原位错误、脏表单保护和 data-testid。FormalProjectsPage 同步 URL/命名视图，Create/Detail 页按 02 冲突预填，MergeDrawer/MergesPage 多选、展开、撤销提示，RevenueGovernancePage、商机弹窗、审批明细与配置同步，禁止跨 feature 内部引用。

## 5. 验证与回滚
- 各片纯 JUnit 先行，FormalProjectIT、FormalBatchIT 等原域 IT 用 @Nested，迁移专测隔离 schema。并发双请求覆盖同号抢占、改号撞转正、交叉合并、审批撞来账、撤销撞编辑；以约束异常验证边、商机、快照、审计全回滚。检查旧单快照可读、无触发器及 ApplicationArchitectureTest。
- 实施收口用 scripts/test-compact.sh 包装 Maven test 与 verify，前端 format:check、build，隔离 tmpfs E2E 跑桌面及 1440×850、SESSION 越权用例，QA 三浏览器矩阵。各片串行提交，整套联发。
- 回退先停写，业务撤销按 AC-06。升级失败恢复 V96 一致性备份与旧应用并核对计收、审批、边数；已开放写入先备份增量、对账补偿或前向修复，禁止直接降版、删历史迁移或覆盖新增业务。
