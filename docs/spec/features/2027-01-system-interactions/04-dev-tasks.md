# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2027-01-system-interactions/`，以 01-prd.md §C 为准，负责人已确认跳过 UI。
- **最高层测试接缝**：PC 登录后从 /projects 台账进入详情并返回。按操作分段统计列表、KPI、详情请求，另断言可见状态。
- **实施前置**：主仓 .orca-artifacts/backlog/2027-01-system-interactions.md 仅有源码定位。先补同版本隔离环境网络基线，证据放主仓 .orca-artifacts/2027-01-system-interactions/。当前无法判定是否重挂载。
- **复用边界**：沿用列表、KPI、写入与 GET /api/v1/projects/{projectId}/people/accounts，参数、响应、鉴权与表结构不变。无新增 operationId、DDL。
- **账号接缝**：ProjectPeopleService.accountOptions 已有 actor 与项目权限检查。IdentityPermissionService.searchProjectBindingAccounts 在过滤后截取 100 条，按姓名搜索仍可能遗漏同名本人。空关键词时服务端在截断前将有效本人置首，其余沿用 UserAccountRepository 的 displayName、id 顺序。显式关键词保留原搜索语义。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-01、AC-02 | app/routes.tsx、shared/ui/LedgerRouteModal.tsx、FormalProjectsPage.tsx | 先采集基线，区分网络请求与重绘 | `[v]` |
| `SLICE-02` | 01 | AC-05、AC-06 | identity_user_account、identity_user_role、identity_reviewer_province、ProjectPeopleService、IdentityDirectory、IdentityPermissionService | 先写定向测试，覆盖本人第 101 位、禁用、越域、管理员排除、同名、带词搜索与无维护权 | `[v]` |
| `SLICE-03` | 02 | AC-01、AC-02 | formal_project、上述路由及各域台账与详情 | 正式项目先行，再按路由逐项验证商机、计收、排产、审批、能力及其他共用页 | `[v]` |
| `SLICE-04` | 03 | AC-03 | system_feedback、FeedbackPage.tsx、FeedbackDetail.tsx、ResizableTable | 两档视口、两类长串、键盘与鼠标、拖宽重进及恢复默认 | `[v]` |
| `SLICE-05` | 04 | AC-04 | app/ModuleNavigation.tsx、module-navigation.spec.ts、session/permissions.ts | 五项固定顺序、受限子序列、原链接与直达权限 | `[v]` |
| `SLICE-06` | 05 | AC-05、AC-06 | project_project、ProjectPeoplePanel.tsx、shared/projects/api.ts | 新增行零/一/多人、手选与清空、逆序响应、编辑及例外回归 | `[v]` |

## 4. 实施与黄金用例
- 01 记录提交、账号范围、路由、查询串及请求发起点。初次加载稳定后分开记录打开、关闭、后退、取消、失败、成功及成功后关闭。若仅重绘，检查草稿同步和滚动容器，避免凭现象改路由。
- 03 按实测选择最小改动。父列表持有草稿、勾选与滚动，已应用条件从 URL 归一化。按账号和权限快照隔离，切换时丢弃旧响应。直达无父页、硬刷新与主动查询独立验证。
- 03 写成功只由一个入口通知受影响台账，正常页列表和关联 KPI 各一次。按删除结果清理失效 ID，保留跨页有效选择，空末页校正页码后只补取有效页。只读往返与失败均断言零次。
- 04 去掉反馈页 max-content，固定关键列和右侧操作列，摘要默认吸收余宽，手调宽度优先。仅实际溢出时提供可聚焦全文提示，详情核对原文。
- 05 只调整分组定义顺序，继续按现有权限过滤。git grep 核对所有菜单名、路径及索引旧断言。
- 06 以“添加负责人”产生的新行选择 PROVINCE_LEADER 为入口。通用关联账号含多种角色，不能当作接口人专用选择器。当前未定位独立新增接口人账号控件，实施前复核入口，禁止扩展到审批、交接或文本字段。
- 06 用稳定行键区分新行与存量行。按项目、组织、职责与请求序号隔离候选，排除其他行已用 ID。空词默认候选与搜索结果分离，失败可重试，不将搜索未命中判为失效。
- 06 区分未操作、自动、手选、手清。范围变化后仅自动失效值重选，手选失效提示并阻断，手清不回填。已有空值及仅姓名行原样保留。ConversionFields、ProjectRequests、PlanForm 和旧草稿恢复作反例。
- 各片先补失败用例再实现，复用现有域测试和 E2E，新增用例同步 scripts/test_registry.py。中间片限定向单测和静态检查，浏览器实测另行隔离执行。
