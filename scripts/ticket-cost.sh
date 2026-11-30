#!/usr/bin/env bash
# Print a ticket's total spend from ledger/costs.csv and its budget from the ticket file (T-001).
#
#   scripts/ticket-cost.sh T-NNN
#   → T-001: spent $1.75 of $5 budget (35%) · 2 runs · rounds 1
#
# Budget comes from the ticket's "| Budget | $5 · max 3 rounds |" row in tickets/T-NNN-*.md.
# Env: COSTS_CSV and TICKETS_DIR override the default paths (used by tests).
set -euo pipefail

die() { echo "ticket-cost: $*" >&2; exit 1; }
[[ $# -eq 1 ]] || { echo "usage: $0 T-NNN" >&2; exit 2; }
ticket=$1
[[ "$ticket" =~ ^T-[0-9]{3}$ ]] || die "ticket must look like T-001 (got '$ticket')"

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
ledger=${COSTS_CSV:-$root/ledger/costs.csv}
tickets=${TICKETS_DIR:-$root/tickets}

[[ -f "$ledger" ]] || die "ledger not found: $ledger"
shopt -s nullglob
files=("$tickets/$ticket"-*.md)
[[ ${#files[@]} -eq 1 ]] || die "expected one ticket file $tickets/$ticket-*.md, found ${#files[@]}"

budget=$(grep -E '^\|[[:space:]]*Budget[[:space:]]*\|' "${files[0]}" | grep -oE '\$[0-9]+(\.[0-9]+)?' | head -n 1 | tr -d '$' || true)
[[ -n "$budget" ]] || die "no '| Budget | \$N ... |' row in ${files[0]}"

# Columns 1-11 never contain commas (log-cost.sh only quotes result/notes, columns 13-14).
read -r total runs rounds < <(awk -F, -v t="$ticket" '
  NR > 1 && $4 == t { sum += $10; n++; if (!seen[$5]++) r = r (r == "" ? "" : ",") $5 }
  END { printf "%.2f %d %s\n", sum, n, (r == "" ? "-" : r) }' "$ledger")
pct=$(awk -v s="$total" -v b="$budget" 'BEGIN { printf "%.0f", (b > 0 ? s / b * 100 : 0) }')

echo "$ticket: spent \$$total of \$$budget budget ($pct%) · $runs runs · rounds $rounds"
