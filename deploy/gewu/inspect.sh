#!/usr/bin/env bash
# 服务器出口的只读采集；所有原始响应留在 0700 目录，不输出 URL 或查询值。
set -euo pipefail
umask 077
[[ $# == 1 && -f "$1" && ! -L "$1" ]] || { echo '需要受控 URL 文件。'; exit 2; }
url=$(cat "$1")
[[ "$url" == https://studio-dmp.cuiot.cn:18085/* && ! "$url" =~ [[:space:]] && "$url" != *\"* && "$url" != *\\* ]] || exit 2
out=$(mktemp -d /tmp/ndi-gewu-inspect.XXXXXXXX)
printf 'url = "%s"\n' "$url" > "$out/curl.private"
curl --noproxy '*' --globoff --config "$out/curl.private" --silent --show-error --connect-timeout 10 --max-time 45 \
 --dump-header "$out/headers.private" --output "$out/body.private" \
 --write-out 'status=%{http_code}\nbytes=%{size_download}\ncontent_type=%{content_type}\n' > "$out/summary.safe" 2> "$out/error.private" || { echo '传输失败，查看私有结果目录。'; echo "$out"; exit 1; }
if grep -Eq '\$_ts|_\$_j\(' "$out/body.private"; then
 echo 'challenge_marker=yes' >> "$out/summary.safe"
 echo '检测到既有校验页特征，停止自动采集；请客户核对策略，不修改或破解脚本。'
else echo 'challenge_marker=no' >> "$out/summary.safe"; fi
cat "$out/summary.safe"
echo "结果目录：$out"
echo '本采集只证明入口响应。整站路径、Cookie、接口及实时连接须结合成功浏览器 HAR 审计。'
