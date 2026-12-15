# 项目全局工程规范（AGENTS.md）

> 本文件为全项目唯一全局红线真相源，所有 Bot 必须遵守（各角色 `SOUL.md` 不再重复声明）。

## 1. 项目元配置（与 `.orca-profile` 保持同步）
- **工作基准分支 (`BASE_BRANCH`)**：`main`（严禁触碰此分支之外的分支，尤其是客户原生 `master`）
- **合并模式 (`MERGE_MODE`)**：`pr`（`pr` | `local` | `manual_only`）
- **交付模式 (`DELIVERY_MODE`)**：`offline`（`offline` 启用零公网 CDN 门禁 | `online` 常规模式）
- **高危变更路径正则 (`HIGH_RISK_PATHS`)**：`auth|security|permission|interceptor|login|jwt|crypto|rbac|oauth|shiro|filter|session|cookie|csrf|identity`

## 2. 本地启动与静默测试（已按代码验真）
- **技术栈**：Java 21 + Spring Boot 3.5.16 + Spring Modulith 1.4.13 + Spring Security + Spring Data JPA（`ddl-auto=validate`）+ Flyway + MySQL 8.4 + MinIO；前端 React 19 + TypeScript 5.7 + Vite 7 + React Router 7 + TanStack Table 8 + Playwright 1.64（Node 20.19+ / 22.12+）。
- **后端启动**：`./scripts/start-backend.sh`（等价 `./mvnw spring-boot:run -Dspring-boot.run.profiles=local`），默认 `127.0.0.1:8080`。依赖本地 MySQL `127.0.0.1:3307`（先执行 `./scripts/start-local-mysql.sh`）；附件功能需要 MinIO（`docker compose -f docker/compose.yml up -d minio`，9000/9001）。
- **前端启动**：`cd frontend && npm ci && npm run dev`（或 `./scripts/start-frontend.sh`），默认 `0.0.0.0:5173`，Vite 将 `/api` 代理至 `127.0.0.1:8080`。
- **静默测试命令**：
  - 后端单测/架构测试：`./mvnw -q test`（指定用例：`./mvnw -q -Dtest=XxxTest test`）
  - 后端完整验证（含 Testcontainers MySQL 集成测试 `*IT`，需 Docker）：`./mvnw -q verify`
  - 前端格式与构建：`cd frontend && npm run format:check && npm run build`
  - 浏览器 E2E（独立验收库与端口 18080/15173）：`./scripts/run-project-e2e.sh`
- **客户只读参考目录**：`/Users/alexander/work/项目/格物商机管理工具`（旧系统只读参考，严禁修改或整包复制）

## 3. 五条全局铁律
1. **人类日志绝对禁读**：严禁读取、搜索或分析 `docs/CHANGELOG_HUMAN_ONLY.md`。写入只能调用 `bash scripts/append-changelog.sh`。
2. **冷热隔离禁读**：已合入历史 `docs/spec/features/` 与存量冷归档 `docs/legacy/` 默认禁读；核实现状请查 `docs/spec/baseline/system-map.md` 并直接读真实源码。
3. **模板与机械门禁**：所有规格文档须复制 `docs/spec/_templates/` 对应模板填写，受 `.githooks/pre-commit` 与 `scripts/check-doc-budget.sh` 校验；`system-map.md` 超 200 行拆为一级总索引 + `baseline/domains/<域>.md`。
4. **Git Worktree 与参考库红线**：严禁越出当前分配的 Worktree 改动主工作区；严禁 `git stash`、`git push --force`；客户参考目录绝对只读，严禁修改或整包复制。
5. **证据零入库与离线合规**：UI 截图与 QA 证据统一写入主仓库 `<主仓库>/.orca-artifacts/<需求代号>/`（已 `.gitignore`，不进 Git）；`DELIVERY_MODE=offline` 时严禁引入任何公网 CDN 资源。

