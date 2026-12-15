# IP 与 HTTP 部署操作说明（按执行顺序）

本文面向项目维护人员，按“本地打包 → 上传解压 → 基础检测 → 准备数据库 → 准备 MinIO → 填写配置 → 网络授权 → 部署前检查 → 部署 → 验收”的顺序执行。首次部署从第 1 步开始，后续版本更新按第 11 节执行。

适用环境为 Java 21、MySQL 8、MinIO、Nginx 同机运行的 CentOS 7 服务器，无域名和 HTTPS 证书。默认应用入口为 `http://服务器IP:8088`，附件入口为 `http://服务器IP:9002`；服务器不需要 npm、Maven 或 Docker。

HTTP 明文传输账号、会话及附件，仅应在受控网络使用。HTTP 模式必须设置 `NDI_SECURE_COOKIE=false`，未来切换 HTTPS 时改为 true。CentOS 7 的维护风险及目标服务器的实际状态不因脚本兼容而消除。

## 第 1 步：在本地 Mac 打包

执行位置：本地 Mac 的 NDI-Java 项目根目录。

```bash
bash scripts/package-release.sh
```

需同时执行完整后端集成验证时，使用以下命令替代上面的命令，本机需已启动 Docker：

```bash
bash scripts/package-release.sh --verify
```

完成条件：命令成功结束，生成 `dist/releases/ndi-release-时间戳-提交号.tar.gz`。包内包含后端 JAR、前端静态文件、部署脚本、环境检测脚本、配置模板、MinIO 策略模板和校验清单。不要上传整个源码目录、node_modules 或本地凭据。

## 第 2 步：上传、解压并进入交付目录

执行位置：目标服务器。

手动将上一步的压缩包上传到专门的交付目录。在该上传目录中执行以下命令；将示例文件名、目录名替换成实际版本：

```bash
tar -xzf ndi-release-实际版本.tar.gz
cd ndi-release-实际版本
ls
```

完成条件：当前目录中存在 `deploy.sh`、`check-env.sh`、`application.env.example`、`deploy.conf.example` 和 `templates/`。后续没有另行说明的命令，都在该交付目录执行。

不要在交付目录内保存真实凭据、修改交付文件或添加临时文件。部署脚本会核对文件清单，额外文件也会导致校验失败。服务器配置放在后续创建的 `/etc/ndi/` 中。

## 第 3 步：进行基础环境检测并初始化配置文件

执行位置：目标服务器的交付目录。

```bash
sudo bash check-env.sh --public-ip 实际服务器IP
```

此时尚未填写应用配置，出现配置、SQL 登录、Bucket 或 CORS 的 UNKNOWN 属于预期。先处理缺少 Java 21、Nginx 配置无效、MinIO 未就绪等基础阻断项；第 8 步会再次检测完整配置。

检测只读取环境和探测连接，不安装软件、不创建数据库或 Bucket、不停止服务、不输出密码。若希望在打包上传前单独检查服务器，也可先上传仓库的 `scripts/check-server-env.sh`，执行同样的参数；独立脚本名称为 `check-server-env.sh`，包内名称为 `check-env.sh`。

接着创建缺失的配置文件：

```bash
sudo bash deploy.sh --init-config
```

完成条件：存在 `/etc/ndi/deploy.conf` 和 `/etc/ndi/application.env`。初始化不会覆盖已有配置，也不会启动应用。目录为 root 所有、0700，凭据文件为 0600。

## 第 4 步：准备应用数据库和专用账号

执行位置：目标服务器，由 MySQL 管理员操作。

确认 MySQL 8 已运行，准备专用 UTF-8 数据库（本文示例为 `ndi`）及n diySQL 已安装，不代表应用库和应用账号已存在。若目标库已有数据，先完成备份并确认恢复方式；不得通过清空数据库处理部署错误。

应用启动时 Flyway 自动创建和升级业务表，应用账号需具备迁移涉及的建表、改表、索引及数据操作权限，不使用 MySQL root。确认应用连接来源与 MySQL 账号授权来源一致。

完成条件：取得实际数据库主机、端口、库名、应用账号和密码，并验证该账号访问目标库。服务器示例端口为 3306；不要照搬开发 Docker 使用的 3307。上述连接信息将在第 6 步写入 `/etc/ndi/application.env`，无需修改源码的 `application-local.yml`。

## 第 5 步：准备 MinIO 私有 Bucket、应用密钥和 CORS

执行位置：目标服务器，由 MinIO 管理员操作。

MinIO 是对象存储，不需要创建关系型“数据库”，但必须准备 Bucket。发布配置为 `auto-create-bucket: false`，不会自动创建 Bucket。

### 5.1 准备管理员工具和别名

