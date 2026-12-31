# 高危变更确认

## 1. 命中文件
- 基准 004d51c，执行 `bash scripts/check-high-risk.sh main` 命中 `scripts/check-migrations.py` 文件名及 `scripts/test_governance.py` 的 DDL 测试文本。

## 2. 影响面
- 应用及测试允许 Flyway 补跑低版本。CI 冻结历史迁移，检查新增版本。无生产 DDL、业务数据和权限变更，未触及破坏性红线。

## 3. 可逆与回滚
- 可通过回退本次 PR 恢复原配置和门禁，复跑单测及迁移校验。若后续已有乱序迁移落库，先核对各库历史与待执行版本，保留已执行脚本，按需新增前向修复。关闭开关不会撤销已执行 SQL。

## 4. 隔离验证实证
- MySQL 8.4 自动删除容器、512 MiB tmpfs，Flyway 先执行 V1–V9，再执行 202612312359 和 202612312358，11 条成功，validate 通过，重跑 0 条。临时 SQL 与容器已清理。
- `./mvnw -q test` 416 项通过，治理脚本 3 项、门禁回归 18 项通过。主仓 .orca-artifacts/2026-12-flyway-and-merge-governance/ 留存日志。未验证生产环境。

## 5. 结论
- 常规高危放行。表名交集基于静态 SQL，动态拼接和真实迁移依赖需人工判断。
