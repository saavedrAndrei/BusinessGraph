#!/usr/bin/env bash
# Single verification entry point for every agent and for CI.
# Exit code 0 = all checks passed. Any failure exits non-zero.
# Order: structure, secrets, protected paths, typecheck, lint, test, build, e2e. Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== verify: repo structure"
for f in CLAUDE.md TASKS.md docs/WORKFLOW.md docs/SPEC.md ledger/costs.csv; do
  [[ -f "$f" ]] || { echo "missing: $f"; exit 1; }
done

echo "== verify: no secrets files committed"
if git ls-files 2>/dev/null | grep -E '(^|/)\.env($|\.)' | grep -vE '(^|/)\.env\.example$' ; then
  echo "found .env files tracked by git"; exit 1
fi

echo "== verify: ticket branch leaves protected paths untouched"
branch="${GITHUB_HEAD_REF:-$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")}"
base=$(git rev-parse --verify -q origin/main >/dev/null && echo origin/main || echo main)
if [[ "$branch" =~ ^t[0-9]{3}- ]] && git rev-parse --verify -q "$base" >/dev/null; then
  bad=$(git diff --name-only "$base"...HEAD | grep -E '^(evals/golden/|evals/agent/|docs/VISION\.md|TASKS\.md|\.claude/)' || true)
  [[ -z "$bad" ]] || { echo "ticket branch $branch changes protected paths:"; echo "$bad"; exit 1; }
fi

[[ -d node_modules ]] || { echo "node_modules missing: run npm ci first"; exit 1; }

echo "== verify: typecheck"
npm run typecheck

echo "== verify: lint"
npm run lint

echo "== verify: test"
npm test

echo "== verify: build"
npm run build

# Needs Chromium once: npx playwright install chromium (verify.sh never downloads).
echo "== verify: e2e"
npm run test:e2e

# Every evals/golden/GC-NN-*.md needs >=1 passing test tagged GC-NN (T-013). Runs after e2e:
# Playwright's API port is fixed, so never alongside another Playwright run.
echo "== verify: golden"
golden_start=$SECONDS
npm run test:golden
echo "golden step: $((SECONDS - golden_start)) s"

echo "verify: OK"
