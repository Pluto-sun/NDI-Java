#!/bin/bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../../../.." && pwd)"
cd "$root"
# 主仓库证据目录；当前 checkout 的代码、构建和配置仍只在当前 Worktree 使用。
main_root="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
mkdir -p "$main_root/.orca-artifacts/verify-ndi-java"
export NDI_VERIFY_EVIDENCE="$(mktemp -d "$main_root/.orca-artifacts/verify-ndi-java/run-XXXXXXXX")"
export NDI_E2E_LOG_DIR="$NDI_VERIFY_EVIDENCE/logs"
export NDI_E2E_AUTH_MODE="${NDI_E2E_AUTH_MODE:-LOCAL_ACTOR}"
mkdir -p "$NDI_E2E_LOG_DIR"
printf 'Evidence: %s\n' "$NDI_VERIFY_EVIDENCE"
set +e
if [[ "${1:-}" == --exec ]]; then
  ./scripts/run-project-e2e.sh "$@" 2>&1 | tee "$NDI_VERIFY_EVIDENCE/run.log"
  result=${PIPESTATUS[0]}
else
  ./scripts/run-project-e2e.sh --config "$root/.agents/skills/verify-ndi-java/helpers/playwright.config.mts" "$@" 2>&1 | tee "$NDI_VERIFY_EVIDENCE/run.log"
  result=${PIPESTATUS[0]}
fi
set -e
printf '%s\n' "$result" > "$NDI_VERIFY_EVIDENCE/exit-code.txt"
# runner 的 EXIT trap 已执行，证据必须保留。
test -s "$NDI_VERIFY_EVIDENCE/run.log"
printf 'Exit: %s; retained evidence: %s\n' "$result" "$NDI_VERIFY_EVIDENCE"
exit "$result"
