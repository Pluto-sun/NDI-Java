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
- **前端启动**：`cd frontend &&  npm run dev`（或 `./scripts/start-frontend.sh`），默认 `0.0.0.0:5173`，Vite 将 `/api` 代理至 `127.0.0.1:8080`。
- **静默测试命令**：
  - 后端单测/架构测试：`./mvnw -q test`（指定用例：`./mvnw -q -Dtest=XxxTest test`）
  - 后端完整验证（含 Testcontainers MySQL 集成测试 `*IT`，需 Docker）：`./mvnw -q verify`
  - 前端格式与构建：`cd frontend && npm run format:check && npm run build`
  - 浏览器 E2E（独立验收库与端口 18080/15173）：`./scripts/run-project-e2e.sh`
  - 跑 Maven / Playwright 测试优先通过 `bash scripts/test-compact.sh` 执行，禁止裸跑倾倒全量日志进上下文。
  - 新增或修改前端核心交互控件时顺手补充语义化 `data-testid`（存量页面碰哪页补哪页，不做全站扫荡）。
- **客户只读参考目录**：`/Users/alexander/work/项目/格物商机管理工具`（旧系统只读参考，严禁修改或整包复制）

## 3. 六条全局铁律
1. **人类日志绝对禁读**：严禁读取、搜索或分析 `docs/CHANGELOG_HUMAN_ONLY.md`。写入只能调用 `bash scripts/append-changelog.sh`。
2. **冷热隔离禁读**：已合入历史 `docs/spec/features/` 与存量冷归档 `docs/legacy/` 默认禁读；核实现状请查 `docs/spec/baseline/system-map.md` 并直接读真实源码。
3. **模板与机械门禁**：所有规格文档须复制 `docs/spec/_templates/` 对应模板填写，受 `.githooks/pre-commit` 与 `scripts/check-doc-budget.sh` 校验；`system-map.md` 超 200 行拆为一级总索引 + `baseline/domains/<域>.md`。
4. **Git Worktree 与参考库红线**：严禁越出当前分配的 Worktree 改动主工作区；严禁 `git stash`、`git push --force`；客户参考目录绝对只读，严禁修改或整包复制。
5. **证据零入库与离线合规**：UI 截图与 QA 证据统一写入主仓库 `<主仓库>/.orca-artifacts/<需求代号>/`（已 `.gitignore`，不进 Git）；`DELIVERY_MODE=offline` 时严禁引入任何公网 CDN 资源。
6. **上下文防膨胀（日志落盘与大文件分段读）**：
   - **终端日志落盘 + 二次截取**：执行构建、测试或大范围搜索时，严禁将数百行完整输出直接倾倒进上下文；优先重定向至 `/tmp/cmd.log` 后仅抽取错误与尾部摘要（如 `rg -n "Failures:|ERROR|Caused by:" /tmp/cmd.log | head -n 40; tail -n 25 /tmp/cmd.log`），摘要不足以定位根因时再用 `sed -n` 按行号补看，避免重跑或全量刷屏。
   - **大文件分段读取**：超过 250 行的源码或日志文件禁止整篇 `cat`；先用 `rg -n` 定位符号/关键词行号，再用 `sed -n '<起>,<止>p'` 读取前后约 60 行，理解不足时允许按需分段补读相邻区块。

## 4. 架构与代码规范（核心红线）
- **存量与增量原则**：只规范新增与本次修改涉及的代码，**禁止借业务需求顺手大规模重构或移动历史文件**（历史例外已在 `ApplicationArchitectureTest` 白名单冻结，只减不增）。
- **集成测试**：新增 MySQL `*IT` 必须继承 `testsupport/ApplicationMySqlIT`（普通应用测试）或 `testsupport/SharedMySqlIT`（迁移、恢复专测）；普通库只迁移一次，专测在同容器的独立 schema 保留必要迁移并单独统计；禁止不必要的 `@DirtiesContext`、独立 `@TestPropertySource` 和 `@MockitoBean` 造成上下文分裂。测试默认关闭实际定时调度，仅调度专测局部开启。
- **后端分层与命名**：新模块严格使用 `controller / service / repository / mapper / entity / dto` 分包；`controller/` 只放 `*Controller` 且禁止直连 Repository/Mapper，请求与响应 DTO 统一放入 `dto/`；单文件尽量不超过 400 行。
- **后端数据访问双轨**：简单 CRUD/单表操作走 Spring Data JPA (`*Repository`，实体带 `deleted_at`/`active_key` 软删规范)；复杂报表、多表聚合或批量导入走 `JdbcTemplate` (`*Mapper` / `*QueryDao`)，**禁止混用且禁止拼接 SQL**（一律命名参数/占位符）。
- **后端安全与表结构**：新接口必须显式配鉴权（默认 `anyRequest().denyAll()`）；变更表结构必须新增 Flyway 迁移脚本（`ddl-auto=validate`），并按高风险路径上报审批。
- **前端架构与离线**：React 19 + TS 5.7（`strict: true`），严禁 `any`；目录遵循 `src/app`（外壳/路由）、`src/features/<domain>`（页面/API/类型）、`src/shared`（通用组件/工具），禁止跨 feature 直接互引内部文件。
- **前端离线与端型**：仅面向 PC 桌面端，禁止引入任何公网 CDN/外部字体/远程脚本；接口请求统一走封装客户端（保留 CSRF 失效自动重试），提交前必过 `npm run format:check && npm run build`。
- **详细规范按需查 Skill**：写后端代码前读 `backend-standards`；写 React 前端代码前读 `frontend-react-standards`。

