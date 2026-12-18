# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-ui-standards-overhaul/`
- **最高层测试接缝（理想 1 个）**：`SESSION 登录 → /account → /projects 勾选删除 → 重新查询`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-06、AC-07、AC-09 / getCurrentIdentity、updateMyProfile、createIdentitySession、getProjectIdentity | identity_user_account、identity_user_role、identity_reviewer_province、organization_province/city，projects/types.ts:30、auth/AccountSettingsPage.tsx:9 | 四响应一致，低权账号、异常目录与强退 | [ ] |
| `SLICE-02` | 01 | AC-03、AC-04、AC-09 / deleteSelectedRecords、adminDeleteSelectedRecords、移除 deleteFilteredRecords 和 adminDeleteFilteredRecords | 九台账、审批与审计表，shared/ui/useBatchDelete.tsx:49、ProjectsPage | 两入口、三域混合回滚、撤权与越界 | [ ] |
| `SLICE-03` | 02 | AC-01、AC-02、AC-04、AC-05、AC-07 | 无表变更，PersonalizedTable、九列表、详情、审批消息与管理页 | 桌面列表到详情往返、权限显隐与提示分级 | [ ] |
| `SLICE-04` | 03 | AC-07、AC-08、AC-09 | 复用原导入任务，ImportRowDialog、ImportWizardPage、ImportProjectsPage | 八向导修正、错误分流及复检，跨域回归、桌面矩阵、SESSION、离线交付门禁与 QA 交接 | [ ] |

## 4. 切片验证与存量用例同步
以下均待实施。按 01b §2 冻结外观，仅在三个 TODO(API) 接入真实数据并清理关联兜底。E2E 名称相对 frontend/e2e，省略 .spec.ts。保留原有效断言，禁止跳过场景。

### SLICE-01 个人设置
- IdentityProfileService.view 统一派生，两个 GET 经 CurrentIdentity 展平并保留权限快照，PUT 与登录直接返回资料。删除前端角色字典和依赖项目参考数据的推导，类型改必返。
- IdentitySessionIT 覆盖无 projects:view、多角色顺序、全国/省/市/接口人多省与空集、缺名、未知码、伪造展示入参无效、资料保存重读与撤权不受标签影响。
- session/account:118 改为账号安全行内分别断言标签和新账号值。补聚焦/悬浮提示、重登及多设备失效。回归 module-navigation、role-permission-local-actor 和 session 下 administration、role-permissions、reviewer-provinces、approval-self-review、logout-resume、insecure-http-auth 的身份读取。

### SLICE-02 勾选删除
- 删除两个控制器的筛选映射、FilteredBatch、跳过分支及无引用 Result，移除管理入口的项目特判。前端仅消费整数结果，保留设备详情 single。有效会话与 CSRF 下验证两旧路径无映射、无数据或审计副作用。
- RegisterDeletionService 保留排序锁与外层事务。RevenueService:358–362 的 false 仅表示待审，三域任何 false 均在外层抛错。不得捕获其他异常改写为待审。
- ProjectApprovalIT:462–476 替换旧跳过断言。两入口 × 三域按 Java UUID 自然序构造前项可删、后项待审，使用最新版本，断言 409 BATCH_DELETE_PENDING。新事务复查前项和待审项、版本、附件关联及审计均未改变。单独提交可删项验证成功审计、审批历史及进展保留。计收单删独测 409 REVENUE_DELETE_PENDING。
- 覆盖 0/1/100/101 条、重复 ID、负版本、缺失、并发旧版本、非管理员调用管理入口、获授权非管理员调用业务入口、实时撤权、多角色越界、来源和父部署约束、非草稿拒绝。IdentitySessionIT:179 扩至两入口，测缺失/错误/正确 CSRF 和失效会话。
- batch-delete-and-topbar:139/171/231 将排产跨页、项目与计收、四能力域改为明确勾选。拦截实际业务入口验证阻塞态、仅发送所选 ID、无分页快照、未选和其他账期保留、混合失败后重选成功。保留 :115 六域管理员及 :251 万悟与固定栏场景。
- revenue-source-search:174–175 改验新按钮计数及旧入口不存在。补项目行选/本页全选与软删重查，九域逐页正反权限、评审 DRAFT 切换。回归 production:320、list-columns:96/279、gewu-devices-agent-reviews 设备单删。

### SLICE-03 台账与详情
- project-list-viewport:41 的固定行数按流式实测校准，保留全部条件与滚动断言。核对 project-dates:20 的旧展开入口，保留日期校验。回归 project-filters、project-region-filters、design-changes、ledger-filters-layout、ledger-dec09、export-fields 的 URL、分页与导出。
- compact-ledgers、project-ui-layout、project-list-summary、revenue-list-design、design-consistency 补查 1280px 两层操作顺序、单行与表格可用高度。ledger-details-and-anchored-filters、approval-records、notifications、message-center 覆盖十详情及内嵌设备长文、空值、无溢出。管理页核对辅助提示与危险确认。

### SLICE-04 导入与交接
- import-projects:212 按 fieldset/legend 定位组和控件，核对分组顺序、映射字段完整且不重复、动态进展月份先后。保留简称、换省清市、保存重检、相似项目确认与跨页选择。
- 覆盖默认分组、长文本、双字段 aria-invalid 与内联 alert、整行汇总不漏报及规则折叠展开。回归 historical-snapshots、production、revenue、revenue-source-search、november-requirements、import-revenue-device-dec07、intelligence-capability、gewu-devices-agent-reviews、import-preview-pagination、import-limits、monthly-token-failure-export。
- identity 与删除入口均按高危处理，实施前核准范围，开发和 QA 分别执行 scripts/check-high-risk.sh。开发定点测试与前端 format:check、build，检查零 CDN。新增应用 IT 继承 ApplicationMySqlIT。
- QA 独立执行定向验证 `./mvnw -q -Dit.test=IdentitySessionIT,ProjectApprovalIT,RevenueIT,GewuDevicesAndAgentReviewsIT verify` 和 `NDI_E2E_BROWSER_MATRIX=1 ./scripts/run-project-e2e.sh`，覆盖 Chrome / Firefox / Edge 桌面 1440×1000、1440×850 和真实 SESSION/CSRF。证据仅放主仓库 .orca-artifacts/2026-12-ui-standards-overhaul/qa-artifacts/。
