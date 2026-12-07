#!/usr/bin/env bash
# T-017 stability check: runs the core and api suites at the same time (simulates agent load).
# Exits non-zero if either fails. Usage: bash tests/stress-suites.sh [vitest args]
# Measurement mode: bash tests/stress-suites.sh --reporter=verbose --testTimeout=60000
# (prints every test slower than 1 s; never use that for the pass/fail evidence).
set -u
core_log="$(mktemp)"
api_log="$(mktemp)"
npm test -w packages/core -- "$@" >"$core_log" 2>&1 &
core_pid=$!
npm test -w apps/api -- "$@" >"$api_log" 2>&1 &
api_pid=$!
wait "$core_pid"; core=$?
wait "$api_pid"; api=$?
for pair in "core:$core:$core_log" "api:$api:$api_log"; do
  IFS=: read -r name code log <<<"$pair"
  echo "$name exit=$code"
  grep -E 'Test Files|Tests +[0-9]| [0-9]{4,}ms' "$log" | sed 's/^/    /'
  if [ "$code" -ne 0 ]; then grep -E 'FAIL|Error|timed out' "$log" | head -20 | sed 's/^/    /'; fi
done
rm -f "$core_log" "$api_log"
# Snapshot cleanup check (info only: another worktree's run may legitimately be in flight).
left=$(find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'cg-test-db-*' 2>/dev/null | wc -l | tr -d ' ')
echo "leftover cg-test-db-* dirs in ${TMPDIR:-/tmp}: $left"
[ "$core" -eq 0 ] && [ "$api" -eq 0 ]
