# 公网压缩包上传地址与 NAT 端口修复

## 原因与变更

用户确认 NDI 公网入口为 http://106.74.25.226:8010，现有服务器配置中 Nginx 监听 8088、MinIO 内网访问 9000。此前公开签名入口固定为 VPN 地址，公网浏览器仍向内网地址发送文件。旧部署脚本又将公网端口与监听端口绑定，单改文件公开地址会被一致性检查拒绝。

新增 HTTP 配置 PUBLIC_WEB_PORT、PUBLIC_FILES_PORT，用于公网应用与文件 Origin；WEB_PORT、FILES_PORT 仍控制实际监听。未填写新配置时，默认沿用原监听端口。预检同时核对文件公开地址，部署后的本机探测使用公网 Host 与本机端口；check-env.sh 同步采用公网端口判断公开地址与 CORS，监听检查仍使用服务器端口。未改变 Java 签名机制，不在客户端替换签名链接，不修改代理的原始 Host。

## 服务器配置

以下按公网 8010 转发服务器 8088 的映射填写；真实网关映射仍需管理员确认。本次未连接服务器或修改运行配置。

application.env 仅修改公开文件地址，内部地址与凭据保留：

```ini
NDI_MINIO_PUBLIC_ENDPOINT=http://106.74.25.226:8010
```

deploy.conf 对应项：

```ini
DEPLOY_MODE=http
PUBLIC_IP=106.74.25.226
WEB_PORT=8088
FILES_PORT=8088
PUBLIC_WEB_PORT=8010
PUBLIC_FILES_PORT=8010
```

保留现有 MinIO 内部地址、桶、Region、Java 路径等。若仍需通过 VPN 内网入口使用格物外部驾驶舱，将该内部 Origin 保留在额外许可中，避免切换主 Origin 后丢失原入口：

```ini
GEWU_ADDITIONAL_ORIGINS='http://100.127.25.120:8088'
```

公网主 Origin 会自动加入格物允许列表。存在其他已授权入口时应保留，不用本例覆盖全部。

须使用包含本修复的完整发布包，不只替换旧包脚本，以免校验和不一致。在该包目录先执行 `sudo bash deploy.sh --check`，再执行 `sudo bash deploy.sh --deploy`。无需将 Nginx 改为监听公网 8010，也无需另开放 MinIO 9000。脚本不会修改网关端口映射和 MinIO CORS。

## 验证与边界

隔离 Linux 部署回归通过：旧配置兼容、公网与监听端口不同、无效公网端口拒绝、公开签名地址不一致拒绝；预检失败不停止服务。真实 Nginx 1.26.1 容器模拟 8010 转发至另一监听端口，确认桶路径、查询字符串和原始公网 Host 保留。既有 100 MiB 边界回归通过。前端 npm ci、npm run build 已通过；本次无前端代码变更。完整 `./mvnw --batch-mode verify` 于 2026-12-10 10:46 返回 BUILD SUCCESS：109 个单元测试、239 个集成测试，失败、错误、跳过均为 0。测试日志的既有 JaCoCo 执行数据警告不作为覆盖率结论。

部署后重新选择文件，确认新上传链接以 http://106.74.25.226:8010/ndi-documents/staging/ 开头，并测试上传、完成及下载。不能复用旧预签名链接。公网页面与文件入口同源；VPN 若仍以内网地址打开页面，将跨域上传到公网，需浏览器可达该公网入口，且 MinIO CORS 允许对应 VPN 页面 Origin。隔离测试不代表实际公网、VPN、CORS 或网关已验收。
