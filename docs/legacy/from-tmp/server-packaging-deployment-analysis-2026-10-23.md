# 前后端打包与新服务器部署分析

> 后续已明确使用 Nginx，推荐方案调整为前后端分目录交付。以同目录下 `nginx-deployment-adjustments-2026-10-23.md` 为准；本文保留为无 Nginx 场景的备选分析。

## 一、结论与现状

面向本项目维护人员，建议采用“本地构建 React，将静态产物并入 Spring Boot 可执行 JAR，Linux 服务器使用 systemd 管理单个应用”的方案。服务器不安装 npm、Node.js 或 Maven；已有 MySQL、MinIO 继续独立运行。本文为代码审查后的实施建议，尚未新增打包脚本、部署脚本或修改应用配置，也未连接新服务器。

当前后端为 Java 21、Spring Boot 3.5.16，Maven 已配置可执行 JAR；前端为 React、TypeScript、Vite，`npm run build` 输出静态文件。`pom.xml` 尚未将前端构建和静态资源纳入 JAR，因此当前执行 Maven 打包得到的只是后端。

前端接口使用 `/api/v1/...` 相对路径，适合同源部署。开发态 `5173` 端口和 Vite 的 `/api` 代理不参与服务器运行。前端使用 BrowserRouter，需补充项目详情等页面直接访问及刷新的路由回退。后端 `SecurityConfig` 当前对未列出的路径执行 `denyAll`，因此还需仅放行页面入口、构建资源和明确的页面路由，不能放行所有请求，也不能将 API 或缺失的 JS 文件回退为 HTML。

