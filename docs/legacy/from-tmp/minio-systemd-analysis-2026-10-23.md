# MinIO systemd 配置调整

本文供服务器维护人员手动部署，采用 technical-proposal-expert 常规文档规范。仅分析现有项目及用户提供的配置，未连接或修改服务器。以下示例保留已有 `rain` 用户，假设 MinIO、Nginx 与 Java 原生进程同机；若使用容器或分机，需改用受防火墙限制的内网连接地址，不能照抄回环地址。

## 服务配置

原启动命令有效，但未限制 S3 API 地址，控制台的 `:9001` 也对所有网卡监听。由 Nginx 提供外部 HTTPS 时，建议两个端口只绑定回环。密码移到 root 管理的环境文件，不写入通常全员可读的 service 文件；环境文件仍是明文凭据，不替代秘密管理系统。`rain` 须存在且能读写数据目录，更完善的隔离方案是独立、不可交互登录的 MinIO 系统账号。

建议的 `/etc/systemd/system/minio.service` 内容如下：

```ini
[Unit]
Description=MinIO Object Storage
Wants=network-online.target
After=network-online.target
RequiresMountsFor=/data/minio
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=simple
User=rain
Group=rain
WorkingDirectory=/data/minio
EnvironmentFile=/etc/minio/minio.env
ExecStart=/usr/local/bin/minio server /data/minio --address 127.0.0.1:9000 --console-address 127.0.0.1:9001
Restart=on-failure
RestartSec=5
TimeoutStopSec=120
LimitNOFILE=65536
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

`EnvironmentFile` 不加可忽略缺失文件的 `-`，避免漏配后继续启动。文件设为 root 所有、权限 `0600`；系统级 systemd 管理器读取它再将环境传给进程，服务账号不必直接读取。启动频率限制防止错误配置无限快速重启。`RequiresMountsFor` 依赖已有挂载定义；若 `/data` 是独立磁盘，仍须核对实际挂载和开机挂载配置，不能将该指令当作磁盘配置。[systemd 执行配置](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html)

环境文件通过 `sudoedit /etc/minio/minio.env` 编辑，示例仅为占位，不应原样使用：

```ini
MINIO_ROOT_USER=ndi_storage_admin
MINIO_ROOT_PASSWORD=替换为新生成的高强度随机密码
```

不要将真实密码输入公开 service 示例、提交仓库或写进命令行历史。如果此前贴出的密码已经真实使用，应更换。修改环境文件后用 `systemctl restart minio` 生效，不依赖版本相关的管理 API 重启行为。

## 首次准备与检查

先执行以下只读检查，确认服务器自身的二进制版本、架构、账号、端口和存储。项目本机验证版本为 `RELEASE.2025-01-20T14-49-07Z`，不代表服务器已安装同一版本，也不表示该旧版本已完成当前安全评估。上游部分旧文档已转向 AIStor，安装包、许可及参数应与实际选定发行版对应，不照抄“latest”下载。

```bash
/usr/local/bin/minio --version
/usr/local/bin/minio server --help
uname -m
id rain
getent group rain
ls -ld /data /data/minio
df -h /data/minio
sudo ss -lntp | grep -E ':9000|:9001'
```

只在首次创建新数据目录时使用 `sudo install -d -o rain -g rain -m 0750 /data/minio`。已有数据时先确认所有者、挂载及备份，不递归覆盖权限，不移动或清空目录。MinIO 二进制建议 root 所有、可执行但不可由服务账号改写；数据不得与其他 MinIO 实例同时共用。环境文件目录设为 root 所有的 `0700`，环境文件创建后设为 `0600`，不要覆盖已有配置内容。

手工保存配置后验证并启动：

```bash
sudo systemd-analyze verify /etc/systemd/system/minio.service
sudo systemctl daemon-reload
sudo systemctl enable --now minio
sudo systemctl status minio --no-pager
curl --fail http://127.0.0.1:9000/minio/health/live
curl --fail http://127.0.0.1:9000/minio/health/ready
sudo journalctl -u minio -n 80 --no-pager
```

`enable --now` 不会重启已运行的实例；更新已有 unit 或环境文件时，另行执行 `sudo systemctl restart minio`，并检查业务访问。健康检查不等同于 Bucket 权限和上传下载验收。若因重复失败触发启动限制，修正原因后再 `systemctl reset-failed minio`。

## 对接当前项目

在控制台或管理工具创建私有 Bucket（示例 `ndi-documents`），并创建只授权该 Bucket 必要操作的应用账号或访问密钥，满足存在性检查、对象读写、复制与导出等实际操作；不授予用户管理权限，不开放匿名读写。当前附件上传有临时对象及正式复制流程，不能只测试列表可见便判定权限完整。应用使用的示例环境为：

```ini
NDI_MINIO_ENDPOINT=http://127.0.0.1:9000
NDI_MINIO_PUBLIC_ENDPOINT=https://files.example.com
NDI_MINIO_ACCESS_KEY=应用专用访问密钥
NDI_MINIO_SECRET_KEY=应用专用秘密密钥
NDI_MINIO_BUCKET=ndi-documents
```

以上五项放在 Java 的环境文件，不是 MinIO 的环境文件。域名仅为示例。Nginx 将对象域名根路径原样转发至 S3 API 的 `9000`，保留 Host、路径和签名查询参数，不能指向控制台 `9001` 或添加 `/minio/` 路径改写。为实际前端 HTTPS Origin 配置 MinIO CORS，验证预检请求、直传、附件封存校验和下载。私有 Bucket 配合预签名 URL，不需要改成公开桶。

控制台只供管理员访问，建议保持回环监听，通过 SSH 隧道访问；若需控制台域名，再独立配置 HTTPS、访问限制和对应版本的控制台外部地址。不要默认将 `9001` 对公网开放，也不必为了 Java 生成预签名 URL 盲目添加旧版 `MINIO_SERVER_URL` 配置。

配置依据为仓库 `application-prod.yml`、`StorageProperties`、`MinioObjectStorage`、原 Docker 配置及 systemd 官方说明；知识库没有匹配本项目具体启动规则。本文按单机单数据目录分析，不提供磁盘冗余或高可用保证，业务数据需有独立备份。本次未执行服务器启动或联调验收。

## 启动失败补充：缺少 root 用户名环境变量

用户提供的 2026-10-23 13:53 日志明确显示 `Missing credential environment variable, "MINIO_ROOT_USER"`。该进程退出导致 9000 无监听，连续退出又触发启动频率限制；不能据此判断防火墙、端口绑定或数据目录权限有问题。环境文件缺项、空值、错误格式或服务未加载正确文件均需核对，不能直接认定某一项已经查实。

在服务器检查实际加载路径与环境文件声明，避免将包含密码的完整 unit 或环境输出粘贴到对话：

```bash
sudo systemctl show minio -p FragmentPath -p DropInPaths -p EnvironmentFiles
sudo systemctl cat minio | grep -E '^\[Service\]|^[[:space:]]*EnvironmentFile='
sudoedit /etc/minio/minio.env
```

确认 `[Service]` 内存在 `EnvironmentFile=/etc/minio/minio.env`。环境文件应包含非空 `MINIO_ROOT_USER=实际管理用户名`、`MINIO_ROOT_PASSWORD=实际强密码` 两行，不加 `export`、不使用 YAML 冒号或中文等号、不设置为 `${其他变量}`。使用普通 UTF-8 无 BOM 与 Linux 换行；同名重复项应消除。该文件不是 Java 应用配置文件，`NDI_MINIO_ACCESS_KEY` 不会替代 MinIO 的 root 用户名变量。环境文件写法参见 [systemd EnvironmentFile](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#EnvironmentFile=)。

服务文件或 drop-in 中若还有同名变量覆盖、清除配置，也需一并核对。文件由 root 所有、权限 `0600` 即可，不应为了排错开放成 `0777`。实际凭据只在服务器本地编辑，不提交或粘贴出来。

修正后执行：

```bash
sudo chown root:root /etc/minio/minio.env
sudo chmod 600 /etc/minio/minio.env
sudo systemctl daemon-reload
sudo systemctl reset-failed minio
sudo systemctl restart minio
sudo systemctl status minio --no-pager -l
sudo journalctl -u minio --since '2 minutes ago' --no-pager
curl --fail http://127.0.0.1:9000/minio/health/ready
```

只有状态保持 `active (running)` 且健康请求成功，才继续进行 Nginx、Bucket 和 Java 联调。若仍失败，依据最新启动错误继续定位；无需先调整防火墙或改成全网监听。上述为远程操作建议，尚未得到修复后的服务器验证结果。
