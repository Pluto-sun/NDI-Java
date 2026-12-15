# 原生 MySQL 计收冲突处理说明

## 使用范围

适用于直接安装 MySQL 服务的服务器。脚本复用现有去重策略，只增加本机客户端连接方式，不需要 Docker 或额外 Python 包。执行机需有 Python 3.8 或更高版本、mysql、mysqldump；MySQL 应为支持现有 NDI 表结构及 CHECK 约束的版本（8.0.16 或更高）。服务器未在本次连接或执行。

## 执行步骤

脚本可单独复制到服务器运行，不依赖 Java 或 Maven。以下以 NDI-Java 项目根目录为例，先确认客户端可用。若不在 PATH 中，将服务器实际 MySQL bin 目录加入 PATH。

```bash
command -v python3 mysql mysqldump mysql_config_editor
```

推荐保存一个维护用登录配置；将用户名、主机、端口替换为实际值。密码在终端交互输入，不写进脚本、聊天或命令参数。维护账号须具备读取、完整备份、临时表、更新计收记录和写入审计的权限。

```bash
mysql_config_editor set --login-path=ndi-cleanup \
  --host=127.0.0.1 --port=3306 --user=root --password
```

将下列 `ndi` 替换为服务器实际数据库名。先演练，仅生成计划；核对输出中的 groups、keep、remove，以及 cleanup-plan 文件，再执行相同命令并增加 --apply。

```bash
python3 scripts/cleanup_revenue_six_key_conflicts.py \
  --native --login-path=ndi-cleanup --database ndi \
  --output tmp/revenue-cleanup-server

python3 scripts/cleanup_revenue_six_key_conflicts.py \
  --native --login-path=ndi-cleanup --database ndi \
  --output tmp/revenue-cleanup-server --apply
```

数据库备份、计划和结果保存在输出目录；备份失败不会执行清理。再次演练应显示零待处理组。不要将服务器备份或业务数据上传 GitHub。

如果服务器使用 Unix socket 身份认证，可按实际权限使用 `--native --user root --socket /实际/mysql.sock`，不指定 host/port。也可使用已有的、权限为 600 的客户端配置文件：`--native --defaults-extra-file /安全路径/client.cnf`。配置应包含 `[client]` 组；无需把内容提供给 AI。该方式与 --login-path 二选一。

如应用因 V75 冲突无法启动，先处理数据，再启动新版应用迁移，不修改 Flyway 历史记录。清理不会自动删除网络化，也不会自动处理多条已认领或待审批冲突；此类情况停止并提示人工核对。

## 验证记录

素材为当前脚本、单元测试与本次隔离测试结果。10 项 Python 测试通过，覆盖 Docker 兼容、登录配置、配置文件权限和顺序、TCP/socket、非法参数、备份失败不执行清理及原有处理规则。实际使用本机 mysql/mysqldump 通过 TCP 连接隔离库，验证演练、备份包含全部样例 ID、软删除、审计、认定金额不变、网络化保留及重复执行零改动；临时库已清理。本次未再次处理实际 NDI 业务库。

完整 `./mvnw --batch-mode verify` 于 2026-12-08 09:47 返回 BUILD SUCCESS，105 个单元测试及 222 个集成测试均无失败或跳过；前端 `npm ci` 与 `npm run build` 通过。本次没有前端变更，不新增浏览器验收结论。JaCoCo 存在旧执行数据不匹配提示，不据此报告覆盖率。测试证据位于 `tmp/revenue-cleanup-native-2026-12-08/`。
