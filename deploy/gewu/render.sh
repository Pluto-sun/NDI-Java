#!/usr/bin/env bash
# 被部署和隔离探测共同调用；完整链接只读取受控文件，不作为命令行参数。
set -euo pipefail
umask 077
fail() { printf '格物代理配置无效：%s\n' "$1" >&2; exit 2; }
[[ $# == 6 ]] || fail '需要输出目录、公开 origin、认证后端、URL文件、路径文件、CA文件。'
out=$1 public=$2 backend=$3 url_file=$4 routes_file=$5 ca=$6
[[ "$public" =~ ^https?://[a-zA-Z0-9.:-]+$ && "$backend" =~ ^http://[a-zA-Z0-9.:-]+$ ]] || fail 'origin 格式不合法。'
for file in "$url_file" "$routes_file"; do [[ -f "$file" && ! -L "$file" ]] || fail '缺少普通配置文件。'; done
[[ "$out" =~ ^/[a-zA-Z0-9._/-]+$ && "$ca" =~ ^/[a-zA-Z0-9._/-]+$ ]] || fail '路径必须为安全绝对路径。'
[[ -r "$ca" && -f "$ca" ]] || fail 'CA 文件不可读。'
# URL文件不能有第二行，不能包含配置指令和变量字符。
url=$(cat "$url_file")
[[ "$url" == https://studio-dmp.cuiot.cn:18085/* && ! "$url" =~ [[:space:]] && "$url" != *\"* && "$url" != *\'* && "$url" != *\$* && "$url" != *\\* && "$url" != *\;* && "$url" != *\{* && "$url" != *\}* && "$url" != *\`* ]] || fail '固定目标 URL 不合法（不输出值）。'
entry=${url#https://studio-dmp.cuiot.cn:18085}; path=${entry%%\?*}; path=${path%%\#*}
[[ "$path" == /* && "$path" != *..* && "$path" != *%* ]] || fail '入口路径不合法。'
prefixes=(); pattern=''; covered=no
while IFS= read -r prefix || [[ -n "$prefix" ]]; do
 [[ -z "$prefix" || "$prefix" == \#* ]] && continue
 [[ "$prefix" =~ ^/([a-zA-Z0-9_-]+/)+$ ]] || fail '路由须为以斜杠结束的独立命名空间。'
 case "$prefix" in /api/*|/minio/*|/assets/*|/external/*|/workbench/*|/projects/*|/revenue/*|/scheduling/*|/capability/*|/admin/*|/actuator/*|/login/*|/files/*|/notifications/*|/approvals/*|/account/*|/_ndi/*) fail '路径与 NDI 保留路由冲突，需要独立站点方案。';; esac
 if [[ -n "${GEWU_RESERVED_PREFIX:-}" ]]; then [[ "$prefix" != "$GEWU_RESERVED_PREFIX"* && "$GEWU_RESERVED_PREFIX" != "$prefix"* ]] || fail '路径与对象存储入口冲突。'; fi
 # 兼容旧版 Bash：set -u 下空数组须先判断是否存在元素，再展开。
 for old in ${prefixes[@]+"${prefixes[@]}"}; do [[ "$old" != "$prefix"* && "$prefix" != "$old"* ]] || fail '路径重复或嵌套。'; done
 prefixes+=("$prefix"); [[ "$path" != "$prefix"* ]] || covered=yes
 pattern="${pattern:+$pattern|}$prefix"
done < "$routes_file"
[[ "$covered" == yes ]] || fail '入口不在已确认的代理路径中。'
mkdir -p "$out"
# 只转发明确登记的目标 Cookie，永远不转发 NDI Cookie。保留响应 Cookie 安全属性。
cookies=${GEWU_COOKIE_NAMES:-}; cookie_header=''; maps=''; n=0
for name in $cookies; do
 [[ "$name" =~ ^[a-zA-Z][a-zA-Z0-9_-]*$ ]] || fail 'Cookie 名称无效。'
 case "$(printf '%s' "$name" | tr '[:upper:]' '[:lower:]')" in ndi_session|xsrf-token|ndi_*) fail '不能转发 NDI Cookie。';; esac
 n=$((n+1)); cookie_header="$cookie_header\$gewu_cookie_$n"
 printf -v cookie_map 'map $http_cookie $gewu_cookie_%d { default ""; "~(?:^|;[[:space:]]*)%s=(?<gewu_value_%d>[^;]*)" "%s=$gewu_value_%d; "; }\n' "$n" "$name" "$n" "$name" "$n"
 maps="$maps
$cookie_map"
done
# 显式登记公网映射入口，不能根据客户端 Host 自动放开任意 Origin。
origins="\"$public\" 1;"
seen_origins=" $public "
for extra in ${GEWU_ADDITIONAL_ORIGINS:-}; do
 [[ "$extra" =~ ^https?://[a-zA-Z0-9.:-]+$ ]] || fail '额外 origin 格式不合法。'
 [[ "$seen_origins" != *" $extra "* ]] || continue
 seen_origins="$seen_origins$extra "
 origins="$origins \"$extra\" 1;"
done
cat > "$out/http.conf" <<CONFIG
$maps
map \$http_upgrade \$gewu_connection { default upgrade; '' close; }
map \$http_origin \$gewu_origin_allowed { default 0; '' 1; $origins }
map \$http_origin \$gewu_origin { default "https://studio-dmp.cuiot.cn:18085"; '' ''; }
map \$upstream_http_location \$gewu_location {
 default "";
 "~^https://studio-dmp[.]cuiot[.]cn:18085(?<gewu_redirect>(?:$pattern).*)$" \$gewu_redirect;
 "~^(?:$pattern).*" \$upstream_http_location;
}
CONFIG
cat > "$out/server.conf" <<CONFIG
location = /_ndi/gewu-auth {
 internal;
 proxy_pass $backend/api/v1/auth/gewu-cockpit-access;
 proxy_pass_request_body off;
 proxy_pass_request_headers off;
 proxy_set_header Content-Length "";
 proxy_set_header Host \$http_host;
 proxy_set_header Cookie "ndi_session=\$cookie_ndi_session";
 proxy_set_header Authorization "";
 proxy_set_header X-Forwarded-Proto \$scheme;
 proxy_set_header X-Forwarded-Host \$http_host;
 proxy_cache off;
 access_log off;
 error_log /dev/null;
}
location = /external/gewu { absolute_redirect off; return 308 /external/gewu/; }
location = /external/gewu/ {
 auth_request /_ndi/gewu-auth;
 root /dev/null;
 try_files /ndi-gewu-entry @ndi_gewu_entry;
 error_log /dev/null;
}
location @ndi_gewu_entry {
 # 保持相对跳转，不能把 Nginx 内部监听端口泄漏为浏览器访问端口。
 absolute_redirect off;
 # 仅在鉴权后的 try_files 阶段进入；不能在鉴权前 return 带凭据链接。
 add_header Cache-Control no-store always;
 add_header Referrer-Policy no-referrer always;
 error_log /dev/null;
 return 302 "$entry";
}
location ^~ /external/gewu/ { return 404; }
CONFIG
for prefix in ${prefixes[@]+"${prefixes[@]}"}; do
 cat >> "$out/server.conf" <<CONFIG
location ^~ $prefix {
 absolute_redirect off;
 if (\$gewu_origin_allowed = 0) { return 403; }
 auth_request /_ndi/gewu-auth;
 proxy_pass https://studio-dmp.cuiot.cn:18085;
 proxy_http_version 1.1;
 proxy_ssl_server_name on;
 proxy_ssl_name studio-dmp.cuiot.cn;
 proxy_ssl_verify on;
 proxy_ssl_trusted_certificate $ca;
 proxy_ssl_verify_depth 5;
 proxy_set_header Host studio-dmp.cuiot.cn:18085;
 proxy_set_header Cookie "$cookie_header";
 proxy_set_header Authorization "";
 proxy_set_header Proxy-Authorization "";
 proxy_set_header X-NDI-Actor-Id "";
 proxy_set_header X-XSRF-TOKEN "";
 proxy_set_header Forwarded "";
 proxy_set_header X-Forwarded-For "";
 proxy_set_header X-Forwarded-Host "";
 proxy_set_header X-Forwarded-Proto "";
 proxy_set_header X-Forwarded-Port "";
 proxy_set_header X-Real-IP "";
 proxy_set_header Origin \$gewu_origin;
 proxy_set_header Referer https://studio-dmp.cuiot.cn:18085\$uri;
 proxy_set_header Upgrade \$http_upgrade;
 proxy_set_header Connection \$gewu_connection;
 proxy_cookie_domain studio-dmp.cuiot.cn \$host;
 proxy_hide_header Location;
 add_header Location \$gewu_location always;
 proxy_hide_header Cache-Control;
 add_header Cache-Control no-store always;
 add_header Referrer-Policy no-referrer always;
 proxy_cache off;
 proxy_connect_timeout 10s;
 proxy_read_timeout 120s;
 proxy_buffering off;
 # Nginx 上游错误行会包含原始查询串；只保留不含 URI 的诊断访问日志。
 error_log /dev/null;
}
CONFIG
done
chmod 600 "$out/http.conf" "$out/server.conf"
