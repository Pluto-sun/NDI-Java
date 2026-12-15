# 格物能力指标驾驶舱反向代理接入分析

## 结论与边界

方案可行。浏览器仍向 NDI 代理入口请求页面，由服务器上的 Nginx 请求目标系统；不能让浏览器直接打开外部原始 URL。对方通常看到 Nginx 所在网络的出口 IP，须确认白名单包含实际出口地址，不能仅凭服务器对外入口 IP 判断。若对方按转发头识别客户端，需双方明确真实 IP 与白名单判定方式。

本次只核查代码和部署模板，尚未拿到目标 URL，未验证生产网络或修改应用、Nginx 配置。当前工作区原有文件不作改动。

## 仓库现状与修改点

frontend/src/app/CockpitLink.tsx 已实现排产、计收驾驶舱的新窗口与窗口复用，格物入口可复用该组件。当前 /workbench/capability 为本系统四类能力指标统计页，不能未经确认直接删除整个现有入口。

Nginx 的 HTTP、HTTPS 模板目前仅代理 /api/ 等现有路径，未提供格物外部系统代理。新增固定目标的专用代理前缀，例如 /external/gewu/，须同时覆盖页面、资源、接口、必要的 WebSocket 和重定向。不得挪用本系统的 /api/、/assets/ 根路径，避免路由冲突。若目标无法部署于子路径，优先评估独立域名或端口，而非大量替换页面字符串。

部署脚本 deploy/deploy.sh 会由模板生成站点配置。因此需同步修改 deploy/templates 下相应模板、deploy/deploy.conf.example 及参数校验、渲染逻辑，不能仅手改服务器配置后任其在下一次发布时被覆盖。本地 Vite 当前只代理 /api；需要本地联调时再增加代理链路。Mac 未获白名单时，本地代理直接连接目标仍不满足要求，需经已获授权的服务器。

Java 无需承担整站页面转发；建议增加轻量的驾驶舱访问鉴权接口，供 Nginx auth_request 检查登录和角色。前端隐藏菜单不能阻止直接访问代理 URL。新窗口导航不能依赖 React 的自定义请求头，应按正式会话方案处理。此方案本身无需新增业务表。

## 目标系统的联调条件

须核对 HTML、JavaScript 中的绝对地址，接口域名、登录跳转、Cookie 的 Domain/Path、Host、HTTPS SNI 与证书，以及实时连接。仅代理首页不足以保证后续请求经服务器。302 不能把用户重新带回原站；目标登录与 NDI 登录分别处理，IP 白名单不等于免登录或单点登录。

代理目标由服务端固定配置，不做任意 URL 转发。NDI 会话用于本地鉴权，不应直接传给目标系统。外部页面若与 NDI 共用源，其脚本具有该源的浏览器权限；目标由独立团队维护时，应评估专用子域隔离和对应的登录衔接。若仅使用现有 IP 入口，先验证目标支持专用路径前缀再确定配置。

## 验证与待补信息

拿到完整 URL、目标登录方式、接口与资源域名及访问角色后，先从已加入白名单的服务器验证连通性，再生成具体配置。浏览器检查网络请求，确认受白名单保护的请求均未直连原站；验证图表、筛选、登录、刷新、下载及新窗口复用。未登录、无权账号及绕过菜单直接访问代理地址均应被拦截。正式发布前校验 nginx -t，并回归原 NDI API、静态资源和驾驶舱。

