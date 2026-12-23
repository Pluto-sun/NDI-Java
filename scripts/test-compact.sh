#!/usr/bin/env bash
# 统一封装 Maven / Playwright 测试命令：
# - 原始完整日志落盘至 /tmp/ndi-test-<timestamp>-<pid>.log
# - 退出码 0：仅输出 1 行精简通过摘要
# - 退出码非 0：仅输出完整日志路径、失败用例名、断言 Diff 与过滤后的关键堆栈/上下文（前 20 行）
# - 原样透传被封装命令的真实退出码
set -u

if [ $# -eq 0 ]; then
  echo "Usage: bash scripts/test-compact.sh <command> [args...]" >&2
  exit 2
fi

LOG_FILE="/tmp/ndi-test-$(date +%Y%m%d-%H%M%S)-$$.log"
START_EPOCH="$(date +%s)"

set +e
"$@" >"$LOG_FILE" 2>&1
EXIT_CODE=$?
set -e

END_EPOCH="$(date +%s)"
ELAPSED=$((END_EPOCH - START_EPOCH))

python3 - "$LOG_FILE" "$EXIT_CODE" "$ELAPSED" "$@" <<'PY'
import re
import sys

log_path = sys.argv[1]
exit_code = int(sys.argv[2])
elapsed = int(sys.argv[3])
cmd_args = sys.argv[4:]
cmd_str = " ".join(cmd_args)

ANSI_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")

try:
    with open(log_path, "r", encoding="utf-8", errors="replace") as f:
        raw_lines = [ANSI_RE.sub("", line.rstrip("\r\n")) for line in f]
except OSError as exc:
    print(f"LOG: {log_path}")
    print(f"ERROR: failed to read log file: {exc}")
    sys.exit(0)

is_maven = any(
    tok.endswith("mvnw") or tok == "mvn" or tok.endswith("/mvn")
    for tok in cmd_args[:2]
)
is_playwright = (
    "playwright" in cmd_str.lower()
    or any("playwright" in line.lower() for line in raw_lines[:30])
)

def fmt_elapsed(sec: int) -> str:
    if sec >= 60:
        return f"{sec // 60}m{sec % 60:02d}s"
    return f"{sec}s"

if exit_code == 0:
    # 1. Maven summary
    mvn_summary_re = re.compile(
        r"Tests run:\s*(\d+),\s*Failures:\s*(\d+),\s*Errors:\s*(\d+),\s*Skipped:\s*(\d+)"
    )
    mvn_time_re = re.compile(r"Total time:\s*(.+)$")

    total_run = total_fail = total_err = total_skip = 0
    matched_summary = False
    for line in raw_lines:
        m = mvn_summary_re.search(line)
        if m and "Time elapsed:" not in line and "-- in " not in line:
            total_run += int(m.group(1))
            total_fail += int(m.group(2))
            total_err += int(m.group(3))
            total_skip += int(m.group(4))
            matched_summary = True

    if not matched_summary:
        # Fallback to per-class lines if no aggregate summary line appeared
        for line in raw_lines:
            m = mvn_summary_re.search(line)
            if m:
                total_run += int(m.group(1))
                total_fail += int(m.group(2))
                total_err += int(m.group(3))
                total_skip += int(m.group(4))
                matched_summary = True

    if matched_summary:
        duration = fmt_elapsed(elapsed)
        for line in reversed(raw_lines):
            tm = mvn_time_re.search(line)
            if tm:
                duration = tm.group(1).strip()
                break
        print(
            f"PASS: Tests run: {total_run}, Failures: {total_fail}, "
            f"Errors: {total_err}, Skipped: {total_skip} ({duration})"
        )
        sys.exit(0)

    # 2. Playwright summary
    pw_passed_re = re.compile(r"\b(\d+)\s+passed\b(?:\s*\(([^)]+)\))?")
    pw_skipped_re = re.compile(r"\b(\d+)\s+skipped\b")
    pw_flaky_re = re.compile(r"\b(\d+)\s+flaky\b")
    pw_passed = pw_skipped = pw_flaky = None
    pw_duration = None
    for line in reversed(raw_lines):
        if pw_passed is None:
            mp = pw_passed_re.search(line)
            if mp:
                pw_passed = int(mp.group(1))
                if mp.group(2):
                    pw_duration = mp.group(2).strip()
        if pw_skipped is None:
            ms = pw_skipped_re.search(line)
            if ms:
                pw_skipped = int(ms.group(1))
        if pw_flaky is None:
            mf = pw_flaky_re.search(line)
            if mf:
                pw_flaky = int(mf.group(1))

    if pw_passed is not None:
        parts = [f"{pw_passed} passed"]
        if pw_skipped:
            parts.append(f"{pw_skipped} skipped")
        if pw_flaky:
            parts.append(f"{pw_flaky} flaky")
        duration = pw_duration or fmt_elapsed(elapsed)
        print(f"PASS: {', '.join(parts)} ({duration})")
        sys.exit(0)

    # 3. Generic fallback
    print(f"PASS: command succeeded ({fmt_elapsed(elapsed)})")
    sys.exit(0)

# --- Failure path (exit_code != 0) ---
print(f"LOG: {log_path}")

def dedup_keep_order(items, limit=None):
    seen = set()
    out = []
    for item in items:
        key = item.strip()
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(item)
        if limit is not None and len(out) >= limit:
            break
    return out

failed_tests = []
assertion_diffs = []
stack_context = []

# Collect failed test names
in_mvn_fail_section = False
for line in raw_lines:
    s = line.strip()
    if re.match(r"^\[ERROR\]\s+(Failures|Errors):\s*$", s):
        in_mvn_fail_section = True
        continue
    if in_mvn_fail_section:
        if s.startswith("[INFO]") or re.match(r"^\[ERROR\]\s+Tests run:", s):
            in_mvn_fail_section = False
        elif s.startswith("[ERROR]"):
            cleaned = re.sub(r"^\[ERROR\]\s*", "", s)
            if cleaned:
                failed_tests.append(cleaned)
            continue

    # Surefire/Failsafe inline failure marker
    if "<<< FAILURE!" in line or "<<< ERROR!" in line:
        cleaned = re.sub(r"^\[ERROR\]\s*", "", s)
        failed_tests.append(cleaned)

    # Playwright failed test lines
    if re.match(r"^\d+\)\s+\[", s) or re.match(r"^[✘×]\s+\d+", s) or " › " in s and (s.startswith("1)") or re.match(r"^\d+\)", s)):
        failed_tests.append(s)

# Collect assertion diffs and key error summaries
diff_patterns = re.compile(
    r"(Expected|Actual|Received|AssertionError|AssertionFailedError|"
    r"Expecting\b|to be equal to|but was:|expected:|actual:|"
    r"expect\(.*\)\.|Error:\s|Caused by:|COMPILATION ERROR|"
    r"Failed to execute goal|No tests were executed)",
    re.IGNORECASE,
)

for idx, line in enumerate(raw_lines):
    s = line.strip()
    if not s:
        continue
    # Skip noisy Spring / Maven INFO lines
    if re.match(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}.*\bINFO\b", s):
        continue
    if s.startswith("[INFO]"):
        continue

    if diff_patterns.search(s):
        cleaned = re.sub(r"^\[ERROR\]\s*", "", s)
        assertion_diffs.append(cleaned)

# Collect project stack trace (com.pluto.ndi) or key error locations (max 20 lines)
for line in raw_lines:
    s = line.strip()
    if not s:
        continue
    if re.match(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}.*\bINFO\b", s):
        continue
    if s.startswith("[INFO]"):
        continue

    if "com.pluto.ndi" in s:
        stack_context.append(re.sub(r"^\[ERROR\]\s*", "", s))
    elif is_playwright and (
        re.search(r"\.(spec|test)\.(ts|tsx|js|mjs):\d+", s)
        or re.match(r"^\s*>\s*\d+\s*\|", line)
        or s.startswith("at ")
        and "node_modules" not in s
    ):
        stack_context.append(s)
    elif s.startswith("[ERROR]") and not re.match(r"^\[ERROR\]\s*(-> \[Help|To see the full|Re-run Maven|For more information|\[Help \d+\])", s):
        cleaned = re.sub(r"^\[ERROR\]\s*", "", s)
        if cleaned:
            stack_context.append(cleaned)

failed_tests = dedup_keep_order(failed_tests, limit=15)
assertion_diffs = dedup_keep_order(assertion_diffs, limit=15)
stack_context = dedup_keep_order(stack_context, limit=20)

# Fallback context if nothing matched (e.g. non-Maven/non-Playwright error)
if not stack_context:
    tail_non_info = [
        l for l in raw_lines
        if l.strip()
        and not l.strip().startswith("[INFO]")
        and not re.match(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}.*\bINFO\b", l.strip())
    ]
    stack_context = tail_non_info[-20:]

if failed_tests:
    print("FAILED TESTS:")
    for item in failed_tests:
        print(f"  - {item}")

if assertion_diffs:
    print("ASSERTION / ERROR SUMMARY:")
    for item in assertion_diffs:
        print(f"  {item}")

if stack_context:
    print("STACK / CONTEXT (top 20):")
    for item in stack_context[:20]:
        print(f"  {item}")
PY

exit "$EXIT_CODE"
