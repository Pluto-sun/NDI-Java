# 本地前后端启动

面向本项目开发人员。原有 `scripts/start-local-mysql.sh`、`scripts/start-local-minio.sh` 负责基础设施；新增两个应用启动入口，不自动启动容器、安装依赖、写入演示数据或终止已有服务。

## 启动与停止

在 NDI-Java 根目录执行基础设施脚本：

```bash
./scripts/start-local-mysql.sh
./scripts/start-local-minio.sh
```

分别打开两个终端启动应用：

```bash
./scripts/start-backend.sh
```

```bash
./scripts/start-frontend.sh
```

后端通过 Maven Wrapper 使用 Java 21 和 `local` 配置运行，地址为 `http://127.0.0.1:8080`，健康检查路径为 `/actuator/health`。默认数据库为本地 MySQL 3307 的 ndi 库，MinIO 为本地 9000。首次启动会执行尚未应用的 Flyway 迁移，请确认连接目标正确。

前端地址为 `http://127.0.0.1:5173`，`/api` 请求代理到后端。首次使用前在 `frontend` 目录执行 `npm ci`；Node.js 版本需满足当前 Vite 依赖要求。两个服务均以前台方式运行，在各自终端按 Ctrl+C 停止；不会停止数据库及 MinIO。

## 配置与排查

macOS 未设置 `JAVA_HOME` 时，后端脚本自动查找 Java 21；显式设置后则校验该版本。数据库及存储沿用 `application-local.yml` 的 `NDI_*` 环境变量，不在脚本中另存密码。

```bash
NDI_BACKEND_PORT=8081 ./scripts/start-backend.sh
NDI_FRONTEND_PORT=5174 NDI_DEV_API_TARGET=http://127.0.0.1:8081 ./scripts/start-frontend.sh
```

端口冲突时不会杀进程或自动更换端口。前端无法访问接口时，检查后端启动日志、代理目标与健康检查；后端连接失败时检查容器状态及连接配置。`--help` 显示各脚本用法。

实现依据为项目 `pom.xml`、`frontend/package.json`、`frontend/vite.config.ts` 与 `application-local.yml`。脚本及本文仅用于本地开发，不作为生产部署入口。

## 验证记录

已通过 Bash 语法检查、帮助入口与非法端口拒绝检查。后端通过本机 Java 21 检查后，正确拒绝测试占用端口，未实际启动 Spring Boot 或连接数据库。前端已在临时空闲端口完成启动及 HTTP 页面响应检查，验证结束后已停止测试进程。此处不代表后端数据库、MinIO 或业务接口联调已完成。
