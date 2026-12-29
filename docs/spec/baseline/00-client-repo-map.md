# 客户基座与工程约束总览（00-client-repo-map）

## 1. 技术栈与精确版本
| 端别 / 层级 | 框架与核心依赖（含版本号） | 备注 |
| :--- | :--- | :--- |
| 后端 | Java 21、Spring Boot 3.5.16、Spring Modulith 1.4.13、Spring Security、Spring Data JPA、Flyway、MySQL Connector/J、MinIO 9.0.3、Apache POI 5.4.1、OkHttp 5.3.2 | 根 `pom.xml`；Maven Wrapper `./mvnw`；Enforcer 要求 JDK `[21,22)`、Maven `[3.9.0,)` 与依赖收敛；`ddl-auto=validate` |
| 前端 PC | React 19、TypeScript 5.7、Vite 7、React Router 7、TanStack Table 8.21.3、@noble/hashes 2.4.0、Playwright 1.64 | `frontend/`；Node 20.19+ 或 22.12+；无 UI 组件库，原生 CSS |
| 数据库 / 中间件 | MySQL 8.4（本地 Docker 映射 3307）、MinIO（9000 API / 9001 控制台）、Nginx（服务器部署） | 表结构只经 Flyway 演进；对象存储仅存附件，元数据在 MySQL |

## 2. 视觉、布局与公共组件规范
- **主题与布局外壳**：联通格物品牌（红色主色 `#d82735` + 浅色工作台），纯 PC 桌面端。`frontend/src/app/App.tsx` 承载路由、会话与页面外壳，`ModuleNavigation.tsx` 与 `TopbarMessageCenter.tsx` 按权限渲染菜单与顶栏消息入口；`shared/ui/` 为通用展示组件，`features/<域>/` 为业务页面，CSS 位于 `src/styles.css`、`app/shell.css` 及各特性目录。
- **权限体系 / 字典 / 文件上传组件**：
  - 后端按角色维护可配置权限矩阵（`identity_role_permission_config`/`default`/`grant` 表，`RolePermissionController` `/api/v1/admin/role-permissions`、`RolePermissionConfigurationService`），业务接口通过 `RolePermissionService` / `IdentityPermissionService` 实时校验最新授权与组织数据范围；`SESSION` 模式登录时将权限快照写入 `identity_user_session.permission_snapshot` 供 `/api/v1/auth/me` 返回（`LOCAL_ACTOR` 模式实时返回）。
  - 前端经 `shared/auth/permissions.ts` 与 `PermissionContext.tsx` 按 `me.permissions` 控制菜单、路由守卫、按钮及顶栏消息入口（系统管理页 `LOCKED_ADMIN_PAGES` 固定仅 `SYSTEM_ADMIN` 可访问；无权路由经 `firstAccessibleRoute` 回退至 `/workbench` → 首个有权限业务页 → `/account`）。
  - 参考字典由 `/api/v1/projects/reference-data`（及管理员/驾驶舱变体）等接口下发；列表列个性化在 `shared/list-columns/`，通用导入向导在 `shared/imports/`。附件采用 MinIO 预签名直传 + SHA-256 校验（`shared/util/crypto.ts`、`features/projects/ProjectDocuments.tsx`、`features/capabilities/GewuArchiveUpload.tsx`）。
- **宿主容器与兼容性约束**：纯内网 PC 桌面浏览器，`DELIVERY_MODE=offline` 禁止公网 CDN 与外链样式/脚本（pre-commit 机械拦截）；图标为本地 SVG 或内联 data URI；生产同源部署，前端仅请求 `/api`，文件访问经同源代理。`frontend/playwright.config.ts` 仅保留 PC 桌面视口 `1440×1000`（已移除 375×812 `small-screen`），默认跑 Chromium `desktop`，`NDI_E2E_BROWSER_MATRIX=1` 跑 Chrome / Firefox / Edge 三浏览器矩阵。

