---
name: verify-ndi-java
description: 验证 NDI-Java 的 PC Web 用户流程。用于项目、导入、驾驶舱及登录会话变更后的本地验收，驱动隔离 MySQL/MinIO 与 Playwright 并保存证据。
---

# NDI-Java 用户路径验证

先读当前 Worktree 的 `AGENTS.md`。主交互面是 React PC Web，Spring Boot HTTP API 用于核对可见操作的持久化结果。完整功能索引在 `docs/spec/baseline/system-map.md`；这里仅维护三条核心冒烟旅程。不要读取人类日志、冷归档或历史规格，不操作客户参考库。

## Launch

以下命令均从当前 Worktree 根目录执行。需要 Java 21、Node 20.19+ 或 22.12+、Docker daemon、可执行 Maven wrapper；首次缺少前端依赖时执行 `cd frontend && npm ci`，之后回到根目录。浏览器缺失时在 frontend 执行 `npx playwright install chromium`；三浏览器验收还需 Firefox、Chrome、Edge（Edge 可用 `NDI_E2E_EDGE_PATH` 指定）。不自动升级依赖。

默认 LOCAL_ACTOR 项目主链路：

```sh
.agents/skills/verify-ndi-java/helpers/run.sh opportunities.spec.ts --grep 'lifecycle' --project=desktop
```

核心冒烟同时覆盖一条真实 SESSION 链路（独立启动第二次）：

```sh
NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh session.spec.ts --grep '取消保持会话' --project=desktop
```

只读探针在全部服务就绪并通过 Doctor 后执行，成功或失败均清理本次资源并保留退出码（Bash 3.2 兼容）：

```sh
.agents/skills/verify-ndi-java/helpers/run.sh --exec 'curl -fsS "$NDI_E2E_BACKEND_URL/actuator/health"'
NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh --exec 'node .agents/skills/verify-ndi-java/helpers/doctor.mjs'
.agents/skills/verify-ndi-java/helpers/run.sh --exec 'exit 37'
```

命令从 Worktree 根目录执行，可用 `NDI_E2E_BACKEND_URL`、`NDI_E2E_FRONTEND_URL`、`NDI_E2E_MYSQL_PORT`；保持单实例限制。探针通过仅证明执行的检查，不能代替浏览器旅程验收。

helper 复用 `scripts/run-project-e2e.sh`：构建当前后端 JAR，临时复制 JAR，启动地图边界 fixture、隔离 MySQL/MinIO，等待 TCP 应用库健康，启动 local profile 后端、执行 Flyway 并等待 `/actuator/health`；依次灌入 `seed-local-project-demo.sql`、`seed-project-e2e.sql`、`seed-project-history-e2e.sql`，SESSION 额外灌入 `seed-session-e2e.sql`，再启动 Vite、运行 Doctor 和浏览器操作。无需另跑指向日常库 3307 的 `seed-local-project-demo.sh`，此处复用它的 SQL。可用标准是 Doctor 通过且种子账号能通过 UI 进入目标页。

临时容器禁止挂开发库卷。MySQL 使用 `--rm --tmpfs /var/lib/mysql:rw,size=512m`，MinIO 使用 `--rm --tmpfs /data:rw,size=256m`。

固定隔离端口：后端 18080、前端 15173、地图 fixture 18081、MySQL 13317、MinIO 19000。容器名固定为 `ndi-java-e2e-mysql` 和 `ndi-java-e2e-minio`，用 `/tmp/ndi-java-e2e.lock/owner` 记录本次 PID 和 Worktree 并互斥启动，仅允许一条验收实例；不能并发多 Worktree、LOCAL_ACTOR 与 SESSION。runner 拒绝已有验收容器或后端/地图端口；前端 `strictPort` 且不复用现存服务。端口冲突时停止并识别占用者，不能接管或杀掉别人的进程。日常 8080/5173/3307/9000 不参与验收。

不要设置 `NDI_E2E_SKIP_BUILD=1`，除非已证明当前 JAR 对应本次源码。默认离线地图 fixture；`NDI_E2E_LIVE_MAP=1` 只用于另行明确要求的真实地图连通性验收。首次构建依赖/容器/浏览器下载属于开发环境准备，产品不得引入公网 CDN。

## Doctor

helper 的 Playwright globalSetup 自动执行一个只读 Doctor：检查验收 MySQL/MinIO 运行状态、自动删除与 tmpfs 挂载、三个 HTTP 服务、当前认证模式，并记录 commit 和 JAR SHA256。SESSION 的匿名 `/auth/me` 必须 401；LOCAL_ACTOR 的种子填报人必须 200。Doctor 不登录、不写业务数据；有效登录和页面权限由实际旅程验证。异常时优先读本次 `logs/backend.log` 与 `run.log`，不要直接重试点击。

实例运行期间可单独重查（认证模式必须与启动时一致）：

```sh
NDI_E2E_AUTH_MODE=SESSION node .agents/skills/verify-ndi-java/helpers/doctor.mjs
```

此命令用于本 helper 创建的隔离实例；Doctor 健康成功不等于证明任意外部实例属于自己。构建来源以本次 runner 构建记录及哈希为准，HEAD 不能代表未提交改动。