参考 Nginx 官方文档：[代理模块](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)、[鉴权子请求](https://nginx.org/en/docs/http/ngx_http_auth_request_module.html)。auth_request 是否可用需检查服务器实际 Nginx 编译模块，不能假定已启用。

## 出口服务器 curl 结果补充

用户确认出口 IP 已报送客户、目标不要求账号密码、首版所有已登录 NDI 账号均允许访问。访问范围据此确定为有效登录会话，不额外增加业务角色条件。

所提供日志显示目标主机 18085 端口 TCP 连接及 TLS 握手完成，随后收到 HTTP 412。该证据确认网络链路已有 HTTP 响应，但不能证明 IP 白名单和目标安全策略已全部放行，也未取得实际驾驶舱页面。响应没有展示重定向，而是包含混淆 JavaScript、动态 meta、根路径脚本和空正文，形态符合安全网关的浏览器环境／JavaScript 校验页；这是基于响应内容的判断，尚不能确认具体厂商或规则。普通 curl 不会执行这些脚本，添加 User-Agent、Referer 和保存 Cookie 并不足以完成此类校验。

优先请客户或目标系统运维核查此次请求的安全网关日志，确认实际看到的源 IP、命中的规则及访问令牌有效性，并按正式授权方式放行反向代理所需业务页面、接口和资源。无需尝试破解校验脚本或复制其他浏览器的校验 Cookie。取得正常页面后再核对依赖路径。

若目标必须保留浏览器校验，普通 Nginx 代理只会转发校验页面，并不会替用户执行 JavaScript；浏览器仍需通过代理加载并执行校验资源。当前校验脚本使用根路径，这增加了子路径代理适配复杂度，需核对动态资源、Cookie、Host、Origin、跳转和绑定 IP 等行为。必要时采用独立代理域名，并设计 NDI 登录衔接，不能直接宣称单个 proxy_pass 即可接通。

此次附件中的入口 URL 带有访问令牌和 Cookie。本文不复制其值；实施时入口凭据放在服务器受控配置中，日志避免记录查询凭据，且需核对业务脚本是否仍依赖向浏览器传递令牌。本次仍未修改应用代码或服务器配置。

## 四组 HTTP 诊断结果

用户回传的 summary.tsv 显示四组 curl_exit 均为 0，HTTP 均为 412，Content-Type 均为 text/html，redirects 均为 0，challenge_marker 均为 yes。普通请求、浏览器 User-Agent、常见浏览器请求头加 Cookie、Cookie 重试均未取得实际业务页面。响应大小分别为 3036、3010、2998、3113 字节，大小差异本身不能作为业务放行依据。

据此，仅改 User-Agent、补常见请求头或保存重放本组 Cookie，没有解决当前校验。不能据此判定出口白名单未配置；也可能是来源 IP 放行后仍叠加其他安全策略。普通 Nginx 的请求头转发不会自动执行浏览器脚本，尚不能承诺直接配置即可访问。

下一步优先请目标运维按请求时间和出口 IP 查安全日志，确认命中规则及授权反向代理的接入方式，包括是否为该出口和必要业务路径设置浏览器校验豁免，或提供服务端适配入口。若服务器已有正常浏览器环境，另用 browser-probe.cjs 验证真实浏览器是否能加载业务页；该结果只能区分浏览器依赖，不能替代后续完整代理验证。本次未修改应用或生产配置。

## 服务器浏览器环境核查与替代验证

用户输出为 CentOS 7、x86_64；当前账号 PATH 找不到 Node 和常见 Chromium／Chrome 命令，也未发现当前用户默认 Playwright 缓存路径。这说明现有脚本没有可直接使用的环境，不代表全机绝对不存在其他用户或容器中的浏览器。现代 Playwright 的系统支持范围不含 CentOS 7，不建议为本次诊断在生产宿主机升级系统库。

可先采用本地正常浏览器加 SSH 动态端口转发：在 Mac 使用已有 SSH 连接参数创建仅监听 127.0.0.1:1088 的 SOCKS5 入口，再用独立 Chrome 用户目录连接该代理。浏览器和页面 JavaScript 在本地运行，目标网站 TCP 连接经 SSH 服务器发出。需 SSH 服务允许转发且客户端能够按现有认证方式连接到同一台已获授权出口的服务器。若需跳板机，沿用已有 SSH 跳板配置；若报 administratively prohibited，交由服务器管理员核查转发策略，不自行修改 sshd。

该路径只用于区分真实浏览器访问与 curl 的差别，不等于 Nginx 反向代理已通过，也不应作为最终用户日常使用架构。测试完成关闭专用浏览器窗口，并用 Ctrl+C 终止隧道。本次不改动 NDI 或服务器配置。

Mac 测试命令（替换 SSH 地址、端口，沿用现有密钥或跳板参数）：

```bash
ssh -N -D 127.0.0.1:1088 -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -p 22 rain@服务器SSH地址
```

保持该终端运行，在 Mac 另一个终端启动独立 Chrome：

```bash
open -na "Google Chrome" --args \
  --user-data-dir="$(mktemp -d /tmp/ndi-gewu-chrome.XXXXXX)" \
  --proxy-server="socks5://127.0.0.1:1088" \
  --disable-quic
```

仅在该独立窗口粘贴完整目标链接。无需在服务器安装 Node 或浏览器，也不改变 Mac 系统全局代理。成功显示业务页只证明真实浏览器经服务器访问可行，不证明 Nginx 改域名后的代理链路已经适配。若仍为校验页，则继续请客户查策略；若为 SOCKS 连接错误或 SSH 转发被拒绝，先处理隧道条件，不归因于目标 412。

## Windows 经 VPN 的验证方式（2026-12-07）

用户当前链路为 Mac 经 SSH 连接 Windows 跳板，再经 Windows 的 VPN 访问服务器。在 Windows 直接测试更方便，但浏览器必须使用终止在目标服务器的 SSH SOCKS 隧道，不能仅依赖 Windows 的 VPN。VPN 提供到服务器的网络路径，不保证直接访问目标网站时使用服务器的已登记出口。

在 Windows PowerShell 中先执行 ssh -V。已有 OpenSSH 客户端时，使用平时从 Windows 登录服务器的地址、端口及认证参数：

```powershell
ssh -N -D 127.0.0.1:1088 -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -p 22 rain@服务器VPN内网地址
```

保持终端运行。在另一个 PowerShell 中启动独立 Chrome（浏览器路径按实际安装位置调整）：

```powershell
$profileDir = Join-Path $env:TEMP ("ndi-gewu-chrome-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $profileDir | Out-Null
Start-Process -FilePath "C:\Program Files\Google\Chrome\Application\chrome.exe" -ArgumentList @(
  "--user-data-dir=`"$profileDir`"",
  "--proxy-server=socks5://127.0.0.1:1088",
  "--disable-quic"
)
```

在该专用窗口粘贴完整业务链接。若 Chrome 安装在 C:\Program Files (x86) 或用户目录，应改为实际路径。结束后关闭专用浏览器，并在 SSH 终端 Ctrl+C。此过程不更改系统全局代理或生产配置。Mac 也并非不能测试：通过 Windows 跳板连接到最终服务器后建立 -D 隧道，同样可用于诊断，但不是本次首选操作路径。

## 浏览器经 SSH 访问后首页 200、白屏（2026-12-07）

用户提供的新响应已包含真实应用外壳：静态 title“格物平台丨物联开发环境”、div#app、应用 app.dfa31f37.js、公共 chunk-vendors.8b37c352.js 和 vc-player-sdk.min.js。该 HTML 仍包含之前观察到的安全校验脚本。与最初空正文 412 相比，首页响应发生变化，但不能认定整个安全链路已经通过。

标题直接写在 HTML 中，显示标题不证明业务 JavaScript 已运行。div#app 初始为空，仍需业务脚本加载、执行并完成初始化及数据请求。首页 200 不能替代脚本、SDK、动态分块和接口验证。尤其脚本 URL 即使返回 200，内容若仍是 HTML 校验页，也会造成脚本解析失败。

下一步在同一专用代理浏览器窗口打开 DevTools：Console 和 Network 开启 Preserve log，Network 开启 Disable cache，然后刷新。先看 Console 第一条红色错误，核查 app、chunk-vendors、vc-player-sdk 的实际请求状态、Content-Type 与 Response 是否为 JavaScript，再看 Fetch/XHR 的失败或长时间 Pending 请求。记录域名、端口、路径、状态和错误类型；分享前遮盖 token、saKey、Cookie、Authorization 及业务响应。不是所有 prefetch 失败都阻止应用启动，优先主脚本与初始化接口。

若出现 Unexpected token '<' 或脚本 MIME 为 text/html，优先核查脚本被校验页替代；若主脚本成功但接口 401/403/412，查目标权限、令牌或安全策略；若出现 ERR_SOCKS_CONNECTION_FAILED、超时或其他域名／端口失败，核查隧道和服务器出站路径；若网络成功但出现 ChunkLoadError 或业务 TypeError，交由目标系统团队结合资源版本和初始化错误定位。仅凭当前首页 HTML 尚不能确认哪一类为实际原因。当前访问链路尚未接入 NDI Nginx，不能将该白屏归因于 NDI 反向代理代码。

## 本次 application 文件与无 XHR 的进一步判断（2026-12-07）

实际读取用户导出的 application 文件，大小为 3082 字节，类型为 HTML。它不是 Console 错误文本，而是请求的响应正文。该正文只有空 body、动态 meta、混淆脚本及一条安全校验外部脚本引用；不包含应用挂载节点 div#app，也不引用 app.dfa31f37.js、chunk-vendors.8b37c352.js。该文件本身没有 HTTP 响应头，不能据此给本次请求补定 412 或 200 状态。

相比上一份带完整应用外壳的 200 响应，本次 application 返回的是纯校验页，尚未取得可启动业务的 HTML。结合前两个业务脚本无内容、没有 Fetch/XHR，最符合当前证据的解释是页面卡在安全校验／业务应用引导之前，而非图表的数据接口已执行后失败。由于正文未引用两个业务脚本，它们在本次导航中甚至可能没有发起；“无内容”不能直接解释为脚本文件不存在。SDK 曾有内容也不能证明本次业务应用已启动，需区分导航时间和保留日志中的旧请求。

目前应由目标平台安全网关运维按同一次请求的时间、实际源 IP、访问路径和校验资源状态排查，确认 IP 白名单的覆盖层级及浏览器校验是否另有独立策略，并提供正式支持的服务器代理接入方式。未知具体厂商和规则，不断言一定是白名单未配置，也不建议继续通过猜请求头或修改安全脚本排障。仅新增 Nginx proxy_pass 不会自动让校验成功，当前不应将此链路视作已接通后再集成 NDI。

## 客户修复后进入整站代理实施阶段（2026-12-07）

用户确认：客户调整后，Windows Chrome 经终止于目标服务器的 SSH SOCKS 隧道，已经正常显示实际驾驶舱。此证据说明真实浏览器经该服务器访问可行；不要求最终用户安装代理或建立隧道。正式链路应改为“用户浏览器 → NDI Nginx 代理入口 → 目标系统”，浏览器负责渲染与执行 JavaScript，服务器负责 HTTP 转发，不需要服务器安装浏览器。

SSH SOCKS 透传保留目标域名和端到端 TLS；反向代理会改变浏览器所见 origin。因此仍需完整验证路径、Cookie、重定向、Origin、安全校验和实时连接，不能把隧道测试成功等同于 Nginx 已适配。应先重新运行既有 HTTP 对比脚本，确认修复后普通服务端请求是否仍为校验页。若 curl 仍被校验但浏览器成功，应以真实浏览器通过 Nginx 的完整联调结果为准，不设计长期共享校验 Cookie 或服务器浏览器中转。

原页面已知使用 /studio/publish-app/ 下的资源，还曾出现根路径安全脚本；实际数据接口、其他域名和端口待按当前成功页面核对。建议先以隔离的临时代理站点完整保留目标路径测试，不占用 NDI 的 /api/、/assets/。正式路径或专用域名的选择取决于实际应用的 base path、Cookie 及 HTTPS 要求；若使用专用域名，还需设计 NDI 登录衔接。

仓库会话 Cookie ndi_session 的 Path 为 /，因此同源代理路径具备浏览器自动携带登录会话的条件。Nginx auth_request 可向现有 /api/v1/auth/me 校验有效登录；正式实现也可新增仅返回状态码的轻量接口。无需新增角色权限或业务表。不应把 ndi_session 原样转发目标系统，目标自身 Cookie 需单独处理。入口、数据接口及需要保护的资源均须执行访问检查，不能只在菜单中隐藏入口。

NDI 前端复用 CockpitLink 打开代理地址。Nginx 配置覆盖页面、资源、接口及实际需要的 WebSocket，设置目标 Host、HTTPS SNI、证书校验、Cookie 和 Location 处理；仅映射固定受控目标。同步维护部署模板、参数及脚本，避免后续发布覆盖。保留原能力指标统计页面，单独增加格物驾驶舱入口，不未经确认替换四类统计。

建议下一步取得修复后的 summary.tsv 与 nginx -V 输出，在隔离配置验证整站加载和目标请求均经服务器后，再接入登录鉴权及菜单。验收同时覆盖正常账号、未登录直达、退出后刷新、原 NDI 页面及原排产／计收驾驶舱。未修改生产配置或应用代码。

## 修复后的 HTTP 与 Nginx 条件核对（2026-12-07）

本次实际读取 Desktop/summary.tsv：普通请求、浏览器 User-Agent、浏览器请求头及 Cookie、复用 Cookie 四组均为 curl_exit=0、HTTP 200、text/html、2645 字节、0 次重定向、challenge_marker=no。结合用户确认真实浏览器已正常展示驾驶舱，说明普通服务器获取入口 HTML 的前置障碍已消除。此摘要不包含资源和接口结果，仍不等同于整站代理验收通过。

用户提供的 Nginx 1.26.1 编译参数包含 http_ssl、http_auth_request 和 http_sub 模块，且支持 TLS SNI。现有构建具备 HTTPS 上游代理和登录子请求鉴权能力，无需为这几项功能重新编译。sub_filter 不是默认处理方案，先验证原始路径、Cookie 和重定向。

下一步先运行既有 nginx-probe.sh，参数为此前 http-probe.sh 打印的结果目录（包含 target.url）。该脚本启动独立、本机监听的临时实例，开启上游证书校验，不修改现有站点，结束自动停止。此脚本只验证首页代理：即使返回 200，仍需另行完成浏览器整站联调，不能将 /probe 当成最终驾驶舱入口。

正式配置还需核对 NDI 实际访问地址的协议、主机、端口和当前生效的 server 配置，以确定资源路径与登录 Cookie 方案。尚未修改应用代码、生产 Nginx 或部署模板，也尚未执行完整整站代理验收。
