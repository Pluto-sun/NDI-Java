# 首次服务器环境检测结果及下一步操作

## 检测结论

本次结果为 PASS=30、WARN=2、FAIL=1、UNKNOWN=13。Nginx、MinIO 服务及 MinIO 就绪探针通过，三个候选应用端口未占用，部署父目录可写，根分区剩余约 32 GB。当前没有发现这些基础项的部署阻断。

唯一 FAIL 是未检测到可执行的 Java 21。尚不能据此认定服务器未安装 Java：检测通过 sudo 执行，且 `/etc/ndi/deploy.conf` 不存在，脚本此时从 sudo 环境的 PATH 查找 java。普通 rain 用户的环境与 sudo 环境可能不同；也可能找到其他 Java 版本，或 JDK 本身无法执行，需通过下面的命令区分。

13 项 UNKNOWN 主要来自配置文件尚未初始化，以及数据库登录、Bucket 和 CORS 尚未验证，符合部署说明第 3 步的初次检测状态。MySQL 是否能以应用账号访问，不能从本次输出得出结论。没有 SELinux 提示也不等于相关策略已验证通过。

## 1. 对比普通用户与 sudo 的 Java 环境

在服务器以 rain 用户执行：

```bash
command -v java
java -version
sudo sh -c 'command -v java; java -version'
```

若普通用户显示 Java 21，但 sudo 找不到 Java 或显示其他版本，优先显式配置 JDK 的绝对路径，不需要立即重装 Java，也不需要修改系统默认 Java。

普通用户能找到 java 时，再执行：

```bash
readlink -f "$(command -v java)"
```

记录输出的真实路径。若普通用户也找不到 Java，应根据原安装位置定位 JDK，再直接执行该 JDK 的 `bin/java -version` 验证；不要把不存在的示例路径写入配置。

## 2. 初始化配置并指定 Java 21

仍在解压后的交付目录执行：

```bash
sudo bash deploy.sh --init-config
sudoedit /etc/ndi/deploy.conf
```

将 JAVA_BIN 改成刚才验证成功的 Java 21 真实绝对路径，并设置实际入口：

```properties
DEPLOY_MODE=http
PUBLIC_IP=106.74.25.235
WEB_PORT=8088
FILES_PORT=9002
JAVA_BIN=/替换为真实JDK目录/bin/java
```

这里的 JAVA_BIN 是占位示例，必须替换。随后以 sudo 直接执行真实路径验证，不能只验证 rain 用户能运行。部署时还会检查 ndi 服务账号的执行权限；若 JDK 位于仅 rain 有权进入的私人目录，需准备服务账号也有权访问的 JDK 安装位置，不要给整个用户目录开放权限。

此时重跑：

```bash
sudo bash check-env.sh --public-ip 106.74.25.235
```

完成条件是 Java 21 项变为 PASS；其他尚未填写的配置继续显示 UNKNOWN 属于预期。若 Java 仍失败，反馈上述 Java 路径及版本命令的输出即可，无需发送任何密码或凭据文件。

## 3. 继续完成数据库及 MinIO 准备

按主部署说明第 4 至第 7 步，准备专用数据库和账号、MinIO 私有 Bucket、应用专用密钥、CORS，并填写 `/etc/ndi/application.env`。

本服务器采用默认端口时，对象公共地址为 `http://106.74.25.235:9002`，CORS 的应用 Origin 为 `http://106.74.25.235:8088`。二者不是同一个端口。确认数据库实际端口及库名后填写 JDBC，不照搬开发环境的 3307。

不要在未确认空库或可恢复备份时设置 DATABASE_BACKUP_CONFIRMED=yes。

## 4. 完整检查通过后再部署

```bash
sudo bash check-env.sh --public-ip 106.74.25.235
sudo bash deploy.sh --check
sudo bash deploy.sh --deploy
```

以上命令不是无条件连续执行：每步先查看结果。FAIL 需要解决；UNKNOWN 需补充验证或人工核对，不能直接忽略。只有完成前置准备且部署预检通过，才执行 --deploy。部署后再从用户电脑验证两个入口及实际附件上传下载。

本文依据服务器反馈及当前 `scripts/check-server-env.sh`、`deploy/deploy.sh` 的检查逻辑整理，未连接或修改目标服务器。

## 补充：已确认 rain 用户的 Java 版本

后续反馈的 `java --version` 显示 Amazon Corretto OpenJDK 21.0.12.1，确认 rain 用户能运行 Java 21，无需据此前检测结果重新安装。此输出尚未证明 sudo 使用同一个 Java，也未提供实际安装路径。

下一步在服务器执行：

```bash
readlink -f "$(command -v java)"
java -version
sudo sh -c 'command -v java; java -version'
```

检测脚本实际使用 `java -version`，因此补充单横线版本输出，并对比 sudo 环境。将查到并验证成功的 Java 21 绝对路径填写为 JAVA_BIN，再重新检测。如果 sudo 同样运行 Java 21 但仍报失败，再排查真实路径、配置值和脚本版本，不先认定是 PATH 问题。

## 已定位原因及本服务器的实际配置

