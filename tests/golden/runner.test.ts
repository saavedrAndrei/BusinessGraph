// T-013 runner self-tests against fixtures with a fake GC-99. Never touches evals/golden/.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { casePattern, evaluate, fromVitestJson, listCases, main, testsFor } from './runner.js';

const root = fileURLToPath(new URL('./fixtures/', import.meta.url));

function run(...argv: string[]): { code: number; out: string[] } {
  const out: string[] = [];
  const code = main(argv, {}, root, { log: (l) => out.push(l) });
  return { code, out };
}

describe('golden runner', () => {
  it('lists only GC-NN-*.md files', () => {
    expect(listCases(`${root}golden`)).toEqual(['GC-99']);
  });

  it('reports "GC-99 has no test" when its only tagged test was skipped', () => {
    const r = run('--golden-dir', 'golden', '--from-reports', 'reports-none');
    expect(r.code).toBe(1);
    expect(r.out).toContain('GC-99 has no test');
    expect(r.out).toContain('golden: FAILED');
  });

  it('fails a case when any of its tests failed, even if another passed', () => {
    const r = run('--golden-dir', 'golden', '--from-reports', 'reports-fail');
    expect(r.code).toBe(1);
    expect(r.out).toContain('GC-99 failed: [playwright] fake.spec.ts > GC-99 fake case > saves');
    expect(r.out.some((l) => l.includes('has no test'))).toBe(false);
  });

  it('passes a case with passing Vitest and Playwright tests', () => {
    const r = run('GC-99', '--golden-dir', 'golden', '--from-reports', 'reports-pass');
    expect(r.code).toBe(0);
    expect(r.out).toEqual(['GC-99 pass (playwright 1, vitest-api 1)', 'golden: OK (1 cases)']);
  });

  it('takes the golden dir from CG_GOLDEN_DIR and rejects unknown cases and arguments', () => {
    const out: string[] = [];
    const log = { log: (l: string) => out.push(l) };
    const env = { CG_GOLDEN_DIR: 'golden' };
    expect(main(['--from-reports', 'reports-pass'], env, root, log)).toBe(0);
    expect(main(['GC-01', '--from-reports', 'reports-pass'], env, root, log)).toBe(2);
    expect(out).toContain('unknown golden case: GC-01');
    expect(main(['--bogus'], env, root, log)).toBe(2);
  });

  it('turns a file that failed to load into a run error', () => {
    const rep = fromVitestJson('vitest:x', {
      testResults: [{ name: 'a.test.ts', status: 'failed', message: 'boom', assertionResults: [] }],
    });
    const v = evaluate([], [rep]);
    expect(v.ok).toBe(false);
    expect(v.lines[0]).toBe('run error in vitest:x: a.test.ts: boom');
  });

  it('matches GC-NN as a whole token in names and in the run filter', () => {
    expect(testsFor('GC-04', 'GC-04: Kenji adds')).toBe(true);
    expect(testsFor('GC-04', 'resetDemo > GC-040 later')).toBe(false);
    const re = new RegExp(casePattern(['GC-01', 'GC-14']));
    expect(re.test('x > GC-14 runDemoReset')).toBe(true);
    expect(re.test('GC-140')).toBe(false);
    expect(re.test('GC-04')).toBe(false);
  });

  it('checks both edges of the token: XGC-01 and GC-010 are not GC-01', () => {
    expect(testsFor('GC-01', 'XGC-01 lookalike')).toBe(false);
    expect(testsFor('GC-01', 'a > GC-010 later')).toBe(false);
    expect(testsFor('GC-01', 'a > GC-01: Kenji')).toBe(true);
    const re = new RegExp(casePattern(['GC-01']));
    expect(re.test('XGC-01')).toBe(false);
    expect(re.test('GC-010')).toBe(false);
    expect(re.test('suite > GC-01 opens')).toBe(true);
  });

  it('fails the run on a misnamed .md in the golden dir and names each file', () => {
    const r = run('--golden-dir', 'golden-misnamed', '--from-reports', 'reports-pass');
    expect(r.code).toBe(1);
    expect(r.out).toEqual([
      'golden: unrecognised file GC-15.md (expected GC-NN-<slug>.md)',
      'golden: unrecognised file GC-3-x.md (expected GC-NN-<slug>.md)',
      'golden: unrecognised file gc-03-x.md (expected GC-NN-<slug>.md)',
      'golden: FAILED',
    ]);
  });
});
