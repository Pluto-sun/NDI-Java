#!/usr/bin/env bash
# 文档体积预算检查脚本
# 用法: bash scripts/check-doc-budget.sh [docs/spec/features/<需求目录>]
set -euo pipefail

FAILED=0

check_max() {
  local file="$1" max="$2"
  [ -f "$file" ] || return 0
  local lines
  lines=$(awk 'END {print NR}' "$file")
  if [ "$lines" -gt "$max" ]; then
    echo "❌ [文档超限] $file 当前 ${lines} 行（上限 ${max} 行），请精简散文、使用锚点引用或按域拆分。" >&2
    FAILED=1
  fi
}

check_max "docs/spec/baseline/system-map.md" 200
check_max "docs/spec/baseline/00-client-repo-map.md" 180
check_max "docs/spec/baseline/legacy-docs-map.md" 100

if [ -d "docs/spec/baseline/domains" ]; then
  for df in docs/spec/baseline/domains/*.md; do
    [ -f "$df" ] || continue
    check_max "$df" 120
  done
fi

if [ -n "${1:-}" ]; then
  FEAT_DIR="${1%/}"
  check_max "$FEAT_DIR/01-prd.md" 250
  check_max "$FEAT_DIR/01b-ui-spec.md" 100
  check_max "$FEAT_DIR/04-dev-tasks.md" 150
  check_max "$FEAT_DIR/05-qa-report.md" 120
  check_max "$FEAT_DIR/06-high-risk-confirm.md" 50
fi

[ "$FAILED" -eq 0 ] || exit 1
echo "✅ 文档体积预算检查通过"