## 5. 打包、构建与发布脚本（必须保留，严禁删除或移入 `docs/legacy/`）
- **一键交付打包**：`bash scripts/package-release.sh [--verify]`。在隔离临时目录构建前后端，产物输出到 `dist/releases/ndi-release-*.tar.gz`；`--verify` 额外执行需 Docker 的完整后端验证。内部使用 `-Prelease` 打包 JAR（排除 `application-local.yml`）并调用 `scripts/release-checksums.mjs`。
- **服务器部署**：`deploy/deploy.sh`（`--init-config` / `--check` / `--deploy`），配合 `deploy/templates/*`、`deploy/gewu/*`、`deploy/deploy.conf.example`、`deploy/application.env.example`、`deploy/minio-*.example`。HTTPS 模式 Java 应用默认 8080；`DEPLOY_MODE=http` 默认 Web 8088、对象代理 9002。
- **容器与本地编排**：`docker/Dockerfile`（仅本地镜像构建，`docker build -f docker/Dockerfile -t ndi:local .`）、`docker/compose.yml`（MySQL 3307、MinIO 9000/9001）、`docker/compose.e2e.yml`、`docker/compose.restore.yml`。
- **启动/种子/验证辅助脚本**：`scripts/start-backend.sh`、`scripts/start-frontend.sh`、`scripts/start-local-mysql.sh`、`scripts/start-local-minio.sh`、`scripts/seed-local-project-demo.sh`、`scripts/seed-local-guangdong.sh`、`scripts/restore-backup.sh`、`scripts/run-project-e2e.sh`、`scripts/test-release-smoke.sh`、`scripts/check-server-env.sh`、`scripts/append-changelog.sh`、`scripts/check-doc-budget.sh`、`scripts/check-high-risk.sh`。
- **CI 门禁**：`.github/workflows/ci.yml` 执行后端 `./mvnw --batch-mode verify` 与前端 `npm ci`、`npm run format:check`、`npm run build`。

## 6. `verify-<app>` 验证底座前置设定（已与负责人确认）
- **核心验证底座**：以 `scripts/run-project-e2e.sh`（隔离端口 `18080/15173`）为主；`scripts/package-release.sh --verify` 过重，不纳入日常 `verify-<app>`，仅留给阶段四 `@私有化交付运维` 发版终审。
- **临时容器隔离**：验收及集测严禁挂开发库卷，MySQL 必须用 tmpfs（/var/lib/mysql 512m），MinIO 必须用 tmpfs（/data 256m），临时 docker run 必加 --rm，显式销毁仅用 docker rm -fv 清理本次容器及匿名卷。
- **桌面列表**：默认增加 1440×850 矮屏验证，检查表格滚动区与页面滚动。
- **浏览器矩阵**：仅保留 desktop，去除 `small-screen`（375×812）；兼容 Chrome / Firefox / Edge。日常自测默认跑 Chromium desktop；QA 最终验收或大样式改动时开启 `NDI_E2E_BROWSER_MATRIX=1` 跑三浏览器 desktop 矩阵。
- **前后端验证命令**：前端日常跑 `npm run format:check && npm run build`（不每次执行 `npm ci`，仅依赖变更时执行）；后端日常定点跑 `./mvnw -q test -Dtest=XxxTest`，收口跑 `./mvnw -q test`。
- **数据与认证模式**：常规功能冒烟默认 `./scripts/seed-local-project-demo.sh` + `LOCAL_ACTOR`；涉及登录/权限/安全/CSRF 改动及核心冒烟链路时覆盖 1 条 `SESSION` 模式验证。
- **职责边界**：`scripts/check-doc-budget.sh` 与 `scripts/check-high-risk.sh` 已由 `AGENTS.md` 与门禁/角色规范负责，不纳入 `verify-<app>`。

## NDI-Java 前端专属约定（补充通用 frontend-react-standards）
- **品牌主题（浅色业务页）**：联通红 `colorPrimary/colorLink: '#D61F26'`、`colorBgLayout: '#F5F6F8'`、`colorBgContainer: '#FFFFFF'`、`colorBorderSecondary: '#EAECEF'`、`borderRadius: 6`、`fontSize: 13`，左侧菜单选中 `#FFF1F0`；卡片仅用 1px 细边框，禁彩色渐变与大投影。
- **按钮层级**：仅「查询」实心品牌红；「新建 / 导入」红描边；「导出」等次级操作灰描边。
- **公共壳单一真源（`src/shared/ui/`）**：统一复用 `AppShell`、`LedgerPageShell`、`FilterForm`（5/4/3 列响应式）、`TableToolbar`、`LedgerPagination`、`TableActionCell`、`DetailDrawerShell`、`FormModalShell`、`FormSection`、`useDirtyFormGuard`、`ImportWizardModal`、`StatusTag`、`AuthSplitShell`、`CockpitShell`。
- **鉴权与资产**：保留会话 Cookie、`permission_snapshot`、`AUTH_CSRF_INVALID` 自动刷新重试与 `LOCAL_ACTOR` 切换测试账号；中国地图仅用项目既有 GeoJSON 资产。
- **独立全屏暗黑驾驶舱（`CockpitShell`）**：全部驾驶舱统一独立全屏纯暗黑 `16:9` 固定比例舞台（`width: max(100vw, calc(100vh * 16 / 9))`，禁 `transform: scale()`），装饰性 SVG/伪元素须设 `pointer-events: none`；地图 `roam: false` 过滤海南以南散点并保留南海小框；金额口径按最新业务规范统一展示。
