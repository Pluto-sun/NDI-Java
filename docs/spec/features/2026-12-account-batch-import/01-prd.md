# 需求规格说明书（01-prd）

- **需求代号**：`2026-12-account-batch-import`
- **是否涉及界面改动**：否（完全复用既有 `ImportWizardPage` / `ImportStepsShell` / `ImportRowDialog` 与台账按钮规范，跳过 UI 阶段，确认后直转 `@Developer`）

## A. 界面与交互改动清单
- **端别与路由**：PC 端；入口页 `/admin/accounts`，新增独立导入路由 `/admin/accounts/import`（归入 `LOCKED_ADMIN_PAGES`，仅 `SYSTEM_ADMIN` 可访问）；角色名称变更「数科-交付 → 数科」自动同步至账号管理、角色权限及所有读取 `AccountRole` 标签的页面。
- **改动明细**（复用既有组件，无新视觉规范）：
  - **账号管理页工具栏**：在 `/admin/accounts` 顶部「新建账号」旁新增红描边「批量导入」按钮（`data-testid="admin-accounts-import-button"`），点击跳转 `/admin/accounts/import`；导入完成返回列表时刷新账号数据。
  - **三步导入向导**：复用 `ImportWizardPage` / `ImportStepsShell`（上传文件 → 校验修正 → 导入结果），沿用既有**部分勾选导入**、模板下载、Sheet/表头行选择、列映射、预检错误/警告汇总、行内在线修正弹窗（`ImportRowDialog`，支持省分简称匹配与省市联动、换省清市、保存后自动重检）。
  - **初始密码二次确认弹窗**：在步骤 3 点击「确认导入」时复用确认弹窗，增加「初始默认密码」（`data-testid="admin-accounts-import-password-input"`）与「再次输入确认密码」（`data-testid="admin-accounts-import-password-confirm-input"`）两个密文输入框（均支持明文可见切换），校验长度（6～128 位）且两次输入完全一致后方可提交，弹窗关闭即清空内存态密码。
  - **模板配置页签联动**：`/admin/list-columns`「导入模板配置」页签呈现「账号导入」模板（`ACCOUNTS`），仅 `email` 允许配置为「配置必填」，`loginName`/`displayName`/`roleCodes` 锁定「系统必填」，`province`/`city` 锁定「按角色动态校验（条件必填，不可配置为全局必填）」。

## B. 功能与业务逻辑清单
- **角色名称统一调整**：
  - 将 `AccountRole.DS_TECH` 的中文显示名由「数科-交付」统一改为「数科」（枚举码 `DS_TECH` 不变；导入解析支持「数科」与 `DS_TECH`）。
- **模板字段与配置规则**：
  - 单套通用 Excel 模板（`.xlsx`），**不含密码列**；导出采用全站统一三色表头（系统必填/配置必填/选填）+ 第 2 行备注行，解析时自动跳过第 2 行备注行。
  - 模板核心字段与必填配置边界：
    - `loginName`（登录名/手机号）：锁定「系统必填」，去首尾空白，须为 11 位手机号（`1[0-9]{10}`）。
    - `displayName`（姓名）：锁定「系统必填」，去首尾空白，长度 1～100。
    - `roleCodes`（角色）：锁定「系统必填」，支持填角色中文名或枚举码；多角色用逗号/顿号/分号分隔，仅允许组合同为 `Scope.PROVINCE` 的省分角色且不可重复，其余 Scope 角色仅允许单选，严禁跨 Scope 混搭；**禁止批量导入 `SYSTEM_ADMIN`（仅保留单条手工创建，表格含 `SYSTEM_ADMIN` /「系统管理员」一律预检标错阻断）**。
    - `province`（所属省分）：锁定「按角色动态校验（条件必填，不可配置为全局必填）」；支持省分全称与简称唯一匹配，未匹配或歧义标错。
    - `city`（所属地市）：锁定「按角色动态校验（条件必填，不可配置为全局必填）」；须属于所选已启用省分，排除历史直辖市遗留地市（`legacyMunicipalityCity`）。
    - `email`（邮箱）：**唯一允许在模板配置中切换「配置必填 / 选填」的字段**；去首尾空白转小写，非空时长度 ≤ 254 且符合合法邮箱格式。
- **角色与组织 Scope 联动规则**：
  - `Scope.PROVINCE`（省分三化/数字化/智能化负责人）：`province` 必填且有效，`city` 必须为空（若填地市则预检标错，须在线清空后重检）。
  - `Scope.CITY`（地市三化负责人）：`province` 与 `city` 均必填且归属关系合法。
  - `Scope.NATIONAL`（集团、数科、数智、广东 DPASS）与 `Scope.REVIEWER`（接口人）：无需省市；**若表格填写了省分或地市，预检阶段给出明确警告提示并自动忽略/清空省市字段，不阻断导入**。
- **判重、部分勾选与在线修正规则**：
  - 仅支持**新增账号**，严禁覆盖或更新已有账号。
  - 遇到与库内已有账号重复或同批次内重复的 `loginName`（以及非空重复的 `email`），预检一律标错阻断；管理员可在「校验修正」步骤在线修正后保存重检。
  - **部分勾选导入**：沿用既有部分勾选导入机制，允许勾选部分合法行提交确认，确认阶段**仅对已勾选行**执行唯一性复核（含已勾选行之间与库内已有账号）与落库。
