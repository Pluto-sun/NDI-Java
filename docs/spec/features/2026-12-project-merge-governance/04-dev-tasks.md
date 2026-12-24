# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-project-merge-governance/`
- **最高层测试接缝（理想 1 个）**：PC `/projects` 发起合并，经第六组审批、旧号计收、历史撤销至治理消警。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-01`, `AC-02`, `previewMerge` | V93 全部增量、formal_project、revenue_entry；mergeGovernanceMockApi.ts 检索与预览 | 互换、锁名、主空继承、双签不相加、同省补市、完成源拒绝、越权 | `[ ]` |
| `SLICE-02` 重 | SLICE-01 | `AC-02`, `AC-03`, `AC-05`, `submitMerge` 直通 | formal_project_merge、formal_merge_snapshot、formal_merge_opportunity、formal_ref_mutex；FormalProjectMergeDrawer.tsx | 并发抢号、跨类型链、转签、导入、物理清收、快照不可变、事务中断 | `[ ]` |
| `SLICE-03` 重 | SLICE-02 | `AC-04`, `submitMerge`, `listFormalApprovals`, `getFormalApproval`, `decideFormalMerge` | formal_approval、formal_approval_item、formal_pending_reference；formalProjectApprovalsApi.ts、FormalProjectApprovalsPanel.tsx、FormalMergeApprovalPreview.tsx | 双锁、拒绝后重提、审批期间计收变化、重复决定、撤权、角标 | `[ ]` |
| `SLICE-04` 重 | SLICE-03 | `AC-03`, `AC-05`, `AC-06`, `AC-07`, `listMerges`, `rollbackMerge` | 同 SLICE-02；FormalProjectMergesPage.tsx | 时间/状态筛选、逆序、人工版本、新路由回源、清除不复活、失败无脏写 | `[ ]` |
| `SLICE-05` 重 | SLICE-04 | `AC-08`, `AC-09`, `AC-10`, `AC-11`, `getGovernanceOverview`, `fixBusinessNo`, `fixMissingProvince`, `resolveAttribution`, `recalculateNegativeNet`, `rerunGovernanceBackfill` | revenue_entry、formal_project、formal_revenue_backfill_run；RevenueGovernancePage.tsx、收尾清除 mock | 四栏与计数同范围、重复回填、冲销归零、同一异省新增再报警、离线双视口 | `[ ]` |

## 4. 串行实现与测试边界
- 01 从 main 5bdab11 的 V92 接续，落迁移前复核最新版本。DDL 和安全路径按高风险上报。Controller 显式鉴权、DTO 校验，Service 持事务，单表用 JPA，聚合用参数化 Mapper，跨域调用公开 Service。
- 共用纯规则预览与生效。签约沿用 ck_formal_contract_amounts，元 BigDecimal 汇总再 movePointLeft(4) 精确落 DECIMAL(35,19)，沿用 FormalRevenueSyncCalculator 五态、四产品、年份、条数与冲突，测试 15 位小数、无签约、冲销、负净额和溢出回滚。
- 02 编号层先收口查重、新建、编辑、导入预检与确认、转签与在途审批落地、同步自动建项。按编号排序锁互斥行，再按 ID 锁项目，复读主表、有效别号和在途号。查重报占用，禁止覆盖别号。所有写方共用，冲突整笔回滚。
- 02 路由层沿 source_id 到终点，反查 target_id 全部祖边，防环、按 entryId 去重。同步、回填、明细及改号前后两侧共用，锁后拓扑变化重试。生效链根防零条自动清退，人工改号、删除等标记人工版本，保留链路一致性。
- 02 事务层直通与审批共用一个 apply。锁内复算，落边、源软删关联、迁入源及附加商机并保留原属，双向查询兼容 opportunity_id，重算后一次插入双方完整前后像。快照仅由 FormalMergeMapper 单次 INSERT，merge_id 主键拒绝重复，FormalHistoryMapper 只读，逆撤保留原像。禁止覆盖、替换、删除及通用可写仓储，架构测试守护应用边界，不依赖数据库触发器。未接通送审前非免审不得直通。
- 03 审批层 MERGE 一单两明细，保留原快照格式，另存 merge_payload；双方 pending_key 和在途号同事务占用，拦编辑、锁名、删除、导入及重复合并。审批按单分页计数，跳过普通逐条 apply，锁单验 version 和双方权限，忽略本单锁，重验人工版本和最新计收，通过或驳回同事务释放两组锁。
- 04 判定层锁后查更大 seq 的有效边中主方在任一端的记录，再比 manual_revision。人工写入含锁名、覆盖、标杆、手工归属确认，计收同步、合并与逆撤不增。仅 SUBSEQUENT_MERGE、TARGET_MANUALLY_EDITED 两种业务硬拦截。
- 04 恢复层确认前刷新新增笔数并提示归回源方。失效当前边，恢复业务字段及原商机归属，技术版本递增，保留更早边；双方按当前有效明细重算，恢复时保留零条项目。验证 A→B→C 与 A→B、C→B 两种逆撤。
- 05 查询层从实时有效非零计收与有效项目分别聚合，旧跳过报告仅作线索，按权限先过滤再统计。治理写层复用计收校验、syncByRef 与管理员回填服务；未确认沿用 V92，已确认按有效明细对比基线，新增或改入异省即重警，移出剔除基线。
- 每片覆盖 system_audit_event（动作、双方/计收 ID、操作者、原因、审批及结果），SESSION 越权与 CSRF、组织交叉范围。纯 JUnit *Test，按域追加 FormalProjectIT、FormalBatchIT、RevenueIT，迁移归 FormalMigrationIT，走 test-compact.sh。
- 模式 A 各片仅替换 01b 第 4 节对应 TODO 与共享 API 适配，保持样式冻结。末片 format:check、build、隔离 Playwright 主链路，QA 三浏览器 1920×1080 和 1440×850，校验 testid、横滚和无公网依赖。
