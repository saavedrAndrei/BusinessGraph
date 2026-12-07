// T-013 golden runner. Every `GC-NN-*.md` in the golden dir must have at least one Vitest or
// Playwright test whose full name (describe chain + title) contains the token `GC-NN`, and every
// such test must pass. The verdict comes from the reporters' JSON output, never from exit codes
// alone: a skipped test does not count. The golden dir is only listed, never written.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

export type Outcome = 'passed' | 'failed' | 'skipped';
export interface TestResult {
  name: string;
  outcome: Outcome;
}
export interface RunReport {
  /** Where the results came from, e.g. `vitest:apps/api` or `playwright`. */
  source: string;
  results: TestResult[];
  /** Run-level problems (a file that failed to load, a webServer that never started, …). */
  errors: string[];
}
export interface Verdict {
  ok: boolean;
  lines: string[];
}

const CASE_FILE = /^(GC-\d{2})-.*\.md$/;
const CASE_ID = /^GC-\d{2}$/;
/** Workspaces whose Vitest suites hold golden tests (apps/web and eval-agent have none). */
export const VITEST_WORKSPACES = ['packages/core', 'apps/api', 'apps/mcp'] as const;

/** Lists the case ids in `dir` (read only), sorted. */
export function listCases(dir: string): string[] {
  const ids = readdirSync(dir)
    .map((f) => CASE_FILE.exec(f)?.[1])
    .filter((id): id is string => id !== undefined);
  return [...new Set(ids)].sort();
}

/** `.md` files in `dir` that are not `GC-NN-*.md` (e.g. `GC-15.md`, `gc-03-x.md`), sorted. */
export function unrecognisedFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => /\.md$/i.test(f) && !CASE_FILE.test(f))
    .sort();
}

// Both edges of the token: XGC-01 and GC-010 are not GC-01.
const LEFT_EDGE = '(?<![A-Za-z0-9])';
const RIGHT_EDGE = '(?![0-9])';

/** Regex source matching any of `ids` as a whole token (GC-04 never matches GC-040 or XGC-04). */
export function casePattern(ids: readonly string[]): string {
  return `${LEFT_EDGE}GC-(?:${ids.map((id) => id.slice(3)).join('|')})${RIGHT_EDGE}`;
}

export function testsFor(id: string, name: string): boolean {
  return new RegExp(`${LEFT_EDGE}${id}${RIGHT_EDGE}`).test(name);
}

interface VitestJson {
  testResults?: {
    name?: string;
    status?: string;
    message?: string;
    assertionResults?: { ancestorTitles?: string[]; title: string; status: string }[];
  }[];
}

export function fromVitestJson(source: string, json: VitestJson): RunReport {
  const results: TestResult[] = [];
  const errors: string[] = [];
  for (const file of json.testResults ?? []) {
    const asserts = file.assertionResults ?? [];
    if (file.status === 'failed' && asserts.length === 0) {
      errors.push(`${file.name ?? '?'}: ${file.message ?? 'failed to run'}`);
    }
    for (const a of asserts) {
      const outcome: Outcome =
        a.status === 'passed' ? 'passed' : a.status === 'failed' ? 'failed' : 'skipped';
      results.push({ name: [...(a.ancestorTitles ?? []), a.title].join(' > '), outcome });
    }
  }
  return { source, results, errors };
}

interface PwSuite {
  title: string;
  suites?: PwSuite[];
  specs?: { title: string; tests?: { projectName?: string; status: string }[] }[];
}
interface PwJson {
  suites?: PwSuite[];
  errors?: { message?: string }[];
}

export function fromPlaywrightJson(source: string, json: PwJson): RunReport {
  const results: TestResult[] = [];
  const walk = (suite: PwSuite, path: string[]): void => {
    const here = [...path, suite.title];
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        // `flaky` passed on retry (CI only), so it counts as passed; `unexpected` failed.
        const outcome: Outcome =
          t.status === 'expected' || t.status === 'flaky'
            ? 'passed'
            : t.status === 'unexpected'
              ? 'failed'
              : 'skipped';
        results.push({ name: [...here, spec.title].join(' > '), outcome });
      }
    }
    for (const s of suite.suites ?? []) walk(s, here);
  };
  for (const s of json.suites ?? []) walk(s, []);
  const errors = (json.errors ?? []).map((e) => e.message ?? 'playwright error');
  return { source, results, errors };
}

/** Decides every case from the reports. Pure: no I/O. */
export function evaluate(ids: readonly string[], reports: readonly RunReport[]): Verdict {
  const lines: string[] = [];
  let ok = true;
  for (const r of reports) {
    for (const e of r.errors) {
      ok = false;
      lines.push(`run error in ${r.source}: ${e.split('\n')[0] ?? ''}`);
    }
  }
  for (const id of ids) {
    const mine = reports.flatMap((r) =>
      r.results.filter((t) => testsFor(id, t.name)).map((t) => ({ ...t, source: r.source })),
    );
    const failed = mine.filter((t) => t.outcome === 'failed');
    const passed = mine.filter((t) => t.outcome === 'passed');
    if (failed.length > 0) {
      ok = false;
      for (const t of failed) lines.push(`${id} failed: [${t.source}] ${t.name}`);
    } else if (passed.length === 0) {
      ok = false;
      lines.push(`${id} has no test`);
    } else {
      const by = [...new Set(passed.map((t) => t.source))]
        .map((s) => `${s} ${String(passed.filter((t) => t.source === s).length)}`)
        .join(', ');
      lines.push(`${id} pass (${by})`);
    }
  }
  lines.push(ok ? `golden: OK (${String(ids.length)} cases)` : 'golden: FAILED');
  return { ok, lines };
}

