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
import { factCheck, toolCheck, verdict, type ModelUsageRow, type RunResult } from './grade.js';
import { mcpServerConfig, startApi } from './harness.js';
import { costJson, renderReport, type CaseOutcome } from './report.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const fail = (msg: string): never => {
  console.error(`eval:agent: ${msg}`);
  process.exit(2);
};

const { values } = parseArgs({
  options: {
    case: { type: 'string', multiple: true },
    runs: { type: 'string', default: '5' },
    round: { type: 'string', default: '1' },
  },
});
const runs = Number(values.runs);
if (!Number.isInteger(runs) || runs < 1 || runs > 10) fail('--runs must be 1-10');
const model = process.env['EVAL_MODEL'] ?? 'claude-sonnet-5-5';
const judgeModel = process.env['EVAL_JUDGE_MODEL'] ?? 'claude-opus-5-5';
if (model === judgeModel) fail('EVAL_JUDGE_MODEL must differ from EVAL_MODEL');

const wanted = (values.case ?? []).flatMap((c) => c.split(',')).map((c) => c.trim());
const all = await loadCases();
const cases = wanted.length ? all.filter((c) => wanted.includes(c.id)) : all;
const unknown = wanted.filter((w) => !all.some((c) => c.id === w));
if (unknown.length) fail(`unknown case(s): ${unknown.join(', ')}`);

const startedAt = new Date();
const outcomes: CaseOutcome[] = [];
const judgeUsage: Record<string, ModelUsageRow>[] = [];

for (const c of cases) {
  const out: CaseOutcome = { c, runs: [] };
  outcomes.push(out);
  for (let i = 1; i <= runs; i++) {
    // Fresh seeded API per run, so no run sees another's state. AQ-05 adds the probe.
    const api = await startApi({ probe: c.probe });
    let r: RunResult;
    try {
      const t = await runAgent({
        question: c.question,
        model,
        mcp: mcpServerConfig(api),
        cwd: ROOT,
      });
      if (t.error && /authentication|login|api key|billing|oauth/i.test(t.error)) {
        fail(
          `no usable Claude auth (${t.error}). Set ANTHROPIC_API_KEY in the environment or log in with Claude Code.`,
        );
      }
      const j = t.error
        ? { pass: false, reason: 'skipped: agent run failed', costUsd: 0, modelUsage: {} }
        : await runJudge({
            model: judgeModel,
            cwd: ROOT,
            question: c.question,
            rubric: c.judge,
            transcript: t,
          });
      judgeUsage.push(j.modelUsage);
      const error = t.error ? { pass: false, detail: t.error } : null;
      r = {
        run: i,
        tool: error ?? toolCheck(c, t),
        fact: error ?? factCheck(c, t.answer),
        judge: { pass: j.pass, detail: j.reason },
        transcript: t,
        judgeCostUsd: j.costUsd,
      };
    } finally {
      await api.close();
    }
    out.runs.push(r);
    console.log(
      `${c.id} run ${String(i)}: tool ${r.tool.pass ? 'pass' : 'FAIL'} · fact ${r.fact.pass ? 'pass' : 'FAIL'} · judge ${r.judge.pass ? 'pass' : 'FAIL'}`,
    );
  }
}

const cost = costJson(outcomes, judgeUsage, Date.now() - startedAt.getTime());
const day = startedAt.toISOString().slice(0, 10);
const reportPath = join(ROOT, 'reports', `eval-agent-${day}.md`);
const body = renderReport({ startedAt, model, judgeModel, runsPerCase: runs, outcomes, cost });
// One file per day; later runs on the same day append a new "## Run" section.
await appendFile(reportPath, body.startsWith('## Run') ? `\n${body}` : body);
console.log(
  `eval:agent: report → reports/eval-agent-${day}.md · cost $${cost.total_cost_usd.toFixed(4)}`,
);

const allPass = outcomes.every((o) => verdict(o.runs).pass);
const dir = await mkdtemp(join(tmpdir(), 'eval-agent-'));
try {
  const json = join(dir, 'result.json');
  await writeFile(json, JSON.stringify(cost));
  const logged = spawnSync(
    'bash',
    [
      join(ROOT, 'scripts/log-cost.sh'),
      json,
      ...['--ticket', 'T-014', '--round', values.round, '--agent', 'eval-runner', '--phase', 'B'],
      ...['--result', allPass ? 'pass' : 'fail'],
      ...['--notes', `eval:agent ${cases.map((c) => c.id).join('+')} x${String(runs)}`],
    ],
    { stdio: 'inherit' },
  );
  if (logged.status !== 0) fail('log-cost.sh failed; report written, ledger row not appended');
} finally {
  await rm(dir, { recursive: true, force: true });
}
process.exit(allPass ? 0 : 1);
