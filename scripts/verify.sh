#!/usr/bin/env bash
# Single verification entry point for every agent and for CI.
# Exit code 0 = all checks passed. Any failure exits non-zero.
# The architect fills in real checks at Gate 2 (tests, type check, lint, build, golden evals).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== verify: repo structure"
for f in CLAUDE.md TASKS.md docs/WORKFLOW.md docs/SPEC.md ledger/costs.csv; do
  [[ -f "$f" ]] || { echo "missing: $f"; exit 1; }
done

echo "== verify: no secrets files committed"
if git ls-files 2>/dev/null | grep -E '(^|/)\.env($|\.)' ; then
  echo "found .env files tracked by git"; exit 1
fi

echo "== verify: ticket branch leaves protected paths untouched"
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
base=$(git rev-parse --verify -q origin/main >/dev/null && echo origin/main || echo main)
if [[ "$branch" =~ ^t[0-9]{3}- ]] && git rev-parse --verify -q "$base" >/dev/null; then
  bad=$(git diff --name-only "$base"...HEAD | grep -E '^(evals/golden/|evals/agent/|docs/VISION\.md|TASKS\.md|\.claude/)' || true)
  [[ -z "$bad" ]] || { echo "ticket branch $branch changes protected paths:"; echo "$bad"; exit 1; }
fi

# TODO(G2): add stack checks, for example:
# echo "== verify: tests";      <test command>
# echo "== verify: types";      <type check command>
# echo "== verify: lint";       <lint command>
# echo "== verify: build";      <build command>
# echo "== verify: golden";     <golden eval runner>

echo "verify: OK (structure only; product checks added at G2)"
