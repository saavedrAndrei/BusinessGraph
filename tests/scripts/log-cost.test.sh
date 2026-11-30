#!/usr/bin/env bash
# Tests for scripts/log-cost.sh and scripts/ticket-cost.sh (T-001).
# Runs against temp copies of the ledger and a fixture ticket; never touches ledger/costs.csv.
#   bash tests/scripts/log-cost.test.sh
set -uo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
fx="$root/tests/fixtures"
log="$root/scripts/log-cost.sh"
tcost="$root/scripts/ticket-cost.sh"
header=$(head -n 1 "$root/ledger/costs.csv")

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

pass=0; fail=0
ok()   { pass=$((pass + 1)); echo "  ok   $1"; }
bad()  { fail=$((fail + 1)); echo "  FAIL $1"; [[ -n "${2:-}" ]] && echo "       $2"; }
check() { # check <name> <condition-exit-code> [detail]
  if [[ $2 -eq 0 ]]; then ok "$1"; else bad "$1" "${3:-}"; fi
}

fresh_ledger() { printf '%s\n' "$header" > "$tmp/costs.csv"; }

echo "== log-cost.sh: appends one correct row"
fresh_ledger
out=$(COSTS_CSV="$tmp/costs.csv" bash "$log" "$fx/run-result.json" --ticket T-001 --round 1 --agent implementer --phase B 2>&1)
code=$?
check "exit 0" $code "$out"
lines=$(wc -l < "$tmp/costs.csv" | tr -d ' ')
[[ "$lines" == 2 ]]; check "exactly one row appended (lines=$lines)" $?
[[ "$(head -n 1 "$tmp/costs.csv")" == "$header" ]]; check "header unchanged" $?
today=$(date +%F)
expected="$today,v1,B,T-001,1,implementer,claude-opus-5-5+claude-haiku-4-5,184200,10300,0.8421,12.6,,,"
row=$(sed -n 2p "$tmp/costs.csv")
[[ "$row" == "$expected" ]]; check "row values match fixture" $? "got:      $row | expected: $expected"

echo "== log-cost.sh: optional columns and CSV quoting"
fresh_ledger
COSTS_CSV="$tmp/costs.csv" bash "$log" "$fx/run-result.json" --ticket T-001 --round 2 --agent tester --phase B \
  --interventions 1 --result pass --notes 'flaky, "retried"' >/dev/null 2>&1
check "exit 0 with optional flags" $?
row=$(sed -n 2p "$tmp/costs.csv")
[[ "$row" == *",tester,"*",1,pass,\"flaky, \"\"retried\"\"\"" ]]; check "optional columns written, notes quoted" $? "got: $row"

echo "== log-cost.sh: missing JSON field → non-zero, nothing appended"
fresh_ledger
out=$(COSTS_CSV="$tmp/costs.csv" bash "$log" "$fx/run-result-missing-cost.json" --ticket T-001 --round 1 --agent implementer --phase B 2>&1)
code=$?
[[ $code -ne 0 ]]; check "non-zero exit ($code)" $?
[[ "$out" == *"total_cost_usd"* ]]; check "message names the missing field" $? "got: $out"
[[ $(wc -l < "$tmp/costs.csv" | tr -d ' ') == 1 ]]; check "nothing appended" $?

echo "== log-cost.sh: invalid JSON / missing file → non-zero, nothing appended"
fresh_ledger
printf 'not json' > "$tmp/broken.json"
COSTS_CSV="$tmp/costs.csv" bash "$log" "$tmp/broken.json" --ticket T-001 --round 1 --agent implementer --phase B >/dev/null 2>&1
[[ $? -ne 0 ]]; check "invalid JSON rejected" $?
COSTS_CSV="$tmp/costs.csv" bash "$log" "$tmp/nope.json" --ticket T-001 --round 1 --agent implementer --phase B >/dev/null 2>&1
[[ $? -ne 0 ]]; check "missing file rejected" $?
[[ $(wc -l < "$tmp/costs.csv" | tr -d ' ') == 1 ]]; check "nothing appended" $?

echo "== log-cost.sh: missing or bad flags → non-zero, nothing appended"
fresh_ledger
COSTS_CSV="$tmp/costs.csv" bash "$log" "$fx/run-result.json" --ticket T-001 --round 1 --agent implementer >/dev/null 2>&1
[[ $? -ne 0 ]]; check "missing --phase rejected" $?
COSTS_CSV="$tmp/costs.csv" bash "$log" "$fx/run-result.json" --ticket T-001 --round 4 --agent implementer --phase B >/dev/null 2>&1
[[ $? -ne 0 ]]; check "round outside 1-3 rejected" $?
COSTS_CSV="$tmp/costs.csv" bash "$log" "$fx/run-result.json" --ticket X1 --round 1 --agent implementer --phase B >/dev/null 2>&1
[[ $? -ne 0 ]]; check "malformed ticket id rejected" $?
[[ $(wc -l < "$tmp/costs.csv" | tr -d ' ') == 1 ]]; check "nothing appended" $?

echo "== log-cost.sh: jq absent → non-zero with install hint"
fresh_ledger
bash_bin=$(command -v bash)
out=$(PATH="$tmp/empty-path" COSTS_CSV="$tmp/costs.csv" "$bash_bin" "$log" "$fx/run-result.json" --ticket T-001 --round 1 --agent implementer --phase B 2>&1)
code=$?
[[ $code -ne 0 ]]; check "non-zero exit ($code)" $?
[[ "$out" == *"jq"* && "$out" == *"install"* ]]; check "install hint shown" $? "got: $out"
[[ $(wc -l < "$tmp/costs.csv" | tr -d ' ') == 1 ]]; check "nothing appended" $?

echo "== ticket-cost.sh: total spend and budget"
mkdir -p "$tmp/tickets"
cat > "$tmp/tickets/T-001-fixture.md" <<'EOF'
# T-001: fixture ticket
| Field | Value |
|---|---|
| Budget | $5 · max 3 rounds |
EOF
fresh_ledger
{
  echo "2026-11-30,v1,B,T-001,1,implementer,claude-opus-5-5,100,10,1.25,3.0,,,"
  echo "2026-11-30,v1,B,T-001,1,tester,claude-opus-5-5,100,10,0.5,2.0,0,pass,\"note, with comma\""
  echo "2026-11-30,v1,B,T-002,1,implementer,claude-opus-5-5,100,10,9.99,1.0,,,"
} >> "$tmp/costs.csv"
out=$(COSTS_CSV="$tmp/costs.csv" TICKETS_DIR="$tmp/tickets" bash "$tcost" T-001 2>&1)
code=$?
check "exit 0" $code "$out"
[[ "$out" == *'$1.75'* ]]; check "prints total \$1.75 (other tickets excluded)" $? "got: $out"
[[ "$out" == *'$5'* ]]; check "prints budget \$5 from ticket file" $? "got: $out"
out=$(COSTS_CSV="$tmp/costs.csv" TICKETS_DIR="$tmp/tickets" bash "$tcost" T-009 2>&1)
[[ $? -ne 0 ]]; check "unknown ticket → non-zero" $? "got: $out"

echo
echo "log-cost tests: $pass passed, $fail failed"
[[ $fail -eq 0 ]]
