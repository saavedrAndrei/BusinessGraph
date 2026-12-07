// npm run eval:agent -- [--case AQ-01[,AQ-02]] [--runs 5] [--round 1]
// Scored agent Q&A eval (SPEC §7). Costs money: never called by scripts/verify.sh.
import { spawnSync } from 'node:child_process';
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runAgent, runJudge } from './agent.js';
import { loadCases } from './cases.js';
import { verdict } from './grade.js';
import { mcpServerConfig, startApi } from './harness.js';
import { costJson, renderReport } from './report.js';
import { EvalFatal, runSuite, type SuiteDeps } from './suite.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      case: { type: 'string', multiple: true },
      runs: { type: 'string', default: '5' },
      round: { type: 'string', default: '1' },
    },
  });
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw new EvalFatal('--runs must be 1-10');
  const model = process.env['EVAL_MODEL'] ?? 'claude-sonnet-5-5';
  const judgeModel = process.env['EVAL_JUDGE_MODEL'] ?? 'claude-opus-5-5';
  if (model === judgeModel) throw new EvalFatal('EVAL_JUDGE_MODEL must differ from EVAL_MODEL');

  const wanted = (values.case ?? []).flatMap((c) => c.split(',')).map((c) => c.trim());
  const all = await loadCases();
  const cases = wanted.length ? all.filter((c) => wanted.includes(c.id)) : all;
  const unknown = wanted.filter((w) => !all.some((c) => c.id === w));
  if (unknown.length) throw new EvalFatal(`unknown case(s): ${unknown.join(', ')}`);

  const startedAt = new Date();
  let allPass = false as boolean; // set by finish(), which TS can't see run

  // Writes the (possibly partial) report and the ledger row for every call already paid for.
  const finish: SuiteDeps['finish'] = async ({ outcomes, judgeUsage, interrupted }) => {
    const cost = costJson(outcomes, judgeUsage, Date.now() - startedAt.getTime());
    const day = startedAt.toISOString().slice(0, 10);
    const reportPath = join(ROOT, 'reports', `eval-agent-${day}.md`);
    const body = renderReport({
      startedAt,
      model,
      judgeModel,
      runsPerCase: runs,
      outcomes,
      cost,
      interrupted,
    });
    // One file per day; later runs on the same day append a new "## Run" section.
    await appendFile(reportPath, `\n${body}`);
    console.log(
      `eval:agent: report → reports/eval-agent-${day}.md · cost $${cost.total_cost_usd.toFixed(4)}`,
    );
    allPass = !interrupted && outcomes.every((o) => verdict(o.runs).pass);
    const dir = await mkdtemp(join(tmpdir(), 'eval-agent-'));
    try {
      const json = join(dir, 'result.json');
      await writeFile(json, JSON.stringify(cost));
      const logged = spawnSync(
        'bash',
        [
          join(ROOT, 'scripts/log-cost.sh'),
          json,
          ...['--ticket', 'T-014', '--round', values.round, '--agent', 'eval-runner'],
          ...['--phase', 'B', '--result', allPass ? 'pass' : 'fail'],
          ...[
            '--notes',
            `eval:agent ${cases.map((c) => c.id).join('+')} x${String(runs)}${interrupted ? ' (partial)' : ''}`,
          ],
        ],
        { stdio: 'inherit' },
      );
      if (logged.status !== 0)
        throw new EvalFatal('log-cost.sh failed; report written, ledger row not appended');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };

  const abort = new AbortController();
  const onSignal = (sig: NodeJS.Signals): void => {
    console.error(`eval:agent: ${sig}, stopping (partial report and ledger row follow)`);
    abort.abort(new EvalFatal(`stopped by ${sig}`));
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  try {
    await runSuite({
      cases,
      runs,
      model,
      judgeModel,
      cwd: ROOT,
      abort,
      deps: { startApi, mcpServerConfig, runAgent, runJudge, finish, log: console.log },
    });
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
  return allPass ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(`eval:agent: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  },
);
