#!/usr/bin/env bash
# Local domain regression. Use Surefire's explicit selection for ITs so verify
# doesn't rerun unit tests or start the entire Failsafe suite.
set -euo pipefail
cd "$(dirname "$0")/.."

usage() {
  echo "Usage: $0 <opportunities|formal-projects|revenue|scheduling|capability|admin|all> [--e2e]" >&2
  exit 2
}
[[ $# == 1 || ( $# == 2 && $2 == --e2e ) ]] || usage
case "$1" in
  opportunities) unit='Opportunity*Test,Project*Test'; it='Project*IT,Opportunity*IT,ZeroDataProjectIT'; spec=lifecycle ;;
  formal-projects) unit='Formal*Test'; it='Formal*IT'; spec=formal-project-single ;;
  revenue) unit='Revenue*Test'; it='Revenue*IT'; spec=revenue ;;
  scheduling) unit='Scheduling*Test,Production*Test'; it='Production*IT'; spec=production ;;
  capability) unit='Capability*Test,Gewu*Test,MonthlyToken*Test,Wangwu*Test'; it='Capability*IT,Gewu*IT,AgentPromotionIT,Wangwu*IT'; spec=intelligence-capability ;;
  admin) unit='Identity*Test,Organization*Test,RecordDeletionTest,BackupTaskWorkerTest'; it='Identity*IT,Reviewer*IT,RolePermission*IT,Backup*IT'; spec=administration ;;
  all) unit='*Test'; it='*IT' ;;
  *) usage ;;
esac

# Require actual executions even if Maven skips the suite (e.g. no Docker)
# or every Playwright case is skipped. Keep diagnostics inside test-compact.
checked_tests() {
  report=$(mktemp) || return 1
  trap 'rm -f "$report"' EXIT
  "$@" 2>&1 | tee "$report" || exit "$?"
  if ! awk '
    /Tests run: [0-9]+, Failures: [0-9]+, Errors: [0-9]+, Skipped: [0-9]+/ {
      sub(/^.*Tests run: /, "")
      if ($1+0 > $7+0) ran=1
    }
    /(^|[[:space:]])[1-9][0-9]* passed([[:space:]]|$)/ {ran=1}
    END {exit !ran}
  ' "$report"; then
    echo "ERROR: no executed tests in runner summary" >&2
    exit 1
  fi
}
export -f checked_tests

step() {
  local label=$1 start=$SECONDS summary status
  shift
  if [[ $label != frontend ]]; then
    set -- bash -eo pipefail -c 'checked_tests "$@"' verify-gate "$@"
  fi
  if summary=$(bash scripts/test-compact.sh "$@" 2>&1); then
    printf '%s PASS %ds\n' "$label" "$((SECONDS-start))"
  else
    status=$?
    printf '%s FAIL %ds\n%s\n' "$label" "$((SECONDS-start))" "$summary" >&2
    exit "$status"
  fi
}

maven=(./mvnw -B -ntp -DfailIfNoTests=true -Dsurefire.failIfNoSpecifiedTests=true)
step unit "${maven[@]}" "-Dtest=$unit" test
step integration "${maven[@]}" "-Dtest=$it" test
step frontend bash -ec 'cd frontend && npm run format:check && npm run build'

if [[ ${2:-} == --e2e ]]; then
  # Playwright file arguments are regexes. Anchor paths to exclude session
  # duplicates and similarly named specs, and keep its default no-tests error.
  if [[ $1 != admin ]]; then
    if [[ $1 == all ]]; then
      spec='(lifecycle|formal-project-single|revenue|production|intelligence-capability)'
    fi
    step playwright env NDI_E2E_AUTH_MODE=LOCAL_ACTOR bash scripts/run-project-e2e.sh "/e2e/$spec[.]spec[.]ts$"
  fi
  if [[ $1 == admin || $1 == all ]]; then
    step playwright-session env NDI_E2E_AUTH_MODE=SESSION bash scripts/run-project-e2e.sh '/e2e/session/administration[.]spec[.]ts$'
  fi
fi
