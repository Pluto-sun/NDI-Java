# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- 对应目录：`docs/spec/features/2026-12-agent-promote-org-layout/`；人工闸门 1 已确认，跳过视觉设计。
- 主接缝：`promoteDevelopmentAgentLive` HTTP 请求及两台账可见结果；独立 UI 接缝见切片表。
- 仅新增 02 所述接口；权限保存和组织 API 不变，03 为无 DDL 声明。基线单层，无 domains 子索引。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| SLICE-01 | 无 | AC-01～05 / promoteDevelopmentAgentLive | intelligence_capability、system_audit_event；capabilities/IntelligencePages.tsx、新增 PromoteLiveModal.tsx 与同域 API | HTTP 事务/授权测试；列表和详情各转化一次、跳转目标 | `[v]` |
| SLICE-02 | SLICE-01（串行调度） | AC-06 / 复用 PUT role-permissions，无增量 operationId | identity_role_permission_*；admin/RolePermissionsPage.tsx | 四项草稿勾选、未保存刷新、保存重登可转化 | `[v]` |
| SLICE-03 | SLICE-02（串行调度） | AC-07 / 无 API 变更 | 无表变更；revenue/RevenueOrganizationsPage.tsx、styles.css | 1440×1000/850 首末行、滚动到底保存 | `[v]` |

## 4. 源码锚点与边界
- `IntelligenceKind.java:9`：11 必填含 provinceId，12 公共字段比对通过；复用枚举和月份字典。
- `IntelligenceService.java:127,350,379`：校验、FOR UPDATE、地市派生可复用；源用 edit Scope，目标用 create Scope，分别校验。
- `IntelligenceService.java:255`：现有 delete 要求 delete 权限，不可直接调用；源行锁内按版本软删、检查影响行数，无需新增删除授权。
- `CapabilityBusinessKey.java:23` 与 V55/V56：复用唯一键及索引兜底并发，不能只做 exists 预检。
- `AuditWriter.java:30`：MANDATORY 同事务；快照取锁定源，审计失败整体回滚。
- `SecurityConfig.java:59` 仅认证，新入口必须显式双操作鉴权与实时 Scope，不能依赖登录快照。
- `IntelligenceController.java:68` 的 reference-data 和详情支持预填；成功返回 Entry，复用客户端及 useBlockingOperation。
- `RolePermissionsPage.tsx:129,176`：复用 togglePagePermission、setDraft 和保存流程，保留其他草稿项，不改默认授权。
- `styles.css:2622,2632`：组织面板已 flex 增长，但仅 table-panel 有内部 flex/scroll 规则；局部补齐组织面板。
- 新增 Java 按 controller/service/mapper/dto 分包；不移动存量类、不扩大架构白名单；优先复用原数据访问链路。
- 当前无阻断或 PRD 冲突；不存在/已删/类型不符用 404，非完成状态用 409，字段非法用 400。
- 重复成功请求返回 404，不新增第二条；竞争失败不影响另一请求已完成的合法转化。

## 5. 执行与验证
- 三切片串行，每个独立短 Worker 仅做一片；开工核对分支与脏改动，只按本轮文件暂存。
- 开工读 `/Users/alexander/.orca/bots/ndi-developer/skills/` 下 tdd、backend-standards、frontend-react-standards 的 SKILL.md。
- SLICE-01 新增 `AgentPromotionIT extends ApplicationMySqlIT`，通过公开 HTTP 接缝逐条 Red→Green，不分裂 Spring Context。
- 用例：源列表消失、目标详情完整、审计双 ID/原始快照；缺任一操作权或 view、源/目标越界、撤权即时拒绝。
- 用例：非完成/空状态、必填/枚举/月非法、过期版本、目标重名、双请求竞争；事务内数据库故障接缝验证审计失败无部分提交。
- 定点：`./mvnw -q -Dit.test=AgentPromotionIT -Dtest=ApplicationArchitectureTest verify`（Docker）。
- SLICE-01 新增 `frontend/e2e/session/agent-promote.spec.ts`；SLICE-02 扩展 role-permissions.spec.ts；SLICE-03 新增 revenue-organizations-layout.spec.ts。
- SLICE-02 验证未选角色、加载/保存中禁用、四项已选反馈、失败保留草稿；SESSION 重登验按钮与直调授权。
- SLICE-03 先写布局失败断言，再修复；验证 table-scroll 高度、首末行可操作，覆盖加载/空/错误/编辑。
- 前端每轮：`cd frontend && npm run format:check && npm run build`。
- 浏览器：`NDI_E2E_AUTH_MODE=SESSION ./scripts/run-project-e2e.sh --exec 'cd frontend && npx playwright test e2e/session/agent-promote.spec.ts --project=desktop'`。
- SLICE-02/03 换对应规格；收口 `./mvnw -q test`，独立 QA 开启 `NDI_E2E_BROWSER_MATRIX=1` 跑 SESSION desktop 三浏览器。
- 证据、日志显式输出主仓库 `.orca-artifacts/2026-12-agent-promote-org-layout/`，禁止入库；日志仅摘错误和尾部。
- 文档门禁：`bash scripts/check-doc-budget.sh 2026-12-agent-promote-org-layout`；高危初筛：`bash scripts/check-high-risk.sh main`。
- 风险：授权组合及数据隔离需独立 QA；03-schema.sql 机械命中 DDL，实际纯注释无迁移。
- SLICE-01 已开发自测：定点 AgentPromotionIT 10/10、ApplicationArchitectureTest 7/7；前端 format:check/build 通过。
- SESSION E2E 已补源码但未运行；列表/详情真实浏览器交互及 CSRF 留独立 QA，`[v]` 不代表 QA 通过。
- SLICE-02 已开发自测：草稿四键精确增补、保留其他草稿、幂等及部分已选补全的 Node 定点测试 2/2；前端 format:check/build 通过。
- SLICE-02 已扩展 role-permissions.spec.ts，验证草稿刷新丢弃、失败保留及重试保存；未运行浏览器，保存重登、按钮及直调授权留独立 QA。
- SLICE-03 已完成局部 CSS：面板最低 480px、表格最低 320px，工作区允许浏览器纵向滚动。
- SLICE-03 format:check/build、diff 检查通过；按本轮授权不新增布局镜像测试、不运行 E2E，Chrome/Firefox、SESSION/CSRF 和矮屏留独立 QA，`[v]` 仅开发静态自测。
- 不 push、不合并、不清理 Worktree；最终日志由 QA 后收口 Worker 处理。
