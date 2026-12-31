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
- **静默回归**：本地回归、复测优先 `bash scripts/verify-gate.sh <domain[,domain...]>`（可加 `--e2e`），0 Token 直跑，全绿放行，仅失败唤醒短 Worker。单跑 Maven / Playwright 用 `bash scripts/test-compact.sh`，禁刷全量日志。
  - 注册表 `scripts/test_registry.py` 是门禁与旅程索引的来源，增删测试同批更新。Bash 3.2 + Python 3.9+，从根目录执行 `bash scripts/verify-gate.sh formal,admin --list` 仅核对全库登记与去重计划。支持 opportunities、formal（旧名 formal-projects）、revenue、scheduling、capability、admin、workflow、shared 或单独 all。公共组件改动自动加 shared，跨域影响可追加 `--impact sorting,export`（另有 permission、shell、import、cockpit），未知影响扩到全域，先用 --list 核对授权范围。
  - 运行时后端单测、指定 IT、前端纯测、格式和构建各一轮。`--e2e` 依次执行 LOCAL_ACTOR 和 SESSION，日常仅本域核心，混合规格按用例划分。shared 单跑前端纯测、格式、构建及所选浏览器层，不选择 Java 域。终验用 all --e2e 全收七域、shared 和全部会话。缺项、零执行、意外跳过与失败均阻断。全量 IT 和浏览器按当次授权执行。
  - 后端定点 `./mvnw -q -Dtest=XxxTest test`，收口 `./mvnw -q test`，含 Docker 集测 `./mvnw -q verify`。
  - 前端 `cd frontend && npm run format:check && npm run build`（依赖变更才 `npm ci`），浏览器 `./scripts/run-project-e2e.sh`（独立库 18080/15173）。
  - 新增或修改核心控件须补小写短横线 `data-testid`（`<domain>-<element>-<action>`），优先公共壳，保留原 ID，仅改涉及页。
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
- **测试分层**：纯逻辑、计算、状态机必写无 Spring 纯 JUnit `*Test`。`*IT` 按业务域聚合并在类内使用 JUnit 5 `@Nested` 分组，禁止按需求名碎片新增。新增 MySQL `*IT` 必须继承 `testsupport/ApplicationMySqlIT`（普通应用测试）或 `testsupport/SharedMySqlIT`（迁移、恢复专测）；普通库只迁移一次，专测在同容器的独立 schema 保留必要迁移并单独统计；禁止不必要的 `@DirtiesContext`、独立 `@TestPropertySource` 和 `@MockitoBean` 造成上下文分裂。测试默认关闭实际定时调度，仅调度专测局部开启。
- **后端分层与命名**：新模块严格使用 `controller / service / repository / mapper / entity / dto` 分包；`controller/` 只放 `*Controller` 且禁止直连 Repository/Mapper，请求与响应 DTO 统一放入 `dto/`；单文件尽量不超过 400 行。
- **后端数据访问双轨**：简单 CRUD/单表操作走 Spring Data JPA (`*Repository`，实体带 `deleted_at`/`active_key` 软删规范)；复杂报表、多表聚合或批量导入走 `JdbcTemplate` (`*Mapper` / `*QueryDao`)，**禁止混用且禁止拼接 SQL**（一律命名参数/占位符）。
- **后端安全与表结构**：新接口必须显式配鉴权（默认 `anyRequest().denyAll()`）；变更表结构必须新增 Flyway 迁移脚本（`ddl-auto=validate`），按第 7 节记录高危变更。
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
- **数据与认证模式**：常规功能冒烟默认 `./scripts/seed-local-project-demo.sh` + `LOCAL_ACTOR`；涉及登录/权限/安全/CSRF 改动及核心冒烟链路时覆盖 1 条 `SESSION` 模式验证。
- **职责边界**：`scripts/check-doc-budget.sh` 与 `scripts/check-high-risk.sh` 已由 `AGENTS.md` 与门禁/角色规范负责，不纳入 `verify-<app>`。

