# 客户基座与工程约束总览（00-client-repo-map）

## 1. 技术栈与精确版本
| 端别 / 层级 | 框架与核心依赖（含版本号） | 备注 |
| :--- | :--- | :--- |
| 后端 | Java 21、Spring Boot 3.5.16、Spring Modulith 1.4.13、Spring Security、Spring Data JPA、Flyway、MySQL Connector/J、MinIO 9.0.3、Apache POI 5.4.1、OkHttp 5.3.2 | 根 `pom.xml`；Maven Wrapper `./mvnw`；Enforcer 要求 JDK `[21,22)`、Maven `[3.9.0,)` 与依赖收敛；`ddl-auto=validate` |
| 前端 PC | React 19、TypeScript 5.7、Vite 7、React Router 7、TanStack Table 8.21.3、@noble/hashes 2.4.0、Playwright 1.64 | `frontend/`；Node 20.19+ 或 22.12+；无 UI 组件库，原生 CSS |
| 数据库 / 中间件 | MySQL 8.4（本地 Docker 映射 3307）、MinIO（9000 API / 9001 控制台）、Nginx（服务器部署） | 表结构只经 Flyway 演进；对象存储仅存附件，元数据在 MySQL |

## 2. 视觉、布局与公共组件规范
- **主题与布局外壳**：联通格物品牌（红色主色 `#d82735` + 浅色工作台），PC 优先。`frontend/src/app/App.tsx` 承载路由、会话与页面外壳；`shared/ui/` 为通用展示组件，`features/<域>/` 为业务页面，CSS 位于 `src/styles.css`、`app/shell.css` 及各特性目录。
- **权限指令 / 字典 / 文件上传组件**：无前端权限指令；菜单与按钮按 `me.roleCodes` 及后端返回的数据范围控制。参考字典由 `/api/v1/projects/reference-data` 等接口下发。列表列个性化在 `shared/list-columns/`，通用导入向导在 `shared/imports/`。附件采用 MinIO 预签名直传 + SHA-256 校验（`shared/util/crypto.ts`、`features/projects/ProjectDocuments.tsx`、`features/capabilities/GewuArchiveUpload.tsx`）。
- **宿主容器与兼容性约束**：内网 PC 浏览器，`DELIVERY_MODE=offline` 禁止公网 CDN 与外链样式/脚本（pre-commit 机械拦截）；图标为本地 SVG 或内联 data URI；生产同源部署，前端仅请求 `/api`，文件访问经同源代理。Playwright 同时配置 1440×1000 与 375×812 视口。

## 3. 接口契约与隐性拦截器暗坑
- **网关前缀与统一响应体**：业务接口统一前缀 `/api/v1`（`auth`、`admin`、`list-columns`、`projects`、`production`、`revenue`、`capability`）；健康检查 `/actuator/health`、`/actuator/info`。成功响应由 Controller 显式返回 `ApiResponse<T>{code:"OK", message, data, requestId, timestamp}`，无全局 `ResponseBodyAdvice`。
- **分页入参 / 出参结构**：入参 `page`（零基）、`size`，列表常配合 `sortField`、`sortDirection` 与多值筛选参数；出参 `PageResponse<T>{items, page, size, totalElements, totalPages}`。
- **错误体与鉴权头**：失败响应为 RFC 7807 `ProblemDetail`，扩展 `code`、`requestId`、`errors[]`（`shared/web/ApiExceptionHandler`、`ProblemDetailFactory`）。`X-Request-Id` 可透传（格式 `[A-Za-z0-9._-]{1,128}`），响应头与日志 MDC 均回写。生产 `NDI_AUTH_MODE=SESSION`：会话 Cookie `ndi_session`（HttpOnly、SameSite=Lax、HTTPS 时 Secure），写请求需 `X-XSRF-TOKEN`，令牌失效错误码 `AUTH_CSRF_INVALID` 时前端自动刷新并重试一次。本地 `local` Profile 默认 `LOCAL_ACTOR`：`X-NDI-Actor-Id` 传账号 UUID，无 CSRF，服务仅绑定 `127.0.0.1`；非 `local` 环境启用 `LOCAL_ACTOR` 会直接启动失败。
- **高危拦截器暗坑**：`SecurityConfig` 默认 `anyRequest().denyAll()`，仅放行健康检查、`/api/v1/auth/mode|csrf|sessions`、`/api/v1/projects/dev/actors`（仅 LOCAL_ACTOR）及 `auth/admin/list-columns/projects/production/revenue/capability` 前缀（需认证）；新增接口若不在已放行前缀下会被拒绝。`SessionAuthenticationFilter` 每次请求重验会话与账号状态（改密/停用即时失效）；`LocalActorAuthenticationFilter`、`SessionAuthenticationFilter` 仅过滤 `/api/`；`RequestCorrelationFilter` 为全局最高优先级。下载/导出接口返回二进制或原始响应，前端使用 `requestBlobAt` 而非 JSON 解包。会话、CSRF、Cookie、身份与迁移 DDL 均属高危变更。

