# 使用 Nginx 后的打包部署调整

本文供项目维护人员规划服务器部署，替代上一份分析中推荐的“前端并入 JAR”路径。以下为建议，未修改业务代码、创建部署脚本或连接服务器。默认 Nginx 与 Java 在同一台支持 systemd 的 Linux 服务器。

## 一、交付方式

本地仍使用一个脚本完成 `npm ci`、React 构建、Maven 构建及打包，交付一个压缩包，但包内分为 `backend/app.jar` 和 `frontend/`，另附部署入口、systemd 模板、Nginx 站点模板、外置配置示例及校验清单。服务器不需要 npm、Node.js 或 Maven，需新增 Nginx。

浏览器经 Nginx HTTPS 入口访问：页面和静态资源由 Nginx 提供，`/api/` 原路径转发到 Java。Java 监听 `127.0.0.1:8080`，继续由 systemd 管理；MySQL、MinIO 继续独立运行。Java 不需要打入 React，也不需要新增页面资源白名单或页面路由回退，现有 API 认证和 CSRF 保留。前端已有相对 API 地址，不需要写死服务器 IP；默认部署在域名根路径，若改为 `/ndi/` 子路径，还需调整 Vite base、BrowserRouter basename 和代理路径。

## 二、Nginx 配置重点

以下仅为已配置证书的 HTTPS `server` 内部示意，不是完整可直接安装的站点配置。实际域名、证书、目录和权限须在部署时提供。

```nginx
root /opt/ndi/frontend-current;
index index.html;
client_max_body_size 25m;

location ^~ /api/ {
    # 不附加 URI，保留后端需要的 /api 前缀。
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $http_host;
    proxy_set_header X-Forwarded-Port $server_port;
    proxy_set_header Forwarded "";
    proxy_read_timeout 120s;
    proxy_intercept_errors off;
    add_header Cache-Control "no-store" always;
}

location = /api { return 404; }
location ^~ /actuator/ { return 404; }

location ^~ /assets/ {
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
}

location = /index.html {
    add_header Cache-Control "no-cache";
}

location / {
    try_files $uri $uri/ /index.html;
}
```

API 不参与页面回退，API 的错误响应继续保留；缺失的构建资源返回 404，不返回 HTML。该资源缓存规则仅适用于当前 Vite 带内容哈希的 `/assets/`。需加载 Nginx MIME 类型配置，配置证书、HTTP 至 HTTPS 跳转、默认站点及敏感文件保护。示例按 Nginx 直接面对客户端配置转发头，若前面还有可信负载均衡，应另行设置可信代理链，不能照抄后声称已获得真实客户端地址。[Nginx 路径转发说明](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)、[文件回退与请求体限制](https://nginx.org/en/docs/http/ngx_http_core_module.html)

应用启用 `prod`、`SESSION`，保留 `NDI_SECURE_COOKIE=true`；Java 接收 Nginx 的可信转发头，建议配置 `SERVER_FORWARD_HEADERS_STRATEGY=native`。Java 端口仅对本机开放，不能直接信任互联网传入的转发头。页面与 API 同源，无须为它们开启跨域或改写 Cookie 域。[Spring Boot 代理配置](https://docs.spring.io/spring-boot/3.5/how-to/webserver.html)

## 三、MinIO 与上传限制

建议使用独立 HTTPS 对象域名，例如 `files.example.com`，由 Nginx 转发到 MinIO S3 API。`NDI_MINIO_ENDPOINT` 使用 Java 可达的内网地址，`NDI_MINIO_PUBLIC_ENDPOINT` 使用浏览器可达的 HTTPS 对象地址。保留预签名 URL 的 Host（含必要端口）、对象路径和查询参数，不使用 `/minio/` 前缀改写 S3 路径；MinIO 控制台不作为附件入口。[MinIO Nginx 集成说明](https://min.io/docs/minio/linux/integrations/setup-nginx-proxy-with-minio.html)

对象域名与应用域名不同，仍需给 MinIO 配置精确的浏览器 CORS；不能因为应用 API 已同源而删除对象上传跨域配置。请求限制需分别配置在应用站点和对象站点：当前 Excel 经 Java 上传，单文件 10MB、请求 11MB；附件浏览器直传 MinIO，后端对象校验上限为 20MiB。示例 Nginx 上限 25MiB 只避免代理提前拦截，不提高业务允许大小。对象站点还需检查上传超时及请求缓冲策略，禁止在访问日志中记录完整预签名查询参数。

## 四、部署脚本调整

服务器脚本先校验全部文件、配置、目录权限、端口和 Nginx 站点配置，检查失败时不停止旧 Java 服务。运行中仅优雅停止本应用，更新独立后端版本并启动；健康通过后再发布匹配的前端版本，随后通过 Nginx 验证首页、资源、深链接和 API。前后端版本、原指针及迁移状态共同记录。单实例更新仍有 API 暂停窗口，不属于零停机部署。

仅更新静态文件指针通常无需重新加载 Nginx；改变站点配置时先 `nginx -t`，再 reload，不停止整台机器的 Nginx。脚本只管理本应用的站点文件，不覆盖其他站点或擅自安装软件。Nginx worker 需有静态目录读取与逐级目录访问权限，启用 SELinux 时还需核对资源标签及代理连接策略。

配置、证书、密码和备份不随版本覆盖。保留旧版本及日志，但旧版本目录本身不足以支持旧页面的懒加载资源，需确保旧哈希资源在原 URL 下仍能访问并设置保留期限。启动失败沿用数据库迁移兼容性检查，不承诺切回旧 JAR 就恢复数据库。

实施清单相应改为：前后端分目录打包脚本、systemd 模板、Nginx 应用站点及对象站点模板、外部配置与服务器部署脚本。验收须覆盖首次部署、重复部署、配置错误不停止旧服务、未登录 API、HTTPS 登录与 CSRF、详情刷新、真实导入、MinIO 上传下载和已有站点不受影响。本文仅核对了现有代码和官方文档，未执行 Nginx 配置测试或服务器验收；素材为现有前端构建/API 封装、SecurityConfig、prod 配置及 MinIO 预签名实现，知识库未命中本项目的具体部署流程。
