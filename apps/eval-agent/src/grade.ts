// Deterministic grading (SPEC §7 checks 1–2) and thresholds. Pure: no I/O, no model calls.
import { MCP_TOOLS, type AgentCase, type Fact } from './cases.js';

export const SERVER = 'company-graph';
export const toolId = (t: string): string => `mcp__${SERVER}__${t}`;
export const ALLOWED_TOOL_IDS = MCP_TOOLS.map(toolId);

export interface ModelUsageRow {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
  costUSD: number;
}

/** What one agent run produced, collected from the SDK message stream. */
export interface Transcript {
  /** Tool names the SDK made available (init message). */
  availableTools: string[];
  toolCalls: { name: string; input: unknown }[];
  toolResults: string[];
  answer: string;
  error: string | null;
  costUsd: number;
  durationMs: number;
  modelUsage: Record<string, ModelUsageRow>;
}

export interface Check {
  pass: boolean;
  detail: string;
}

export function toolCheck(c: AgentCase, t: Transcript): Check {
  const extra = t.availableTools.filter((n) => !ALLOWED_TOOL_IDS.includes(n));
  const missing = ALLOWED_TOOL_IDS.filter((n) => !t.availableTools.includes(n));
  const called = t.toolCalls.map((x) => x.name);
  const foreign = called.filter((n) => !ALLOWED_TOOL_IDS.includes(n));
  const hit = c.expectedTools.some((e) => called.includes(toolId(e)));
  const problems = [
    extra.length ? `other tools available: ${extra.join(', ')}` : '',
    missing.length ? `MCP tools missing: ${missing.join(', ')}` : '',
    foreign.length ? `called non-MCP tools: ${foreign.join(', ')}` : '',
    hit ? '' : `did not call ${c.expectedTools.join(' or ')}`,
  ].filter(Boolean);
  const calls = called.map((n) => n.replace(`mcp__${SERVER}__`, '')).join(', ') || 'none';
  return { pass: problems.length === 0, detail: problems.join('; ') || `called: ${calls}` };
}

/**
 * Case-insensitive, NFKC, curly quotes and markdown emphasis removed, a hyphen between a number
 * and a word made a space ("5-day" → "5 day"), whitespace collapsed.
 */
export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[*_`]/g, '')
    .replace(/(\d)-(?=\p{L})/gu, '$1 ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

function matches(answer: string, f: Fact): boolean {
  if (f.regex) return new RegExp(f.regex, 'i').test(normalize(answer));
  const a = normalize(answer);
  return (f.literals ?? []).every((l) => a.includes(normalize(l)));
}

export function factCheck(c: AgentCase, answer: string): Check {
  const missing = c.mustInclude.filter((f) => !matches(answer, f)).map((f) => f.label);
  const present = c.mustNotInclude.filter((f) => matches(answer, f)).map((f) => f.label);
  const problems = [
    missing.length ? `missing: ${missing.join(' · ')}` : '',
    present.length ? `forbidden present: ${present.join(' · ')}` : '',
  ].filter(Boolean);
  return { pass: problems.length === 0, detail: problems.join('; ') || 'all facts present' };
}

export interface RunResult {
  run: number;
  tool: Check;
  fact: Check;
  judge: Check;
  transcript: Transcript;
  judgeCostUsd: number;
}

export interface CaseVerdict {
  toolPasses: number;
  factPasses: number;
  judgePasses: number;
  runs: number;
  judgeNeeded: number;
  pass: boolean;
}

/** SPEC §7: every run passes checks 1–2; ≥ 4/5 of runs pass check 3 (scaled: ceil(0.8 × runs)). */
export function verdict(results: RunResult[]): CaseVerdict {
  const runs = results.length;
  const toolPasses = results.filter((r) => r.tool.pass).length;
  const factPasses = results.filter((r) => r.fact.pass).length;
  const judgePasses = results.filter((r) => r.judge.pass).length;
  const judgeNeeded = Math.ceil((runs * 4) / 5);
  return {
    toolPasses,
    factPasses,
    judgePasses,
    runs,
    judgeNeeded,
    pass: runs > 0 && toolPasses === runs && factPasses === runs && judgePasses >= judgeNeeded,
  };
}
