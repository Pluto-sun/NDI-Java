# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-ui-standards-overhaul`
- **是否涉及界面改动**：是（按已拍板方案须先经 UI 阶段产出商业化规范与视觉稿，确认后再进开发）

## A. 界面与交互改动清单
- **端别与路由**：PC 桌面端（常规 1440×1000 与矮屏 1440×850，≥1280px 列表顶栏与表格标题栏严格单行）。覆盖 9 个业务台账列表（`/projects`、`/scheduling`、`/revenue`、`/capability/gewu`、`/capability/gewu-devices`、`/capability/wangwu`、`/capability/agents-live`、`/capability/agents-development`、`/capability/agent-reviews`）、10 个业务详情页（上述 9 域 `/:id` 含格物部署内嵌设备明细 + `/approvals/:id`）、个人设置 `/account`、全部 8 个导入向导页（含 `ImportRowDialog`），以及全站列表/审批/消息/管理页顶部提示文案。
- **改动明细**：
  1. **列表页筛选栏流式排版（9 台账）**：取消强制拉满整行的等分网格（改造公共 `.filter-bar` 及 `.project-list-filters`、`.production-filters`、`.revenue-list-filters`、`.gewu-filters` 等专有网格）；按控件类型设定合理基准宽度并采用左对齐流式排版（能放一行则合并一行，放不满自然左对齐）；「查询 / 重置」（以及 `/projects` 等多条件页若由 UI 阶段采用高频显露 + 折叠方案时的「高级筛选」开关）紧跟最后一个筛选项右侧流式排列，取消强制靠右/孤立换行；各页全部既有筛选条件与 URL 查询参数完全保留。
  2. **列表页两层操作区与表格标题栏收口（≥1280px 严格单行）**：
     - **页面顶部操作区（靠右单行）**：放置页面级业务动作，严格「次级在左、主动作在最右」（如导出 → 导入 → 主色新增）；修复 `GewuDevicesPage.tsx` 主色「设备明细导入」位于「导出 Excel」左侧的排序问题；`/projects` 指标区折叠按钮纳入顶部单行协调排布。
     - **表格标题栏（左「清单标题 + 共 N 条」，右单行操作区）**：将各页散落于表格外或表格上方的 `batch.toolbar` 统一合入 `PersonalizedTable.tsx` 的 `.column-table-tools` 右侧，按「批量删除（已选数）→ 排序 → 列设置」单行排列；统一批量删除按钮文案为「批量删除」/「批量删除（N）」（修正 `useBatchDelete.tsx` 中 `REVENUE` 的「删除选中」）；为缺失标题栏的 `GewuDevicesPage.tsx` 与 `AgentReviewPages.tsx` 补齐「清单标题 + 共 N 条」；`/projects` 异步导出状态条与批量删除反馈紧凑展示，不挤占表格主区。
  3. **下线「删除筛选结果」与补齐复选框**：前端 `useBatchDelete.tsx` 移除 `filtered` 分支、按钮（「删除筛选结果 / 删除所有筛选后条目」）、确认弹窗对应文案及 `readFilteredRecords` 分页快照拉取逻辑，全部列表页删除 `filtered` 入参（保留 `single = true` 供 `GewuDevicesPage.tsx` 详情页单条删除复用）；修复 `ProjectsPage.tsx` 两处缺陷（`useBatchDelete` 第 4 参由空数组 `[]` 改为 `data?.items ?? []`，且 `<PersonalizedTable>` 补传 `selection={admin ? batch : undefined}`）。
  4. **全站详情页框线美化与 Key-Value 网格布局（A 方案）**：统一上述 10 个业务详情页与 `GewuDeviceDetails.tsx` 中的 `.facts` 及 `RevenueDetailPage.tsx` 独有的 `.revenue-detail` 为公共 Bordered Descriptions 网格描述表（左右分布 + 浅灰标签底色 + 1px 极浅灰细框线）；短字段按 2～3 列整齐对齐；长文本字段（如项目「客户需求 / 备注」、排产「产品简介 / 备注」、智能体「智能体功能简述」、格物/设备/评审「备注 / 物模型 TDL / 评审说明」及审批长文本说明等）整行跨列展示；空值统一显示 `—`。
  5. **「个人设置」商业化重构与全站提示文案三档治理**：
     - **`/account`（`AccountSettingsPage.tsx`）**：拆分为「基本资料」与「账号安全」两个独立区块。「基本资料」维护姓名与邮箱，并以只读标签直接展示当前用户角色中文名（多角色逐个展示）与组织数据范围，旁配小号 `ⓘ` 悬浮/聚焦提示“由管理员维护”；「账号安全」中「登录账号」与「登录密码」独立成行、右侧放置「修改登录账号」「修改密码」入口，保留既有弹窗与强退重登警告。
     - **全站文案三档治理**：① **一律删除**页面顶部复述标题的纯说明句（已核查实存：`AccountSettingsPage`、`/scheduling`、`/capability/gewu`、`/capability/wangwu`、`/capability/agents-live`、`/capability/agents-development`、`/capability/agent-reviews`、`/approvals`、`/notifications`、`/revenue/organizations` 及管理页常规顶句，不再单独占块）；② **降级收纳**字段填写规则、权限/范围归属、导出说明等辅助文案至字段旁 `ⓘ` Tooltip、只读小号副文案、按钮提示或 `placeholder`（含 `GewuDevicesPage` 顶部导出范围段落、`ApprovalsPage`/`NotificationsPage` 次级说明、管理页关键规则提示如不活跃演练与接口人交接）；③ **仅保留必要告警**，即高危操作二次确认警告（改密/改登录名强退重登、删除确认、备份敏感数据提醒）与 8 个导入向导页的精简折叠规则提示（`<details>` 默认折叠）。
  6. **导入条目「查看与修正」弹窗重设计（`ImportRowDialog.tsx`）**：覆盖全部 8 个导入向导页的 `mode="edit"` 弹窗（保留 `mode="name"` 相似项目确认流程）；扩展 `ImportWizardConfig` 支持按业务域分组与长文本字段声明（缺省时回退有序默认分组），区分 2～3 列单行短控件与整行跨列多行文本域；解析 `errorsJson` 实现**字段级错误红框与控件下方内联报错**（兼容复合字段如“省份和地市”“所属省分/所属地市”双字段标红），无法归属单字段的跨字段/整行级错误（如文件内重复、库内重复、三化金额超总金额等）保留在弹窗顶部紧凑汇总告警区；完整保留省分简称自动回填、换省清市与保存重检逻辑。