/** Reads every `*.json` report in `dir` (Vitest or Playwright, detected by shape). */
export function readReports(dir: string): RunReport[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const json = JSON.parse(readFileSync(join(dir, f), 'utf8')) as VitestJson & PwJson;
      const source = basename(f, '.json');
      return 'testResults' in json
        ? fromVitestJson(source, json)
        : fromPlaywrightJson(source, json);
    });
}

export interface Io {
  log: (line: string) => void;
}

/** Runs the tagged tests once per runner (Playwright last, alone) and returns their reports. */
function runTests(root: string, ids: readonly string[], io: Io): RunReport[] {
  const out = mkdtempSync(join(tmpdir(), 'cg-golden-'));
  const pattern = casePattern(ids);
  const reports: RunReport[] = [];
  const readOr = (file: string, source: string, parse: (j: never) => RunReport): RunReport => {
    try {
      return parse(JSON.parse(readFileSync(file, 'utf8')) as never);
    } catch {
      return { source, results: [], errors: ['no JSON report written'] };
    }
  };
  try {
    for (const ws of VITEST_WORKSPACES) {
      const file = join(out, `${ws.replace('/', '-')}.json`);
      const source = `vitest:${ws}`;
      io.log(`== golden: ${source}`);
      const r = spawnSync(
        'npx',
        [
          'vitest',
          'run',
          '-t',
          pattern,
          '--passWithNoTests',
          '--reporter=dot',
          '--reporter=json',
          `--outputFile.json=${file}`,
        ],
        { cwd: join(root, ws), stdio: 'inherit' },
      );
      const rep = readOr(file, source, (j: VitestJson) => fromVitestJson(source, j));
      if (r.status !== 0) rep.errors.push(`exited with ${String(r.status)}`);
      reports.push(rep);
    }
    // One Playwright run at a time: the API port 8787 is fixed (L-022).
    const file = join(out, 'playwright.json');
    io.log('== golden: playwright');
    const r = spawnSync(
      'npx',
      ['playwright', 'test', '--grep', pattern, '--pass-with-no-tests', '--reporter=dot,json'],
      { cwd: root, stdio: 'inherit', env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: file } },
    );
    const rep = readOr(file, 'playwright', (j: PwJson) => fromPlaywrightJson('playwright', j));
    if (r.status !== 0) rep.errors.push(`exited with ${String(r.status)}`);
    reports.push(rep);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
  return reports;
}

/**
 * `run.ts [GC-NN …] [--golden-dir <dir>] [--from-reports <dir>]`. The golden dir defaults to
 * `$CG_GOLDEN_DIR` or `evals/golden`. `--from-reports` judges existing JSON reports instead of
 * running tests. Returns the exit code.
 */
export function main(
  argv: readonly string[],
  env: NodeJS.ProcessEnv,
  root: string,
  io: Io,
): number {
  let goldenDir = env['CG_GOLDEN_DIR'] ?? 'evals/golden';
  let fromReports: string | undefined;
  const wanted: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--golden-dir' || a === '--from-reports') {
      const v = argv[++i];
      if (v === undefined) {
        io.log(`${a} needs a value`);
        return 2;
      }
      if (a === '--golden-dir') goldenDir = v;
      else fromReports = v;
    } else if (CASE_ID.test(a)) {
      wanted.push(a);
    } else {
      io.log(`unknown argument: ${a} (expected GC-NN, --golden-dir or --from-reports)`);
      return 2;
    }
  }
  const dir = resolve(root, goldenDir);
  const bad = unrecognisedFiles(dir);
  if (bad.length > 0) {
    for (const f of bad) io.log(`golden: unrecognised file ${f} (expected GC-NN-<slug>.md)`);
    io.log('golden: FAILED');
    return 1;
  }
  const all = listCases(dir);
  if (all.length === 0) {
    io.log(`no GC-NN-*.md files in ${goldenDir}`);
    return 1;
  }
  const unknown = wanted.filter((id) => !all.includes(id));
  if (unknown.length > 0) {
    io.log(`unknown golden case: ${unknown.join(', ')}`);
    return 2;
  }
  const ids = wanted.length > 0 ? [...new Set(wanted)].sort() : all;
  const reports =
    fromReports !== undefined ? readReports(resolve(root, fromReports)) : runTests(root, ids, io);
  const v = evaluate(ids, reports);
  for (const line of v.lines) io.log(line);
  return v.ok ? 0 : 1;
}
