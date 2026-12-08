#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p /work/generated
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout /work/key.pem -out /work/cert.pem -subj /CN=studio-dmp.cuiot.cn -addext subjectAltName=DNS:studio-dmp.cuiot.cn >/dev/null 2>&1
printf '%s\n' 'https://studio-dmp.cuiot.cn:18085/studio/publish-app/index.html?token=fixture-secret&saKey=fixture-key' > /work/target.url
printf '%s\n' '/studio/publish-app/' > /work/routes
GEWU_ADDITIONAL_ORIGINS=http://mapped.invalid:8010 GEWU_COOKIE_NAMES=target_cookie bash /source/deploy/gewu/render.sh /work/generated http://127.0.0.1:18088 http://fixture:8080 /work/target.url /work/routes /work/cert.pem
cat > /work/nginx.conf <<'CONFIG'
pid /work/nginx.pid;
error_log /work/error.private;
events {}
http {
 include /etc/nginx/mime.types;
 include /work/generated/http.conf;
 log_format safe '$request_method $uri $status';
 server {
 listen 18088;
 access_log /work/access.safe safe;
 include /work/generated/server.conf;
 location / { return 404; }
 }
}
CONFIG
