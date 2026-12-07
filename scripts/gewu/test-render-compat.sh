#!/usr/bin/env bash
# 直接用当前 Bash 验证渲染器，可分别在旧版和新版 Bash 中执行。
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d /tmp/ndi-gewu-compat.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
printf '%s\n' 'https://studio-dmp.cuiot.cn:18085/studio/publish-app/demo?token=fixture-token&saKey=fixture-key' > "$work/target.url"
printf '测试 CA 占位文件，仅测试配置生成。\n' > "$work/ca.pem"
printf '/studio/publish-app/\n/target-data/\n' > "$work/routes"
"$BASH" "$repo/deploy/gewu/render.sh" "$work/generated" http://127.0.0.1:18086 http://127.0.0.1:8080 "$work/target.url" "$work/routes" "$work/ca.pem"
grep -Fq 'location ^~ /studio/publish-app/' "$work/generated/server.conf"
grep -Fq 'location ^~ /target-data/' "$work/generated/server.conf"
grep -Fq '?token=fixture-token&saKey=fixture-key' "$work/generated/server.conf"
# 空清单、重复及嵌套路由仍必须被拒绝，不能因兼容处理绕过校验。
for variant in empty duplicate nested; do
 case "$variant" in
 empty) : > "$work/invalid.routes" ;;
 duplicate) printf '/studio/publish-app/\n/studio/publish-app/\n' > "$work/invalid.routes" ;;
 nested) printf '/studio/\n/studio/publish-app/\n' > "$work/invalid.routes" ;;
 esac
 if "$BASH" "$repo/deploy/gewu/render.sh" "$work/rejected" http://127.0.0.1:18086 http://127.0.0.1:8080 "$work/target.url" "$work/invalid.routes" "$work/ca.pem" > "$work/rejected.log" 2>&1; then
  echo "错误：接受了无效路由：$variant"; exit 1
 fi
 if grep -q 'unbound variable' "$work/rejected.log"; then echo '错误：仍有空数组兼容问题'; exit 1; fi
done
printf '通过：Bash %s，首条及多条路由、空清单、重复和嵌套路由校验。\n' "$BASH_VERSION"
