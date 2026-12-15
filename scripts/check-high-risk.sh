#!/usr/bin/env bash
# 零上下文高危变更机械初筛脚本（由 @全栈开发 或 @测试验收 执行，输出 1 行结论透传给 @架构与数据设计师）
# 用法: bash scripts/check-high-risk.sh [BASE_BRANCH]
set -euo pipefail

BASE_BRANCH="${1:-}"
HIGH_RISK_PATHS="auth|security|permission|interceptor|login|jwt|crypto|rbac|oauth|shiro|filter"

if [ -f ".orca-profile" ]; then
  # shellcheck disable=SC1091
  source ".orca-profile"
  [ -n "${1:-}" ] && BASE_BRANCH="$1"
fi

BASE_BRANCH="${BASE_BRANCH:-master}"

# 确定对比基点（优先 origin/${BASE_BRANCH}，其次本地 ${BASE_BRANCH}）
if git rev-parse --verify "origin/$BASE_BRANCH" >/dev/null 2>&1; then
  REF="origin/$BASE_BRANCH"
elif git rev-parse --verify "$BASE_BRANCH" >/dev/null 2>&1; then
  REF="$BASE_BRANCH"
else
  echo "HIGH_RISK=YES | 原因: 未找到基准分支 ${BASE_BRANCH}，请人工确认合并目标"
  exit 0
fi

CHANGED_FILES="$(git diff --name-only "${REF}...HEAD" 2>/dev/null || true)"
if [ -z "$CHANGED_FILES" ]; then
  echo "HIGH_RISK=NONE"
  exit 0
fi

HITS=()

# 1. 数据库 DDL / 迁移脚本
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    *03-schema.sql|*.sql|*migration*|*flyway*|*liquibase*|*alembic*)
      HITS+=("DDL:$f")
      ;;
  esac
done <<< "$CHANGED_FILES"

# 2. 鉴权/安全/权限核心路径
while IFS= read -r f; do
  [ -z "$f" ] && continue
  if echo "$f" | grep -Eiq "($HIGH_RISK_PATHS)"; then
    HITS+=("AUTH/SEC:$f")
  fi
done <<< "$CHANGED_FILES"

# 3. 核心依赖清单变更
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$(basename "$f")" in
    pom.xml|build.gradle|build.gradle.kts|package.json|requirements.txt|pyproject.toml|go.mod)
      HITS+=("DEPS:$f")
      ;;
  esac
done <<< "$CHANGED_FILES"

# 4. 代码 diff 中出现显式表结构/鉴权注解关键字（仅扫描新增行，极快且不输出正文）
DIFF_ADDED="$(git diff -U0 "${REF}...HEAD" -- ':!docs/*' ':!*.md' 2>/dev/null | grep -E '^\+[^+]' || true)"
if echo "$DIFF_ADDED" | grep -Eiq '(^|[^A-Za-z0-9_])(ALTER[[:space:]]+TABLE|CREATE[[:space:]]+TABLE|DROP[[:space:]]+TABLE|TRUNCATE[[:space:]]+TABLE)([^A-Za-z0-9_]|$)'; then
  HITS+=("SQL_KEYWORD:DDL变更")
fi

if [ "${#HITS[@]}" -eq 0 ]; then
  echo "HIGH_RISK=NONE"
else
  # 去重并拼接为单行摘要
  UNIQUE_HITS="$(printf '%s\n' "${HITS[@]}" | awk '!seen[$0]++' | paste -sd ',' - | sed 's/,/, /g')"
  echo "HIGH_RISK=YES | 命中: ${UNIQUE_HITS}"
fi
