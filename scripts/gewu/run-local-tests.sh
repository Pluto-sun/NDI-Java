#!/usr/bin/env bash
# 全部服务均在独立 Docker 网络；不访问生产服务或真实目标。
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d /tmp/ndi-gewu-local.XXXXXXXX)
network=ndi-gewu-test-$$; proxy=ndi-gewu-proxy-$$; fixture=ndi-gewu-fixture-$$
cleanup(){ docker rm -f "$proxy" "$fixture" >/dev/null 2>&1 || true; docker network rm "$network" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
mkdir -p "$repo/tmp/gewu-proxy-acceptance-2026-12-07"
docker network create "$network" >/dev/null
docker run --rm -v "$repo:/source:ro" -v "$work:/work" --entrypoint bash nginx:1.26.1 /source/scripts/gewu/prepare-fixture.sh
docker run -d --name "$fixture" --network "$network" --network-alias studio-dmp.cuiot.cn --network-alias fixture -v "$repo/scripts/gewu:/code:ro" -v "$work:/cert:ro" node:22-bookworm-slim node /code/fixture.mjs >/dev/null
docker run -d --name "$proxy" --network "$network" -p 127.0.0.1:18088:18088 -v "$work:/work" --entrypoint nginx nginx:1.26.1 -c /work/nginx.conf -g 'daemon off;' >/dev/null
ready=no
for i in {1..30}; do
 if curl --noproxy '*' -s -o /dev/null http://127.0.0.1:18088/external/gewu/; then ready=yes; break; fi
 sleep 1
done
[[ "$ready" == yes ]] || { echo '隔离实例未就绪，诊断保留在私有目录。'; echo "$work"; exit 1; }
GEWU_TEST_WORK="$work" GEWU_FIXTURE_CONTAINER="$fixture" node "$repo/scripts/gewu/browser-tests.mjs"
if grep -q 'fixture-secret\|fixture-session\|fixture-key' "$work/access.safe" "$work/error.private"; then echo '代理日志出现测试凭据'; exit 1; fi
# 只有固定 origin 和不冲突的目录清单才允许生成配置。
printf '/api/\n' > "$work/bad.routes"
if docker run --rm -v "$repo:/source:ro" -v "$work:/work" --entrypoint bash nginx:1.26.1 /source/deploy/gewu/render.sh /work/bad http://127.0.0.1:18088 http://fixture:8080 /work/target.url /work/bad.routes /work/cert.pem > "$work/invalid.private" 2>&1; then echo '错误：接受了冲突路由'; exit 1; fi
printf '通过：固定目标、TLS、鉴权、资源、Cookie、重定向、WebSocket、会话失效、日志脱敏及冲突路由拦截。\n'
echo "私有诊断目录：$work（仅含本地替身测试参数）"
