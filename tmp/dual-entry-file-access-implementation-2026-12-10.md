# 公网与 VPN 内网双入口文件访问实施记录

## 行为与实现

已将公共文件签名改为按当前已登记页面入口选择：公网页面使用公网文件链接，VPN 页面使用 VPN 文件链接。每个入口独立签名，文件仍存同一 MinIO 桶，不保存两份，不修改历史文件元数据。未配置新字段时保留原固定文件入口；非浏览器后台任务仍使用固定默认入口。

新增配置 NDI_MINIO_BROWSER_ORIGINS，最多登记16个不带路径、查询和凭据的 HTTP/HTTPS Origin。服务端只在该集合内匹配实际 Host 与协议，不使用客户端目标 URL，不信任 X-Forwarded-Host；协议仅接受本机代理覆盖的 X-Forwarded-Proto。未知入口拒绝签名，已启用入口强制配置桶实际 Region，不向公网探测桶区域。所有签名仍经过原业务权限校验，未新增业务授权。

HTTP、HTTPS 应用站点可生成同源桶代理，保留原始 Host 与签名参数，文件请求不向 MinIO 转发 NDI Cookie 或 Authorization。登记入口也同步保留格物外部驾驶舱 Origin，重复许可去重。Excel 导入、模板与失败行下载继续走当前入口的 /api，工作簿由后端通过内部 MinIO 地址保存及读取。另修复浏览器回归发现的格物主清单 Excel 导出只读事务写审计问题。

## 当前服务器应填写的配置

在 application.env 修改或增加以下项，不覆盖其他凭据和内部地址：

```ini
NDI_MINIO_PUBLIC_ENDPOINT=http://106.74.25.226:8010
NDI_MINIO_BROWSER_ORIGINS=http://106.74.25.226:8010,http://100.127.25.120:8088
NDI_MINIO_SIGNING_REGION=us-east-1
```

deploy.conf 中对应项：

```ini
PUBLIC_IP=106.74.25.226
WEB_PORT=8088
FILES_PORT=8088
PUBLIC_WEB_PORT=8010
PUBLIC_FILES_PORT=8010
```

保留 NDI_MINIO_ENDPOINT=http://127.0.0.1:9000、MINIO_UPSTREAM=127.0.0.1:9000 及原桶、账号、数据库配置。使用包含本修复的完整新发布包执行 `sudo bash deploy.sh --check` 与 `sudo bash deploy.sh --deploy`，不能只改浏览器 URL，也不要在旧包中替换文件破坏校验和。仍需保持网关公网8010转发服务器8088。入口登记不会自动建立新的网络映射或监听额外端口。

配置生效后，两套页面各自同源上传下载，无需让 VPN 用户访问公网文件入口，也无需为这两套同源路径额外配置 MinIO CORS。已有旧预签名链接不会被改写，应刷新并重新选择文件或重新点击下载。

## 实际验证与边界

定向测试通过：入口白名单、未知及伪造 Host 拒绝、代理协议信任边界、非法配置、旧模式兼容及并发签名隔离。真实 Nginx 与 MinIO 验证两入口访问同一对象，手工替换已签名链接入口返回403。保留100 MiB 文件边界测试。

真实会话 PC 浏览器回归通过：两个独立入口各自登录、压缩包上传与下载、未知签名入口拒绝、Excel 模板获取、导入任务上传及跨入口恢复、放弃任务、Excel 导出；浏览器对象请求均留在当前入口。1440与1120宽度截图保存在 dual-entry-file-acceptance-2026-12-10。另运行原固定入口模式上传、退出清空及下载回归通过。页面视觉与业务前端组件未修改。

部署与环境检测容器回归、真实 Nginx 配置及代理回归通过，前端 npm ci、npm run build 通过。完整 `./mvnw --batch-mode verify` 于 2026-12-10 11:10 返回 BUILD SUCCESS：113个单元测试、241个集成测试，失败、错误、跳过均为0。日志保留既有测试 JVM 退出等待及旧 JaCoCo 执行数据提示，不据此宣称覆盖率。本轮未连接生产服务器，尚未执行真实公网/VPN网络验收；须部署后分别关闭VPN与启用VPN测试对应入口，并确认文件请求使用各自地址。
