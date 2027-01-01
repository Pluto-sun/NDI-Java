# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-biz-rules-approval`
- **Issue**：`#48`
- **是否涉及界面改动**：否（仅复用既有表单、按钮、抽屉与确认弹窗样式，无新页面或大排版视觉改动；PRD 确认后跳过 UI 直转 `@Developer`）

## A. 界面与交互改动清单
- **端别与路由**：PC Web `/capability/agents-live`（含新建/编辑/详情/导入）、`/capability/agents-development`（转上线弹窗）、`/admin/list-columns`（列配置与导入模板页签）、`/approvals`（统一审批中心列表与详情抽屉）、`/opportunities`（含新建/编辑/筛选/导入）。
- **改动明细**（复用既有组件，无新增视觉规范）：
  1. **已上线智能体（`AGENTS_LIVE`）移除 2 个字段**：在列表、详情、新建/编辑表单、导入映射/预检修正、导出选列、`/admin/list-columns` 与导入模板配置中移除「是否计收」「是否在计收表中出现」；开发中转上线弹窗（`PromoteLiveModal`）不再展示、预填或提交上述 2 个字段。
  2. **统一审批中心补齐「撤回」入口**：在 `/approvals`「我发起的（`submitted`）」列表行操作列及统一审批详情抽屉中，对 `PENDING` 且 `canWithdraw = true` 的本人申请展示「撤回」按钮；点击弹出复用既有样式的二次确认弹窗，确认后执行撤回并刷新列表/详情与顶栏计数（`refreshNotificationCounts`）；失败报错原位提示。
  3. **商机「行业版产品」移除「钢铁版」**：商机筛选、新建/编辑表单、导入预检修正及下载模板下拉选项中移除「钢铁版」，保留 7 个行业版 +「其他」（共 8 项）；「行业」下拉（含 `P08 钢铁`）保持不变。

## B. 功能与业务逻辑清单
- **状态机与规则**：
  1. **`AGENTS_LIVE` 字段下线**：
     - 后端（`IntelligenceKind`、`IntelligenceService`、`IntelligenceController`、`CapabilityHeaders`、`ListColumnCatalog`、`ImportTemplateCatalog`、`ListSortFields`）及前端（`IntelligencePages`、`IntelligenceImport`、`PromoteLiveModal`、`importWizard.ts`）全链路移除 `AGENTS_LIVE` 的 `是否计收` 与 `是否在计收表中出现`（含旧别名 `是否在子辉的计收表出现`、`是否同步到计收表`）；
     - 历史库中已存 `details` JSON 及已保存的自定义列/模板配置若残留该两键，读/写/导出路径静默忽略，不报错、不展示、不参与校验；
     - `AGENTS_DEVELOPMENT`（开发中智能体）的选填字段 `是否计收` 保持完全不变。
  2. **统一审批全 4 类撤回**：
     - 统一审批查询响应补充 `canWithdraw`（仅当前用户为发起人且状态为 `PENDING` 时为 `true`）；
     - `UnifiedApprovalController` 新增统一撤回端点（如 `POST /api/v1/approvals/unified/{id}/withdraw`），按 `sourceType` 路由至对应业务域：
       - **商机类**（`PROJECT_STAGE` / `PROJECT_CITY_CHANGE` / `PROJECT_PROVINCE_CHANGE`，含转正式项目、阶段推进、重大变更）：复用既有撤回逻辑；
       - **计收认定/来源变更**（`REVENUE_RECOGNITION`）：复用既有撤回逻辑；
       - **正式项目审批**（`FORMAL_PROJECT`，涵盖单条新增、单条编辑、批量导入、勾选批量软删、项目批量合并）：补齐待审撤回；同事务置为 `WITHDRAWN`、原子释放全部锁定的源项目/主项目/待审占位并写入 `system_audit_event`；
       - **智能体评审**（`AGENT_REVIEW`）：补齐待审撤回；同事务置为 `WITHDRAWN`、写入评审事件/相关通知与审计记录。
     - 撤回成功后，原审批人收件箱即时移除该待办且不可再执行通过/驳回。
  3. **正式项目「计收完成」94% 税后门槛与万元 2 位小数口径**：
     - `FormalRevenueSyncCalculator.resolveRevenueStatus(revenueTotalWan, fourProductContractWan)` 保留原有前置分支（`< 0` 为 `计收异常`、`= 0` 为 `未计收`、`> 0` 且四大产品签约额 `<= 0`/空为 `无签约额`）；
     - 当计收总额 `> 0` 且四大产品签约额 `> 0` 时，按 `HALF_UP` 四舍五入保留万元小数点后 2 位比较：`round(计收总额万元, 2) >= round(四大产品签约额万元 × 0.94, 2)` 判定为 `计收完成`（超过 94% 同样为 `计收完成`），否则为 `部分计收`；
     - `完成率` 计算公式保持 `计收总额 / 签约总额` 不变（不除以 `0.94`）；
     - 新增时间戳 Flyway 迁移（`VYYYYMMDDHHMM__<desc>.sql`，顺延当前最新 Flyway 版本号，兼容 `out-of-order=true` 与幂等补跑），按新口径重算存量正式项目的 `revenue_status`。
  4. **商机「行业版产品」去「钢铁版」**：
     - 后端 `IndustryProduct` 白名单、导入模板下拉与校验规则、前端 `industryProduct.ts` 同步缩减为：`能源版`、`化工版`、`电子版`、`轻工版`、`矿山版`、`汽车版`、`装备版`、`其他`（共 8 项）；
     - 新增时间戳 Flyway 迁移（顺延当前最新 Flyway 版本号）：先将存量 `project_project.industry_product = '钢铁版'` 置为 `NULL`，再更新表约束 `ck_opportunity_product` 移除 `'钢铁版'`。
