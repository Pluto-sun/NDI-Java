#!/usr/bin/env bash
# 仅执行 deploy.sh 的纯配置校验和模板渲染段，无需 root、网络或服务器文件。
set -euo pipefail
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
sed -n '/^env_value() {/,/^}/p; /^for key in NDI_DATASOURCE_URL/,/^\[\[ .*jdbc:mysql:/p; /^render() {/,/^}/p; /^nginx_template=/,/^render .*ndi.conf"/p' deploy/deploy.sh > "$temp/render"
fail() { echo "$*" >&2; exit 1; }
app_env=$temp/application.env
stage_dir=$temp bundle_dir=deploy DEPLOY_MODE=http PUBLIC_IP=192.0.2.10 WEB_PORT=8088 FILES_PORT=9002
APP_HOST='' APP_ENTRY_HOSTS='' APP_PORT=8080 FILES_HOST='' APP_CERT='' APP_KEY='' FILES_CERT='' FILES_KEY='' JAVA_BIN=java
GEWU_HTTP_CONFIG='' GEWU_SERVER_CONFIG='' MINIO_WEB_ROUTE='' MINIO_FILE_SERVER='' MINIO_BUCKET='' MINIO_SIGNED_HOST=''
MINIO_UPSTREAM=127.0.0.1:9000 app_origin=http://192.0.2.10:8010 files_origin=http://192.0.2.10:9002
browser_entry_mode=false shared_http_port=false secure_cookie=false
cat > "$app_env" <<ENV
SPRING_PROFILES_ACTIVE=prod
NDI_AUTH_MODE=SESSION
NDI_SECURE_COOKIE=false
NDI_DATASOURCE_URL=jdbc:mysql://localhost/test
NDI_DATASOURCE_USERNAME=test
NDI_DATASOURCE_PASSWORD=test
NDI_MINIO_ACCESS_KEY=test
NDI_MINIO_SECRET_KEY=test
NDI_MINIO_ENDPOINT=http://127.0.0.1:9000
NDI_MINIO_BUCKET=ndi-documents
ENV
sed -n '/^read_value() {/,/^}/p; /^public_ip=[$]/,/^backend_port=/p' scripts/check-server-env.sh > "$temp/check"
deploy_conf=$temp/deploy.conf
printf '%s\n' PUBLIC_IP=192.0.2.10 PUBLIC_WEB_PORT=8010 WEB_PORT=8088 FILES_PORT=9002 > "$deploy_conf"
report() { if [[ "$1" == FAIL ]]; then fail "$2"; fi; }
render_site() (
  source "$temp/render"
  deploy_mode=http public_ip=''
  source "$temp/check"
  [[ "$public_web_port" == 8010 && "$public_files_port" == 9002 ]]
)
reject() { if render_site 2>"$temp/error"; then fail "意外放行 $1"; fi; grep -Fq "$1" "$temp/error"; }
has() { grep -Fq "$1" "$temp/ndi.conf" || fail "缺少 $1"; }
render_site
has 'proxy_set_header Host 127.0.0.1:9000;'
has 'listen 9002;'
has 'proxy_pass_request_headers off;'
has 'proxy_hide_header Set-Cookie;'
has 'proxy_request_buffering off;'
has 'proxy_pass http://127.0.0.1:9000;'
has 'X-Amz-Signature=[a-f0-9]{64}(&|$)'
has 'client_max_body_size 100m;'
has 'add_header Referrer-Policy no-referrer always;'
sed 's/ndi-documents/projects/' "$app_env" > "$temp/spa"
app_env=$temp/spa reject '冲突'
sed 's/127.0.0.1:9000/127.0.0.1:9999/' "$app_env" > "$temp/mismatch"
app_env=$temp/mismatch reject '代理上游'
echo NDI_MINIO_PUBLIC_ENDPOINT=http://192.0.2.10:9002 >> "$app_env"
echo NDI_MINIO_SIGNING_REGION=cn-north-1 >> "$app_env"
render_site
has 'proxy_set_header Host 127.0.0.1:9000;'
sed 's/ndi-documents/api/' "$app_env" > "$temp/bad"
app_env=$temp/bad reject '冲突'
sed 's/ndi-documents/a.b/' "$app_env" > "$temp/dotted"
app_env=$temp/dotted render_site
has 'location ^~ /a.b/'
echo NDI_MINIO_SAME_ORIGIN=false >> "$app_env"
render_site
if grep -Fq '/ndi-documents/' "$temp/ndi.conf"; then fail '旧双端口不应挂桶'; fi
echo NDI_MINIO_BROWSER_ORIGINS=$app_origin,http://vpn.test:8088 >> "$app_env"
render_site
has 'vpn.test'
has 'location ^~ /ndi-documents/'
sed -n '/location \^~ \/ndi-documents\//,/proxy_set_header Host/p' "$temp/ndi.conf" | grep -Fq 'proxy_set_header Host $http_host;'
grep -v PUBLIC_ENDPOINT "$app_env" > "$temp/missing"
app_env=$temp/missing reject '公共地址'
sed 's/SAME_ORIGIN=false/SAME_ORIGIN=typo/' "$app_env" > "$temp/bad"
app_env=$temp/bad reject 'NDI_MINIO_SAME_ORIGIN'
echo 'PASS 默认同源、旧配置、桶冲突、双入口及回滚'