## NDI-Java 前端专属约定（补充通用 frontend-react-standards）
- **品牌主题（浅色业务页）**：联通红 `colorPrimary/colorLink: '#D61F26'`、`colorBgLayout: '#F5F6F8'`、`colorBgContainer: '#FFFFFF'`、`colorBorderSecondary: '#EAECEF'`、`borderRadius: 6`、`fontSize: 13`，左侧菜单选中 `#FFF1F0`；卡片仅用 1px 细边框，禁彩色渐变与大投影。
- **按钮层级**：仅「查询」实心品牌红；「新建 / 导入」红描边；「导出」等次级操作灰描边。
- **公共壳单一真源（`src/shared/ui/`）**：统一复用 `AppShell`、`LedgerPageShell`、`FilterForm`（5/4/3 列响应式）、`TableToolbar`、`LedgerPagination`、`TableActionCell`、`DetailDrawerShell`、`FormModalShell`、`FormSection`、`useDirtyFormGuard`、`ImportWizardModal`、`StatusTag`、`AuthSplitShell`、`CockpitShell`。
- **鉴权与资产**：保留会话 Cookie、`permission_snapshot`、`AUTH_CSRF_INVALID` 自动刷新重试与 `LOCAL_ACTOR` 切换测试账号；中国地图仅用项目既有 GeoJSON 资产。
- **独立全屏暗黑驾驶舱（`CockpitShell`）**：全部驾驶舱统一独立全屏纯暗黑 `16:9` 固定比例舞台（`width: max(100vw, calc(100vh * 16 / 9))`，禁 `transform: scale()`），装饰性 SVG/伪元素须设 `pointer-events: none`；地图 `roam: false` 过滤海南以南散点并保留南海小框；金额口径按最新业务规范统一展示。
## NDI-Java 后端专属约定（补充通用 backend-standards）
- 业务模块根包为 `com.pluto.ndi.<domain>`，架构守护测试为 `ApplicationArchitectureTest`（历史遗留白名单：`projects.controller.*Request`、`capabilities` 根目录、`administration.RecordDeletionController`，不顺手挪动）。
- 关键业务审计统一写入 `system_audit_event`；全局异常由 `shared/web/ApiExceptionHandler` 统一捕获。


## 7. 迁移版本、高危变更与并发合入
- 已合入的 Flyway 迁移（含历史整数版 SQL 和 Java）禁止改名、修改和删除。新增仅允许 `src/main/resources/db/migration/VYYYYMMDDHHMM__<desc>.sql`，使用有效的年月日时分，版本唯一，无需连续。撞号由尚未合入方换用新时间戳。应用与测试统一 `spring.flyway.out-of-order=true`，迁移须兼容按版本顺序初始化和存量库乱序补跑。执行 `python3 scripts/check-migrations.py origin/main`，CI 对 PR 合并结果和主线推送执行同一检查。
- 执行 `bash scripts/check-high-risk.sh main`。常规高危变更默认放行，复制模板到当前需求目录的 `06-high-risk-confirm.md`（≤50 行），记录命中文件、影响面、可逆性与回滚、隔离验证实证，并将结论写入 PR 描述。破坏性操作（如删库删表、不可逆数据清理、降低鉴权或隔离强度）仍须事前取得负责人明确批准，禁止自动放行。
- 合入 main 前保持工作树干净，先 `git fetch origin main`，再 `bash scripts/check-merge-safety.sh`。异常或缺失结果立即停止。脚本只比较已提交快照，静态表名检查无法识别动态 SQL。
- `MERGE_CHECK=CLEAN` 表示基线已包含在 HEAD。`MERGE_CHECK=SAFE_TO_SYNC` 时直接合并 origin/main 并推送，交由 CI 验证，免二轮 QA。仅 `MERGE_CHECK=NEED_REVIEW` 或 CI 失败时由 Dev 介入，按交集或失败项复核、修复并定向复验。实际合并冲突立即中止并上报。
- 等待最新 PR 头的必跑 CI 全绿，合入前再次刷新并检查基线，若前进则重复以上流程。仅允许对干净且处于 main 的主工作区执行快进同步。
