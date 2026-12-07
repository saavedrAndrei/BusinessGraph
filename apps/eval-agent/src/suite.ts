// The eval loop, with its side effects injected so tests can drive it with fakes (no model calls).
// Whatever happens (a thrown error, an auth failure, SIGINT/SIGTERM), `finish` still runs once with
// the runs already paid for, so the partial report and the ledger row are always written.
import type { McpStdioServerConfig } from '@anthropic-ai/claude-agent-sdk';
import type { JudgeResult } from './agent.js';
import type { AgentCase } from './cases.js';
import {
  factCheck,
  toolCheck,
  type ModelUsageRow,
  type RunResult,
  type Transcript,
} from './grade.js';
import type { Api } from './harness.js';
import type { CaseOutcome } from './report.js';

/** A failure that ends the suite. main.ts maps it to exit code 2. */
export class EvalFatal extends Error {}

export interface SuiteDeps {
  startApi: (o: { probe: boolean }) => Promise<Api>;
  mcpServerConfig: (api: Api) => McpStdioServerConfig;
  runAgent: (o: {
    question: string;
    model: string;
    mcp: McpStdioServerConfig;
    cwd: string;
    abortController: AbortController;
  }) => Promise<Transcript>;
  runJudge: (o: {
    model: string;
    cwd: string;
    question: string;
    rubric: string;
    transcript: Transcript;
    abortController: AbortController;
  }) => Promise<JudgeResult>;
  finish: (r: {
    outcomes: CaseOutcome[];
    judgeUsage: Record<string, ModelUsageRow>[];
    interrupted: string | null;
  }) => Promise<void>;
  log?: (line: string) => void;
}

const AUTH_ERROR = /authentication|login|api key|billing|oauth/i;

function failedRun(run: number, t: Transcript, detail: string): RunResult {
  const no = { pass: false, detail };
  return { run, tool: no, fact: no, judge: no, transcript: t, judgeCostUsd: 0 };
}

export async function runSuite(o: {
  cases: AgentCase[];
  runs: number;
  model: string;
  judgeModel: string;
  cwd: string;
  abort: AbortController;
  deps: SuiteDeps;
}): Promise<{ outcomes: CaseOutcome[]; interrupted: string | null }> {
  const { deps, abort } = o;
  const outcomes: CaseOutcome[] = [];
  const judgeUsage: Record<string, ModelUsageRow>[] = [];
  let live: Api | null = null;
  // On abort, stop the running API now; the SDK kills its Claude Code child (and with it the MCP
  // child) through the same AbortController.
  const onAbort = (): void => {
    const api = live;
    live = null;
    if (api) void api.close().catch(() => undefined);
  };
  abort.signal.addEventListener('abort', onAbort);
  // A function, so TS doesn't narrow `aborted` across the awaits that can flip it.
  const aborted = (): boolean => abort.signal.aborted;
  let interrupted: string | null = null;
  try {
    for (const c of o.cases) {
      const out: CaseOutcome = { c, runs: [] };
      outcomes.push(out);
      for (let i = 1; i <= o.runs; i++) {
        if (abort.signal.aborted) throw new EvalFatal('interrupted');
        // Fresh seeded API per run, so no run sees another's state. AQ-05 adds the probe.
        const api = await deps.startApi({ probe: c.probe });
        live = api;
        let r: RunResult;
        let judgeCost = 0;
        try {
          const t = await deps.runAgent({
            question: c.question,
            model: o.model,
            mcp: deps.mcpServerConfig(api),
            cwd: o.cwd,
            abortController: abort,
          });
          // The agent call is paid for: keep it as a failed run before stopping, so it is costed.
          const stop = (msg: string): never => {
            out.runs.push({ ...failedRun(i, t, msg), judgeCostUsd: judgeCost });
            throw new EvalFatal(msg);
          };
          if (aborted()) stop('interrupted');
          if (t.error && AUTH_ERROR.test(t.error)) {
            stop(
              `no usable Claude auth (${t.error}). Set ANTHROPIC_API_KEY in the environment or log in with Claude Code.`,
            );
          }
          const j = t.error
            ? { pass: false, reason: 'skipped: agent run failed', costUsd: 0, modelUsage: {} }
            : await deps.runJudge({
                model: o.judgeModel,
                cwd: o.cwd,
                question: c.question,
                rubric: c.judge,
                transcript: t,
                abortController: abort,
              });
          judgeUsage.push(j.modelUsage);
          judgeCost = j.costUsd;
          if (aborted()) stop('interrupted');
          const error = t.error ? { pass: false, detail: t.error } : null;
          r = {
            run: i,
            tool: error ?? toolCheck(c, t),
            fact: error ?? factCheck(c, t.answer, t.toolResults),
            judge: { pass: j.pass, detail: j.reason },
            transcript: t,
            judgeCostUsd: j.costUsd,
          };
        } finally {
          if (live === api) {
            live = null;
            await api.close();
          }
        }
        out.runs.push(r);
        deps.log?.(
          `${c.id} run ${String(i)}: tool ${r.tool.pass ? 'pass' : 'FAIL'} · fact ${r.fact.pass ? 'pass' : 'FAIL'} · judge ${r.judge.pass ? 'pass' : 'FAIL'}`,
        );
      }
    }
  } catch (e) {
    interrupted = e instanceof Error ? e.message : String(e);
    throw e;
  } finally {
    abort.signal.removeEventListener('abort', onAbort);
    await deps.finish({ outcomes, judgeUsage, interrupted });
  }
  return { outcomes, interrupted };
}