## 4. 数据库命名与审计字段约束
- **表前缀与主键策略**：按模块/职能前缀命名（`project_`、`production_`、`revenue_`、`capability_`、`identity_`、`organization_`、`system_`、`list_column_`、`document_`、`intelligence_`、`gewu_`、`agent_review_*`、`snapshot_*`、`*_import_task/lock`）；主键为 `BINARY(16)` UUID（SQL 用 `UUID_TO_BIN(?)`/`BIN_TO_UUID()`，未启用字节交换，不传第二参数 1），业务编号另设唯一索引。时间字段用 `DATETIME(6)`/`TIMESTAMP(6)`；操作审计写入 `system_audit_event`（`AuditWriter` 以强制事务加入业务事务）。
- **通用审计与逻辑删除字段**：主档单据含 `created_by`、`created_at`、`updated_by`、`updated_at`（部分含 `version_no` 乐观锁）。逻辑删除统一用 `deleted_at TIMESTAMP(6) NULL`，有唯一约束的表常配生成列 `active_key = IF(deleted_at IS NULL, 1, NULL)` 维持唯一性（见 `project_project`、`revenue_entry`、`intelligence_capability`、`capability_agent_review`、`production_plan`）。迁移位于 `src/main/resources/db/migration`（含 Java 迁移 `src/main/java/db/migration/V65`、`V75`，SQL 现至 V79）。

## 5. 本地启动、端口与种子数据（同步写入 `AGENTS.md`）
- **启动命令与默认端口**：
  - MySQL：`./scripts/start-local-mysql.sh`（`docker/compose.yml`，`127.0.0.1:3307`）
  - MinIO（按需）：`docker compose -f docker/compose.yml up -d minio`（9000/9001）
  - 后端：`./scripts/start-backend.sh` 或 `./mvnw spring-boot:run -Dspring-boot.run.profiles=local`（`127.0.0.1:8080`，健康检查 `/actuator/health`）
  - 前端：`cd frontend && npm ci && npm run dev` 或 `./scripts/start-frontend.sh`（`0.0.0.0:5173`，代理 `/api` 至 `127.0.0.1:8080`）
  - 服务器部署：`deploy/deploy.sh`；HTTPS 默认应用 8080；`DEPLOY_MODE=http` 默认 Web 8088、对象代理 9002
