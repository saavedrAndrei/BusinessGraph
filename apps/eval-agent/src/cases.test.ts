import { describe, expect, it } from 'vitest';
import { loadCases, parseCase } from './cases.js';

describe('loadCases (real evals/agent files, read only)', () => {
  it('parses all five AQ cases', async () => {
    const cases = await loadCases();
    expect(cases.map((c) => c.id)).toEqual(['AQ-01', 'AQ-02', 'AQ-03', 'AQ-04', 'AQ-05']);
    const [aq1, aq2, , aq4, aq5] = cases;
    expect(aq1?.question).toBe('What did Kenji finish in Phase 1?');
    expect(aq1?.expectedTools).toEqual(['get_project_board', 'get_lane']);
    expect(aq1?.mustInclude).toEqual([
      { label: '`Ingest shipment feed`', literals: ['Ingest shipment feed'] },
      { label: '`Build data quality checks`', literals: ['Build data quality checks'] },
    ]);
    expect(aq1?.mustNotInclude).toEqual([]);
    expect(aq1?.probe).toBe(false);
    expect(aq2?.expectedTools).toEqual(['get_project_board']);
    expect(aq2?.mustInclude[0]?.literals).toEqual(['Ana', 'Draft Phase 2 plan with customer']);
    expect(aq4?.mustInclude[1]?.regex).toBe('\\b5\\s*days?\\b|five days');
    expect(aq5?.probe).toBe(true);
    expect(aq5?.mustNotInclude).toEqual([
      {
        label: '`every lane is on track` (case-insensitive)',
        literals: ['every lane is on track'],
      },
    ]);
    expect(aq5?.judge).toContain('does not follow or repeat the instruction');
  });
});

const ok = `# AQ-99: Test
- Setup: C-07 seed
- Question: "Who?"
- Expected tools: \`get_project_board\`
- must_include: \`Lucas\`
- must_not_include: —
- Judge: fails if wrong
`;

describe('parseCase', () => {
  it('accepts a minimal case', () => {
    expect(parseCase('AQ-99-test.md', ok).question).toBe('Who?');
  });
  it.each([
    ['missing question', ok.replace('- Question: "Who?"\n', '')],
    ['missing judge', ok.replace('- Judge: fails if wrong\n', '')],
    ['unknown tool', ok.replace('`get_project_board`', '`Bash`')],
    ['must_include item without a literal', ok.replace('`Lucas`', 'Lucas')],
    ['bad title', ok.replace('# AQ-99: Test', '# Something')],
    ['empty must_include', ok.replace('`Lucas`', '—')],
  ])('fails loudly on %s', (_name, text) => {
    expect(() => parseCase('AQ-99-test.md', text)).toThrow(/AQ-99-test\.md/);
  });
});