- **权限与校验**：
  - 统一审批撤回接口强校验登录态与发起人归属：仅申请发起人本人可撤回 `PENDING` 申请；非本人返回 `403`；非 `PENDING` 状态或已被并发审批/撤回返回业务冲突错误（`409`），严禁二次变更状态或重复释放锁；
  - 商机新增、编辑、导入提交 `industryProduct = "钢铁版"` 时后端校验拒绝返回 `400`/行级校验错误；
  - `AGENTS_LIVE` 导入不再要求或校验 `是否计收`/`是否在计收表中出现`（若用户上传旧模板含该两列，导入映射/解析按未识别附加列或忽略处理，不阻断合法数据提交）。

## C. 业务验收标准（AC）
- [ ] `AC-01`：`AGENTS_LIVE` 新建、编辑、详情、列表、导出、导入模板下载/预检修正、`/admin/list-columns` 及开发中「转上线」弹窗均不再出现「是否计收」「是否在计收表中出现」；历史记录仍可正常查看/编辑/导出；`AGENTS_DEVELOPMENT` 的「是否计收」选填功能不受影响。
- [ ] `AC-02`：`/approvals`「我发起的」列表与统一审批详情抽屉对本人 `PENDING` 申请展示「撤回」按钮，非 `PENDING` 或非本人申请不展示；点击经二次确认弹窗后可成功撤回，列表状态更新为「已撤销」且顶栏计数同步刷新。
- [ ] `AC-03`：后端统一撤回接口覆盖全部 4 类审批（商机类、计收认定/来源变更、正式项目单条/批量/合并审批、智能体评审）；正式项目合并/编辑等撤回后同事务释放全部被锁定项目且可重新发起操作并留审计；智能体评审撤回后审批人不可再通过/驳回并留事件与审计。
- [ ] `AC-04`：非发起人调用撤回接口返回 `403`；已通过/已驳回/已撤销或并发处理后的申请再次撤回返回冲突错误，不产生脏状态。
- [ ] `AC-05`：正式项目计收同步在 `round(计收总额万元, 2) == round(四大产品签约额万元 × 0.94, 2)` 及大于该阈值时判定为「计收完成」，小于时为「部分计收」；`完成率` 仍等于 `计收总额 / 签约总额`；Flyway 迁移执行后，存量满足新口径的正式项目 `revenue_status` 自动更新为「计收完成」，且迁移可幂等重跑。
- [ ] `AC-06`：商机前端筛选/表单/导入模板与后端白名单均已移除「钢铁版」（共 8 项），提交「钢铁版」被拒绝；行业 `P08 钢铁` 保持正常可用；Flyway 迁移执行后，原 `industry_product = '钢铁版'` 的存量商机置为 `NULL` 且 `ck_opportunity_product` 约束已移除 `'钢铁版'`。

## D. 本期不做（Out of Scope）
- 不修改开发中智能体（`AGENTS_DEVELOPMENT`）的「是否计收」字段及校验规则。
- 不修改商机「行业」枚举（`P01`～`P09`，保留 `P08 钢铁`）及历史月度快照数据。
- 不修改正式项目「完成率」计算公式，不调整驾驶舱或台账金额展示位数。
- 不做新页面或大排版视觉改动（跳过 UI 阶段）。
- 不扩展审批退回重提、转交/加签或撤回后自动恢复草稿等新流转能力。
