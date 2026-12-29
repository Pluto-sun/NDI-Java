# 测试验收报告（05-qa-report）

- **测试轮次**：第 1 轮（Stage 1 门禁/静态 + Stage 2A 官方 E2E + Stage 2B 专项黑盒与矮屏审图）
- **冻结 HEAD SHA**：`4aee9580a7307d3efc7790a1a0bc57f674af9f15`（分支 `feat/2026-12-feedback-box`）
- **验收结论**：**【验收通过】**（P0=0，P1=0；合入前须完成高危变更审批）
- **高危初筛回执**（`bash scripts/check-high-risk.sh` 原样输出）：
  `HIGH_RISK=YES | 命中: DDL:docs/spec/features/2026-12-feedback-box/03-schema.sql, DDL:src/main/resources/db/migration/V8__system_feedback.sql, AUTH/SEC:frontend/e2e/admin-permissions-columns-product-filter.spec.ts, AUTH/SEC:frontend/e2e/permission-coverage.unit.mts, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityPermissionService.java, AUTH/SEC:src/main/java/com/pluto/ndi/identity/service/IdentityProfileService.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SecurityConfig.java, AUTH/SEC:src/main/java/com/pluto/ndi/shared/security/SystemAdminAccess.java, AUTH/SEC:src/test/java/com/pluto/ndi/integration/IdentityAdministrationScenarios.java, SQL_KEYWORD:DDL变更`
