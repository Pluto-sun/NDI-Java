#!/usr/bin/env bash
# 使用真实 Nginx 验证静态资源、路由回退、HTTPS 和对象代理，不访问业务服务。
set -euo pipefail
[[ -f /.dockerenv && "${NDI_DEPLOY_TEST_CONTAINER:-}" == 1 ]] || { echo '只能在一次性 Docker 容器运行。' >&2; exit 1; }
mkdir -p /test-nginx /opt/ndi/frontend-current /opt/ndi/shared/assets /var/log/nginx
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout /test-nginx/key.pem -out /test-nginx/cert.pem \
  -subj /CN=app.example.test -addext 'subjectAltName=DNS:app.example.test,DNS:files.example.test' >/dev/null 2>&1
content="$(< /source/templates/ndi.nginx.conf.template)"
content=${content//@@GEWU_HTTP_CONFIG@@/}
content=${content//@@APP_ENTRY_HOSTS@@/}
tls_bucket="$(< /source/templates/ndi.nginx.http.bucket.template)"
content=${content//@@MINIO_WEB_ROUTE@@/$tls_bucket}
content=${content//@@MINIO_BUCKET_PATTERN@@/ndi-documents}
content=${content//@@GEWU_SERVER_CONFIG@@/}
for key in APP_CERT APP_KEY FILES_CERT FILES_KEY; do
  if [[ "$key" == *_KEY ]]; then value=/test-nginx/key.pem; else value=/test-nginx/cert.pem; fi
  content=${content//@@$key@@/$value}
done
content=${content//@@APP_HOST@@/app.example.test}
content=${content//@@FILES_HOST@@/files.example.test}
content=${content//@@APP_PORT@@/8080}
content=${content//@@MINIO_UPSTREAM@@/127.0.0.1:9000}
printf '%s\n' "$content" > /test-nginx/ndi.conf
http_content="$(< /source/templates/ndi.nginx.http.conf.template)"
http_content=${http_content//@@GEWU_HTTP_CONFIG@@/}
http_content=${http_content//@@APP_ENTRY_HOSTS@@/}
http_content=${http_content//@@GEWU_SERVER_CONFIG@@/}
http_content=${http_content//@@MINIO_WEB_ROUTE@@/}
file_server="$(< /source/templates/ndi.nginx.http.files.template)"
http_content=${http_content//@@MINIO_FILE_SERVER@@/$file_server}
http_content=${http_content//@@PUBLIC_IP@@/127.0.0.1}
http_content=${http_content//@@WEB_PORT@@/8088}
http_content=${http_content//@@FILES_PORT@@/9002}
http_content=${http_content//@@APP_PORT@@/8080}
http_content=${http_content//@@MINIO_UPSTREAM@@/127.0.0.1:9000}
http_content=${http_content//ndi_safe/ndi_http_safe}
printf '%s\n' "$http_content" > /test-nginx/http.conf
# 模拟公网 8010 转发内网监听 9088，两个代理均须保留签名用的原始 Host。
nat_content="$(< /source/templates/ndi.nginx.http.conf.template)"
nat_content=${nat_content//@@GEWU_HTTP_CONFIG@@/}
nat_content=${nat_content//@@APP_ENTRY_HOSTS@@/100.127.25.120}
nat_content=${nat_content//@@GEWU_SERVER_CONFIG@@/}
nat_bucket="$(< /source/templates/ndi.nginx.http.bucket.template)"
nat_content=${nat_content//@@MINIO_WEB_ROUTE@@/$nat_bucket}
nat_content=${nat_content//@@MINIO_FILE_SERVER@@/}
nat_content=${nat_content//@@PUBLIC_IP@@/198.51.100.10}
nat_content=${nat_content//@@WEB_PORT@@/9088}
nat_content=${nat_content//@@APP_PORT@@/8080}
nat_content=${nat_content//@@MINIO_UPSTREAM@@/127.0.0.1:9000}
nat_content=${nat_content//@@MINIO_BUCKET_PATTERN@@/ndi-documents}
nat_content=${nat_content//ndi_safe/ndi_nat_safe}
printf '%s\n' "$nat_content" 'server { listen 8010; client_max_body_size 100m; location / { proxy_pass http://127.0.0.1:9088; proxy_set_header Host $http_host; } }' > /test-nginx/nat.conf
printf '<html><div id="root"></div></html>\n' > /opt/ndi/frontend-current/index.html
printf 'console.log("test");\n' > /opt/ndi/shared/assets/test-hash.js
# 用独立的 Nginx server 充当上游，验证 URI、Host 和查询参数是否保留。
printf '%s\n' \
  'server { listen 127.0.0.1:8080; location /api/v1/auth/mode { return 200 "SESSION:$request_uri:$http_host:$http_x_forwarded_proto"; } location / { return 401; } }' \
  'server { listen 127.0.0.1:9000; client_max_body_size 100m; location / { return 200 "$request_uri:$http_host:$http_cookie:$http_authorization"; } }' > /test-nginx/upstream.conf
printf '%s\n' 'pid /test-nginx/nginx.pid;' 'error_log /test-nginx/error.log;' 'events {}' \
  'http { include /etc/nginx/mime.types; include /test-nginx/ndi.conf; include /test-nginx/http.conf; include /test-nginx/nat.conf; include /test-nginx/upstream.conf; }' > /test-nginx/nginx.conf
nginx -t -c /test-nginx/nginx.conf
nginx -c /test-nginx/nginx.conf
trap 'nginx -s quit -c /test-nginx/nginx.conf' EXIT
app_curl=(--noproxy '*' --cacert /test-nginx/cert.pem --resolve app.example.test:443:127.0.0.1 -fsS)
curl "${app_curl[@]}" https://app.example.test/ | grep -q 'id="root"'
curl "${app_curl[@]}" https://app.example.test/projects/uuid | grep -q 'id="root"'
curl "${app_curl[@]}" https://app.example.test/api/v1/auth/mode | grep -q 'SESSION:/api/v1/auth/mode:app.example.test:https'
curl "${app_curl[@]}" https://app.example.test/assets/test-hash.js | grep -q console.log
[[ "$(curl --noproxy '*' --cacert /test-nginx/cert.pem --resolve app.example.test:443:127.0.0.1 -sS -o /dev/null -w '%{http_code}' https://app.example.test/assets/missing.js)" == 404 ]]
[[ "$(curl --noproxy '*' --cacert /test-nginx/cert.pem --resolve app.example.test:443:127.0.0.1 -sS -o /dev/null -w '%{http_code}' https://app.example.test/api/v1/projects)" == 401 ]]
[[ "$(curl --noproxy '*' --cacert /test-nginx/cert.pem --resolve app.example.test:443:127.0.0.1 -sS -o /dev/null -w '%{http_code}' https://app.example.test/actuator/health)" == 404 ]]
curl --noproxy '*' --cacert /test-nginx/cert.pem --resolve files.example.test:443:127.0.0.1 -fsS \
  'https://files.example.test/ndi-documents/staging/test?X-Amz-Signature=temporary-test-signature' | grep -q '/ndi-documents/staging/test?X-Amz-Signature=temporary-test-signature:files.example.test'
if grep -q temporary-test-signature /var/log/nginx/ndi-files-access.log; then echo '预签名查询参数泄漏到访问日志'; exit 1; fi
curl --noproxy '*' -fsS http://127.0.0.1:8088/projects/uuid | grep -q 'id="root"'
curl --noproxy '*' -fsS http://127.0.0.1:8088/api/v1/auth/mode | grep -q 'SESSION:/api/v1/auth/mode:127.0.0.1:8088:http'
curl --noproxy '*' -fsS 'http://127.0.0.1:9002/ndi-documents/test?X-Amz-Signature=http-test-signature' | grep -q 'X-Amz-Signature=http-test-signature:127.0.0.1:9002'
! grep -q http-test-signature /var/log/nginx/ndi-files-access.log
echo '通过：HTTP 双端口、深链接、API 协议以及带端口对象 Host/签名保留。'
curl --noproxy '*' -H 'Host: 198.51.100.10:8010' -fsS 'http://127.0.0.1:8010/ndi-documents/staging/nat?X-Amz-Signature=nat-test-signature' | grep -q '/ndi-documents/staging/nat?X-Amz-Signature=nat-test-signature:198.51.100.10:8010'
echo '通过：公网与监听端口不同时，桶路径、查询参数和签名 Host 保持原值。'
curl --noproxy '*' -H 'Host: 100.127.25.120:8088' -fsS 'http://127.0.0.1:8010/ndi-documents/staging/vpn' | grep -q '/ndi-documents/staging/vpn:100.127.25.120:8088'
curl "${app_curl[@]}" 'https://app.example.test/ndi-documents/staging/same-origin' | grep -q '/ndi-documents/staging/same-origin:app.example.test'
echo '通过：VPN 别名和 HTTPS 应用入口均可同源代理对象文件。'
curl "${app_curl[@]}" -H 'Cookie: ndi_session=fixture-session' -H 'Authorization: Bearer fixture-authorization' 'https://app.example.test/ndi-documents/staging/credentials' | grep -q '/ndi-documents/staging/credentials:app.example.test::$'
echo '通过：应用文件代理不向 MinIO 转发 NDI Cookie 或 Authorization。'


# 对象上传入口放行 100 MiB，超过上限时仍在代理层拒绝；API 上限保持原值。
truncate -s 104857600 /test-nginx/archive.bin
[[ "$(curl --noproxy '*' --cacert /test-nginx/cert.pem --resolve files.example.test:443:127.0.0.1 -sS -o /dev/null -w '%{http_code}' -T /test-nginx/archive.bin https://files.example.test/ndi-documents/staging/archive)" == 200 ]]
truncate -s 104857601 /test-nginx/archive.bin
[[ "$(curl --noproxy '*' --cacert /test-nginx/cert.pem --resolve files.example.test:443:127.0.0.1 -sS -o /dev/null -w '%{http_code}' -T /test-nginx/archive.bin https://files.example.test/ndi-documents/staging/archive)" == 413 ]]
rm -f /test-nginx/archive.bin
echo '通过：真实 Nginx HTTPS、首页、深链接、资源、缺失资源 404、API 前缀/认证、管理路径屏蔽、对象路径/签名/Host 保留及安全访问日志。'
