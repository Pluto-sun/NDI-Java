# 格物能力指标驾驶舱代理：本地实施与交付记录

## 实施结果与边界

在 NDI-Java 主仓库新增“格物能力指标驾驶舱”菜单，复用 CockpitLink 的具名窗口、重复点击复用及弹窗拦截提示。现有能力指标四类统计、业务台账和排产／计收驾驶舱均保留。未新增数据库表或重复认证系统。

代理使用现有 `/api/v1/auth/me` 的有效会话进行 auth_request 验证，覆盖入口、清单内资源、数据和 WebSocket 握手。清除上游 NDI Cookie、Authorization、开发态账号头及转发 IP 头；目标 Cookie 只按配置名称转发。固定目标 Host、SNI 和证书验证，不接受客户端指定目标，不使用 sub_filter，不修改安全脚本或移除 CSP。响应 Cookie 保留 Secure、HttpOnly、SameSite、Path，只改已知目标 Domain。

本机访问现有 NDI 内网地址超时，也未发现完整受控 URL 或成功业务页的网络文件。用户确认本轮完成本地实现并提供服务器隔离脚本。因此**未验证真实客户驾驶舱整站显示，也未修改、重载生产 Nginx**。菜单入口已实现，生产代理默认关闭；不能把本地替身成功写为真实站点已接通。

## 路径和部署设计

采用“固定入口＋经确认命名空间保留原路径”：登录通过后，入口跳转到本地同源的目标应用路径，不跳到原站。需要由前端读取的 token、saKey 会对获准用户的地址栏及 DevTools 可见，不能承诺完全隐藏。完整链接只从服务器 0600 文件读取，不进入 Git、普通访问日志或文档。

routes.example 仅包含已知资源命名空间示例，并非实际完整清单。渲染器拒绝 NDI API、静态资源、业务页面和对象存储冲突路径。依赖其他 origin、硬编码原站、CSP 或 Secure Cookie 导致同源 HTTP 不兼容时，须由客户支持 base path／代理 origin，或提供独立站点、可信 HTTPS 证书及必要的会话交接；不能盲目替换字符串。

HTTP/HTTPS 模板、发布打包、配置权限及预检均已接入。必须设置 GEWU_ROUTES_CONFIRMED=yes 后才允许启用。访问日志不含查询；可能包含完整上游请求的底层错误不进入普通代理日志，配置检查原始输出只在私有临时目录处理。修复了新版 Bash 对替换值中 & 的解释，防止链接参数破坏模板。打包只复制指定辅助文件，不把受控 URL/HAR 带入发布包。

服务器配置、隔离操作与回滚详见 deploy/gewu/README.md。新增 inspect.sh 只采集入口；isolated.sh 启动独立 PID 的临时整站实例，按回车只停止自己的实例。PC 的 audit-har.mjs 审查实际网络清单，检测直连、未覆盖路径、Cookie、安全校验和重定向；原始 HAR 不能分享或提交。

## 已执行验证

| 项目 | 实际结果 |
| --- | --- |
| 完整 ./mvnw --batch-mode verify | BUILD SUCCESS；103 项单元测试、213 项集成测试通过，无失败、错误或跳过 |
| npm ci、npm run build | 通过 |
| 工程 PC 回归 | 新菜单／窗口／回退 1 项；SESSION 登录退出、URL 恢复、原排产与计收驾驶舱 6 项，共 7 项通过 |
| Nginx 1.26.1＋真实 Chromium 整站替身 | 页面、CSS、图片、主脚本、动态块、数据、WebSocket 通过；无目标直连；未登录与会话失效刷新拒绝；NDI 凭据未到目标替身 |
| Cookie、跳转与日志 | 目标 Cookie 可用、Secure 属性保留；已知同源跳转重写，外部跳转阻断；测试凭据不在代理日志 |
| 部署与原站回归 | HTTP／HTTPS 原站资源和 API、MinIO、启用确认、冲突拒绝、权限、字面量参数、启用及关闭回滚通过；失败预检不停止服务 |
| HAR 审计负例 | 查询脱敏、空文件／仅首页、直连、Secure Cookie、校验页、损坏文件检测通过 |
| 前端最终复核 | frontend-design、ui-ux-pro-max、web-design-guidelines 三项执行；1440 与 1120 PC 窗口截图检查，未做手机测试 |

截图在 tmp/gewu-proxy-acceptance-2026-12-07。proxy-fixture 文件是明确标注的本地替身，不是真实驾驶舱截图。前端沿用现有字体、红白颜色及菜单交互；无接入配置时提供明确反馈与返回统计入口。最终修改通过定向 Prettier、Shell 语法及 git diff --check。

## 服务器待执行项

1. 在服务器私有文件配置实际完整链接，运行 inspect.sh，重新确认没有校验页。现有首页 200 证据不能替代以下步骤。
2. 在独立临时端口运行 isolated.sh；同一 PC 先登录原 NDI，再打开同一 IP／主机名的隔离入口，无需配置浏览器代理或在服务器安装浏览器。
3. 检查真实驾驶舱渲染和数据，操作所有实际交互，采集受控 HAR，审查资源、动态块、接口、重定向、Cookie、Origin/Referer 与实时连接。补全并验证路径、目标 Cookie 名；确认无直接访问原站。Secure Cookie 在实际 HTTP/VPN 地址的行为仍待验证，不能用 localhost 例外代替结论。
4. 验证未登录直达、会话失效和退出后刷新，检查上游凭据隔离、错误与日志。已有 WebSocket 只在握手时鉴权，不承诺退出后逐帧撤销。
5. 只有真实整站通过后，管理员按 README 启用、--check，再按授权流程部署。存在冲突或安全策略问题则保持关闭，不标记完成。

本轮没有执行生产发布。关闭／回滚操作见 README；不涉及数据库回退。用户原有文件未纳入本次改动。

## 技术核对依据

实现参照 Nginx 官方 auth_request 与 proxy 模块文档，并用本地同版本实例验证；不将资料说明当成服务器测试结果：
https://nginx.org/en/docs/http/ngx_http_auth_request_module.html
https://nginx.org/en/docs/http/ngx_http_proxy_module.html

## 提交与远端核对

本轮代码已提交并推送 main：`ece2e4ca5658cb6ead867d30ed98d4162b0cea61`。通过 git ls-remote 核对远端 refs/heads/main 与本地提交一致。未查询或等待 GitHub Actions。实施记录和截图保留在本地 tmp，已有用户改动未提交。