- **初始默认密码与事务落库规则**：
  - 确认导入接口接收管理员统一指定的 `initialPassword`，经 `IdentityProfileService.validPassword` 校验（非空、6～128 位）；后端使用 `PasswordEncoder` 加密后为本批已勾选新建账号设置初始密码（默认 `enabled = true`）。
  - 严禁将明文密码写入导入任务表、预检快照、日志或响应体。
  - 确认导入在单事务内先获取管理锁（复用 `IdentityAdministrationService` 串行管理锁与账号创建校验逻辑），仅对已勾选行复核唯一性、非 `SYSTEM_ADMIN` 与角色-组织 Scope 合法性；任一已勾选行冲突或校验失败整批回滚并返回可读错误；全部成功后逐条写入 `system_audit_event`（`IDENTITY_ACCOUNT_CREATED`，附导入批次号，不含密码）。
- **权限与接口边界**：
  - 全部账号导入接口挂在 `/api/v1/admin/users/import/**`，模板配置查询接入 `ImportTemplateKey.ACCOUNTS`（`adminOnly = true`），后端强校验已启用 `SYSTEM_ADMIN`；非管理员访问返回 403，前端路由守卫按 `LOCKED_ADMIN_PAGES` 回退。
  - 复用 `TabularImportEngine`，新增 `account_import_task` 与 `account_import_lock` 表（Flyway 迁移，按高危变更走 DDL 审批）。

## C. 业务验收标准（AC）
- [ ] `AC-01`：**权限隔离**：仅 `SYSTEM_ADMIN` 在 `/admin/accounts` 可见「批量导入」按钮并可访问 `/admin/accounts/import`、下载模板及调用导入接口；非管理员访问前端路由自动回退、直调后端接口返回 403。
- [ ] `AC-02`：**模板生成与必填配置边界**：`GET /api/v1/import-templates/ACCOUNTS` 与模板下载返回不含密码列的单套通用模板（三色表头 + 第 2 行备注行）；在 `/admin/list-columns` 中仅 `email` 可切换「配置必填」，`loginName`/`displayName`/`roleCodes` 锁定系统必填，`province`/`city` 不可设为全局必填；调整备注/排序/邮箱必填后下载与预检同步生效，解析自动跳过第 2 行备注行。
- [ ] `AC-03`：**常规导入、多角色与部分勾选**：上传含省分单/多角色、地市角色、全国性角色（含「数科」）、接口人角色的表格，在确认弹窗输入一致的合法初始默认密码后，支持全选或**部分勾选合法行**导入；仅已勾选行在单事务内创建成功、默认启用，且可用初始密码在 SESSION 模式登录并具备正确角色与组织 Scope。
- [ ] `AC-04`：**禁止批量导入系统管理员**：表格中任意行角色包含 `SYSTEM_ADMIN` 或「系统管理员」时，预检标错阻断且后端确认接口强校验拒绝，单条手工创建 `SYSTEM_ADMIN` 不受影响。
- [ ] `AC-05`：**全国性/接口人角色填省市自动忽略告警**：全国性角色或接口人填写省分/地市时，预检给出明确警告提示、自动清空省市字段且不阻断导入；确认落库后账号 `province_id` 与 `city_id` 均为 `NULL`。
- [ ] `AC-06`：**省分/地市角色 Scope 强校验**：省分角色缺省分或填地市、地市角色缺省分/缺地市/省市不匹配或选到遗留直辖市地市、跨 Scope 混搭多角色时，预检一律标错阻断，且在修正弹窗中支持省分简称匹配与换省清市联动。
- [ ] `AC-07`：**登录名与邮箱判重及在线修正**：`loginName`（或非空 `email`）与系统已有账号重复或同批次内重复时，预检标错禁止导入且绝不覆盖已有账号；在线修正冲突行并保存后自动重检，全部消除后可顺利导入。
- [ ] `AC-08`：**初始密码二次确认与防泄露**：确认弹窗未填密码、两次密码不一致或不符合 `IdentityProfileService.validPassword`（< 6 位、全空白或 > 128 位）时禁止提交并提示（支持明文切换查看）；数据库导入任务表、审计表与接口响应中均不出现明文密码。
- [ ] `AC-09`：**并发安全与审计留痕**：确认阶段单事务加管理锁仅复核已勾选行，若并发新增导致冲突则整批原子回滚、无半成品账号；导入成功后每个新建账号均写入 `system_audit_event`（`IDENTITY_ACCOUNT_CREATED`）。
- [ ] `AC-10`：**角色名更名「数科-交付 → 数科」**：`AccountRole.DS_TECH` 标签更新为「数科」，账号管理、角色权限及全站角色展示统一显示「数科」，批量导入可正常识别「数科」与 `DS_TECH`。

## D. 本期不做（Out of Scope）
- 不支持批量更新/覆盖已有账号信息、批量停用/删除账号或批量重置已有账号密码。
- 不支持批量导入 `SYSTEM_ADMIN` 账号、逐行指定不同密码或导入「接口人负责省分」映射（继续在 `/admin/reviewer-provinces` 维护）。
- 不支持导入后自动发送短信/邮件通知或强制首次登录改密流程。
- 不重构既有 `AccountsPage` 单条新建/编辑弹窗或其他 11 套业务导入模块。
