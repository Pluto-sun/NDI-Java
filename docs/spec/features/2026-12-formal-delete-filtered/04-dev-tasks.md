# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-formal-delete-filtered/`
- **最高层测试接缝（理想 1 个）**：`PC /projects 已应用筛选 → 预检 → 确认 → 重载`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件（替换 TODO(API)） | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-01～03、05 / `previewFormalProjectDeletion` | formal/controller、dto、service、mapper，formal_project、formal_approval_item、formal_ref_alias | 列表同集、分类重叠、零命中、鉴权和签票 | `[ ]` |
| `SLICE-02` | SLICE-01 | AC-01～05 / `deleteFilteredFormalProjects` | 同上，formal_ref_mutex、formal_approval、system_audit_event | 免审、锁序、漂移、重放、失败回滚与审计 | `[ ]` |
| `SLICE-03` | SLICE-02 | AC-01～05 / `previewFormalProjectDeletion`、`deleteFilteredFormalProjects` | frontend/src/features/formal-projects/{api.ts,types.ts,FormalProjectsPage.tsx}、域内弹窗 | 筛选快照、按钮与弹窗状态、提交互斥、重载 | `[ ]` |
| `SLICE-04` | SLICE-03 | AC-01～06 / 两个 operationId 同上 | frontend/e2e/formal.spec.ts、scripts/test_registry.py | 静态编写旅程，门禁与桌面回归 | `[ ]` |

## 4. 实现接缝与验证顺序

- 依据冻结 01-prd.md（d43c500c），跳过 UI 设计，保留 SLICE-03。无新表、无 DDL，不扩通用删除入口。每片新增测试同步登记。
- SLICE-01 沿用 SecurityConfig 正式项目 authenticated 路径与 CSRF，服务入口借实时身份和 FormalService.scope 双重核权，再解析输入，禁止只信前端快照。按查看域取全集，逐项校验删除域，不静默缩集。
- 复用 FormalData.Filter、resolvedProducts 与 FormalMapper 列表谓词，命名参数轻量投影，按项目去重，审批取 pending_key=1（含批次、合并双方）。优先返回两类受限统计，再检查现有 apply 的活跃别名保护，禁止误发可执行票。
- 参考 RevenueDeletionService 的有界进程内票池、Clock、过期清理及原子取票。摘要用确定序列化与 SHA-256。节点切换、重启或淘汰按失效处理，不记录令牌或口令。
- 无 Spring *Test 验证筛选归一化、false、非法产品、摘要顺序、299/300 秒边界、并发仅一人取票。FormalProjectIT 增 @Nested，用列表对照十项组合、跨页、角色缺权、越域、重叠受限和别名保护。
- SLICE-02 在 READ_COMMITTED 事务中先验票与初查摘要，沿 FormalBatchService.delete 先 refs.lock 全部编号，再按 UUID 固定序锁行，核对编号归属和权限。锁齐后重查原谓词全量（不可仅查旧 ID），以此为复核点，复验时间、摘要和受限项。缺行、锁等待后变化均按失效处理。
- 沿用 FormalService.submitAll 的 DELETE、ApprovalPolicyService 管理员兜底和逐条 apply，不套用勾选上限。仅 APPLIED 且实际数一致可提交，保留原审计并追加操作者、规范条件与实际数量的批次审计。异常抛出回滚全部写入，已消费票不恢复。
- FormalProjectIT 同组覆盖换人、撤权、改条件、错口令、伪票、并发双提、跨事务新增/移出/改版/送审及锁等待。验证 deleted_at、关联保留、未命中不变、审计与列表汇总。制造后项失败和审计失败，断言前项、审批和审计均未提交。
- SLICE-03 复用 URL 已应用 filter 与 api.ts 的 query、封装客户端，按 PRD A 落地两个 testid 与 FormModalShell。纯测覆盖未应用草稿、零命中、受限、过期、精确口令和防双击。换条件或切账号丢弃迟到响应，冲突留窗清票并重检，成功清选回首页并刷新 KPI 与本页统计。
- SLICE-04 静态编写 Playwright 桌面用例，覆盖跨页成功、受限、冲突重检、普通账号隐藏及原勾选批删。1440×850 检查工具栏、弹窗、表格内部滚动与页面滚动，含 SESSION 权限链路。
- 开发门禁先 `bash scripts/verify-gate.sh formal --list`，再 `bash scripts/verify-gate.sh formal`（单测、指定 IT、前端纯测、格式和构建）。浏览器留待授权验收 `bash scripts/verify-gate.sh formal --e2e`，核对 LOCAL_ACTOR 和 SESSION 均有执行。
