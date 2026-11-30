#!/usr/bin/env bash
# Append one cost row to ledger/costs.csv from a headless run's JSON result (T-001).
#
#   scripts/log-cost.sh <result.json> --ticket T-NNN --round N --agent <role> --phase <phase>
#                       [--release v1] [--interventions N] [--result <text>] [--notes <text>]
#
# <result.json> is the output of `claude -p --output-format json` (e.g. runs/T-001/r1-implementer.json).
# Reads: total_cost_usd, duration_ms, modelUsage.<model>.{inputTokens,outputTokens,costUSD,
#        cacheReadInputTokens?,cacheCreationInputTokens?}.
# Any required field missing or non-numeric → exit 1, message on stderr, nothing appended.
# Env: COSTS_CSV overrides the ledger path (used by tests).
set -euo pipefail

# Check jq first, using builtins only, so the hint shows even on a bare PATH.
if ! command -v jq >/dev/null 2>&1; then
  echo "log-cost: jq is required but not installed. Install it: 'brew install jq' (macOS) or 'sudo apt-get install jq' (Debian/Ubuntu)." >&2
  exit 2
fi

usage() {
  echo "usage: $0 <result.json> --ticket T-NNN --round 1-3 --agent <role> --phase <phase> [--release v1] [--interventions N] [--result <text>] [--notes <text>]" >&2
  exit 2
}
die() { echo "log-cost: $*" >&2; exit 1; }

[[ $# -ge 1 ]] || usage
json=$1; shift
ticket="" round="" agent="" phase="" release="v1" interventions="" result="" notes=""
while [[ $# -gt 0 ]]; do
  [[ $# -ge 2 ]] || { echo "log-cost: missing value for $1" >&2; usage; }
  case "$1" in
    --ticket)        ticket=$2 ;;
    --round)         round=$2 ;;
    --agent)         agent=$2 ;;
    --phase)         phase=$2 ;;
    --release)       release=$2 ;;
    --interventions) interventions=$2 ;;
    --result)        result=$2 ;;
    --notes)         notes=$2 ;;
    *) echo "log-cost: unknown option: $1" >&2; usage ;;
  esac
  shift 2
done

[[ -n "$ticket" && -n "$round" && -n "$agent" && -n "$phase" ]] \
  || { echo "log-cost: --ticket, --round, --agent and --phase are required" >&2; usage; }
[[ "$ticket" =~ ^T-[0-9]{3}$ ]]           || die "ticket must look like T-001 (got '$ticket')"
[[ "$round" =~ ^[1-3]$ ]]                 || die "round must be 1-3 (got '$round')"
[[ "$agent" =~ ^[a-z][a-z0-9-]*$ ]]       || die "agent must be a role name like implementer (got '$agent')"
[[ "$phase" =~ ^[A-Za-z0-9]+$ ]]          || die "phase must be alphanumeric, e.g. B (got '$phase')"
[[ "$release" =~ ^[A-Za-z0-9.]+$ ]]       || die "release must be alphanumeric, e.g. v1 (got '$release')"
[[ -z "$interventions" || "$interventions" =~ ^[0-9]+$ ]] || die "interventions must be a whole number (got '$interventions')"

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
ledger=${COSTS_CSV:-$root/ledger/costs.csv}
header="date,release,phase,ticket,round,agent,model,input_tokens,output_tokens,cost_usd,wall_clock_min,human_interventions,result,notes"

[[ -f "$json" ]]   || die "result file not found: $json"
jq -e 'type == "object"' "$json" >/dev/null 2>&1 || die "not a JSON object: $json"
[[ -f "$ledger" ]] || die "ledger not found: $ledger"
[[ "$(head -n 1 "$ledger")" == "$header" ]] || die "unexpected ledger header in $ledger; refusing to append"

missing=$(jq -r '
  def need(v; name): if (v | type) == "number" then empty else name end;
  def opt(v; name):  if v == null or (v | type) == "number" then empty else name end;
  [ need(.total_cost_usd; "total_cost_usd"),
    need(.duration_ms; "duration_ms"),
    ( if (.modelUsage | type) != "object" or (.modelUsage | length) == 0 then "modelUsage"
      else .modelUsage | to_entries[] | .key as $m | .value as $v
        | need($v.inputTokens;  "modelUsage.\($m).inputTokens"),
          need($v.outputTokens; "modelUsage.\($m).outputTokens"),
          need($v.costUSD;      "modelUsage.\($m).costUSD"),
          opt($v.cacheReadInputTokens;     "modelUsage.\($m).cacheReadInputTokens"),
          opt($v.cacheCreationInputTokens; "modelUsage.\($m).cacheCreationInputTokens")
      end )
  ] | join(", ")' "$json") || die "could not read $json"
[[ -z "$missing" ]] || die "missing or non-numeric field(s) in $json: $missing. Nothing appended."

# model: all models used, highest cost first, joined with '+'.
# input_tokens: fresh input + cache reads + cache writes, summed over models.
fields=$(jq -r '
  [ (.modelUsage | to_entries | sort_by(-.value.costUSD) | map(.key) | join("+")),
    ([.modelUsage[] | .inputTokens + (.cacheReadInputTokens // 0) + (.cacheCreationInputTokens // 0)] | add),
    ([.modelUsage[] | .outputTokens] | add),
    .total_cost_usd,
    ((.duration_ms / 60000 * 10 | round) / 10)
  ] | map(tostring) | join("\t")' "$json") || die "could not read $json"
IFS=$'\t' read -r model in_tok out_tok cost mins <<< "$fields"
[[ "$model" =~ ^[A-Za-z0-9._:+-]+$ ]] || die "unexpected model name(s) in $json: $model"

# RFC 4180 quoting for free-text columns; newlines become spaces so one run = one line.
csv() {
  local s=${1//$'\r'/ }
  s=${s//$'\n'/ }
  if [[ "$s" == *[,\"]* ]]; then s="\"${s//\"/\"\"}\""; fi
  printf '%s' "$s"
}

row="$(date +%F),$release,$phase,$ticket,$round,$agent,$model,$in_tok,$out_tok,$cost,$mins,$interventions,$(csv "$result"),$(csv "$notes")"

# Make sure the ledger ends with a newline before appending.
[[ -z "$(tail -c 1 "$ledger")" ]] || printf '\n' >> "$ledger"
printf '%s\n' "$row" >> "$ledger"
echo "log-cost: appended $ticket r$round $agent \$$cost ($model, ${mins} min) to $ledger"
