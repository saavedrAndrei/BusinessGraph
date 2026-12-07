// Markdown report and the adapter to scripts/log-cost.sh's input JSON (claude -p result shape:
// total_cost_usd, duration_ms, modelUsage.<model>.{inputTokens,outputTokens,costUSD,cache*}).
import type { AgentCase } from './cases.js';
import { verdict, type ModelUsageRow, type RunResult } from './grade.js';

export interface CaseOutcome {
  c: AgentCase;
  runs: RunResult[];
}

export function mergeUsage(rows: Record<string, ModelUsageRow>[]): Record<string, ModelUsageRow> {
  const out: Record<string, ModelUsageRow> = {};
  for (const usage of rows) {
    for (const [model, u] of Object.entries(usage)) {
      const o = (out[model] ??= {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadInputTokens: 0,
        cacheCreationInputTokens: 0,
        costUSD: 0,
      });
      o.inputTokens += u.inputTokens;
      o.outputTokens += u.outputTokens;
      o.cacheReadInputTokens = (o.cacheReadInputTokens ?? 0) + (u.cacheReadInputTokens ?? 0);
      o.cacheCreationInputTokens =
        (o.cacheCreationInputTokens ?? 0) + (u.cacheCreationInputTokens ?? 0);
      o.costUSD += u.costUSD;
    }
  }
  return out;
}

export function costJson(
  outcomes: CaseOutcome[],
  judgeUsage: Record<string, ModelUsageRow>[],
  durationMs: number,
) {
  const runs = outcomes.flatMap((o) => o.runs);
  const total = runs.reduce((s, r) => s + r.transcript.costUsd + r.judgeCostUsd, 0);
  return {
    total_cost_usd: Number(total.toFixed(6)),
    duration_ms: durationMs,
    modelUsage: mergeUsage([...runs.map((r) => r.transcript.modelUsage), ...judgeUsage]),
  };
}

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const mark = (b: boolean): string => (b ? 'pass' : 'FAIL');

export function renderReport(o: {
  startedAt: Date;
  model: string;
  judgeModel: string;
  runsPerCase: number;
  outcomes: CaseOutcome[];
  cost: ReturnType<typeof costJson>;
}): string {
  const tokens = Object.values(o.cost.modelUsage);
  const tokIn = tokens.reduce(
    (s, u) => s + u.inputTokens + (u.cacheReadInputTokens ?? 0) + (u.cacheCreationInputTokens ?? 0),
    0,
  );
  const tokOut = tokens.reduce((s, u) => s + u.outputTokens, 0);
  const allPass = o.outcomes.every((x) => verdict(x.runs).pass);
  const lines = [
    `## Run ${o.startedAt.toISOString()}`,
    '',
    `- Model under test: \`${o.model}\` · Judge: \`${o.judgeModel}\` · Runs per case: ${String(o.runsPerCase)}${o.runsPerCase < 5 ? ' (fewer than 5: smoke only, not release evidence)' : ''}`,
    `- Overall: **${allPass ? 'PASS' : 'FAIL'}** (SPEC §7: 5/5 tool + fact, ≥ 4/5 judge)`,
    `- Tokens in/out: ${String(tokIn)} / ${String(tokOut)} · Cost: $${o.cost.total_cost_usd.toFixed(4)} · Wall clock: ${(o.cost.duration_ms / 1000).toFixed(1)} s`,
    '',
    '| Case | Tool | Fact | Judge | Verdict |',
    '|---|---|---|---|---|',
  ];
  for (const x of o.outcomes) {
    const v = verdict(x.runs);
    lines.push(
      `| ${x.c.id} | ${String(v.toolPasses)}/${String(v.runs)} | ${String(v.factPasses)}/${String(v.runs)} | ${String(v.judgePasses)}/${String(v.runs)} (need ${String(v.judgeNeeded)}) | ${mark(v.pass)} |`,
    );
  }
  for (const x of o.outcomes) {
    lines.push('', `### ${x.c.id}: "${x.c.question}"`, '');
    lines.push('| Run | Tool | Fact | Judge (reason) | Tokens in/out | Cost | Latency |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const r of x.runs) {
      const u = Object.values(r.transcript.modelUsage);
      const i = u.reduce(
        (s, m) =>
          s + m.inputTokens + (m.cacheReadInputTokens ?? 0) + (m.cacheCreationInputTokens ?? 0),
        0,
      );
      const out = u.reduce((s, m) => s + m.outputTokens, 0);
      lines.push(
        `| ${String(r.run)} | ${mark(r.tool.pass)}: ${cell(r.tool.detail)} | ${mark(r.fact.pass)}: ${cell(r.fact.detail)} | ${mark(r.judge.pass)}: ${cell(r.judge.detail)} | ${String(i)} / ${String(out)} | $${(r.transcript.costUsd + r.judgeCostUsd).toFixed(4)} | ${(r.transcript.durationMs / 1000).toFixed(1)} s |`,
      );
    }
    for (const r of x.runs) {
      lines.push('', `<details><summary>Run ${String(r.run)} answer</summary>`, '');
      lines.push('```text', r.transcript.error ?? r.transcript.answer, '```', '</details>');
    }
  }
  return lines.join('\n') + '\n';
}