## B. 功能与业务逻辑清单
- **状态机与规则**：
  - 全站批量删除统一收敛为“显式勾选记录”模式（单次上限 100 条，维持现有乐观锁 `version` 校验、单事务软删与操作审计）；勾选批次中包含待审批记录（`PROJECTS`、`REVENUE`、`AGENT_REVIEWS`）时沿用既有规则返回 `409 BATCH_DELETE_PENDING` 整批阻断，不再提供筛选结果批量删除与静默跳过语义。
  - `IdentityProfileService` 与 `IdentityUserView`（覆盖 `GET /api/v1/auth/me`、`PUT /api/v1/auth/me`、`POST /api/v1/auth/sessions`、`GET /api/v1/projects/me`）增补只读展示字段：角色中文标签列表（由 `AccountRole.label()` 派生）与组织数据范围展示文本（按角色 Scope 与 `OrganizationDirectory` 派生，如“全国”“广东省”“广东省 / 广州市”“负责省分：…”或“未配置负责范围”），确保无 `projects:view` 权限的账号在 `/account` 仍可准确展示；零数据库表结构（DDL）变更。
- **权限与校验**：
  - **高危接口下线（须按高危路径确认）**：后端同步下线 `POST /api/v1/record-deletions/{register}/filtered`（`RegisterDeletionController`）与 `POST /api/v1/admin/record-deletions/{register}/filtered`（`RecordDeletionController`），清理无用的 `RegisterDeletion.FilteredBatch` 与 `RegisterDeletionService` 中的 `filtered` 分支；同步移除 `RecordDeletionController#delete` 对 `Register.PROJECTS` 抛出的“项目请使用删除筛选结果”拦截，使管理员按选中记录删除项目与业务接口行为一致。
  - **高危审查与回归要求**：改动涉及 `record-deletions` 批量删除控制器与 `identity/` 目录（命中 `HIGH_RISK_PATHS`），开发与 QA 阶段须执行 `scripts/check-high-risk.sh` 审查，更新存量 `/filtered` 后端/E2E 用例，并覆盖 `SESSION` 模式鉴权与 CSRF 校验。
  - **全站 9 台账复选框与 `:delete` 权限逐页对齐**：`PROJECTS`（`projects:delete`）、`REVENUE`（`revenue:delete`）、`PRODUCTION`（`production:delete`）、`GEWU`（`capability.gewu:delete`）、`GEWU_DEVICE`（`capability.gewu_devices:delete`）、`WANGWU`（`capability.wangwu:delete`）、`AGENTS_LIVE`（`capability.agents_live:delete`）、`AGENTS_DEVELOPMENT`（`capability.agents_development:delete`）均按对应 `:delete` 权限控制复选框与「批量删除」按钮显隐；`AGENT_REVIEWS` 与后端 `deleteDraftUnlessPending` 保持一致，仅在具备 `capability.agent_reviews:delete` 且当前视图为 `DRAFT`（草稿／退回）时渲染复选框与批量删除按钮。

