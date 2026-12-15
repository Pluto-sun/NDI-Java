#!/usr/bin/env bash
# 人类专属变更日志安全盲追加脚本（严禁读取原文件，自动确保末尾换行，杜绝弱模型误读与 pre-commit 误拦）
# 用法: bash scripts/append-changelog.sh "<模式:标准闭环|快捷通道>" "<简明标题>" "<分支名>" "<需求目录或无>" "<核心变更>" "<架构与迁移注意点>" "<验收结论>"
set -euo pipefail

if [ $# -lt 7 ]; then
  echo "用法: $0 <模式> <标题> <分支名> <需求目录或无> <核心变更> <架构与迁移注意点> <验收结论>" >&2
  exit 1
fi

LOG_FILE="docs/CHANGELOG_HUMAN_ONLY.md"
MODE="$1"
TITLE="$2"
BRANCH="$3"
FEAT_DIR="$4"
SUMMARY="$5"
MIGRATION="$6"
RESULT="$7"
TODAY="$(date +%Y-%m-%d)"

mkdir -p "$(dirname "$LOG_FILE")"
[ -f "$LOG_FILE" ] || printf '# 项目变更总日志（仅限人类阅读 / HUMAN ONLY）\n' > "$LOG_FILE"

# 若文件非空且末尾无换行符，先补 1 个换行，避免 git diff 将末行计为删除+新增
if [ -s "$LOG_FILE" ] && [ -n "$(tail -c 1 "$LOG_FILE")" ]; then
  printf '\n' >> "$LOG_FILE"
fi

cat >> "$LOG_FILE" <<EOF

### ${TODAY} | [${MODE}] ${TITLE}
- **分支 / 需求目录**：\`${BRANCH}\`（\`${FEAT_DIR}\`）
- **核心变更**：${SUMMARY}
- **架构与迁移注意点**：${MIGRATION}
- **验收结论**：${RESULT}
EOF

echo "✅ 已盲追加 1 条记录至 $LOG_FILE"