- **本地证据目录（不入 Git）**：
  - 汇总与拼图：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-feedback-box/qa-artifacts/`（含 `collage-2x2.png` 及 4 张原图）
  - Stage 1 报告：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-feedback-box/qa-stage1/report.md`
  - Stage 2A 报告：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/stage-2a-e2e-report.md`
  - Stage 2B 探针运行记录：`/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/verify-ndi-java/run-LTu1rMuJ`

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | `verify-gate.sh admin,shared --impact permission,shell` 全绿（后端单测 399/399、集测 469/469、前端纯测 110/110、format & build 通过，退出码 0）。 |
| 端到端 E2E（PC） | PASS | Stage 2A 官方 E2E 17/17 通过（LOCAL_ACTOR 5 条 `run-P5cB9ZPi`、SESSION 11 条 `run-KBOdWSaU`、Firefox 跨浏览器 1 条 `run-rzMGbdJL`）；Stage 2B 专项黑盒探针全绿（`run-LTu1rMuJ`，零 console/page/异常 HTTP 报错）。 |
| 视觉与矮屏布局（无 `01b-ui-spec.md`） | PASS | `collage-2x2.png` 人工审图通过：1440×850 与 1280×720 满页 14 行最小行高 78px 无压扁、横纵滚动与右侧固定操作列正常、用户与详情抽屉长 URL/UA 自动换行无遮挡。 |
| 交付合规（`DELIVERY_MODE=offline`） | PASS | 源码 diff 零公网 CDN/外链资源命中；全部验证均在隔离 tmpfs MySQL/MinIO 与独立端口完成，未触碰日常开发库。 |

## 2. 按 AC 验收证据摘要（AC-01 ~ AC-08）
| 验收项 | 结论 | 实测证据（Stage 1 + Stage 2A + Stage 2B） |
| :--- | :---: | :--- |
| `AC-01` 全局入口与无跳转抽屉 | PASS | 剥离 `CITY_REPORTER` 消息与审批权限后，顶栏无消息铃铛但 `feedback-box-open` 仍可见；点击打开抽屉期间 URL 保持不变（`run-LTu1rMuJ`、`1-user-drawer.png`）。 |
| `AC-02` 表单上传与边界防连点 | PASS | 实测去空白 4 字与 2001 字拦截提示 `5～2000`、5 字合法提交、拖拽 WebP 与剪贴板粘贴 JPEG 双图上传、延时 250ms 连续点击仅发出 1 次 POST（`run-LTu1rMuJ`、`FeedbackRulesTest`）。 |
| `AC-03` 来源路径与 UA 静默截断 | PASS | 320+ 字 URL 与 600+ 字自定义 UA 提交成功返回 201，管理端详情验证 `pagePath` 截断为 255 字符、`userAgent` 截断为 512 字符（`run-LTu1rMuJ`、`4-admin-detail.png`）。 |
| `AC-04` 本人隔离与跨省防越权 | PASS | 实测甲省与乙省两名普通用户互访列表、详情、图片下载均被拒（403/404）；`DocumentService` 封禁裸调 `FEEDBACK_IMAGE`（`run-LTu1rMuJ`、`DocumentServiceTest`、`feedback.spec.ts`）。 |
| `AC-05` 管理员专属与非管 403 | PASS | 普通账号直接调用 `PATCH`/`DELETE /api/v1/admin/feedback/{id}` 均返回 403，访问 `/admin/feedback` 自动回退且菜单隐藏；权限矩阵锁定 12 项通过（`run-LTu1rMuJ`、`run-P5cB9ZPi`）。 |
| `AC-06` 组合筛选与大图预览 | PASS | 实测关键词含 `%_筛选` + 状态 `待处理`/`评估中` + 类型 `功能建议` + 当日上海时区日期区间组合筛选精准命中；点击图片数触发大图预览并支持 Esc 关闭（`run-LTu1rMuJ`）。 |
| `AC-07` 行内切换与 409 乐观锁 | PASS | 实测行内状态切换期间下拉框锁定防连点；行内 409 冲突自动刷新回滚为最新状态；详情抽屉 409 冲突刷新最新状态且保留未提交回复并可再次保存成功（`run-LTu1rMuJ`、`4-admin-detail.png`、`feedback.spec.ts`）。 |
| `AC-08` 软删清理与备份口径 | PASS | 实测管理员删除后提交人列表消失、用户/管理双端图片下载均被拒；`DocumentServiceTest` 验证提交后清理及故障仅记 WARN 不回滚；`BackupArchiveIT` 验证仅排除 `DELETED` 附件、保留活跃附件。 |

## 3. 未覆盖项与豁免说明
- **本机 Edge 浏览器矩阵**：本机未安装 Edge，已按要求豁免（已完成 Chromium + Firefox 桌面端验证）。
- **真实 MinIO 断网故障注入**：删除后对象清理失败仅记 WARN 不回滚已由后端单测（`DocumentServiceTest`）覆盖，未在真实运行容器断网条件下做 E2E 故障注入。
- **含活跃附件整包恢复演练**：`BackupArchiveIT` 已验证备份清单与对象归档口径，完整 `restore-backup.sh` 整包恢复演练与 `package-release.sh --verify` 留交发版终审阶段。
- **非直接影响域全量 E2E**：本次 E2E 聚焦本需求与权限/导航/会话直接关联套件（17 条），其余 238 条跨业务域 E2E 交由 CI 流水线全量兜底。

## 4. 当前未关闭缺陷清单（P0/P1 阻断合入）
- **P0（阻断）**：无。
- **P1（严重）**：无。
- **P2（观察/后续优化项，不阻断合入）**：
  1. `[流程/文档]` `docs/spec/features/2026-12-feedback-box/04-dev-tasks.md` 中 `SLICE-01`/`SLICE-02` 勾选状态待终验后由协调/开发同步。
  2. `[高危审批]` `HIGH_RISK=YES` 命中 DDL 与 AUTH/SEC 路径，合入前须按全局规范完成高危变更审批。
  3. `[视觉/布局]` `/admin/feedback` 表格在含超长路径/内容时因 `scroll={{ x: 'max-content' }}` 横向 `scrollWidth` 达约 2898px；右侧固定操作列与横向滚动均可用，无遮挡或压扁，后续可按需收敛单列最大宽度。

## 5. 本轮已关闭历史缺陷（每条 1 行）
- （无）
