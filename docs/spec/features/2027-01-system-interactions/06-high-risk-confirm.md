# 高危变更确认

## 1. 命中文件
`bash scripts/check-high-risk.sh main` 返回 HIGH_RISK=YES，AUTH/SEC 共 4 项。
- `frontend/e2e/ledger-details-and-anchored-filters.spec.ts`
- `src/main/java/com/pluto/ndi/identity/service/IdentityDirectory.java`
- `src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java`
- `src/test/java/com/pluto/ndi/identity/service/ProjectBindingAccountsTest.java`

## 2. 影响面
- ProjectPeopleService 传入当前账号 ID。商机省分负责人空词查询先过滤资格，再将合资格本人前移，最后截取 100 条。其余候选保持原序，带词及通用账号查询顺序不变。
- 保留项目可读、人员维护、终止状态、账号启用、角色与省分校验。另两项为测试路径。无 DDL、数据清理、鉴权或隔离强度变更。

## 3. 可逆与回滚
- 如出现越权候选或排序异常，整体回退本 PR 并重新构建前后端，无需数据回滚。复核无维护权拒绝、跨省隔离、空词与带词顺序及新增表单选人。

## 4. 隔离验证实证
- 开发纯测 ProjectBindingAccountsTest 8/8，覆盖本人原排第 101 位。独立 QA 见同目录 05-qa-report.md，AC-01 至 AC-06 通过，P0/P1 清零。
- 复用 10d2a56 后端单测 427/427、IT 312/312，首轮 SESSION 17/17、Chrome/Firefox 核心 5/5 及其余 LOCAL_ACTOR 9 项。
- 二轮冻结 4604b4443910050cd981ee8688df7b76abfe246b 前端纯测、格式、构建通过，Chrome/Firefox 定向 LOCAL_ACTOR 10/10，排产冲突取消已复验。
- 宿主未安装 Edge，跳过该浏览器。零候选与单审批人用例裁剪真实 GET 成功响应，未以真实组织种子验证这两种人数条件。负责人跳过 UI 还原验收。

## 5. 结论
- 属常规高危变更，按负责人规则默认放行。未发现破坏性操作。