## Drive

选择 [features/README.md](features/README.md) 中的旅程；优先复用真实 E2E selectors。不要用 API 写入或内部状态设置替代待验证的用户操作。`--grep` 按实际中文测试标题筛选，不允许 `--pass-with-no-tests`。默认只跑 Chromium desktop（1440×850）；QA 终验或大样式修改运行三浏览器 desktop：

```sh
NDI_E2E_BROWSER_MATRIX=1 .agents/skills/verify-ndi-java/helpers/run.sh opportunities.spec.ts --grep 'lifecycle'
```

矩阵模式不要加 `--project=desktop`，项目名为 chrome/firefox/edge。PC 窄窗口需求按具体任务增加桌面 viewport，不恢复手机矩阵。

域回归先用 `bash scripts/verify-gate.sh formal,admin --list` 检查全库登记与选择清单（Python 3.9+），域名和共享扩域见 `--help` 与[旅程索引](features/README.md)。共享影响不明确时按 all 规划。仅在获准后去掉 --list 执行单测、IT、前端纯测、格式及构建。加 --e2e 时串行启动 LOCAL_ACTOR、SESSION，自动检查本轮 XML 和 JSON。日常按域运行核心场景，公共组件变更自动追加 shared。可用 `bash scripts/verify-gate.sh shared --e2e` 单跑共享前端及两种浏览器模式。终验用 `bash scripts/verify-gate.sh all --e2e` 覆盖七域和全部共享旅程。加 --e2e --list 可核对实际收集身份。门禁不替代 helper 的截图与 trace 留证。

**SESSION 域登记与门禁自检红线**：业务域新增 `SESSION` E2E 用例必须独立新建专属 `session/<domain>-*.spec.ts` 并按域登记，严禁将公共 `session/session.spec.ts` 登记进单个业务域（防止无关共享用例拖慢单域门禁并触发 CI 守卫失败）；凡修改 `scripts/` 下的测试注册表或门禁脚本，提交前必跑 `python3 -B -m unittest discover -s scripts -p test_verify_gate.py`。

单类定点回归优先通过 `bash scripts/test-compact.sh` 包装执行（如 `bash scripts/test-compact.sh ./mvnw -q -Dtest=XxxTest test`、`bash scripts/test-compact.sh ./mvnw -DskipUnitTests -Dit.test=XxxIT verify`、`bash scripts/test-compact.sh bash -lc 'cd frontend && npm run format:check && npm run build'`）。全量 `*IT` 回归留给 GitHub CI；`package-release.sh --verify` 留给发版终审，不属于日常 Skill；文档预算与高危变更门禁由工程规则负责。

## Evidence

每次 helper 创建 `<主仓库>/.orca-artifacts/verify-ndi-java/run-XXXXXXXX/`，不进 Git。包含 run.log、exit-code.txt、logs、results（每条成功/失败的截图和 trace）、report。使用主仓库作为证据路径，代码修改仍限当前 Worktree。可用 `cd frontend && npx playwright show-trace <trace.zip的实际绝对路径>` 回看动作。

证明必须包含用户操作及结果，trace 保留动作过程，截图记录页面状态；写操作还要核对刷新后的值、正式读取 API、下载文件或数据库结果。仅页面无报错不能算通过。测试自己的 API 前置造数只能建立前提，不能作为该操作的 UI 证据。地图 fixture 仅替代既有外部边界接口，不能据此声称真实地图网络验证通过；不得模拟业务提交结果掩盖失败。

报告准确列出命令、用例数、浏览器、证据路径和未覆盖项。本地隔离验收不能写成生产部署完成。缺失前提必须报失败并写入对应旅程 Gotchas，不能缩减断言使之通过。

## Cleanup

runner 在成功、失败、INT/TERM 时用 EXIT trap 终止自己启动的后端及地图 PID，删除本次临时 JAR/备份目录，并按启动返回的容器 ID 执行 `docker rm -fv`；Playwright 负责自己创建的 Vite。不要按进程名 kill，不要执行全局 Docker 清理，不删除 `.orca-artifacts`。每次失败也必须等 runner 完成清理后才重试。

结束后确认 `docker ps -aq --filter name=ndi-java-e2e-` 为空，卷清单无新增匿名卷，13317/19000/18080/18081/15173 不再由本次进程监听，`run.log`、exit-code.txt、trace.zip 仍存在。若强制中断绕过 trap，先确认本次容器与 PID 归属，再清理这些确属本次运行的资源；不得停止别人新启动的实例。Docker daemon 若由本次启动，可保留运行，不关闭用户的 Docker 应用。

## Helpers

- `helpers/run.sh`：可执行入口，自动启动、驱动、捕获日志、保留退出码并清理；调用示例见 Launch。
- `helpers/doctor.mjs`：可执行只读实例检查；由 Playwright 自动调用，也可按 Doctor 的 node 命令重查。
- `helpers/playwright.config.mts`：runner 使用的配置模块，继承项目 desktop 矩阵，把日志/截图/trace/report 重定向到证据目录，不单独执行。

应用变化后可调用 `/maintain-verification-skill` 更新旅程；如果该命令未安装，直接按实际源码同步本目录并重跑受影响路径。