安装与服务版本匹配的 MinIO 客户端 mc，并在受保护的管理员会话中配置管理别名，本文使用 `ndi-admin`。先检查 `mc --version` 和相应命令的 `--help`。别名初始化需使用服务器真实地址及管理员凭据，不要将凭据写入本文、日志或仓库。

以下命令由同一个已配置 mc 别名的维护账号执行。若改用 sudo，需确保 root 也配置了相应别名；不同账号的 mc 配置不共用。

### 5.2 创建私有 Bucket

```bash
mc mb --ignore-existing ndi-admin/ndi-documents
mc anonymous set none ndi-admin/ndi-documents
mc anonymous get ndi-admin/ndi-documents
```

完成条件：`ndi-documents` 存在，匿名策略为私有，不开放匿名读写。

### 5.3 配置应用专用用户及权限

通过本机版本支持的 MinIO 管理工具创建应用专用用户和访问密钥，不将 MinIO root 密钥交给 Java 应用。以下针对已经执行 `mc admin user add ndi-admin ndi-app "$APP_SECRET"` 的情况：用户已经创建，无需重复添加，也不要重新生成 APP_SECRET，否则可能使已保存的密码与账号实际密码不一致。

交付包的 `minio-app-policy.json.example` 限定 `ndi-documents` 的对象读写、删除及必要列表操作，不授予创建 Bucket、管理用户或其他 Bucket 权限。使用其他桶名时，在交付目录外复制模板并修改两个 Resource，同时在后续配置中保持桶名一致。

在解压后的交付目录，用配置过 ndi-admin 别名的同一个账号执行，不要随意切换 sudo：

```bash
ls -l minio-app-policy.json.example
mc admin policy create ndi-admin ndi-app minio-app-policy.json.example
mc admin policy attach ndi-admin ndi-app --user ndi-app
mc admin user info ndi-admin ndi-app
mc admin policy info ndi-admin ndi-app
```