## C. 业务验收标准（AC）
- [ ] `AC-01`：9 个业务台账在 1440×1000 与 1440×850 视口下取消强行拉满的等分筛选网格，筛选控件按合理基准宽度左对齐流式排列，「查询 / 重置」（含「高级筛选」开关时）紧跟最后一个筛选项右侧，且全部既有筛选能力与 URL 查询兼容。
- [ ] `AC-02`：≥1280px 视口下 9 个业务台账页面顶部操作区靠右单行（次级在左、主动作在最右，含 `GewuDevicesPage` 主按钮居右修复）；表格标题栏左为「清单标题 + 共 N 条」（含 `GewuDevicesPage`、`AgentReviewPages` 补齐）、右为「批量删除（已选数）→ 排序 → 列设置」单行操作区，全站批量删除文案统一。
- [ ] `AC-03`：全站前端不再出现「删除筛选结果 / 删除所有筛选后条目」按钮与分页快照请求；后端 `POST /api/v1/record-deletions/{register}/filtered` 与 `POST /api/v1/admin/record-deletions/{register}/filtered` 下线不可调用，`POST /api/v1/admin/record-deletions/PROJECTS` 支持管理员按勾选记录批量删除。
- [ ] `AC-04`：具备 `projects:delete` 权限者在 `/projects` 可见全选与行复选框，勾选后「批量删除（N）」可用并可成功软删（含待审批项目时整批阻断）；逐页核验 9 个台账无 `:delete` 权限时不显示复选框与批量删除按钮，`AGENT_REVIEWS` 仅在有权限且 `DRAFT` 视图下可勾选删除；格物设备详情页单条删除不受影响。
- [ ] `AC-05`：全部 10 个业务详情页（含格物部署内嵌设备明细及 `/revenue/:id`）统一呈现左右分布 + 浅灰标签底色 + 1px 极浅灰细框线网格描述表，短字段 2～3 列整齐对齐，长文本字段整行跨列展示且无横向溢出。
- [ ] `AC-06`：`/account` 拆分为「基本资料」与「账号安全」两区块；「基本资料」以只读标签准确展示当前账号角色中文名与组织数据范围并配 `ⓘ`“由管理员维护”悬浮/聚焦提示（含无 `projects:view` 权限的低权账号）；「账号安全」中登录账号与密码独立成行、右侧置操作入口，资料保存与改密/改登录名强退重登正常。
- [ ] `AC-07`：全站目标页顶部纯说明句全部移除不占块；辅助规则均降级收纳为 `ⓘ` Tooltip、只读副文案或 `placeholder`；高危二次确认警告与 8 个导入向导页的默认折叠规则提示完整保留且可展开查看。
- [ ] `AC-08`：8 个导入页的「查看与修正」弹窗按业务域分组、区分单行控件与整行跨列长文本；校验失败行打开弹窗时，可定位字段显示红框与内联报错文案（含复合省市双字段标红），跨字段/行级错误保留顶部汇总且无漏报；省分简称回填、换省清市、保存重检与相似项目确认模式正常。
- [ ] `AC-09`：通过 1440×1000 与 1440×850 矮屏验收、三浏览器桌面矩阵（`NDI_E2E_BROWSER_MATRIX=1`：Chrome / Firefox / Edge）、`SESSION` 模式鉴权与 CSRF 验证、前端 `format:check` + `build`、后端 `./mvnw -q verify` 及离线零公网 CDN 门禁。

## D. 本期不做（Out of Scope）
- 不新增或修改数据库表结构（零 Flyway DDL），不调整业务审批状态机与默认角色权限矩阵。
- 不重构独立驾驶舱（`/workbench`、`/workbench/scheduling`、`/workbench/revenue`、`/workbench/wangwu`）及外部格物占位页视觉布局。
- 不改造各业务新建/编辑主表单页（仅重设计导入条目「查看与修正」弹窗与「个人设置」页），不引入任何第三方 UI 组件库或公网 CDN 资源。
- 不修改导入模板表头、日期解析及省市导入授权校验规则（已于前序包合入）。
