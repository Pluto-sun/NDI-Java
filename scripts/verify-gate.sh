#!/usr/bin/env bash
# Bash 3.2 entry point. See --help for domain combinations and shared impact.
set -euo pipefail
cd "$(dirname "$0")/.."

# Maven copies resources without removing retired Flyway scripts. Use the gate's
# own domain selection so plan-only and frontend-only runs stay read-only.
python3 -B - "$@" <<'PY'
import os
from pathlib import Path
import re
import stat
import sys

sys.path.insert(0, 'scripts')
import verify_gate

sys.argv[0] = 'scripts/verify_gate.py'
selected, args = verify_gate.arguments()
if args.list or selected == {'shared'}:
    sys.exit(0)


def open_directory(path):
    # Pin every component, including target/classes, without following links.
    fd = os.open('.', os.O_RDONLY)
    try:
        for part in path.parts:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        return fd
    except OSError:
        os.close(fd)
        raise


def migrations(root):
    fd = open_directory(root)
    try:
        def fail(error):
            raise error

        for folder, dirs, files, parent in os.fwalk('.', dir_fd=fd, onerror=fail):
            for name in dirs + files:
                info = os.stat(name, dir_fd=parent, follow_symlinks=False)
                if stat.S_ISDIR(info.st_mode):
                    continue
                relative = Path(folder) / name
                if not stat.S_ISREG(info.st_mode):
                    sys.exit(f'gate FAIL: unsafe migration path {root / relative}')
                if re.fullmatch(r'(?:V[0-9]+(?:[._][0-9]+)*|R)__.+\.sql', name):
                    yield relative, info
    finally:
        os.close(fd)


def clean():
    source = dict(migrations(Path('src/main/resources/db/migration')))
    if not any(path.name.startswith('V') and info.st_size for path, info in source.items()):
        sys.exit('gate FAIL: missing or empty Flyway source migrations')
    target = Path('target/classes/db/migration')
    try:
        output = dict(migrations(target))
    except FileNotFoundError:
        if not target.exists():
            return
        raise
    for relative in sorted(output.keys() - source.keys()):
        path = target / relative
        fd = open_directory(path.parent)
        try:
            current = os.stat(path.name, dir_fd=fd, follow_symlinks=False)
            if not os.path.samestat(current, output[relative]):
                sys.exit(f'gate FAIL: migration changed during cleanup: {path}')
            os.unlink(path.name, dir_fd=fd)
            print(f'Removed stale Flyway migration: {relative}')
        finally:
            os.close(fd)


try:
    clean()
except OSError as error:
    sys.exit(f'gate FAIL: migration cleanup: {error}')
PY

exec python3 -B scripts/verify_gate.py "$@"