逐条确认命令成功后再继续。这里的策略名和用户名都使用 ndi-app，但属于不同概念；user info 应显示用户启用且已关联该策略，policy info 应仅授权 ndi-documents。不要改用覆盖全部 Bucket 的通用 readwrite 或管理策略。模板缺失时先从项目的 deploy 目录取回原文件，不要在交付目录手工拼接一个新文件绕过校验。[AIStor 创建策略](https://docs.min.io/aistor/reference/cli/admin/mc-admin-policy/mc-admin-policy-create/)、[关联用户策略](https://docs.min.io/aistor/reference/cli/admin/mc-admin-policy/mc-admin-policy-attach/)

在同一个 Bash 会话中配置应用测试别名。若 APP_SECRET 已因新开终端丢失，应输入之前保存的密码，而不是重新生成：

```bash
if [ -z "${APP_SECRET:-}" ]; then
  read -r -s -p "输入之前保存的应用密码：" APP_SECRET
  printf '\n'
fi
mc alias set ndi-app-check http://127.0.0.1:9000 ndi-app "$APP_SECRET"
mc stat ndi-app-check/ndi-documents
```

mc 会将别名凭据保存在当前用户的本地配置中，不公开该配置，也不要使用 shell 的 set -x 记录含密钥的命令。命令参数在执行期间可能被有权限的本机进程查看，应在受保护的管理会话操作。

验证专用账号的对象写入、读取和删除，测试仅使用独立随机对象，不触碰现有业务资料：

```bash
NDI_TEST_OBJECT="deployment-check/$(openssl rand -hex 12).txt"
printf 'NDI storage permission check\n' | mc pipe "ndi-app-check/ndi-documents/$NDI_TEST_OBJECT"
mc cat "ndi-app-check/ndi-documents/$NDI_TEST_OBJECT"
mc rm "ndi-app-check/ndi-documents/$NDI_TEST_OBJECT"
unset NDI_TEST_OBJECT
```

若写入或读取失败，停止后续操作并核对错误，不能据此开放匿名访问。应用账号没有管理用户、查看服务器管理信息或修改 CORS 的权限属于正常边界；CORS 由 ndi-admin 在第 5.4 步配置。

验证成功后，在第 6 步的 `/etc/ndi/application.env` 中填写 `NDI_MINIO_ACCESS_KEY=ndi-app`，`NDI_MINIO_SECRET_KEY` 填创建该用户时保存的实际 APP_SECRET；不能写成 `$APP_SECRET` 或 `${APP_SECRET}`，systemd 环境文件不进行这种变量替换。填妥并安全保存密码后再执行 `unset APP_SECRET`。

完成条件：专用用户已启用并关联限桶策略，应用账号读写删除测试通过，原应用密码已妥善保存。随后继续第 5.4 步配置 CORS，尚不能仅凭本步骤认定浏览器附件流程已通过。

### 5.4 配置浏览器跨域规则

#### 本服务器执行路径：全局 CORS

已根据 2026-10-25 的实际反馈确认：客户端 mc 为 AIStor RELEASE.2026-09-19T15-24-59Z，服务端为 2025-01-20T14:49:07Z，不支持桶级 CORS 写入；当前全局 cors_allow_origin=*。本服务器不执行下面的桶级 XML 设置，改为用配置了管理员别名的 rain 账号执行：

```bash
mc admin config set ndi-admin api cors_allow_origin="http://106.74.25.235:8088"
mc admin config get ndi-admin api
```

逐条确认成功。该调整影响整个实例，以此 MinIO 专用于 NDI 为前提；若已有其他业务，先核对并保留其 Origin。只有命令提示需要重启时，才在无传输任务的时段通过 `sudo systemctl restart minio` 重启并确认服务运行。使用下列只读预检验证实际效果，不创建对象：

```bash
curl --noproxy '*' -i --connect-timeout 3 --max-time 10 -X OPTIONS \
  http://127.0.0.1:9000/ndi-documents/cors-check \
  -H 'Origin: http://106.74.25.235:8088' \
  -H 'Access-Control-Request-Method: PUT' \
  -H 'Access-Control-Request-Headers: content-type'
```

完成条件：响应的 Access-Control-Allow-Origin 精确匹配应用 Origin，并允许 PUT 及 content-type。若环境变量覆盖导致实际效果不符，继续排查，不仅凭 config get 判断成功。之后直接进入第 6 步；Nginx 部署后仍需公共对象入口和浏览器附件流程验收。现有检测脚本的桶级 CORS UNKNOWN 需按全局配置及实测结果人工核对。完整说明见 [兼容性排查与处理](minio-bucket-cors-not-implemented-2026-10-25.md)。

#### 其他支持桶级 CORS 的服务端：XML 路径

先区分客户端和服务端：安装 AIStor 版 mc 不代表服务端是 AIStor，也不代表支持桶级 CORS。用 `mc --version` 查看客户端，用 `mc admin info ndi-admin` 查看实际服务端。下面的桶级 XML 操作仅适用于服务端支持该接口的情况。

若返回 `A header you provided implies functionality that is not implemented`，停止重复执行桶级设置，不要为此放宽 Bucket 或账号权限。部分开源 MinIO 版本明确拒绝 PUT Bucket CORS，需核对全局 `api cors_allow_origin` 或 `MINIO_API_CORS_ALLOW_ORIGIN` 的配置路径。先执行 `mc admin config get ndi-admin api` 读取当前设置，再按实际版本处理；全局设置影响实例下所有 Bucket，需保留其他业务已使用的 Origin，不能直接覆盖。详见 [桶级 CORS 兼容性排查](minio-bucket-cors-not-implemented-2026-10-25.md)。

将交付包的 CORS 模板复制到服务器配置目录，避免改动交付包原文件：

```bash
sudo install -m 0600 minio-cors.xml.example /etc/ndi/minio-cors.xml
sudoedit /etc/ndi/minio-cors.xml
```

把 AllowedOrigin 改成实际应用 Origin：`http://实际服务器IP:8088`，不是附件端口 9002，不带路径或末尾斜线。如果计划修改应用端口，这里同步使用新端口。

继续用配置过 ndi-admin 别名的账号执行。该文件为 root 所有、0600，普通 rain 用户无法直接读取；由 sudo 读取文件，通过标准输入交给仍以 rain 身份运行的 mc。AIStor mc 支持用末尾的 `-` 从标准输入读取 CORS XML：

```bash
sudo cat /etc/ndi/minio-cors.xml | mc cors set ndi-admin/ndi-documents -
mc cors get ndi-admin/ndi-documents
```

确认第一条成功后再运行第二条。不要改成 `sudo mc`，除非 root 也配置了管理员别名；也不要为了读取 XML 给 `/etc/ndi` 或 application.env 放宽权限。这里的 permission denied 若指向本地 XML 文件，代表配置尚未提交，并不说明 Bucket 权限不足。

完成条件：CORS 包含实际应用 Origin，保留模板的 GET、PUT、HEAD 等规则。CORS 不等于匿名授权，私有对象仍通过短时预签名链接上传和下载。[MinIO 匿名策略](https://docs.min.io/aistor/reference/cli/mc-anonymous/)、[Bucket CORS](https://docs.min.io/aistor/reference/cli/mc-cors/mc-cors-set/)

## 第 6 步：填写服务器部署配置及应用凭据

执行位置：目标服务器。

本服务器公网 IP 已确认是 106.74.25.235。hostname -I 中的 192.168.28.196 是私网地址，不替换本节的浏览器公共入口；172.17.0.1 也不用于浏览器访问。以下已填入已确认的 IP、Java 21 路径、MinIO 应用账号及桶名；数据库实际端口、账号、密码和首次管理员密码仍需在服务器本地填写。

### 6.1 填写 IP、端口及 Java 路径

```bash
readlink -f "$(command -v java)"
sudoedit /etc/ndi/deploy.conf
```

按当前服务器填写以下配置；已有配置中修改对应行，不重复追加同名键：

```properties
DEPLOY_MODE=http
PUBLIC_IP=106.74.25.235
WEB_PORT=8088
FILES_PORT=9002
JAVA_BIN=/usr/local/java/amazon-corretto-21.0.12.12.1-linux-x64/bin/java
APP_PORT=8080
MINIO_UPSTREAM=127.0.0.1:9000
START_TIMEOUT=180
DATABASE_BACKUP_CONFIRMED=no
```

JAVA_BIN 已使用服务器确认的 Java 21 路径，不依赖 sudo 的 PATH。PUBLIC_IP 是浏览器入口地址，不是要求绑定到该公网 IP 的本机网卡；无需给服务器额外配置公网网卡。应用、附件代理、Java 和 MinIO 端口不能冲突。DATABASE_BACKUP_CONFIRMED 暂保持 no；核对第 4 步，确认目标数据库为空库或已有可恢复备份后，再改为 yes，否则 --deploy 会主动拒绝执行。注意 MinIO 的 Bucket 为空不能证明 MySQL 数据库为空。

HTTP 模式忽略域名及证书项。若已有旧配置，手动补充上述 HTTP 配置；初始化不会替换已有文件。

### 6.2 填写数据库、MinIO 和首次管理员

```bash
sudoedit /etc/ndi/application.env
```

下面假定 MySQL 同机、监听 3306，应用库名为 ndi；若实际不同，修改 JDBC 中的端口和库名。将数据库账号、数据库密码、MinIO 密钥密码及首次管理员密码的占位值替换为第 4、5 步准备的信息：

```properties
SPRING_PROFILES_ACTIVE=prod
NDI_AUTH_MODE=SESSION
NDI_SECURE_COOKIE=false

NDI_DATASOURCE_URL="jdbc:mysql://127.0.0.1:3306/ndi?useUnicode=true&characterEncoding=utf8&serverTimezone=UTC"
NDI_DATASOURCE_USERNAME=实际数据库应用账号
NDI_DATASOURCE_PASSWORD="替换为实际数据库密码"

NDI_MINIO_ENDPOINT=http://127.0.0.1:9000
NDI_MINIO_PUBLIC_ENDPOINT=http://106.74.25.235:9002
NDI_MINIO_BUCKET=ndi-documents
NDI_MINIO_ACCESS_KEY=ndi-app
NDI_MINIO_SECRET_KEY="替换为创建ndi-app时保存的APP_SECRET实际值"

NDI_BOOTSTRAP_ADMIN_LOGIN=admin
NDI_BOOTSTRAP_ADMIN_PASSWORD="替换为你为本系统设置的管理员强密码"
NDI_BACKUP_DIRECTORY=/var/lib/ndi/backups
```

首次空库需要填写初始管理员的登录名及密码，两者同时填写；已有管理员时不会覆盖其密码。上述账号与 MySQL、MinIO 账号是不同概念。

NDI_MINIO_SECRET_KEY 使用创建用户 ndi-app 时保存的原密码，不是 MinIO root 密码，也不是再次随机生成的新密码。这里填写实际字符串，不能写 `$APP_SECRET` 或 `${APP_SECRET}`。示例 admin 是系统登录名，不是让应用以服务器 root 身份运行。

NDI_MINIO_ENDPOINT 为 Java 到 MinIO 的内网地址，NDI_MINIO_PUBLIC_ENDPOINT 为浏览器访问附件的完整入口，必须与第 6.1 步的 IP 和 FILES_PORT 一致，不加路径。9001 是控制台，不能用作对象入口。

三个地址作用不同：127.0.0.1:3306 用于 Java 访问同机 MySQL，127.0.0.1:9000 用于 Java/Nginx 访问同机 MinIO，106.74.25.235:9002 用于用户浏览器访问附件。MySQL 和 MinIO 的内网地址不改为公网或 Docker 桥接 IP。CORS Origin 继续使用 http://106.74.25.235:8088，与公共附件入口的 9002 端口区分。

使用 `KEY=value`，不写 export、不使用变量替换。特殊字符遵循 systemd EnvironmentFile 的引用和转义规则。不要提交真实凭据，也不要将该文件内容发送给 AI。

完成条件：所有 CHANGE_ME、中文示例值均已替换，两个配置文件中的地址、端口、桶名相互一致。

## 第 7 步：确认 Nginx、网络与 SELinux 授权

本服务器最新进展：用户已确认无需另行设置防火墙，firewalld 为 inactive，SELinux 为 Disabled，且版本 20261023T071731Z-5498bf9c245d 的 deploy.sh --check 已通过。本次跳过新增防火墙规则，不启停 firewalld、不变更 iptables，也不执行 SELinux 授权命令；下文保留为其他环境的条件操作参考。完成空库或备份、账号权限确认后，当前服务器进入第 9 步部署，不重复执行不适用的系统配置。

以下按实际执行顺序检查。除 7.7 的用户电脑测试外，命令都在目标服务器执行。检查命令不改变服务；明确标注为“需要时执行”的命令会修改配置或策略，应确认条件后逐条执行，不整段盲目粘贴。本节不启动 NDI，不要求提前创建 NDI 的 Nginx 站点。

### 7.1 检查 Nginx 服务及配置入口

```bash
sudo systemctl is-active nginx
sudo nginx -t
sudo ls -ld /etc/nginx/conf.d
sudo ls -l /etc/nginx/mime.types
sudo nginx -T 2>&1 | grep -n -F '/etc/nginx/conf.d/*.conf'
```

预期服务为 active，nginx -t 显示语法检查及测试成功，目录和 MIME 文件存在。最后一条用于定位 include 指令；需确认该指令未被注释，且位于 http 块内，不能仅凭 grep 有输出就认定位置正确。

正常结构示意：

```nginx
http {
    # 保留已有其他配置。
    include /etc/nginx/conf.d/*.conf;
}
```

若没有该 include，先查看 nginx -t 报告的主配置路径。通常为 /etc/nginx/nginx.conf，确认后备份并编辑，不覆盖整个文件：

```bash
sudo cp -p /etc/nginx/nginx.conf /etc/nginx/nginx.conf.ndi-before-$(date +%Y%m%d%H%M%S)
sudoedit /etc/nginx/nginx.conf
sudo nginx -t
```

只在检查成功后执行 `sudo systemctl reload nginx`。已有正确 include 时不修改、不重复新增。主配置路径非上述位置时，备份及编辑命令同步使用实际路径。不要在交付目录放入备份，也不要把备份命名成 conf.d 下会被 include 的 .conf。

部署脚本将生成 /etc/nginx/conf.d/ndi.conf；本阶段不手工创建该文件，不手写另一个 8088 或 9002 站点。[Nginx 配置检查参数](https://nginx.org/en/docs/switches.html)

### 7.2 检查端口与内网 MinIO

```bash
sudo ss -lntp | grep -E ':(8088|9002|8080|9000|9001|3306)[[:space:]]'
curl --noproxy '*' -fsS --connect-timeout 3 --max-time 10 -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9000/minio/health/ready
```

首次部署前，8088、9002、8080 通常应空闲，没有相应输出是正常结果；9000 应由 MinIO 监听，探针通常返回 200。9001 是 MinIO 控制台，3306 是示例 MySQL 端口，按实际部署核对。

如果三个应用端口已有监听，先确认进程来源。后续更新时 Nginx 或托管 ndi.service 已监听属于正常情况；首次部署遇到其他服务占用则停止，不按端口强杀。未部署前访问 8088/9002 失败，不是此阶段不通过的依据。

### 7.3 检查主机防火墙归属

```bash
sudo systemctl is-active firewalld
```

如果输出 active，继续：

```bash
sudo firewall-cmd --get-active-zones
sudo firewall-cmd --get-default-zone
ip route show default
```

根据承载服务器网络入口的接口及来源绑定确定实际生效 zone，不能直接假设是 public；存在 source 绑定时也要核对。确定 zone 后，设置下面的变量，并查看当前运行与持久规则。占位内容必须替换：

```bash
NDI_FIREWALL_ZONE='替换为实际生效zone'
sudo firewall-cmd --zone="$NDI_FIREWALL_ZONE" --list-all
sudo firewall-cmd --permanent --zone="$NDI_FIREWALL_ZONE" --list-all
```

如果 firewalld 为 inactive、未安装或由其他平台管理，不为了本次部署直接启动它。只读核对现有规则及管理方式，例如 `sudo iptables -S INPUT`，再由网络管理员在原有防火墙体系中增加入口规则。该服务器可能运行 Docker/集群网络，不清空 iptables、不改链默认策略、不重启网络服务或 Docker。

### 7.4 需要时仅向批准来源放行 8088 和 9002

适用条件：已确认 firewalld 运行且本机由它管理；已有正确规则时不重复新增。先确定实际用户出口公网 IP/32 或批准的网段，不能填服务器自己的公网 IP，也不直接使用 0.0.0.0/0。

在同一个终端设置：

```bash
NDI_ALLOWED_CIDR='替换为批准的客户端出口IP/32或网段'
```

以下逐条添加来源受限的运行规则和持久规则。第一个变量沿用 7.3 中核对的实际 zone：

```bash
sudo firewall-cmd --zone="$NDI_FIREWALL_ZONE" --add-rich-rule="rule family=\"ipv4\" source address=\"$NDI_ALLOWED_CIDR\" port port=\"8088\" protocol=\"tcp\" accept"
sudo firewall-cmd --zone="$NDI_FIREWALL_ZONE" --add-rich-rule="rule family=\"ipv4\" source address=\"$NDI_ALLOWED_CIDR\" port port=\"9002\" protocol=\"tcp\" accept"
sudo firewall-cmd --permanent --zone="$NDI_FIREWALL_ZONE" --add-rich-rule="rule family=\"ipv4\" source address=\"$NDI_ALLOWED_CIDR\" port port=\"8088\" protocol=\"tcp\" accept"
sudo firewall-cmd --permanent --zone="$NDI_FIREWALL_ZONE" --add-rich-rule="rule family=\"ipv4\" source address=\"$NDI_ALLOWED_CIDR\" port port=\"9002\" protocol=\"tcp\" accept"
```

检查：

```bash
sudo firewall-cmd --zone="$NDI_FIREWALL_ZONE" --list-rich-rules
sudo firewall-cmd --permanent --zone="$NDI_FIREWALL_ZONE" --list-rich-rules
```

运行和持久规则分别添加，因此本步骤不依赖 reload；避免 reload 顺带丢弃其他未持久化的运行配置。新增受限规则不会自动收紧原先的宽泛放行、trusted zone 或更优先的规则，7.3 中发现这些情况时需另外评估，不能认为新增规则就完成全局限制。[firewalld 规则说明](https://firewalld.org/documentation/man-pages/firewalld.richlanguage.html)

### 7.5 在云平台或网络平台核对公网安全组和 NAT

在云平台控制台或由网络管理员确认 106.74.25.235 映射到这台服务器（私网地址 192.168.28.196），并允许批准的用户来源访问下表：

| 公网入口 | 目标 | 用途 |
| --- | --- | --- |
| TCP 8088 | 192.168.28.196:8088 | Nginx 应用入口 |
| TCP 9002 | 192.168.28.196:9002 | Nginx 附件入口 |

弹性公网 IP 为一对一映射时通常无需另建端口映射，但仍需安全组授权；若网络使用显式端口转发，则需核对两条转发。具体以该平台实际规则为准，不因 hostname -I 未显示公网 IP 而修改公网入口。

安全组来源同样限制为批准的用户出口 IP/网段。HTTP 会明文传输账号和会话，不向任意互联网来源开放。不要为了该应用增加公网 3306、8080、9000、9001 放行，也不要删除或修改现有 SSH 规则。

### 7.6 检查 SELinux；仅在需要时补充策略

```bash
getenforce
```

Disabled 表示本次没有 SELinux 拦截，跳过本小节策略命令，不需要额外关闭任何设置。Enforcing 需完成下述核对。Permissive 当前不阻断，但建议在恢复 Enforcing 前完成同样的持久策略及验证。不执行 setenforce 0，也不修改系统模式绕过错误。

**工具检查**

```bash
sudo sh -c 'command -v semanage; command -v getsebool; command -v matchpathcon; command -v restorecon'
```

缺少 semanage 时，CentOS 7 对应软件包为 policycoreutils-python，按服务器已批准的软件源安装：

```bash
sudo yum install policycoreutils-python
```

若软件源失败，交由管理员修复或使用受控离线包，不擅自替换系统仓库；其他工具缺失也需先补齐。getenforce 本身不存在时，不能直接认定 SELinux 已关闭。

**允许 Nginx 连接 Java 与 MinIO 上游**

```bash
getsebool httpd_can_network_connect
```

若为 off，再执行：

```bash
sudo setsebool -P httpd_can_network_connect on
getsebool httpd_can_network_connect
```

预期为 on。此布尔值影响受相关策略约束的 Web 服务，不仅限于某一个 Nginx location，按服务器治理要求确认授权。

**允许 Nginx 监听两个入口端口**

```bash
sudo semanage port -l | grep -E 'http_port_t|8088|9002'
```

检查 TCP 8088 和 9002 是否已包含在 http_port_t 的端口或范围中。已属于 http_port_t 时不重复新增；仅对未被定义的端口执行相应命令：

```bash
sudo semanage port -a -t http_port_t -p tcp 8088
sudo semanage port -a -t http_port_t -p tcp 9002
```

如果提示端口已定义，但类型不是 http_port_t，停止并核对原服务用途，不能直接用 -m 抢占类型。grep 只是辅助筛选，仍需注意端口范围；有疑问时查看完整 `sudo semanage port -l` 输出。完成后再次确认这两个 TCP 端口归属正确。

**为 NDI 静态程序目录配置持久文件标签**

先检查现有本地规则：

```bash
sudo semanage fcontext -l -C | grep -F '/opt/ndi'
```

首次部署且没有冲突规则时，执行：

```bash
sudo semanage fcontext -a -t httpd_sys_content_t '/opt/ndi(/.*)?'
```

若同一规则已存在且类型正确则跳过；若存在错误类型或其他重叠规则，先核对原用途，仅在确认该目录专属于 NDI 后由管理员修改该规则，不盲目重复 -a 或覆盖不相干路径。

检查两个部署脚本实际使用的候选路径：

```bash
matchpathcon -n /opt/ndi/shared/assets/check.js
matchpathcon -n /opt/ndi/releases/check/frontend/index.html
```

预期均包含 httpd_sys_content_t；此命令检查策略映射，不要求候选文件实际存在。目录已存在时再执行 `sudo restorecon -Rv /opt/ndi`，首次部署目录尚不存在时无需为此手工创建，部署脚本会创建并恢复标签。不要给 /etc/ndi 或备份目录配置 Web 可读标签。

策略机制依据 [Red Hat 7 SELinux 管理说明](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/7/html-single/selinux_users_and_administrators_guide/index)；实际以服务器本地策略和部署 --check 结果为准。

### 7.7 区分部署前核对与部署后连通性验证

部署前尚未生成 NDI 站点，8088/9002 没有监听是正常现象。不运行临时监听程序、不提前绑定端口来测试，也不以此宣称公网 IP 错误；此阶段确认配置、端口可用、网络授权及 SELinux 策略即可。

第 9 步部署成功后，从用户电脑而非服务器自身执行：

```bash
curl --noproxy '*' -I --connect-timeout 5 --max-time 10 http://106.74.25.235:8088/
curl --noproxy '*' -i --connect-timeout 5 --max-time 10 http://106.74.25.235:9002/minio/health/ready
```

第一条正常应返回页面 200，第二条应通过 Nginx 访问到 MinIO 就绪端点并返回 200。它们是基本连通性验收，不能替代第 10 步的登录、真实预签名附件上传下载和公共入口 CORS 检查。

### 7.8 第 7 步完成条件及下一步

本步完成条件为：现有 Nginx 语法正确并包含标准站点目录；目标端口无未处理冲突；主机防火墙与云安全组/NAT 已核对；SELinux 按实际模式完成必要授权或记录不阻断的当前状态。

返回解压后的交付目录，再执行第 8 步：

```bash
sudo bash check-env.sh --public-ip 106.74.25.235
sudo bash deploy.sh --check
```

每条查看结果后再继续，不直接跳到 --deploy。数据库账号权限等非第 7 步事项也要完成。全局 CORS 已实际验证而桶级接口不支持时，检测脚本的该项 UNKNOWN 需按第 5.4 步人工核对，不改 Bucket 权限来消除提示。

## 第 8 步：重新检测并执行部署预检

执行位置：目标服务器的交付目录。

```bash
sudo bash check-env.sh
```

若 root 已配置与应用账号一致的 MySQL login-path，以及 MinIO 别名，使用增强检测：

```bash
sudo bash check-env.sh --mysql-login-path ndi --minio-alias ndi-app
```

退出码 0 表示本次所检查项目通过，1 表示存在阻断失败，2 表示仍有未验证项。先处理 FAIL；UNKNOWN 按提示补充验证并记录结论，不能直接当成就绪。WARN 包括 HTTP、CentOS 7 维护风险等。

SQL 检测强制连接 application.env 指定的主机、端口和库；login-path 应与应用账号一致，否则不能证明应用凭据有效。检测不执行 DDL，不能完整证明 Flyway 权限。应用 mc 别名只能证明该账号访问情况；最小权限应用账号可能无权读取 CORS 或匿名策略，此时另用管理员账号核对，再单独验证应用权限。

随后执行交付包预检：

```bash
sudo bash deploy.sh --check
```

完成条件：配置、交付包校验、端口及候选 Nginx/systemd 配置检查通过。此步骤不停止旧 NDI 服务、不切换版本，但也不替代真实数据库及附件业务验收。

## 第 9 步：执行首次部署

执行位置：目标服务器的交付目录。

```bash
sudo bash deploy.sh --deploy
```

部署脚本只管理自有 NDI 服务与站点。首次部署直接启动应用；存在托管 NDI 服务时先优雅停止，再切换后端，等待健康检查通过后发布前端并加载 Nginx。不按端口强杀其他应用，不重启 MySQL 或 MinIO。

完成条件：终端显示部署完成及实际应用入口。程序位于 `/opt/ndi/releases/`，服务器凭据继续保存在 `/etc/ndi/`。

若部署失败，先查看第 12 节。新后端失败时不切换新前端，不自动回滚数据库，不要重复删除数据库或发布目录后重试。

## 第 10 步：检查服务并进行浏览器验收

执行位置：先在服务器检查服务，再从用户电脑访问。

```bash
sudo systemctl status ndi.service --no-pager
sudo systemctl status nginx --no-pager
sudo journalctl -u ndi -n 100 --no-pager
```

在用户电脑浏览器打开 `http://实际服务器IP:8088`，验证管理员登录、权限、项目列表与驾驶舱、Excel 预检及导入。继续实际上传一份资料，确认上传、封存和下载成功，浏览器访问的对象地址应指向 `http://实际服务器IP:9002`。

仅首页打开或 MinIO readiness 返回成功，不代表 Bucket 权限、CORS 或附件流程正确。环境检测也不能从服务器自身证明用户网络的防火墙、路由及安全组可达。

完成条件：服务持续运行，用户电脑访问两个入口正常，登录和核心业务验收通过。真实凭据和带签名的对象链接不得粘贴到公开日志或问题反馈中。

## 第 11 节：后续版本更新的执行顺序

不重复创建数据库或清空 MinIO，不覆盖已有应用配置。

首次部署成功后，后续更新只需上传新的完整交付包，解压到新的独立目录，进入该目录后逐条执行：

```bash
sudo bash deploy.sh --check
# 确认预检成功且已完成本次数据库备份，再执行：
sudo bash deploy.sh --deploy
```

--deploy 会安装新版本、优雅停止并启动托管 ndi.service，等待新后端健康检查通过后发布新前端并加载 Nginx；不必手动关闭 Java、单独复制前端或重启 MySQL/MinIO。不需要再次 --init-config，服务器继续读取 /etc/ndi/deploy.conf 与 /etc/ndi/application.env。新版本如要求新增配置项，仍需按发布说明补齐。

新包不要覆盖旧解压目录，也不要解压到 /opt/ndi 的运行版本、frontend-current 或 backend-current 目录；在 /opt 下另建独立交付目录或沿用专门的交付区即可。不要修改交付包文件、将真实凭据或临时备份放进交付目录，否则可能无法通过清单校验。

每次更新前重新完成数据库备份和恢复条件确认；DATABASE_BACKUP_CONFIRMED=yes 只是管理员确认标记，脚本不会自动备份，也不能证明上次备份适用于本次更新。同一个已经成功发布且内容一致的包也支持再次部署并重启；存在未完成部署的同版本目录时脚本会拒绝直接覆盖，需要先核查失败现场。

1. 在本地按第 1 步生成新版本包，按第 2 步上传并解压到新的交付目录。
2. 在服务器备份已有数据库并确认恢复方式；核对 DATABASE_BACKUP_CONFIRMED 与本次实际备份情况。
3. 如新版本新增配置项，按第 6 步补充已有配置，不能用示例模板整体覆盖真实配置。
4. 按第 8 步执行环境检测及 `deploy.sh --check`。
5. 按第 9 步执行 `deploy.sh --deploy`，由脚本停止并更新托管 NDI 服务。
6. 按第 10 步检查服务并完成浏览器回归。

同一个成功发布的包支持再次部署，但会重启本应用，不覆盖内容不同的既有版本。单实例更新存在 API 暂停窗口，不是零停机。

## 第 12 节：部署失败时的处理顺序

先保留终端错误信息，查看 `sudo journalctl -u ndi -n 100 --no-pager`。区分配置预检失败、数据库迁移失败、Java 启动失败、Nginx 配置失败或对象访问失败，再处理对应原因。

预检失败时不停止旧服务。若已停止旧 Java 或执行 Flyway，新版本失败不代表数据库未变化，不能仅切换旧 JAR 就认定回滚完成。保留失败版本、原版本指针记录及日志，核对数据库实际状态后再决定修复或恢复。

不要强杀其他进程、关闭 SELinux、开放匿名 Bucket，或删除数据库来绕过错误。历史版本及共享静态资源不会自动清理，后续由维护人员规划备份和磁盘清理。

## 附录：验证范围与边界

部署及环境检测流程已在一次性 CentOS 7 容器验证，覆盖 HTTP/HTTPS、重复部署、配置错误拦截、检测退出码 0/1/2、配置不执行、不打印密码，以及检测不修改配置或停止服务。systemd 与上游使用测试替身，不等于目标服务器实际启动验证。

真实 Nginx 测试覆盖 HTTP 双端口、页面深链接、API、对象 Host/端口及签名查询保留，并回归 HTTPS 模板。前端构建、格式检查及 3 项摘要/UUID 测试通过，包含普通 HTTP IP 页面的真实 Chromium 检查；20 MB 摘要与 Node 标准实现结果一致。HTTP 附件摘要使用固定版本 @noble/hashes，UUID 使用浏览器安全随机数，不依赖普通 HTTP IP 页面不可用的 SubtleCrypto/randomUUID。

以上为已有本地验证记录，本次文档重排不新增服务器测试结论。没有连接目标服务器，是否部署就绪以第 8 至第 10 步的实际结果为准。本文配置及命令以仓库部署脚本、配置模板和存储实现为依据。
