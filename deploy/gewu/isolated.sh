#!/usr/bin/env bash
# 独立实例，只停止自己的 PID，不修改或重载生产 Nginx。
set -euo pipefail
umask 077
[[ $# == 2 ]] || { echo '用法：bash isolated.sh 受控URL文件 路径清单文件'; exit 2; }
[[ -f "$1" && ! -L "$1" && "$(stat -c %a "$1")" == 600 ]] || { echo 'URL 文件须为 0600 普通文件。'; exit 2; }
base=$(cd "$(dirname "$0")" && pwd)
port=${GEWU_TEST_PORT:-18086}; bind=${GEWU_TEST_BIND:-127.0.0.1}
[[ "$bind" =~ ^[a-zA-Z0-9.]+$ && "$port" =~ ^[0-9]{4,5}$ ]] && (( port>=1024 && port<=65535 )) || exit 2
# VPN 映射地址不一定属于本机网卡，公开访问地址与监听地址分别配置。
public=${GEWU_PUBLIC_ORIGIN:-http://$bind:$port}
[[ "$public" =~ ^https?://[a-zA-Z0-9.:-]+$ ]] || { echo '公开 origin 格式无效，不能带路径或访问参数。'; exit 2; }
backend=${GEWU_AUTH_BACKEND:-http://127.0.0.1:8080}
ca=${GEWU_CA_FILE:-/etc/pki/tls/certs/ca-bundle.crt}
[[ -r "$ca" ]] || ca=/etc/ssl/certs/ca-certificates.crt
command -v nginx >/dev/null || { echo '需要服务器已有 Nginx。'; exit 2; }
out=$(mktemp -d /tmp/ndi-gewu-site.XXXXXXXX)
started=no
cleanup() { if [[ "$started" == yes ]]; then nginx -p "$out/" -c "$out/nginx.conf" -s quit > "$out/stop.private" 2>&1 || true; fi; }
trap cleanup EXIT INT TERM
bash "$base/render.sh" "$out/generated" "$public" "$backend" "$1" "$2" "$ca"
cat > "$out/nginx.conf" <<CONFIG
pid $out/nginx.pid;
error_log $out/error.private warn;
events { worker_connections 128; }
http {
 client_body_temp_path $out/client;
 proxy_temp_path $out/proxy;
 include $out/generated/http.conf;
 log_format gewu_safe '\$request_method \$uri \$status \$body_bytes_sent';
 server {
  listen $bind:$port;
  server_name $bind;
  access_log $out/access.safe gewu_safe;
  include $out/generated/server.conf;
  location / { return 404; }
 }
}
CONFIG
if ! nginx -t -p "$out/" -c "$out/nginx.conf" > "$out/check.private" 2>&1; then echo '隔离配置检查失败；诊断文件在私有结果目录（不要直接分享）。'; echo "$out"; exit 1; fi
if ! nginx -p "$out/" -c "$out/nginx.conf" > "$out/start.private" 2>&1; then echo '独立实例启动失败，请在私有目录核对端口和权限。'; echo "$out"; exit 1; fi
started=yes
printf '隔离入口：%s/external/gewu/\n结果目录：%s\n' "$public" "$out"
echo '先在同一主机名的 NDI 登录，再打开隔离入口。不要使用不同主机名代替该地址。'
echo '在 PC DevTools Network 记录页面、资源、接口及 WebSocket，导出 HAR 到受控文件。'
echo '验证完成后按回车停止。除 access.safe 外其他文件可能含访问参数，不要直接分享。'
read -r _
