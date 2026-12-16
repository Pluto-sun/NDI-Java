# 存量历史文档梳理与归档映射（legacy-docs-map）

- **梳理原则**：代码为唯一真相源（Code > Docs）；有效约束已蒸馏至 `00-client-repo-map.md` 与 `system-map.md`；`docs/legacy/` 为冷归档区，日常 Bot 默认禁读。
- **归档日期**：2026-12-14（初版与 `tmp/` 收口）；所有历史文档均只移动或复制、不删除，保留原文以便回溯。
- **归档位置**：原 `docs/<目录>/...` 对应移动到 `docs/legacy/<目录>/...`；根目录散落文档与 `frontend/README.md` 移入 `docs/legacy/` 根下；`tmp/` 有效历史文档复制至 `docs/legacy/from-tmp/`。

| 原文档路径 | 主题 | 时效评估 | 处置方式 |
| :--- | :--- | :---: | :--- |
| `AGENTS.old.md` | 旧版前端/分层/验证约定 | 部分过时 | 有效约定已合并入 `AGENTS.md` 第 4 节；原文移至 `docs/legacy/AGENTS.old.md` |
| `需求.md` | 零散业务需求草稿（驾驶舱、列表、人员、品牌等） | 零散历史需求 | 原样冷归档至 `docs/legacy/需求.md` |
| `docs/问题总结.md` | 零散需求与规则记录 | 零散历史需求 | 原样冷归档至 `docs/legacy/问题总结.md` |
| `docs/discovery/README.md`、`p0-legacy-inventory.md` | P0 旧系统事实盘点与新旧映射 | 历史调研 | 冷归档至 `docs/legacy/discovery/` |
| `docs/discovery/projects/*.md`（5 个） | 项目管理 P0 规则、决策与参考数据 | 历史调研 | 冷归档至 `docs/legacy/discovery/projects/` |
| `docs/projects/p2-project-management-mvp.md` | P2 首个纵向切片说明 | 过时 | 冷归档至 `docs/legacy/projects/p2-project-management-mvp.md` |
| `docs/roadmap/refactoring-plan.md` | 重构路线图与阶段计划 | 过时 | 冷归档至 `docs/legacy/roadmap/refactoring-plan.md` |
| `docs/troubleshooting/local-database-connection.md` | 本地 3306 端口排障 | 部分过时 | 3307 结论已入 `AGENTS.md`/`00-client-repo-map.md`；原文冷归档至 `docs/legacy/troubleshooting/` |
| `docs/architecture/overview.md` | 架构总览 | 部分过时 | 现态已入 `system-map.md`；原文冷归档至 `docs/legacy/architecture/` |
| `docs/architecture/module-package-convention.md` | 模块包结构约定 | 部分过时 | 分层约定已入 `AGENTS.md`；原文冷归档至 `docs/legacy/architecture/` |
| `docs/architecture/common-api-components.md` | 公共 API 组件边界 | 部分过时 | 响应/错误契约现态已入 `00-client-repo-map.md`；原文冷归档至 `docs/legacy/architecture/` |
| `docs/adr/0001-modular-monolith.md` | 模块化单体 ADR | 有效 | 冷归档至 `docs/legacy/adr/`（决策仍有效） |
| `docs/adr/0002-build-tool-maven.md` | Maven 构建 ADR | 部分过时 | 冷归档至 `docs/legacy/adr/`（构建工具决策有效，插件/打包细节过时） |
| `docs/adr/0003-reporting-and-document-storage-boundaries.md` | 报表与对象存储边界 ADR | 有效 | 冷归档至 `docs/legacy/adr/` |
| `frontend/README.md` | 前端旧说明 | 过时 | 开发命令已蒸馏；原文冷归档至 `docs/legacy/frontend-README.md` |
| `README.md` | 项目根说明 | 部分过时 | 保留原位（仓库入口）；启动/打包结论已蒸馏，冲突见下第 9 项 |
| `docs/README.md` | 文档索引 | 更新 | 保留原位，补充 `spec/` 与 `legacy/` 索引 |
| `tmp/` 部署、运维、排障、代理、许可与评估记录（25 篇，含 `centos7-*`、`ip-http-*`、`nginx-deployment-*`、`server-*-2026-10-23`、`minio-*`、`local-*`、`dual-entry-file-access-*`、`public-upload-nat-fix-*`、`gewu-*`、`production-database-deployment-behavior-*`、`package-release-format-fix-*`、`java-rest-api-assessment.md`、`ndi-java-stack-licenses-*`、`sqlbot-*`、`revenue-cleanup-native-mysql-*`、`revenue-conflict-cleanup-*`） | 部署与运维历史 | 部分过时 | 有效结论已蒸馏入 `00-client-repo-map.md`；原文复制至 `docs/legacy/from-tmp/` |
| `tmp/` 业务规则与需求分析（26 篇，含 `平台功能架构-XMind.md`、`industrial-platform-work-summary-*`、`admin-import-and-production-plan-requirements-*`、`revenue-management-requirements-*`、`revenue-sample-field-analysis-*`、`revenue-design-questions-*`、`revenue-*-uniqueness-*`、`revenue-required-fields-*`、`revenue-optional-identifiers-*`、`revenue-clause-signature-normalization-*`、`revenue-import-recognition-rules-*`、`revenue-import-and-filtered-deletion-*`、`revenue-empty-value-display-*`、`project-design-change-analysis-*`、`project-management-*`、`wangwu-capability-cockpit-*`、`live-agent-*`、`development-agent-status-options.md`、`production-plan-split-amounts-*`、`project-collaboration-province-*`、`municipality-districts-*`、`next-slices-*`） | 业务规则与需求演进 | 已由代码/新基线覆盖 | 全文复制至 `docs/legacy/from-tmp/` |
| `tmp/product-manual-2026-11-19/content.txt`、`tmp/gewu-proxy-tests-2026-12-05/README.md`、`tmp/wangwu-cockpit-figma-2026-12-07/design-progress.md` | 产品手册正文、代理诊断说明、设计接续 | 历史参考 | 复制并重命名为 `docs/legacy/from-tmp/{product-manual-2026-11-19-content.md,gewu-proxy-tests-README.md,wangwu-cockpit-figma-design-progress-2026-12-07.md}`；对应二进制不归档 |
| `tmp/` 其余根目录 `*.md`（约 132 篇实施、验收、提示词与切片记录） | 一次性工作记录 | 已被代码与基线覆盖 | 未归档，建议删除（见负责人 `tmp/` 处置清单） |
| `tmp/` 其余文件（135 个日志、57 个验收/试跑目录、8 个构建副本、runtime JAR/发布包/截图/业务数据备份等） | 临时产物与业务数据 | 无用或覆盖 | 未归档，建议删除（业务数据备份严禁入库） |

