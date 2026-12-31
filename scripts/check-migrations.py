"""Compare the checkout (including new files) with a trusted main snapshot."""
from datetime import datetime
from pathlib import Path
import re
import subprocess
import sys

sql = Path("src/main/resources/db/migration")
java = Path("src/main/java/db/migration")
base = sys.argv[1] if len(sys.argv) > 1 else "origin/main"
baseline = subprocess.check_output(["git", "ls-tree", "-rz", "--name-only", base, "--", sql, java])
existing = {Path(name.decode()) for name in baseline.split(b"\0") if name}
if not existing:
    sys.exit("Missing migration baseline")
subprocess.run(["git", "diff", "--exit-code", "--name-status", "--no-renames",
                "--diff-filter=DMT", base, "--", sql, java], check=True)

versions = {}
for folder in (sql, java):
    if folder.is_symlink():
        sys.exit(f"Unexpected link: {folder}")
    if not folder.exists():
        continue
    for path in sorted(folder.iterdir()):
        if path.is_symlink() or not path.is_file():
            sys.exit(f"Unexpected migration path: {path}")
        match = re.fullmatch(r"V([0-9]+)__([^/]+)\.(sql|java)", path.name)
        if not match or not match[2].strip():
            sys.exit(f"Invalid migration name: {path}")
        version = match[1]
        if path not in existing:
            if folder != sql or match[3] != "sql" or len(version) != 12 or version.startswith("0"):
                sys.exit(f"Expected VYYYYMMDDHHMM__<desc>.sql: {path}")
            datetime.strptime(version, "%Y%m%d%H%M")
        if int(version) in versions:
            sys.exit(f"Duplicate migration: {path} and {versions[int(version)]}")
        versions[int(version)] = path
print(f"Migration policy OK ({len(versions)} versions)")
