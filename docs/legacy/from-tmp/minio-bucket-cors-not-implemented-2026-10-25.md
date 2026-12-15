# 桶级 CORS 返回 NotImplemented 的排查

## 已确认与尚需区分的情况

原先本地 XML 权限问题已经越过。最新错误来自服务端处理 CORS 请求，不能通过 chmod、改成 sudo mc 或扩大应用账号权限解决。

AIStor mc 是客户端，其功能不代表所连接服务端的功能。最新服务器反馈已确认：mc 为 RELEASE.2026-09-19T15-24-59Z，实际服务端为 2025-01-20T14:49:07Z，在线，当前 1 个 Bucket、0 个对象。该服务端对应源码将桶级 CORS 的 PUT/DELETE 列为不支持接口，与本次报错一致。当前全局配置 cors_allow_origin=*，尚未限制为 NDI 应用 Origin。

依据：[开源 MinIO 对应版本路由实现](https://raw.githubusercontent.com/minio/minio/RELEASE.2025-01-20T14-49-07Z/cmd/api-router.go)。AIStor 文档则说明其支持桶级与全局 CORS，两者需要区分：[AIStor CORS 配置](https://docs.min.io/aistor/administration/cors-configuration/)。

## 按顺序执行只读检查

继续用配置了 ndi-admin 的 rain 用户执行，不额外加 sudo：

```bash
mc --version
mc admin info ndi-admin
mc admin config get ndi-admin api
```

第一条为客户端版本，第二条为实际服务端版本及状态，第三条读取 API 配置，其中重点关注 cors_allow_origin。无需发送管理员密码、应用密钥、mc 本地凭据配置或完整 systemd 环境文件。

核对当前预检响应，不创建或修改对象：

```bash
curl --noproxy '*' -i --connect-timeout 3 --max-time 10 -X OPTIONS \
  http://127.0.0.1:9000/ndi-documents/cors-check \
  -H 'Origin: http://106.74.25.235:8088' \
  -H 'Access-Control-Request-Method: PUT' \
  -H 'Access-Control-Request-Headers: content-type'
```

观察 Access-Control-Allow-Origin、Access-Control-Allow-Methods 和 Access-Control-Allow-Headers；仅 HTTP 状态成功不代表跨域规则匹配。当前检查只覆盖直连 MinIO，Nginx 部署后还需通过对象公共入口及真实预签名上传再次验收。

## 该服务器的实际处理顺序

按此前新建 NDI 专用 MinIO 实例的范围，将全局白名单收紧到应用 Origin。如果该实例已用于其他业务，应先核对并保留那些业务的合法 Origin；此操作影响整个实例，不仅是 ndi-documents。

继续使用配置过 ndi-admin 的 rain 账号，执行：

```bash
mc admin config set ndi-admin api cors_allow_origin="http://106.74.25.235:8088"
```

确认命令成功后读取配置：

```bash
mc admin config get ndi-admin api
```

cors_allow_origin 应为 http://106.74.25.235:8088，不再是 *。不执行 config reset，避免重置其他 API 参数。若设置命令明确提示需要重启，安排无对象传输的时段执行以下命令；若未提示且实际响应已生效，不为本步骤额外重启：

```bash
sudo systemctl restart minio
sudo systemctl is-active minio
```

随后重新执行上文 OPTIONS 预检，确认 Access-Control-Allow-Origin 与应用 Origin 精确一致，允许 PUT 且允许 content-type。再用同样的 OPTIONS 命令将 Origin 改成 http://example.invalid，确认响应不为该来源返回允许跨域的 Access-Control-Allow-Origin；不得仅凭状态码判断拒绝。

如果配置显示已变更，但实际响应仍允许所有来源，检查 MINIO_API_CORS_ALLOW_ORIGIN 是否通过服务环境变量覆盖。不要公开完整 systemd Environment 或凭据文件；先保留实际响应继续排查，不要给 Nginx 盲目重复添加 CORS 头。

Nginx 部署后，把预检 URL 换为 http://106.74.25.235:9002/ndi-documents/cors-check，从用户电脑再次检查，并完成浏览器真实附件上传下载。直连 9000 的检查不替代公共入口验收。

## 处理边界

若确认服务端不支持桶级设置，改为该版本支持的全局 CORS，支持的配置项包括 api cors_allow_origin 或 MINIO_API_CORS_ALLOW_ORIGIN。环境变量与持久配置可能有优先级覆盖，设置后必须验证实际响应，不能仅凭配置命令成功认定生效。[开源 MinIO 配置说明](https://github.com/minio/minio/blob/master/docs/config/README.md)

全局白名单应包含应用 Origin `http://106.74.25.235:8088`，不是对象入口 9002。以上为管理员在服务器主动执行的操作说明，本轮未直接覆盖配置或重启服务。原值 * 已在反馈中记录，回退是否恢复为全来源放行仍需评估，不能自动进行。

Bucket 继续保持私有，Java 继续使用 ndi-app 专用账号。CORS 负责浏览器跨域规则，不替代对象授权。若改用全局 CORS，现有环境检测脚本的桶级 CORS 项仍可能显示 UNKNOWN，需结合全局配置、实际预检及附件业务测试人工确认，不能反复执行不支持的桶级接口来消除提示。

本文仅依据已收到的报错、官方文档和对应开源版本源码分析；未连接或修改目标服务器。

## 实际预检结果：应用来源通过

2026-10-25 收到服务器实际响应：直连 http://127.0.0.1:9000 的 OPTIONS 返回 204，Access-Control-Allow-Origin 为 http://106.74.25.235:8088，Access-Control-Allow-Methods 为 PUT，Access-Control-Allow-Headers 为 content-type。确认应用来源的 PUT 预检通过，原桶级 CORS 报错不再是配置此实例的必经步骤。

这只能证明该来源被允许，不能单独证明其他来源被拒绝：此前的全局 * 配置也可能回显请求 Origin。继续用以下命令进行反向检查，不发起实际对象写入：

```bash
curl --noproxy '*' -i --connect-timeout 3 --max-time 10 -X OPTIONS \
  http://127.0.0.1:9000/ndi-documents/cors-check \
  -H 'Origin: http://example.invalid' \
  -H 'Access-Control-Request-Method: PUT' \
  -H 'Access-Control-Request-Headers: content-type'
```

预期不返回允许该非法来源的 Access-Control-Allow-Origin；状态码仍为 204 也不代表放行。若返回 * 或回显 http://example.invalid，白名单限制尚未证明生效，需核对全局配置及环境变量覆盖。

完成这项确认后继续主部署说明第 6 步填写服务器配置。应用来源预检成功不等于整个部署或附件流程已验收；第 8 步的检查、Nginx 公共对象入口验证，以及登录后的真实附件上传封存和下载仍需执行。

## 网络地址补充：hostname -I 与公网入口

服务器 hostname -I 返回 192.168.28.196 和 172.17.0.1，不足以证明原公共入口 106.74.25.235 错误。192.168.28.196 是私网地址；172.17.0.1 也是私网地址，在常见 Docker 配置中用于桥接网络，但本次没有接口明细，不能仅凭地址确认其具体用途。

公网 IP 可能通过云平台的弹性公网地址或 NAT 映射到服务器私网地址，因此不会出现在本机网卡列表中。应在云控制台或网络管理员处确认 106.74.25.235 是否仍映射到这台服务器，以及 8088 和 9002 是否放行。不要仅因 hostname -I 的结果修改地址，也不要使用桥接地址作为浏览器入口。

若浏览器通过公网访问，且确认公网映射有效，保持以下配置：PUBLIC_IP=106.74.25.235，NDI_MINIO_PUBLIC_ENDPOINT=http://106.74.25.235:9002，MinIO CORS Origin=http://106.74.25.235:8088。Java 内网访问 MinIO 的 NDI_MINIO_ENDPOINT=http://127.0.0.1:9000 和 MINIO_UPSTREAM=127.0.0.1:9000 不变。

只有决定让所有客户端通过可达的内网地址访问时，才将上述三个公共入口相关配置同步切换为 192.168.28.196。若同时允许公网和内网应用入口，CORS 需分别列出两个精确 Origin；对象公共地址仍需选择所有目标客户端可达的入口，不能自动跟随每次 hostname -I 的结果。

应用尚未部署或 Nginx 尚未加载对应站点时，访问 8088/9002 失败不单独证明 IP 错误。最终以公共 IP 绑定/映射关系、服务监听、端口转发与安全组策略，以及从用户电脑访问的实际结果综合确认。本次未验证公网映射关系。