最新反馈确认 rain 用户的 Java 真实路径为 `/usr/local/java/amazon-corretto-21.0.12.12.1-linux-x64/bin/java`，`java -version` 显示 21.0.12.1，而 sudo 环境返回 `java: command not found`。因此本次初始检测失败的原因已确定为 sudo 环境的 PATH 未包含 Java 安装目录，不是 Java 21 未安装。

在服务器的交付目录按顺序执行：

```bash
sudo /usr/local/java/amazon-corretto-21.0.12.12.1-linux-x64/bin/java -version
sudo bash deploy.sh --init-config
sudoedit /etc/ndi/deploy.conf
```

第一条应成功输出 Java 21。随后将已有 JAVA_BIN 行修改为：

```properties
JAVA_BIN=/usr/local/java/amazon-corretto-21.0.12.12.1-linux-x64/bin/java
```

同时按主部署说明填写 `DEPLOY_MODE=http`、`PUBLIC_IP=106.74.25.235` 等入口配置，然后重新执行：

```bash
sudo bash check-env.sh --public-ip 106.74.25.235
```

脚本优先使用配置文件中的 JAVA_BIN，不再依赖 sudo 的 PATH。此方案无需重装 JDK、修改系统默认 Java、放宽 sudo 环境继承策略或重新打包。后续部署仍会验证 ndi 服务账号对该 JDK 的执行权限。

Java 项通过只解决本次唯一 FAIL，不代表数据库和 MinIO 已准备完成。继续完成主部署说明第 4 至第 8 步，再执行 --deploy。

## 第 7 步完成后的反馈：允许继续部署预检

最新反馈为 PASS=43、WARN=3、FAIL=0、UNKNOWN=2。Java 21、配置文件权限、MinIO 就绪、MySQL TCP 均通过，8088、9002、8080 空闲；Nginx 已运行、配置语法有效且存在标准目录 include。firewalld 为 inactive，SELinux 为 Disabled，不为本次部署自动启动或切换这些系统安全机制。

当前支持继续执行交付包预检。在服务器当前目录执行：

```bash
cd /opt/ndi-release-20261023T071731Z-5498bf9c245d
sudo bash deploy.sh --check
```

该命令校验交付文件、配置、端口及候选 Nginx/systemd 定义，不停止 NDI、不切换程序版本，也不执行 Flyway 迁移。它会使用部署锁及临时检查文件，不应称为完全零写入操作。运行后先查看完整结果，再决定后续步骤。

两个 UNKNOWN 分别为数据库真实登录验证、MinIO Bucket/私有策略/CORS 验证未由本次检测执行，不阻止运行 --check，但也不能仅凭 --check 成功认定应用已验收。正式 --deploy 前确认数据库应用账号访问目标库及迁移权限、备份或空库条件；MinIO 结合已完成的应用账号读写测试、私有策略和全局 CORS 实测核对。当前版本不支持桶级 CORS，无需重复执行该接口。

网络方面还需独立核对云安全组或现有 iptables，不能因为 firewalld inactive 就认为入口已受限。MySQL 显示监听 [::]:3306，说明并非只绑定到回环地址；具体 IPv4/IPv6 暴露取决于系统设置和网络策略，至少确认公网没有向非授权来源放行 3306，以及 Java/MinIO 内网端口。已见 MinIO 9000/9001 绑定 127.0.0.1，符合只由同机代理访问的拓扑。

本轮仅记录服务器反馈与检查脚本边界，未在目标服务器执行任何命令。

## 正式部署完成：启动期连接拒绝不等于端口冲突

服务器反馈显示 --deploy 最终输出版本 20261023T071731Z-5498bf9c245d 部署完成。启动过程中先出现 127.0.0.1:8080 Connection refused，随后健康端点返回 503。按当前脚本逻辑，应用启动后会反复检查该端口的 /actuator/health，只有取得包含 UP 的成功响应、确认 ndi.service 仍运行，并完成 Nginx 页面、认证 API 及 MinIO 代理入口检查后，才输出部署完成。

因此当前日志符合“Java 尚未监听 → 监听但健康未就绪 → 健康通过”的启动过程，不能将这些重试直接解释为 8080 被其他程序占用。真正的绑定失败需查看日志中的 Address already in use 或 Port 8080 was already in use。部署完成只证明脚本当时检查成功，不替代当前状态或完整浏览器验收。

先在服务器执行只读确认：

```bash
sudo systemctl is-active ndi.service
sudo ss -lntp | grep -E ':8080[[:space:]]'
curl --noproxy '*' -i --connect-timeout 3 --max-time 10 http://127.0.0.1:8080/actuator/health
```

预期服务 active、8080 由 NDI Java 进程监听，健康返回 HTTP 200 且 status=UP。随后从用户电脑访问 http://106.74.25.235:8088；8080 是 Nginx 到 Java 的本机端口，不是浏览器入口，不需要公网放行。

若仍有异常，查看 sudo journalctl -u ndi -n 120 --no-pager，不先重启或换端口掩盖错误。