## 旧文档与代码冲突清单（均以代码为准，交负责人确认）
1. `AGENTS.old.md` 要求验证后推送授权分支；`.orca-profile` 现为 `MERGE_MODE="pr"`（注：其纯 PC、不测手机竖屏约定现已与 `frontend/playwright.config.ts` 移除 375×812 `small-screen` 后的现状一致）。
2. `frontend/README.md` 称仅承载项目管理模块；实际已有排产、计收、能力指标、审批与系统管理页面。
3. `docs/architecture/overview.md` 称安全仅暴露健康检查；实际已开放会话认证及 `auth`/`admin`/`list-columns`/`record-deletions`/`projects`/`production`/`revenue`/`capability` 前缀。
4. `docs/architecture/common-api-components.md` 称认证尚未落地；实际 `identity` 已完整实现会话/CSRF/本地身份，并落地可配置角色权限矩阵与登录会话权限快照。
5. `docs/architecture/module-package-convention.md` 称 `identity`/`organization` 仅有 Domain/Repository/Service；实际已有 `config`/`controller`/`mapper`/`dto`/`util`。
6. `docs/adr/0002-build-tool-maven.md` 列 Spotless/Checkstyle 与容器镜像打包；`pom.xml` 未配置 Spotless/Checkstyle，发布走 `scripts/package-release.sh` 生成 tar 包，`docker/Dockerfile` 仅供本地镜像。
7. `docs/projects/p2-project-management-mvp.md`、`docs/roadmap/refactoring-plan.md` 停留在"仅两个项目接口、模块待实施"；实际已有完整多模块接口/页面及持续演进的 Flyway 迁移（最新版本号以 `src/main/resources/db/migration/` 为准）。
8. `docs/troubleshooting/local-database-connection.md` 以 3306 旧端口冲突为主线；代码默认已改为 3307。
9. 根 `README.md` 仍将前端描述为项目管理切片；实际前端已覆盖四大业务域与系统管理。
