#!/usr/bin/env bash
# Times one workspace test suite: bash tests/time-suite.sh packages/core [runs]
# Prints wall time per run, the per-file template setup times (ms, from CG_TEST_DB_TIMING_LOG),
# the createTestDb timing line, and the pass/fail tally.
set -u
ws="${1:?workspace, e.g. packages/core}"
runs="${2:-1}"
pass=0
for i in $(seq 1 "$runs"); do
  log="$(mktemp)"
  export CG_TEST_DB_TIMING_LOG="$(mktemp)"
  start=$(node -p 'Date.now() / 1000')
  if npm test -w "$ws" >"$log" 2>&1; then status=pass; pass=$((pass + 1)); else status=FAIL; fi
  end=$(node -p 'Date.now() / 1000')
  wall=$(awk "BEGIN { printf \"%.1f\", $end - $start }")
  echo "run $i: $ws $status wall=${wall}s"
  # In completion order; in packages/core the last two are the isolated `timing` project.
  echo "    per-file template setup ms: $(tr '\n' ' ' <"$CG_TEST_DB_TIMING_LOG")"
  grep -E 'createTestDb cold=|Tests +[0-9]|Test Files' "$log" | sed 's/^/    /'
  if [ "$status" = FAIL ]; then grep -E 'FAIL|Error|timed out' "$log" | head -20 | sed 's/^/    /'; fi
  rm -f "$log" "$CG_TEST_DB_TIMING_LOG"
done
echo "$ws: $pass/$runs passed"
[ "$pass" -eq "$runs" ]
