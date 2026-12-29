# 附件同源升级与回滚

## 既有服务器升级

1. 保留旧包与配置备份，确认数据库备份和正常发版前提。本次附件改动无新增迁移，应用启动仍会执行版本间其他待执行的 Flyway 迁移。
2. 解压完整新版包，在包根目录执行 `sudo bash deploy.sh --check`，通过后执行 `sudo bash deploy.sh --deploy`。使用包内脚本和模板，不覆盖 /etc/ndi 下的文件，不需要重新初始化。
3. HTTP 原样保留 deploy.conf 的 PUBLIC_IP、PUBLIC_WEB_PORT、WEB_PORT、FILES_PORT 和已有 NAT 映射。PUBLIC_FILES_PORT 可留可省。HTTPS 保留原双域名及证书。独立文件站点继续服务旧链接，无需新增对外端口。
4. application.env 未写 NDI_MINIO_SAME_ORIGIN 即为 true。保留内部 NDI_MINIO_ENDPOINT（须与 http:// 加 MINIO_UPSTREAM 一致）、桶名、凭据与 NDI_MINIO_SIGNING_REGION，区域留空默认 us-east-1，其他区域使用真实值。NDI_MINIO_PUBLIC_ENDPOINT 可留可省。无需修改数据库数据、MinIO 服务、桶、CORS 或历史附件。
5. NDI_MINIO_BROWSER_ORIGINS 可选。有值时仍限制申请签名的页面入口，须含主应用 Origin，别名用于 server_name 和格物入口校验。核对格物路由不覆盖桶路径。默认 /ndi-documents/ 与现有 SPA、API 和静态路径无冲突。前置代理也须保留原始路径、查询编码、PUT 请求体和 Range，并允许 100 MiB。
6. 部署脚本验证内部及代理就绪、无签名请求返回 403 和未登录业务请求返回 401。另用实际账号从每个入口完成下表。签名链接在有效期内可独立使用，不写入工单、日志或截图。

## 切换窗口和回滚

独立旧文件站点仍按原 Host 转发。旧版已经通过应用同一桶路径签发的链接与新版绑定的 Host 不同，无法同时保证有效。升级或回滚前暂停申请，预留至少 10 分钟并等待在途传输结束（上传 10 分钟，下载和预览 5 分钟）。切换后刷新页面重新申请，遇到 403 先检查时间、区域、Host 和编码，勿重放过期链接。

回滚时在 application.env 设置 NDI_MINIO_SAME_ORIGIN=false，恢复匹配原文件入口的 NDI_MINIO_PUBLIC_ENDPOINT。HTTP 有映射时恢复 PUBLIC_FILES_PORT。共享监听或登记入口时填写实际签名区域，跨域旧模式核实原 CORS。再次用完整新版包执行上述 --check 和 --deploy，同步切换应用与代理。核验绝对 URL、原 Host、旧附件读取及新上传。恢复同源时删去开关或设为 true 后再次部署。

## QA 清单

| 场景 | 核验 |
| --- | --- |
| 正式项目、审批 | 中文名上传、完成校验、历史附件下载、新窗口预览、审批人和非授权人分别验证 |
| 能力图片及 PDF | 多图预览、PDF 新窗口翻页和 Range、直接下载文件名及内容 |
| Token、意见箱 | 截图上传、重开读取、其他账号越权申请被拒 |
| 格物归档 | 大 ZIP 上传下载，100 MiB 边界及超限，格物页面和鉴权路由正常 |
| 公网、VPN、内网 | 各入口同源，复用同一有效签名，检查错误 Host、过期、无签名和非法方法被拒 |
| 权限与隔离 | 未登录、跨区域、撤权、未登记入口无法新签发，MinIO 收不到应用凭据，响应无 Set-Cookie，保留预览安全头 |

源码仓根目录定测用 `bash scripts/test-minio-proxy.sh`。隔离 Docker 环境安装本机 nginx 后用 `bash scripts/test-compact.sh bash scripts/test-minio-nginx-e2e.sh`，经交付模板验证双入口真实签名。Vite 对照用 `NDI_E2E_AUTH_MODE=SESSION bash scripts/test-compact.sh bash scripts/run-project-e2e.sh session/session.spec.ts --grep '两套登录入口|同源对象代理'`。全量收尾用 `NDI_E2E_BROWSER_MATRIX=1 bash scripts/verify-gate.sh all --e2e`。
