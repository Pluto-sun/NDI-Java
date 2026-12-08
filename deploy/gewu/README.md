# 格物代理接入

默认关闭。入口 `/external/gewu/` 复用 NDI 会话；鉴权通过后只跳转到同源的目标路径，保留前端实际需要的查询和片段。**此时 token、saKey 会对获准用户的地址栏及 DevTools 可见**，不承诺隐藏客户端必须读取的参数。

同源接入仅适用于已获信任的目标页面；需要浏览器源隔离时应采用独立站点。

路径策略为保留目标原路径，不做 JavaScript、HTML、安全校验脚本或 CSP 的字符串替换。`routes.example` 只有已知命名空间示例，不能视为整站依赖清单。

## 服务器隔离验证

完整 URL 由管理员在服务器本地编辑 `/etc/ndi/gewu.url`，一行，权限 0600。不要把 URL 放进命令行、聊天、截图或 Git。路径清单 `/etc/ndi/gewu.routes` 每行一个命名空间，例如 `/studio/publish-app/`；必须依据成功页面的 Network 请求补全。目录不能覆盖 NDI 业务、API、静态资源或对象存储。

已有 Nginx 的服务器执行：

```bash
sudo bash gewu/inspect.sh /etc/ndi/gewu.url
# 以下绑定和认证端口按实际部署调整，仅在 VPN 内测试端口放行。
sudo env GEWU_TEST_BIND=192.168.28.196 GEWU_TEST_PORT=18086 \
GEWU_PUBLIC_ORIGIN=http://100.127.25.120:18086 \
GEWU_AUTH_BACKEND=http://127.0.0.1:8080 \
GEWU_COOKIE_NAMES='' \
bash gewu/isolated.sh /etc/ndi/gewu.url /etc/ndi/gewu.routes
```

`isolated.sh` 只启动独立 PID 的临时实例，不重载系统 Nginx。停止时按回车。默认只监听 127.0.0.1；GEWU_TEST_BIND 必须为服务器本机网卡地址，GEWU_PUBLIC_ORIGIN 为浏览器实际访问的 origin。VPN 映射地址不属于本机时不能用于绑定；若使用 0.0.0.0 监听所有网卡，仍须单独填写公开 origin。上述私网地址是当前反馈值，换服务器须按实际网卡调整；管理员须核对临时端口的 VPN 映射及来源限制，不自动修改防火墙或 SELinux。

先在 `http://100.127.25.120:8088` 登录 NDI，再在同一浏览器打开脚本打印的 18086 入口。同一主机名的不同端口共享 Cookie。使用 localhost、不同 IP 或不同主机名会丢失 host-only 会话，不能据此判定认证失败。无需服务器浏览器、用户代理或 SSH 隧道。临时测试依赖浏览器正常访问 VPN 测试端口。

在 PC DevTools 开启 Preserve log、Disable cache，操作全部筛选、刷新、图表交互、下载和实时功能。检查脚本 MIME、动态块、接口和重定向；确认目标请求没有直连原站。退出 NDI 后刷新及再次请求资源应为 401/403，不是 200 登录页。已经建立的 WebSocket 在请求握手时校验会话，不承诺退出后逐帧撤销；刷新会重新校验。

HAR 含访问参数及业务数据，保存在受控文件，不分享原件。PC 在仓库运行：

```bash
node scripts/gewu/audit-har.mjs /私有目录/proxy.har proxy http://100.127.25.120:18086 /私有目录/gewu.routes
```

成功的原站 HAR 用 `direct` 模式审计，判断真实依赖。只分享汇总，不发送原始 HAR、body、Cookie、URL 文件或 Nginx 展开配置。工具不给 HAR 外的操作补写通过结论。出现校验页时停止适配，请客户核查授权策略，不破解、替换安全脚本或共享校验 Cookie。

## 启用

整站与 HTTP Cookie 行为确认后，在 `/etc/ndi/deploy.conf` 设置：

```bash
GEWU_ENABLED=yes
GEWU_ROUTES_CONFIRMED=yes
GEWU_TARGET_FILE=/etc/ndi/gewu.url
GEWU_ROUTES_FILE=/etc/ndi/gewu.routes
GEWU_CA_FILE=/etc/pki/tls/certs/ca-bundle.crt
GEWU_COOKIE_NAMES=''
GEWU_ADDITIONAL_ORIGINS=''
```

公网端口映射与 VPN 同时访问时，GEWU_ADDITIONAL_ORIGINS 显式填写额外入口，例如 `http://106.74.25.226:8010`；多个用空格分隔，不带路径和查询。服务器 WEB_PORT 仍为内部监听端口 8088，不能改成外部映射端口 8010。代理入口及受控上游重定向均保持相对 Location，浏览器继续使用当前公网或 VPN 的地址和端口。公网主机与 VPN 主机的登录 Cookie 不共享，须分别登录。

仅把实际需要的目标 Cookie 名填入 `GEWU_COOKIE_NAMES`，空格分隔。NDI Cookie、Authorization、开发态账号头不会传给目标。响应 Cookie 的 Secure、HttpOnly、SameSite、Path 保留，只改已知目标 Domain 为本地 host。不自动去掉 Secure、不关闭证书校验、不移除 CSP 或 X-Frame-Options。目标若设置 NDI 保留 Cookie 名，停止同源接入。

执行交付包 `sudo bash deploy.sh --check`，通过后按既有发布流程执行 `--deploy`。本任务不授权自动部署生产。脚本不会输出链接；生成的站点配置为 0600，访问日志不记录查询，代理底层错误不写普通日志。不要使用 `bash -x` 或对外粘贴 `nginx -T`，它们可能显示参数。私有诊断仍须保密。

## 不能直接启用的情形

若依赖占用 `/api/`、`/assets/` 等 NDI 路径、必须直连其他 origin、CSP/硬编码地址不能适配，或目标 Secure Cookie 在 HTTP 入口不可用，当前同源方案必须停止启用。需要客户提供受支持的 base path/代理 origin，或独立站点方案；不能靠盲目替换解决。

独立 HTTPS 站点需 VPN 可达端口或域名、PC 信任的证书及客户允许的新 origin。新域名不能直接取得 NDI 的 host-only Cookie，必须另行设计受控的会话交接；同主机不同端口须评估 Cookie 名冲突与跨协议行为。本次不虚构这些条件已满足，也不开放未经验证的根路径转发。

## 回滚

把 `GEWU_ENABLED=no`，保留 URL 文件在受控目录，重新 `--check` 后按授权发布配置。只关闭新增代理入口，不改数据库及四类能力指标统计。变更前备份受控 `deploy.conf` 与 0600 站点文件；紧急恢复仅由管理员安装先前配置、执行 `nginx -t` 后重载。检查失败不重载，不自动退回数据库或 JAR。
