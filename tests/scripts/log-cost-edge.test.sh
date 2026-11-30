#!/usr/bin/env bash
# Independent edge-case tests for log-cost.sh / ticket-cost.sh (T-001, tester round 1).
# Uses temp ledgers only. Run: bash tests/scripts/log-cost-edge.test.sh
set -uo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
fx="$root/tests/fixtures"
log="$root/scripts/log-cost.sh"
tcost="$root/scripts/ticket-cost.sh"
header=$(head -n 1 "$root/ledger/costs.csv")
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pass=0; fail=0
check() { if [[ $1 -eq 0 ]]; then pass=$((pass+1)); echo "  ok   $2"; else fail=$((fail+1)); echo "  FAIL $2 ${3:-}"; fi; }
L() { COSTS_CSV="$tmp/c.csv" bash "$log" "$@"; }
lines() { wc -l < "$tmp/c.csv" | tr -d ' '; }
reset() { printf '%s\n' "$header" > "$tmp/c.csv"; }
A=(--ticket T-001 --round 1 --agent tester --phase B)

reset
echo '{"total_cost_usd":1,"duration_ms":60000,"modelUsage":{}}' > "$tmp/empty-mu.json"
out=$(L "$tmp/empty-mu.json" "${A[@]}" 2>&1); c=$?
[[ $c -ne 0 && "$out" == *modelUsage* && $(lines) == 1 ]]; check $? "empty modelUsage rejected, named, nothing appended" "$out"

echo '{"duration_ms":1,"modelUsage":{"m":{"inputTokens":1,"outputTokens":1,"costUSD":1}}}' > "$tmp/nc.json"
echo '{"total_cost_usd":"abc","duration_ms":1,"modelUsage":{"m":{"inputTokens":1,"outputTokens":1,"costUSD":1}}}' > "$tmp/str.json"
echo '{"total_cost_usd":1,"duration_ms":1,"modelUsage":{"m":{"outputTokens":1,"costUSD":1}}}' > "$tmp/noin.json"
echo '[1,2]' > "$tmp/arr.json"
: > "$tmp/zero.json"
for f in nc str noin arr zero; do
  L "$tmp/$f.json" "${A[@]}" >/dev/null 2>&1; c=$?
  [[ $c -ne 0 && $(lines) == 1 ]]; check $? "bad json '$f' rejected, nothing appended"
done

# no trailing newline in ledger
printf '%s' "$header" > "$tmp/c.csv"
L "$fx/run-result.json" "${A[@]}" >/dev/null 2>&1
[[ $(lines) == 2 && "$(head -n1 "$tmp/c.csv")" == "$header" ]]; check $? "ledger without trailing newline: row on its own line, header intact"

# commas/quotes/newline in notes
reset
L "$fx/run-result.json" "${A[@]}" --notes $'a,b\nc "q"' >/dev/null 2>&1
row=$(sed -n 2p "$tmp/c.csv")
[[ $(lines) == 2 && "$row" == *'"a,b c ""q"""' ]]; check $? "notes with comma/newline/quote stay on one quoted CSV line" "$row"
n=$(printf '%s\n' "$row" | awk -v FPAT='([^,]*)|("([^"]|"")*")' '{print NF}')

# missing each required flag; flag without value; unknown flag; missing arg
for drop in --ticket --round --agent --phase; do
  args=(); skip=0
  set -- "${A[@]}"
  while [[ $# -gt 0 ]]; do if [[ "$1" == "$drop" ]]; then shift 2; else args+=("$1"); shift; fi; done
  reset; L "$fx/run-result.json" "${args[@]}" >/dev/null 2>&1; c=$?
  [[ $c -ne 0 && $(lines) == 1 ]]; check $? "missing $drop rejected, nothing appended"
done
reset; L "$fx/run-result.json" --ticket >/dev/null 2>&1; [[ $? -ne 0 && $(lines) == 1 ]]; check $? "dangling flag rejected"
L "$fx/run-result.json" "${A[@]}" --bogus 1 >/dev/null 2>&1; [[ $? -ne 0 && $(lines) == 1 ]]; check $? "unknown flag rejected"
L >/dev/null 2>&1; [[ $? -ne 0 ]]; check $? "no args rejected"

# bad header refuses
printf 'wrong\n' > "$tmp/c.csv"
L "$fx/run-result.json" "${A[@]}" >/dev/null 2>&1; [[ $? -ne 0 && $(lines) == 1 ]]; check $? "changed header refused"

# real-shape: only required fields, no cache fields
echo '{"total_cost_usd":0.5,"duration_ms":90000,"modelUsage":{"claude-x":{"inputTokens":10,"outputTokens":5,"costUSD":0.5}}}' > "$tmp/min.json"
reset; L "$tmp/min.json" "${A[@]}" >/dev/null 2>&1
row=$(sed -n 2p "$tmp/c.csv")
[[ "$row" == *",tester,claude-x,10,5,0.5,1.5,,,"* ]]; check $? "minimal modelUsage (no cache fields) yields correct row" "$row"

# ticket-cost
mkdir -p "$tmp/t"
printf '# T\n| Budget | $5 · max 3 rounds |\n' > "$tmp/t/T-001-x.md"
printf '# T\n| Budget | $2.50 · max 3 rounds |\n' > "$tmp/t/T-003-x.md"
printf '# T\n| Field | Value |\n' > "$tmp/t/T-004-x.md"
reset
T() { COSTS_CSV="$tmp/c.csv" TICKETS_DIR="$tmp/t" bash "$tcost" "$@"; }
out=$(T T-001 2>&1); c=$?
[[ $c -eq 0 && "$out" == *'$0.00'* && "$out" == *'$5'* && "$out" == *"0 runs"* ]]; check $? "ticket with no rows: 0 spend, budget shown" "$out"
out=$(T T-777 2>&1); [[ $? -ne 0 ]]; check $? "unknown ticket → non-zero" "$out"
out=$(T T-004 2>&1); [[ $? -ne 0 ]]; check $? "ticket without budget row → non-zero" "$out"
out=$(T 2>&1); [[ $? -ne 0 ]]; check $? "no arg → non-zero"
{ echo '2026-11-30,v1,B,T-003,1,implementer,m,1,1,0.10,1,,,'
  echo '2026-11-30,v1,B,T-003,2,tester,m,1,1,0.20,1,,,"n, x"'
  echo '2026-11-30,v1,B,T-003,3,reviewer,m,1,1,0.30,1,,,'
  echo '2026-11-30,v1,B,T-0031,1,tester,m,1,1,9,1,,,'; } >> "$tmp/c.csv"
out=$(T T-003 2>&1)
[[ "$out" == *'$0.60'* && "$out" == *'$2.50'* && "$out" == *"3 runs"* ]]; check $? "multi-round ticket sums rounds, decimal budget, no prefix bleed" "$out"
# real log-cost output feeds ticket-cost
reset; L "$fx/run-result.json" --ticket T-001 --round 1 --agent tester --phase B >/dev/null 2>&1
out=$(T T-001 2>&1); [[ "$out" == *'$0.84'* ]]; check $? "log-cost row consumed by ticket-cost" "$out"

echo "edge tests: $pass passed, $fail failed"
[[ $fail -eq 0 ]]