Spring Boot 支持从 classpath 静态目录提供页面，符合本方案的单 JAR 交付方式。[Spring Boot 3.5 静态资源说明](https://docs.spring.io/spring-boot/3.5/reference/web/servlet.html#web.servlet.spring-mvc.static-content)

## 二、目标操作流程

下列文件名和命令为拟实现的操作入口，当前尚不可直接执行：

```bash
# 开发机：构建并生成交付压缩包
bash scripts/package-release.sh

# 人工上传压缩包到服务器并解压，进入交付目录后：
sudo bash deploy.sh --install-dir /opt/ndi
```

完整顺序为：本地校验工具版本 → 安装前端锁定依赖 → 构建前端 → Maven 测试及打包 → 检查 JAR 包含页面和资源 → 生成校验清单与压缩包 → 人工上传 → 服务器预检 → 部署新版本 → 检查健康与页面。

本地脚本使用 `npm ci` 和 `npm run build`，再通过独立 Maven 发布 Profile 引入生成目录，避免将 `dist` 复制到受版本管理的源码目录。需隔离构建工作目录，避免清理或覆盖 IDEA 正在运行的 `target/classes`，也避免覆盖运行中的 JAR。普通后端开发仍保留快速构建路径。完整发布验证应包含后端集成测试及浏览器验收；未运行的检查必须在构建记录中明确标记，不能宣称已验证。

交付包建议命名为 `ndi-release-时间戳-提交号.tar.gz`，内部包含：

```text
ndi-release-版本/
├── app.jar                     前后端统一产物
├── deploy.sh                   首次部署及后续更新入口
├── ndi.service                 systemd 服务模板
├── ndi.env.example             无真实密码的配置模板
├── release.json                提交号、构建时间及检查结果
└── SHA256SUMS                  交付文件完整性校验
```

不交付 `node_modules`、原始 Excel、开发数据库密码、本地演示数据或构建缓存。发布包不自动上传，仍由用户手动传输。

## 三、服务器部署与进程管理

本方案假设目标为支持 systemd 的 Linux，已安装 Java 21，并具备 Bash、tar、curl、SHA-256 校验与部署锁工具。首次安装服务和创建运行账号需要 sudo 权限；应用本身使用独立低权限账号运行，不使用 root。若服务器不采用 systemd，应另行设计受控进程管理方式，不将本方案的服务命令直接套用。

服务器目录将程序、配置和持久数据分开：

```text
/opt/ndi/
├── releases/版本号/app.jar      每次上传生成独立不可变版本
└── current -> releases/版本号   当前版本指针
/etc/ndi/ndi.env                独立配置与凭据，更新程序时不覆盖
/var/lib/ndi/                   应用需要持久保存的备份等数据
```

日志交由 journald 管理，后续通过 `journalctl -u ndi` 查看。每次部署保留版本记录，不在运行进程使用的文件上直接覆盖。

部署脚本应先取得部署锁，校验压缩包及文件清单、JDK、目录权限、配置完整性和端口归属，再处理运行中的应用。若端口被其他服务占用，应退出并说明原因，不执行 `pkill java`、按端口强杀或模糊进程匹配。首次遇到非 systemd 托管的旧 NDI 进程时，也应拒绝盲目接管，由维护人员核对后完成一次性迁移。

对已托管的 `ndi.service`：运行中先执行优雅停止并等待退出，再切换版本指针并启动；未运行则直接切换并启动。首次部署先安装服务定义并执行 `daemon-reload`。systemd 的 `restart` 本身也支持“运行则重启、未运行则启动”，但首次安装、文件切换和验证仍需由部署脚本组织。[systemctl 行为说明](https://www.freedesktop.org/software/systemd/man/256/systemctl.html)

停止超时应终止部署并报告，不能在旧进程未退出时切换文件。启动后设置有限等待时间，检查进程状态、`/actuator/health` 的 `UP` 状态、首页、带哈希静态资源，以及 `/projects/...` 深链接返回页面。再验证未登录 API 仍要求认证，避免为了托管页面而意外放开业务接口。单实例停止再启动会产生短暂停机，不属于零停机发布。

## 四、首次配置与依赖检查

应用必须显式使用 `prod` Profile 和 `SESSION` 登录模式，不能沿用默认 `local` 配置。现有 `application-prod.yml` 已支持通过下列环境变量连接外部服务，凭据只在服务器维护；Spring Boot 本身支持外置配置。[外部配置说明](https://docs.spring.io/spring-boot/3.5/reference/features/external-config.html)

| 配置 | 用途及限制 |
| --- | --- |
| `SPRING_PROFILES_ACTIVE=prod` | 使用服务器数据库与存储配置 |
| `NDI_AUTH_MODE=SESSION` | 通过账号密码登录，不启用开发身份选择 |
| `NDI_DATASOURCE_URL/USERNAME/PASSWORD` | 指向专用业务库和具备迁移权限的账号 |
| `NDI_MINIO_ENDPOINT` | Java 服务能访问的 MinIO S3 API 地址 |
| `NDI_MINIO_PUBLIC_ENDPOINT` | 用户浏览器能访问的对象地址，不是控制台端口 |
| `NDI_MINIO_ACCESS_KEY/SECRET_KEY/BUCKET` | 存储凭据及预先创建的专用 Bucket |
| `NDI_BOOTSTRAP_ADMIN_LOGIN/PASSWORD` | 空库首次管理员初始化，后续移除初始化密码配置 |
| `NDI_SECURE_COOKIE=true` | 正式入口使用 HTTPS，确保登录与 CSRF Cookie 正常工作 |

首次缺少配置时，部署脚本只生成受限权限的模板并退出，不先停旧服务，不写入默认密码。外部配置权限应限制为管理账号及必要的服务读取权限，不能将环境文件完整打印进部署日志。

MySQL 需核对版本与本项目 MySQL 8.x 迁移兼容性，提前创建专用数据库。Flyway 在应用启动时执行迁移，不替用户创建 MySQL 服务；已有 MySQL、MinIO 不表示已有业务数据或账号。MinIO 的 `prod` 配置关闭自动建桶，须提前创建 Bucket 并核对权限。浏览器直传还需检查 MinIO CORS，HTTPS 页面不能使用被浏览器阻止的 HTTP 对象链接。

无 Nginx 时，HTTPS 由已有网关终止，或配置 Spring Boot 内置 TLS 和证书；不应将关闭安全 Cookie 作为默认部署设置。应用入口端口、防火墙和数据库端口均应按新服务器实际配置，不照搬本机 Docker 的 3307 映射。

驾驶舱地图当前由后端访问 `geo.datav.aliyun.com` 获取边界。新服务器需允许该访问，或另行提供可信的内网边界地址；“交付包不需要 npm”不代表所有功能天然支持完全断网。根健康端点也未覆盖全部 MinIO 操作，因此上线验收还须实测登录、附件上传下载及地图。

## 五、失败处理与后续实施范围

发布前完成数据库备份与恢复验证；备份由独立运维机制或已配置并验证过的应用备份承担，部署脚本不能默认存在可用备份。未通过预检时保持旧服务不动；启动失败时保留新旧版本、错误日志和原版本指针记录，不重复循环覆盖。

Flyway 已执行的数据库变更不会因为切换旧 JAR 自动撤销。只有确认数据库未改变或新旧程序兼容时，才允许回退程序；否则应报告失败并按数据库恢复方案处理，不承诺无条件自动回滚。单个压缩包的校验清单用于发现文件损坏，不能替代可信传输或发布者身份校验。

后续实现涉及五部分：发布构建 Profile 和本地打包脚本；页面资源白名单与受限路由回退；服务器部署脚本及 systemd 模板；外置配置模板与首次管理员指引；单 JAR 浏览器验收及部署脚本测试。需覆盖首次部署、运行中更新、停止后更新、配置缺失、端口冲突、校验失败、启动失败与并发部署，验证应用停止和文件更新只影响本系统。

本次仅进行了代码和官方说明核对，未执行发布构建、服务器部署或部署脚本测试。素材核对范围为仓库 `pom.xml`、前端构建与请求封装、SecurityConfig、prod 配置、管理员初始化、MinIO 存储和地图客户端；通用知识库未命中本项目的单 JAR/systemd 流程，不引入 Kubernetes 等额外组件。
