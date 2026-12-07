#!/usr/bin/env bash
# 模拟 Nginx 命令，验证映射场景配置及退出清理，不启动网络服务。
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d /tmp/ndi-gewu-origin.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/bin"
printf '%s\n' 'https://studio-dmp.cuiot.cn:18085/studio/publish-app/demo?token=fixture' > "$work/target.url"
chmod 600 "$work/target.url"
printf '/studio/publish-app/\n' > "$work/routes"
printf '测试 CA\n' > "$work/ca.pem"
cat > "$work/bin/nginx" <<'MOCK'
#!/usr/bin/env bash
set -eu
while (( $# )); do
 if [[ "$1" == -c ]]; then cp "$2" "$CAPTURE/nginx.conf"; fi
 shift
done
MOCK
chmod +x "$work/bin/nginx"
export PATH="$work/bin:$PATH" CAPTURE="$work" GEWU_CA_FILE="$work/ca.pem"
export GEWU_TEST_BIND=192.168.28.196 GEWU_TEST_PORT=18086
export GEWU_PUBLIC_ORIGIN=http://100.127.25.120:18086
printf '\n' | bash "$repo/deploy/gewu/isolated.sh" "$work/target.url" "$work/routes" > "$work/output"
grep -Fq 'listen 192.168.28.196:18086;' "$work/nginx.conf"
grep -Fq '隔离入口：http://100.127.25.120:18086/external/gewu/' "$work/output"
generated=$(sed -n 's/^ include \(.*\)\/http.conf;$/\1/p' "$work/nginx.conf")
[[ "$generated" == /tmp/ndi-gewu-site.*/generated ]]
grep -Fq '"http://100.127.25.120:18086" 1;' "$generated/http.conf"
if grep -Fq '"http://192.168.28.196:18086" 1;' "$generated/http.conf"; then echo '错误：允许了监听地址而非公开地址'; exit 1; fi
rm -rf -- "${generated%/generated}"
GEWU_PUBLIC_ORIGIN='http://100.127.25.120:18086/?secret=x'
export GEWU_PUBLIC_ORIGIN
if printf '\n' | bash "$repo/deploy/gewu/isolated.sh" "$work/target.url" "$work/routes" > "$work/invalid" 2>&1; then echo '错误：允许了带路径参数的公开 origin'; exit 1; fi
echo '通过：本地监听、VPN 公开地址、Origin 白名单和非法参数拒绝。'
