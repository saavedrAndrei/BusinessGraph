#!/usr/bin/env bash
# Launch one headless agent run for a ticket (D-020). Used by the coordinator only.
#
#   scripts/run-agent.sh <ticket> <round> <role> <worktree> <max_usd>
#   e.g. scripts/run-agent.sh T-001 1 implementer .claude/worktrees/t001-cost-capture 5.00
#
# Reads  runs/<ticket>/r<round>-<role>.brief.md
# Writes runs/<ticket>/r<round>-<role>.json   (Claude Code JSON result: cost, usage, final message)
# Prints a one-screen summary. Exit 0 = run finished without error; non-zero = error or budget cap hit.
#
# The agent definition is loaded from the worktree's .claude/agents/, so agents must be merged to main
# before the ticket's worktree is created.
set -euo pipefail

usage() { echo "usage: $0 <ticket> <round> <role> <worktree> <max_usd>" >&2; exit 2; }
[[ $# -eq 5 ]] || usage
ticket=$1; round=$2; role=$3; wt=$4; max=$5

root=$(cd "$(dirname "$0")/.." && pwd)
dir="$root/runs/$ticket"
brief="$dir/r$round-$role.brief.md"
out="$dir/r$round-$role.json"

command -v claude >/dev/null || { echo "claude CLI not found" >&2; exit 2; }
command -v jq >/dev/null     || { echo "jq not found (brew install jq)" >&2; exit 2; }
[[ -f "$brief" ]]            || { echo "missing brief: $brief" >&2; exit 2; }
[[ -d "$wt" ]]               || { echo "missing worktree: $wt" >&2; exit 2; }
[[ "$round" =~ ^[1-3]$ ]]    || { echo "round must be 1-3" >&2; exit 2; }
[[ "$max" =~ ^[0-9]+(\.[0-9]+)?$ ]] || { echo "max_usd must be a number" >&2; exit 2; }

# Least-privilege tools per role (headless runs can't ask; anything not listed is denied).
read_tools='Read,Glob,Grep,Bash(git status*),Bash(git diff*),Bash(git log*),Bash(git show*)'
report_tools='Write,Edit(./reports/**),Bash(git add reports/*),Bash(git commit *)'
build_tools='Edit,Write,Bash(npm *),Bash(npx *),Bash(scripts/*),Bash(bash scripts/*),Bash(bash tests/*),Bash(git add *),Bash(git commit *)'
case "$role" in
  implementer|tester)           tools="$read_tools,$build_tools" ;;
  reviewer)                     tools="$read_tools,$report_tools,Bash(scripts/verify.sh)" ;;
  security-reviewer)            tools="$read_tools,$report_tools,Bash(scripts/verify.sh),Bash(npm audit*)" ;;
  *) echo "unknown role: $role (implementer|tester|reviewer|security-reviewer)" >&2; exit 2 ;;
esac

start=$(date +%s)
set +e
(cd "$wt" && claude -p \
    --agent "$role" \
    --output-format json \
    --permission-mode dontAsk \
    --allowedTools "$tools" \
    --max-budget-usd "$max" \
    < "$brief") > "$out" 2> "$dir/r$round-$role.stderr"
code=$?
set -e
mins=$(( ( $(date +%s) - start + 59 ) / 60 ))

if ! jq -e . "$out" >/dev/null 2>&1; then
  echo "run failed (exit $code), no JSON result. stderr: $dir/r$round-$role.stderr" >&2
  exit 1
fi

jq -r --arg t "$ticket" --arg r "$round" --arg role "$role" --arg m "$mins" '
  "\($t) round \($r) \($role): " + (if .is_error then "ERROR" else "finished" end)
  + " · subtype \(.subtype // "-") · cost $\(.total_cost_usd // 0) · \($m) min",
  "--- final message ---",
  ((.result // "") | .[0:1500])' "$out"

[[ $(jq -r '.is_error // false' "$out") == "false" && $code -eq 0 ]]