如运维上确实希望更换后端端口，先确认拟用端口空闲，例如 sudo ss -lntp 后核对 18080；编辑 /etc/ndi/deploy.conf，将 APP_PORT 改为 18080。WEB_PORT=8088、FILES_PORT=9002、MinIO 公共地址及 CORS Origin 不变。然后在交付目录逐条执行 --check、--deploy，脚本会同步生成 systemd 的 Java 端口与 Nginx API 上游。此操作会重启 NDI，存在短暂停机，不应仅因本次启动重试而执行。

## 新旧版本并存：新前端通过 8088 访问

最新服务器结果确认 ndi.service 为 active，PID 14611 的 Java 监听 127.0.0.1:8080，健康接口返回 HTTP 200 且 status=UP，新后端当前运行正常。

用户补充公网 8080 显示之前部署的旧前端，且希望保留旧版本。该现象不能仅凭本机 127.0.0.1:8080 的输出归因于端口冲突：公网请求可能涉及不同网卡监听、Nginx 或其他代理、NAT 端口映射、其他进程或浏览器缓存，具体路径尚未检查。尤其本机回环地址与用户浏览器请求的公网地址并非同一入口。

新版本的浏览器入口已经独立为 http://106.74.25.235:8088/，应直接使用该地址，不需要为了访问新前端更改 Java 端口。8080 是新 Java 的回环上游，不向用户电脑直接开放；9002 是新附件代理。保留旧服务，不强杀占用 8080 的进程，不修改旧 Nginx 站点或删除旧部署。

先在服务器只读确认新前端监听及页面响应：

```bash
sudo ss -lntp | grep -E ':(8088|9002)[[:space:]]'
curl --noproxy '*' -I --connect-timeout 3 --max-time 10 http://127.0.0.1:8088/ -H 'Host: 106.74.25.235:8088'
```

预期两个端口由 Nginx 监听，8088 首页返回 200。然后从用户电脑直接输入完整 http://106.74.25.235:8088/，必要时用无痕窗口确认，不沿用旧书签的 8080 或旧 HTTPS 地址。若本机正常但用户电脑无法访问，继续定位实际公网映射或网络路径，不自动改防火墙；若 8088 也显示旧页面，则检查实际站点配置和访问地址，不能先认定需要停止旧服务。

仅当还希望让新 Java 内部端口与旧系统的约定完全分离时，才按上一节将 APP_PORT 改为已确认空闲的 18080 后执行 --check、--deploy。此时 Nginx 的浏览器入口仍是 8088，FILES_PORT 仍是 9002，不改变 MinIO CORS 或公共对象地址。该调整是可选运维变更，不是当前已确认故障的修复。

## 首次登录账号说明

用户已确认新版本页面访问成功。正式部署没有统一的默认测试密码：首次管理员由服务器 /etc/ndi/application.env 中的 NDI_BOOTSTRAP_ADMIN_LOGIN 与 NDI_BOOTSTRAP_ADMIN_PASSWORD 显式初始化。若按第 6 步示例填写，登录名是 admin，密码是维护人员当时自行填写的实际密码，不能从部署成功日志推断。

仅需在服务器本地查看配置时使用：

```bash
sudoedit /etc/ndi/application.env
```

只查看上述两项，不将密码或完整文件粘贴到对话。首次管理员不同于 rain、MySQL 账号或 MinIO 的 ndi-app，也没有自动沿用旧系统账号。部署包不运行本地演示数据脚本，不能默认使用本地全角色演示账号登录。

若数据库已经存在可登录的管理员，初始化逻辑不覆盖其密码；之后修改 NDI_BOOTSTRAP_ADMIN_PASSWORD 并重启，也不能当作重置密码的办法。登录成功后通过账号管理创建所需测试用户并分配角色；若忘记管理员密码，应单独按授权恢复流程处理，不清空数据库或反复初始化。

## 部署预检已通过，按用户确认不新增防火墙配置

最新服务器输出显示：现有 Nginx 配置与候选 preflight.conf 均测试成功，交付版本 20261023T071731Z-5498bf9c245d 的 deploy.sh --check 已通过，未停止服务、未修改站点或版本指针。用户明确说明该服务器不需要另行设置防火墙，本次部署不再将新增、启停或调整防火墙规则作为前置操作，不执行 firewalld/iptables 变更。

在确认 MySQL 目标库为空库或已有可恢复备份、数据库应用账号具备迁移权限、MinIO 应用账号及初始管理员配置正确后，下一步在当前交付目录执行：

```bash
sudo bash deploy.sh --deploy
```

该步骤将实际安装并启动 NDI 服务、执行数据库迁移，并生成和加载 Nginx 站点；与 --check 不同，会修改部署状态。DATABASE_BACKUP_CONFIRMED 必须在真实确认空库或备份后设为 yes，否则脚本会拒绝执行。

部署成功后访问 http://106.74.25.235:8088，并验证附件公共入口及真实上传下载。若失败，保留终端输出并查看 sudo journalctl -u ndi -n 100 --no-pager，不删除数据库，不自动回退 JAR。预检成功不等于已启动应用或浏览器业务验收通过。