## 3. 接口契约与隐性拦截器暗坑
- **网关前缀与统一响应体**：业务接口统一前缀 `/api/v1`（`auth`、`admin`、`list-columns`、`record-deletions`、`projects`、`production`、`revenue`、`capability`）；健康检查 `/actuator/health`、`/actuator/info`。成功响应由 Controller 显式返回 `ApiResponse<T>{code:"OK", message, data, requestId, timestamp}`，无全局 `ResponseBodyAdvice`。
- **分页入参 / 出参结构**：入参 `page`（零基）、`size`，列表常配合 `sortField`、`sortDirection` 与多值筛选参数；出参 `PageResponse<T>{items, page, size, totalElements, totalPages}`。
- **错误体与鉴权头**：失败响应为 RFC 7807 `ProblemDetail`，扩展 `code`、`requestId`、`errors[]`（`shared/web/ApiExceptionHandler`、`ProblemDetailFactory`）。`X-Request-Id` 可透传（格式 `[A-Za-z0-9._-]{1,128}`），响应头与日志 MDC 均回写。生产 `NDI_AUTH_MODE=SESSION`：会话 Cookie `ndi_session`（HttpOnly、SameSite=Lax、HTTPS 时 Secure），写请求需 `X-XSRF-TOKEN`，令牌失效错误码 `AUTH_CSRF_INVALID` 时前端自动刷新并重试一次。本地 `local` Profile 默认 `LOCAL_ACTOR`：`X-NDI-Actor-Id` 传账号 UUID，无 CSRF，服务仅绑定 `127.0.0.1`；非 `local` 环境启用 `LOCAL_ACTOR` 会直接启动失败。
- **高危拦截器暗坑**：`SecurityConfig` 默认 `anyRequest().denyAll()`，仅放行健康检查、`/api/v1/auth/mode|csrf|sessions`、`/api/v1/projects/dev/actors`（仅 LOCAL_ACTOR）及 `auth/admin/list-columns/record-deletions/projects/production/revenue/capability` 前缀（需认证）；新增接口若不在已放行前缀下会被拒绝。`SessionAuthenticationFilter` 每次请求重验会话与账号状态（改密/停用即时失效）；`LocalActorAuthenticationFilter`、`SessionAuthenticationFilter` 仅过滤 `/api/`；`RequestCorrelationFilter` 为全局最高优先级。下载/导出接口返回二进制或原始响应，前端使用 `requestBlobAt` 而非 JSON 解包。会话、CSRF、Cookie、身份与迁移 DDL 均属高危变更。

## 4. 数据库命名与审计字段约束
- **表前缀与主键策略**：按模块/职能前缀命名（`project_`、`production_`、`revenue_`、`capability_`、`identity_`、`organization_`、`system_`、`list_column_`、`document_`、`intelligence_`、`gewu_`、`agent_review_*`、`snapshot_*`、`*_import_task/lock`）；主键为 `BINARY(16)` UUID（SQL 用 `UUID_TO_BIN(?)`/`BIN_TO_UUID()`，未启用字节交换，不传第二参数 1），业务编号另设唯一索引。时间字段用 `DATETIME(6)`/`TIMESTAMP(6)`；操作审计写入 `system_audit_event`（`AuditWriter` 以强制事务加入业务事务）。
- **通用审计与逻辑删除字段**：主档单据含 `created_by`、`created_at`、`updated_by`、`updated_at`（部分含 `version_no` 乐观锁）。逻辑删除统一用 `deleted_at`（`TIMESTAMP(6)`/`DATETIME(6)` `NULL`），有唯一约束的表按需配生成列维持唯一性（如 `revenue_entry`、`intelligence_capability` 的 `active_key`/`business_unique_active_key`，`production_plan` 的 `active_slot`，`capability_agent_review` 的活跃合同号生成列，`capability_gewu_deployment` 的 `business_key`；`project_project`、`capability_gewu_device`、`identity_role_permission_grant` 直接按 `deleted_at IS NULL` 过滤）。迁移位于 `src/main/resources/db/migration`（含 Java 迁移 `src/main/java/db/migration/V65`、`V75`），新增迁移前须先核对 `db/migration` 当前最新版本号，严禁跳号或修改已执行迁移。

## 5. 本地启动、端口与种子数据（同步写入 `AGENTS.md`）
- **启动命令与默认端口**：
  - MySQL：`./scripts/start-local-mysql.sh`（`docker/compose.yml`，`127.0.0.1:3307`）
  - MinIO（按需）：`docker compose -f docker/compose.yml up -d minio`（9000/9001）
  - 后端：`./scripts/start-backend.sh` 或 `./mvnw spring-boot:run -Dspring-boot.run.profiles=local`（`127.0.0.1:8080`，健康检查 `/actuator/health`）
  - 前端：`cd frontend && npm run dev` 或 `./scripts/start-frontend.sh`（`0.0.0.0:5173`，代理 `/api` 至 `127.0.0.1:8080`；遵循 `DELIVERY_MODE=offline`，日常启动不执行 `npm ci`）
  - 服务器部署：`deploy/deploy.sh`；HTTPS 默认应用 8080；`DEPLOY_MODE=http` 默认 Web 8088、对象代理 9002
