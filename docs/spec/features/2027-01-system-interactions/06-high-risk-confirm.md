# 高危变更确认

## 1. 命中文件
- 以 main 为基准运行 `bash scripts/check-high-risk.sh main`。身份模块路径命中 `identity/service/IdentityDirectory.java`、`identity/service/IdentityPermissionService.java` 和测试 `identity/service/ProjectBindingAccountsTest.java`。

## 2. 影响面
- 商机人员维护的省分负责人空词候选在资格过滤后、截取 100 条前优先本人。沿用可读、维护、启用、角色及省分校验。无写库、DDL、授权或审批策略变更。

## 3. 可逆与回滚
- 如返回越权账号或影响通用搜索，回退本片提交并重新构建。核对空词、带词及通用关联账号恢复仓库顺序，确认无维护权仍被拒绝。

## 4. 隔离验证实证
- 本地纯 JUnit 使用模拟仓库，`bash scripts/test-compact.sh ./mvnw -q -Dtest=ProjectBindingAccountsTest test` 首次第 101 位本人用例失败，修复后 8 例通过，跳过 0。报告见本地 target/surefire-reports/com.pluto.ndi.identity.service.ProjectBindingAccountsTest.txt。未运行 IT、浏览器或真实数据库验证。

## 5. 结论
- 本后端片属常规高危路径变更，无破坏性操作。合入前由协调方汇总独立 QA 结果并同步 PR 描述。