- **本地环境变量与测试账号/种子数据**：`application-local.yml` 默认 `NDI_DATASOURCE_URL=jdbc:mysql://localhost:3307/ndi`、账号 `ndi` / `ndi_local_password`；MinIO 默认 `ndi_minio_admin` / `ndi_minio_local_password`、桶 `ndi-documents`；`ndi.auth.mode=LOCAL_ACTOR`。演示数据：`./scripts/seed-local-project-demo.sh`、`./scripts/seed-local-guangdong.sh`；开发账号选择接口 `GET /api/v1/projects/dev/actors`。生产配置 `application-prod.yml` 全部经 `NDI_*` 环境变量注入，`NDI_AUTH_MODE=SESSION`、`NDI_SECURE_COOKIE=true`（HTTP 部署为 false），首次管理员由 `NDI_BOOTSTRAP_ADMIN_LOGIN/PASSWORD` 提供。
- **部署与数据库迁移边界**：标准发布不复制本地库、不自动执行种子脚本或备份；`deploy/deploy.sh` 切换应用，应用以 `prod` 启动时自动补齐未执行的 Flyway 迁移（含历史数据回填，如 V19/V37/V38/V39/V41）；回退旧 JAR 不会撤销已执行迁移，发布前须独立备份并在隔离库演练。首次管理员仅在不存在可用管理员时初始化，已有管理员密码不被覆盖。
- **双入口与 NAT 端口映射**：`NDI_MINIO_BROWSER_ORIGINS` 登记允许同源文件代理的页面入口（逗号分隔，每个入口独立签名）；NAT 映射时 `deploy.conf` 的 `PUBLIC_WEB_PORT`/`PUBLIC_FILES_PORT` 填对外端口，`WEB_PORT`/`FILES_PORT` 保持实际监听端口，`application.env` 的 `NDI_MINIO_PUBLIC_ENDPOINT` 与对外文件端口一致；格物驾驶舱代理默认关闭，启用需 `GEWU_ROUTES_CONFIRMED=yes`，额外公网入口用 `GEWU_ADDITIONAL_ORIGINS`（空格分隔，禁止通配）。
- **打包、构建与发布脚本（保留路径，严禁删除或归档）**：`scripts/package-release.sh`（`--verify` 可加跑 Docker 集成测试，产物 `dist/releases/ndi-release-*.tar.gz`）、`deploy/deploy.sh` 与 `deploy/templates|gewu|*.example`、`docker/Dockerfile`、`docker/compose*.yml`、`scripts/start-*.sh`、`scripts/run-project-e2e.sh`、`scripts/restore-backup.sh`、`scripts/check-server-env.sh`、`scripts/release-checksums.mjs`、`scripts/test-*.sh`。详见 `AGENTS.md` 第 5 节。
- **验证命令**：`./mvnw -q test`（单测/架构测试）、`./mvnw -q verify`（含 Testcontainers `*IT`）、`cd frontend && npm run format:check && npm run build`、`./scripts/run-project-e2e.sh`（隔离端口 18080/15173）。

## 6. 客户只读约束与接管冲突项
- **客户参考仓库路径**：`/Users/alexander/work/项目/格物商机管理工具`（旧 FastAPI 系统，只读，严禁修改或整包复制）
- **旧文档与真实代码冲突清单**（以代码为准；原文均已冷归档至 `docs/legacy/`）：
  1. 旧版 `AGENTS.old.md` 要求验证后推送授权分支并核对远端；当前 `.orca-profile` 为 `MERGE_MODE="pr"`，推送/合并按 PR 流程与负责人授权执行。
  2. 旧版 `AGENTS.old.md` 称系统仅 PC、不要求手机竖屏测试；`frontend/playwright.config.ts` 实际含 375×812 `small-screen` 项目，代码保留该窄屏回归项。
  3. `frontend/README.md` 称前端只承载项目管理模块；实际已包含项目、排产、计收、能力指标、审批消息与系统管理页面。
  4. `docs/architecture/overview.md` 称安全默认拒绝全部业务请求仅暴露健康检查；实际已开放会话认证及 `auth/admin/list-columns/projects/production/revenue/capability` 前缀。
  5. `docs/architecture/common-api-components.md` 称认证模块尚未落地；实际 `identity` 已实现会话 Cookie、CSRF、登录/改密/改登录名与本地身份模式。
  6. `docs/architecture/module-package-convention.md` 称 `identity`、`organization` 仅有 Domain/Repository/Service；实际已含 `config`、`controller`、`mapper`、`util`。
  7. `docs/adr/0002-build-tool-maven.md` 列 Spotless、Checkstyle 与容器镜像打包；`pom.xml` 实际为 Enforcer + Surefire + Failsafe + JaCoCo，发布产物为 JAR + 静态前端 tar 包，`docker/Dockerfile` 仅用于本地镜像。
  8. `docs/projects/p2-project-management-mvp.md` 与 `docs/roadmap/refactoring-plan.md` 称仅有两个项目接口、各模块仍在规划；实际已有 79 个版本迁移、40+ Controller 及完整前端。
  9. `docs/troubleshooting/local-database-connection.md` 描述 3306 旧端口冲突；`application-local.yml` 与 Compose 默认已为 3307。
  10. 根 `README.md` 仍以"项目管理前端切片"描述前端现状，且部分部署细节链接指向 `tmp/`；启动与打包结论以本文件与 `AGENTS.md` 为准。
- **许可与数据来源提示**：MySQL Connector/J 为 GPLv2（含 Universal FOSS Exception，闭源交付前需核对）；MinIO 服务端为 AGPLv3；地图边界默认取自阿里云 DataV GeoAtlas，对外交付或缓存前需核对授权。完整清单见 `docs/legacy/from-tmp/ndi-java-stack-licenses-2026-11-23.md`。
