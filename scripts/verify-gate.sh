#!/usr/bin/env bash
# Bash 3.2 entry point. See --help for domain combinations and shared impact.
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 -B scripts/verify_gate.py "$@"
