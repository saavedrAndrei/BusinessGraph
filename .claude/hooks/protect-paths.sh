#!/usr/bin/env bash
# PreToolUse hook: enforce who may write what (WORKFLOW §5–§6, D-020).
# Exit 2 blocks the tool call and shows the message to the agent. Exit 0 allows it.
#
# Rules (agent_type comes from the hook input; absent = Andrei's own interactive session):
#   1. evals/golden/, evals/agent/, docs/VISION.md: no agent may write (Andrei edits by hand).
#   2. TASKS.md: only the coordinator (or Andrei's own session).
#   3. reviewer, security-reviewer: may write only under reports/.
#   4. coordinator: may not write inside .claude/worktrees/ (ticket worktrees belong to their agents).
#   5. No agent may write .claude/settings*.json or .claude/hooks/.
# Bash commands are checked by text: a command that mentions a protected path together with a
# write operation is blocked. This is a guard, not a sandbox; verify.sh also fails a ticket branch
# whose diff touches protected paths.
set -euo pipefail

input=$(cat)
block() { echo "BLOCKED by protect-paths hook: $1" >&2; exit 2; }
jq -e . >/dev/null 2>&1 <<<"$input" || block "could not parse hook input; failing closed."
tool=$(jq -r '.tool_name // ""' <<<"$input")
agent=$(jq -r '.agent_type // ""' <<<"$input")
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# Andrei's own interactive session (no named agent): settings.json permissions still apply.
[[ -z "$agent" ]] && exit 0

rel() {  # absolute or relative path -> path relative to project root
  local p=$1
  p="${p#"$root"/}"
  p="${p#./}"
  echo "$p"
}

check_path() {  # $1 = path relative to root
  local p=$1
  case "$p" in
    evals/golden/*|evals/agent/*|docs/VISION.md)
      block "$p is owned by Andrei; agents may not change it." ;;
    .claude/settings*.json|.claude/hooks/*)
      block "$p controls permissions; only Andrei changes it." ;;
    TASKS.md)
      [[ "$agent" == "coordinator" ]] || block "TASKS.md is written by the coordinator only." ;;
  esac
  if [[ "$agent" == "reviewer" || "$agent" == "security-reviewer" ]]; then
    [[ "$p" == reports/* ]] || block "$agent may only write under reports/ (tried $p)."
  fi
  if [[ "$agent" == "coordinator" && "$p" == .claude/worktrees/* ]]; then
    block "the coordinator never edits files inside a ticket worktree."
  fi
}

case "$tool" in
  Edit|Write|MultiEdit|NotebookEdit)
    path=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // ""' <<<"$input")
    [[ -n "$path" ]] && check_path "$(rel "$path")"
    ;;
  Bash)
    cmd=$(jq -r '.tool_input.command // ""' <<<"$input")
    writes='(>|\btee\b|\bcp\b|\bmv\b|\brm\b|\btouch\b|\bsed\b.*-i|\bperl\b.*-i|\bgit (rm|mv|checkout|restore)\b|\bpython3?\b|\bnode\b|\bdd\b|\btruncate\b|\bln\b)'
    if grep -Eq 'evals/golden|evals/agent|docs/VISION\.md|\.claude/settings|\.claude/hooks' <<<"$cmd" \
       && grep -Eq "$writes" <<<"$cmd"; then
      block "this command may write to a protected path (evals/golden, evals/agent, docs/VISION.md, .claude settings/hooks)."
    fi
    if [[ "$agent" != "coordinator" ]] && grep -Eq '(^|[^A-Za-z_/])TASKS\.md' <<<"$cmd" && grep -Eq "$writes" <<<"$cmd"; then
      block "TASKS.md is written by the coordinator only."
    fi
    ;;
esac
exit 0