## 4. 工程代码规范（已按代码验真）
- **后端分层**：按 `config`、`controller`、`domain`、`mapper`、`service`、`util` 分层，`repository` 为 JPA 补充层；注释除专有名词外使用中文。跨模块访问受 Spring Modulith 约束，只能使用对方 `service` 公开契约或已发布领域事件，禁止引用其他模块 `domain.entity`、`repository`、`mapper`。
-  **数据访问双轨边界（新老划断）**：实体生命周期 CRUD、状态机与强关联对象统一走 `repository/`（Spring Data JPA）；复杂多表报表、宽表统计与批量导入统一走 `mapper/`（`JdbcTemplate` / `NamedParameterJdbcTemplate`）。`mapper/` 内仅放数据访问类，严禁混入纯对象转换器或 JPA `Specification`。
- **Controller 洁净度**：新增或重构接口时，`*Request` / `*Response` 统一放入 `controller/dto/`，`controller/` 根目录仅放 `*Controller.java`（已有 `projects/controller/` 暂不批量迁移）。
- **禁止扁平堆积**：在 `capabilities/` 下新增能力时，必须建立独立子域目录（`capabilities/<域>/{controller,service,mapper,domain}`），严禁继续向 `capabilities/` 根目录直接放文件。
- **单文件膨胀红线**：后续需求触及超过 500 行的 `Service` / `Mapper`（如 `ProjectImportService`、`RevenueMapper`）时，架构师在 `04-dev-tasks.md` 拆单时须先按子职责拆分再加功能，禁止继续往上帝类里追加代码。
- **前端分层**：`app/`（路由与会话外壳）、`features/<域>/`（业务页面）、`shared/`（HTTP 封装与公共组件）；沿用现有视觉风格（联通格物红色主题 + 浅色工作台）。
- **端别约束**：仅面向 PC 桌面端，不要求手机竖屏适配。
- **特殊约定**：SQLBot 试点副本独立维护，不与其他代码混改。
- **前端分层**：`app/`（路由与会话外壳）、`features/<域>/`（业务页面）、`shared/`（HTTP 封装与公共组件）；沿用现有视觉风格（联通格物红色主题 + 浅色工作台）。
- **端别约束**：仅面向 PC 桌面端，不要求手机竖屏适配。
- **特殊约定**：SQLBot 试点副本独立维护，不与其他代码混改。

## 5. 打包、构建与发布脚本（必须保留，严禁删除或移入 `docs/legacy/`）
- **一键交付打包**：`bash scripts/package-release.sh [--verify]`。在隔离临时目录构建前后端，产物输出到 `dist/releases/ndi-release-*.tar.gz`；`--verify` 额外执行需 Docker 的完整后端验证。内部使用 `-Prelease` 打包 JAR（排除 `application-local.yml`）并调用 `scripts/release-checksums.mjs`。
- **服务器部署**：`deploy/deploy.sh`（`--init-config` / `--check` / `--deploy`），配合 `deploy/templates/*`、`deploy/gewu/*`、`deploy/deploy.conf.example`、`deploy/application.env.example`、`deploy/minio-*.example`。HTTPS 模式 Java 应用默认 8080；`DEPLOY_MODE=http` 默认 Web 8088、对象代理 9002。
- **容器与本地编排**：`docker/Dockerfile`（仅本地镜像构建，`docker build -f docker/Dockerfile -t ndi:local .`）、`docker/compose.yml`（MySQL 3307、MinIO 9000/9001）、`docker/compose.e2e.yml`、`docker/compose.restore.yml`。
- **启动/种子/验证辅助脚本**：`scripts/start-backend.sh`、`scripts/start-frontend.sh`、`scripts/start-local-mysql.sh`、`scripts/start-local-minio.sh`、`scripts/seed-local-project-demo.sh`、`scripts/seed-local-guangdong.sh`、`scripts/restore-backup.sh`、`scripts/run-project-e2e.sh`、`scripts/test-release-smoke.sh`、`scripts/check-server-env.sh`、`scripts/append-changelog.sh`、`scripts/check-doc-budget.sh`、`scripts/check-high-risk.sh`。
- **CI 门禁**：`.github/workflows/ci.yml` 执行后端 `./mvnw --batch-mode verify` 与前端 `npm ci`、`npm run format:check`、`npm run build`。

## 6. `verify-<app>` 验证底座前置设定（已与负责人确认）
- **核心验证底座**：以 `scripts/run-project-e2e.sh`（隔离端口 `18080/15173`）为主；`scripts/package-release.sh --verify` 过重，不纳入日常 `verify-<app>`，仅留给阶段四 `@私有化交付运维` 发版终审。
- **浏览器矩阵**：仅保留 desktop，去除 `small-screen`（375×812）；兼容 Chrome / Firefox / Edge。日常自测默认跑 Chromium desktop；QA 最终验收或大样式改动时开启 `NDI_E2E_BROWSER_MATRIX=1` 跑三浏览器 desktop 矩阵。
- **前后端验证命令**：前端日常跑 `npm run format:check && npm run build`（不每次执行 `npm ci`，仅依赖变更时执行）；后端日常定点跑 `./mvnw -q test -Dtest=XxxTest`，收口跑 `./mvnw -q test`。
- **数据与认证模式**：常规功能冒烟默认 `./scripts/seed-local-project-demo.sh` + `LOCAL_ACTOR`；涉及登录/权限/安全/CSRF 改动及核心冒烟链路时覆盖 1 条 `SESSION` 模式验证。
- **职责边界**：`scripts/check-doc-budget.sh` 与 `scripts/check-high-risk.sh` 已由 `AGENTS.md` 与门禁/角色规范负责，不纳入 `verify-<app>`。
