# 高危变更确认

## 1. 命中文件
- `bash scripts/check-high-risk.sh main` 返回 `HIGH_RISK=YES | 命中: AUTH/SEC:frontend/src/features/admin/operationLogs/LogFilters.tsx`。
- 文件名匹配 filter，实际仅扩充关键字输入框提示。

## 2. 影响面
- 操作日志列表、详情和 CSV 仍实时校验 SYSTEM_ADMIN。当前业务详情按访问者的业务权限和组织范围逐条回查，裁剪无权或已删除的记录。
- 不改写历史审计原文，无迁移、回填或破坏性数据操作，未放宽鉴权或隔离。

## 3. 可逆与回滚
- 如发生越权、误关联或导出异常，回退本次前后端至上一稳定版本，无需回滚数据库。
- 复核管理员查询、详情和导出，确认非管理员三接口仍返回 403，核对历史审计原文。

## 4. 隔离验证实证
- QA 冻结 `e3990e2763fe5e76efea097f55e135815ce941ea`，MySQL 和 MinIO 使用独立 tmpfs，Chrome、Firefox 桌面 1440×850。
- `NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh operation-logs.spec.ts --project=chrome --project=firefox`，LOCAL_ACTOR 8/8 通过。追加环境变量 `NDI_E2E_SKIP_BUILD=1 NDI_E2E_AUTH_MODE=SESSION` 后 2/2 通过，非管理员三接口均 403。
- 真实软删、意见回查和批量删除裁剪通过。Edge 未安装，同号复用与混合批次造数失败，未完成黑盒验证。
- 详见同目录 `05-qa-report.md` 及主仓 `.orca-artifacts/2027-01-audit-lookup/qa-artifacts/stage2-e2e.md`。

## 5. 结论
- 按 AGENTS.md 第 7 节常规 AUTH/SEC 变更放行，QA 无 P0/P1。