- **本地环境变量与测试账号/种子数据**：`application-local.yml` 默认 `NDI_DATASOURCE_URL=jdbc:mysql://localhost:3307/ndi`、账号 `ndi` / `ndi_local_password`；MinIO 默认 `ndi_minio_admin` / `ndi_minio_local_password`、桶 `ndi-documents`；`ndi.auth.mode=LOCAL_ACTOR`。演示数据：`./scripts/seed-local-project-demo.sh`、`./scripts/seed-local-guangdong.sh`；开发账号选择接口 `GET /api/v1/projects/dev/actors`。生产配置 `application-prod.yml` 全部经 `NDI_*` 环境变量注入，`NDI_AUTH_MODE=SESSION`、`NDI_SECURE_COOKIE=true`（HTTP 部署为 false），首次管理员由 `NDI_BOOTSTRAP_ADMIN_LOGIN/PASSWORD` 提供。
- **部署与数据库迁移边界**：标准发布不复制本地库、不自动执行种子脚本或备份；`deploy/deploy.sh` 切换应用，应用以 `prod` 启动时自动补齐未执行的 Flyway 迁移（含历史数据回填，如 V19/V37/V38/V39/V41）；回退旧 JAR 不会撤销已执行迁移，发布前须独立备份并在隔离库演练。首次管理员仅在不存在可用管理员时初始化，已有管理员密码不被覆盖。
- **双入口与 NAT 端口映射**：`NDI_MINIO_BROWSER_ORIGINS` 登记允许申请签名的页面入口（逗号分隔）。应用默认以内部端点签名并返回桶根相对路径，代理须匹配内部 Host。仅在 `NDI_MINIO_SAME_ORIGIN=false` 时按原入口返回绝对链接；NAT 映射时 `deploy.conf` 的 `PUBLIC_WEB_PORT`/`PUBLIC_FILES_PORT` 填对外端口，`WEB_PORT`/`FILES_PORT` 保持实际监听端口，回滚时 `NDI_MINIO_PUBLIC_ENDPOINT` 与对外文件端口一致；格物驾驶舱代理默认关闭，启用需 `GEWU_ROUTES_CONFIRMED=yes`，额外公网入口用 `GEWU_ADDITIONAL_ORIGINS`（空格分隔，禁止通配）。
- **打包、构建与发布脚本（保留路径，严禁删除或归档）**：`scripts/package-release.sh`（`--verify` 可加跑 Docker 集成测试，产物 `dist/releases/ndi-release-*.tar.gz`）、`deploy/deploy.sh` 与 `deploy/templates|gewu|*.example`、`docker/Dockerfile`、`docker/compose*.yml`、`scripts/start-*.sh`、`scripts/run-project-e2e.sh`、`scripts/restore-backup.sh`、`scripts/check-server-env.sh`、`scripts/release-checksums.mjs`、`scripts/test-*.sh`。详见 `AGENTS.md` 第 5 节。
- **验证命令**：`./mvnw -q test`（单测/架构测试）、`./mvnw -q verify`（含 Testcontainers `*IT`）、`cd frontend && npm run format:check && npm run build`、`./scripts/run-project-e2e.sh`（隔离端口 18080/15173）。

## 6. 客户只读约束与接管冲突项
- **客户参考仓库路径**：`/Users/alexander/work/项目/格物商机管理工具`（旧 FastAPI 系统，只读，严禁修改或整包复制）
- **历史文档冲突与归档索引**：见 `docs/spec/baseline/legacy-docs-map.md`（冷归档原文位于 `docs/legacy/`，日常默认禁读）
- **许可与数据来源提示**：MySQL Connector/J 为 GPLv2（含 Universal FOSS Exception，闭源交付前需核对）；MinIO 服务端为 AGPLv3；地图边界默认取自阿里云 DataV GeoAtlas，对外交付或缓存前需核对授权。完整清单见 `docs/legacy/from-tmp/ndi-java-stack-licenses-2026-11-23.md`。
