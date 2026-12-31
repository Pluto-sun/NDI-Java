#!/usr/bin/env bash
# Read only committed snapshots. The caller refreshes origin/main first.
set -euo pipefail
python3 -B - <<'PY'
import re
import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args]).decode()


main = git("rev-parse", "--verify", "origin/main^{commit}").strip()
head = git("rev-parse", "--verify", "HEAD^{commit}").strip()
base, = git("merge-base", "--all", main, head).splitlines()
if base == main:
    print("MERGE_CHECK=CLEAN")
    sys.exit()

# Strip literals and comments before matching multiline MySQL statements.
noise = re.compile(r"""'(?:''|\\.|[^'\\])*'|"(?:""|\\.|[^"\\])*"|/\*.*?\*/|(?:--(?=\s)|#)[^\n]*""", re.S)
ident = r"(?:`(?:``|[^`])+`|[\w$]+)"
name = rf"(?:{ident}\s*\.\s*)?({ident})"
action = re.compile(rf"""\b(?:
    (?:alter|create|drop)\s+(?:temporary\s+)?table\s+(?:if\s+(?:not\s+)?exists\s+)?
    |update\s+(?:low_priority\s+)?(?:ignore\s+)?
    |delete\s+(?:low_priority\s+)?(?:quick\s+)?(?:ignore\s+)?(?:{ident}(?:\s*,\s*{ident})*\s+)?from\s+
    |(?:insert|replace)\s+(?:ignore\s+)?into\s+|truncate\s+(?:table\s+)?
    |(?:create\s+(?:unique\s+)?|drop\s+)index\s+{ident}\s+on\s+
){name}""", re.I | re.X)
following = re.compile(rf"\s*,\s*{name}")


def tables(sql):
    sql = noise.sub(" ", sql)
    for stmt in sql.split(";"):
        if re.search(r"\b(update|delete)\s", stmt, re.I):
            for join in re.finditer(rf"\bjoin\s+{name}", stmt, re.I):
                yield join[1].strip("`").casefold()
    for match in action.finditer(sql):
        yield match[1].strip("`").casefold()
        if match[0].lower().startswith(("drop", "update", "delete")):
            while (match := following.match(sql, match.end())):
                yield match[1].strip("`").casefold()


def changes(tip):
    paths, touched = set(), set()
    diff = git("diff", "--no-renames", "--name-status", "-z", base, tip, "--")
    fields = iter(diff.split("\0")[:-1])
    for status in fields:
        path = next(fields)
        paths.add(path)
        if re.search(r"(^|/)db/migration/.*\.sql$", path, re.I):
            for rev in ([base] if status == "D" else [tip] if status == "A" else [base, tip]):
                touched.update(tables(git("cat-file", "blob", f"{rev}:{path}")))
    return paths, touched


left, right = changes(main), changes(head)
paths, overlap = left[0] & right[0], left[1] & right[1]
if paths or overlap:
    print("MERGE_CHECK=NEED_REVIEW")
    for path in sorted(paths):
        print("FILE", path)
    for table in sorted(overlap):
        print("TABLE", table)
else:
    print("MERGE_CHECK=SAFE_TO_SYNC")
PY
