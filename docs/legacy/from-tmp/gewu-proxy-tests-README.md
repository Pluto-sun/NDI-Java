# 格物驾驶舱服务器诊断

脚本仅用于已获授权的目标。应在已登记出口 IP 的服务器上运行，不要在本地 Mac 测试后据此判断服务器白名单。不会破解安全网关、自动安装组件、修改现有 NDI 配置或更改生产 Nginx。脚本不内置业务 URL、令牌或 Cookie。

## 第一组：普通请求与浏览器请求头对比

将本目录传到服务器，在目录内执行：

```bash
bash http-probe.sh
```

按提示粘贴完整链接，输入不回显。脚本依次测试普通 curl、浏览器 User-Agent、浏览器常见请求头加 Cookie 保存、同一 Cookie 重试。Referer 使用目标实际 origin（含端口），不添加用于冒充白名单 IP 的请求头。curl 跟随最多五次 HTTPS 跳转，保留证书验证。

终端显示四行 summary.tsv 和结果目录。curl_exit 为 0 表示传输完成，不表示业务成功；http_status 为 412 且 challenge_marker=yes，说明仍拿到常见校验脚本。标记仅按本次日志中观察到的脚本特征识别，no 不代表通过。HTTP 200 也须检查本地 body.html 是否为真实驾驶舱，不能把错误页或校验页当成成功。

结果目录只有当前用户可读。只需先回传终端 summary.tsv；target.url、request.conf、headers.txt、cookies.txt、body.html 和 error.txt 可能包含凭据或业务内容，不要直接发送。排查证书失败时保留正常验证，不用 -k 掩盖问题。

## 第二组：临时 Nginx 首页转发

已有 Nginx 时执行，参数换成第一组实际输出目录：

```bash
bash nginx-probe.sh /tmp/ndi-gewu-probe.XXXXXXXX
```

脚本启动独立实例，配置、PID 和日志放在私有临时目录，仅监听本机 18086，不覆盖 /etc/nginx。该端口被占用或系统 CA 文件缺失时停止；不要为了本测试关闭现有服务。脚本为固定目标设置 Host、SNI、浏览器请求头和证书验证；清空客户端 Cookie、Authorization 及转发 IP 头，避免混入本地身份。测试结束自动退出临时实例。

本组只读取固定 /probe 的首页代理响应，不处理登录跳转、Cookie 挑战和静态资源；不跟随 Location。若第一组与本组均返回 412，说明仅改为 Nginx 或换 User-Agent 没解决问题。即使本组 200，也不代表整站资源代理已适配。

## 第三组：真实浏览器执行页面脚本（可选）

仅在服务器已有可用 Node、Playwright 和对应 Chromium 的环境中执行。在已有 Playwright 的项目目录运行，脚本和 URL 文件用实际绝对路径：

```bash
node /你的目录/browser-probe.cjs /tmp/ndi-gewu-probe.XXXXXXXX/target.url
```

使用默认浏览器环境，不添加隐身、反检测或校验绕过插件。等待页面脚本执行后输出文档响应序列、失败请求数量和去掉查询串的路径，同时保存截图与 HTML。该测试直接从服务器浏览器访问目标；没有启用反向代理。

如服务器为旧版 CentOS，浏览器依赖可能不兼容。缺少现成环境就先跳过，不要为试验升级生产系统。真实浏览器也可能被安全策略拒绝，不能保证自动通过。

## 结果判读

| 结果 | 下一步 |
| --- | --- |
| 普通请求 412，浏览器头请求 200 且为业务页 | 请求头可能是条件之一，再做整站代理资源验证 |
| Cookie 重试从 412 变 200 且为业务页 | 需要明确 Cookie 生命周期与代理路径；不能共享他人的校验 Cookie |
| curl/Nginx 412，真实浏览器显示业务页 | 页面可能依赖浏览器 JS；再验证浏览器通过代理后的 Cookie、资源与跳转，不等于普通代理必然可用 |
| 所有测试仍为 412 | 将摘要、时间及出口 IP 交给客户查安全策略与令牌有效性，不继续盲猜请求头 |
| 502、curl_exit 非零或 TLS 错误 | 先排查代理日志、DNS、出站连接和证书，不能与安全策略 412 混为一谈 |

本地交付前只验证脚本语法及模拟 curl 调用、输入和摘要处理，不代表目标服务器测试通过。目标白名单效果以服务器实际测试和客户日志为准。

## 检查服务器现有浏览器环境

先执行只读命令：

```bash
cat /etc/os-release
uname -m
command -v node
node --version
command -v npm
for app in chromium chromium-browser google-chrome google-chrome-stable; do
  command -v "$app" || true
done
ls -ld "$HOME/.cache/ms-playwright" 2>/dev/null
printf 'PLAYWRIGHT_BROWSERS_PATH=%s\n' "${PLAYWRIGHT_BROWSERS_PATH:-未设置}"
```

有 Node 时，切换到可能安装了 Playwright 的项目目录，执行：

```bash
node /脚本所在目录/check-browser.cjs
```

该脚本从当前目录解析依赖，仅启动已有 Chromium 并执行本地 JavaScript，不安装组件、不访问外部网站。仅发现 chromium 命令或缓存目录不足以证明可用；以实际启动成功为准。当前目录找不到包也不代表全机没有包。全局 npm 安装与项目本地模块解析不同，需要另外核对，不能仅凭全局包存在就断言现有测试脚本能运行。

检查成功后，在同一账号、同一项目目录执行 browser-probe.cjs，使用第一组结果目录下的 target.url。检查失败先提供系统版本、Node 版本和检查输出，再决定是否使用隔离环境；不要直接运行 npx 安装命令来代替检查。
