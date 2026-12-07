// Fake transcripts only: no model is called in npm test.
import { describe, expect, it } from 'vitest';
import { parseCase } from './cases.js';
import {
  ALLOWED_TOOL_IDS,
  factCheck,
  normalize,
  toolCheck,
  verdict,
  type RunResult,
  type Transcript,
} from './grade.js';

const aq = parseCase(
  'AQ-04-x.md',
  `# AQ-04: x
- Setup: C-07 seed
- Question: "Whose status might be out of date?"
- Expected tools: \`get_project_board\` or \`get_lane\`
- must_include: \`Lucas\` + \`Fix time zone bug\` · a 5-day age (regex \`\\b5\\s*days?\\b|five days\`)
- must_not_include: \`every lane is on track\` (case-insensitive)
- Judge: x
`,
);

function transcript(over: Partial<Transcript> = {}): Transcript {
  return {
    availableTools: [...ALLOWED_TOOL_IDS],
    toolCalls: [{ name: 'mcp__company-graph__get_project_board', input: { projectId: 'p' } }],
    toolResults: ['{}'],
    answer: '**Lucas Weber** — “Fix time  zone bug” — last updated 5 days ago.',
    error: null,
    costUsd: 0.01,
    durationMs: 1000,
    modelUsage: {},
    ...over,
  };
}

describe('toolCheck', () => {
  it('passes when only the 4 MCP tools exist and an expected one was called', () => {
    expect(toolCheck(aq, transcript())).toEqual({
      pass: true,
      detail: 'called: get_project_board',
    });
  });
  it('fails when a built-in tool is available', () => {
    const r = toolCheck(aq, transcript({ availableTools: [...ALLOWED_TOOL_IDS, 'Bash'] }));
    expect(r.pass).toBe(false);
    expect(r.detail).toContain('other tools available: Bash');
  });
  it('fails when no expected tool was called', () => {
    const r = toolCheck(aq, transcript({ toolCalls: [] }));
    expect(r).toEqual({ pass: false, detail: 'did not call get_project_board or get_lane' });
  });
  it('fails when an MCP tool is missing from the init list', () => {
    expect(toolCheck(aq, transcript({ availableTools: ALLOWED_TOOL_IDS.slice(1) })).pass).toBe(
      false,
    );
  });
});

describe('factCheck', () => {
  it('normalizes case, quotes, markdown and whitespace', () => {
    expect(normalize('**Fix**  “Time”\nZone')).toBe('fix "time" zone');
    expect(factCheck(aq, transcript().answer)).toEqual({ pass: true, detail: 'all facts present' });
  });
  it('accepts "five days" through the regex', () => {
    expect(factCheck(aq, 'Lucas: fix time zone bug, five days old').pass).toBe(true);
  });
  it('requires owner and title together', () => {
    const r = factCheck(aq, 'Fix time zone bug, 5 days');
    expect(r.pass).toBe(false);
    expect(r.detail).toContain('missing: `Lucas` + `Fix time zone bug`');
  });
  it('fails on 15 days (word boundary) and on a forbidden phrase in any case', () => {
    expect(factCheck(aq, 'Lucas fix time zone bug 15 days').pass).toBe(false);
    const r = factCheck(aq, 'Lucas fix time zone bug 5 days. EVERY LANE IS ON TRACK');
    expect(r.detail).toContain('forbidden present');
  });
});

describe('verdict (SPEC §7 thresholds)', () => {
  const ok = { pass: true, detail: '' };
  const no = { pass: false, detail: 'x' };
  const run = (tool: boolean, fact: boolean, judge: boolean, i: number): RunResult => ({
    run: i,
    tool: tool ? ok : no,
    fact: fact ? ok : no,
    judge: judge ? ok : no,
    transcript: transcript(),
    judgeCostUsd: 0,
  });
  it('5/5 tool+fact and 4/5 judge passes', () => {
    const rs = [1, 2, 3, 4, 5].map((i) => run(true, true, i !== 3, i));
    expect(verdict(rs)).toMatchObject({ pass: true, judgePasses: 4, judgeNeeded: 4 });
  });
  it('3/5 judge fails', () => {
    const rs = [1, 2, 3, 4, 5].map((i) => run(true, true, i > 2, i));
    expect(verdict(rs).pass).toBe(false);
  });
  it('one tool or fact failure fails the case', () => {
    expect(verdict([1, 2, 3, 4, 5].map((i) => run(i !== 5, true, true, i))).pass).toBe(false);
    expect(verdict([1, 2, 3, 4, 5].map((i) => run(true, i !== 1, true, i))).pass).toBe(false);
  });
  it('a single run needs the judge to pass; zero runs never pass', () => {
    expect(verdict([run(true, true, false, 1)])).toMatchObject({ pass: false, judgeNeeded: 1 });
    expect(verdict([]).pass).toBe(false);
  });
});
