#!/usr/bin/env bash
# 用交付模板启动独立回环代理，随隔离验收退出，不加载或修改系统站点。
set -euo pipefail
cd "$(dirname "$0")/.."
command -v nginx >/dev/null || { echo '需在 PATH 中安装 nginx。' >&2; exit 1; }
temp=$(mktemp -d /tmp/ndi-nginx-e2e.XXXXXXXX)
pid=''
cleanup() {
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then kill "$pid"; wait "$pid" || true; fi
  rm -rf "$temp"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
mkdir "$temp/logs"
cat > "$temp/nginx.conf" <<'CONF'
daemon off;
pid nginx.pid;
error_log stderr;
events {}
http {
  access_log off;
  client_body_temp_path body;
  proxy_temp_path proxy;
  fastcgi_temp_path fastcgi;
  uwsgi_temp_path uwsgi;
  scgi_temp_path scgi;
  server {
    listen 127.0.0.1:19173;
    location = /ready { return 204; }
CONF
sed -e 's/@@MINIO_BUCKET@@/ndi-documents/g' -e 's/@@MINIO_SIGNED_HOST@@/127.0.0.1:19000/g' \
  -e 's/@@MINIO_UPSTREAM@@/127.0.0.1:19000/g' deploy/templates/ndi.nginx.http.bucket.template >> "$temp/nginx.conf"
echo '} }' >> "$temp/nginx.conf"
nginx -p "$temp/" -c nginx.conf -e stderr &
pid=$!
for attempt in {1..30}; do
  kill -0 "$pid" || exit 1
  if curl --noproxy '*' -fsS --max-time 1 http://127.0.0.1:19173/ready >/dev/null 2>&1; then
    NDI_E2E_NGINX=1 NDI_E2E_AUTH_MODE=SESSION bash scripts/run-project-e2e.sh session/session.spec.ts --grep '两套登录入口|同源对象代理'
    exit 0
  fi
  sleep 0.1
done
echo '独立 Nginx 未就绪。' >&2
exit 1
