// SPEC §5 / US-02: board query p95 < 300 ms on a C-07-sized fixture. Timing-sensitive, so it
// is listed in TIMING_FILES (vitest.config.ts) and runs alone after the parallel suite.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type QueryFixture, setupQueryFixture } from './queries.fixture.test.js';
import { getBoard } from './queries.js';

const RUNS = 30;
const WARMUP = 3;

let f: QueryFixture;
beforeAll(async () => {
  f = await setupQueryFixture();
});
afterAll(async () => {
  await f.t.close();
});

describe('board benchmark', () => {
  it('p95 over 30 runs is < 300 ms', async () => {
    for (let i = 0; i < WARMUP; i += 1) await getBoard(f.q, f.actors.ana, f.projects.harbor);
    const ms: number[] = [];
    for (let i = 0; i < RUNS; i += 1) {
      const start = performance.now();
      const r = await getBoard(f.q, f.actors.ana, f.projects.harbor);
      ms.push(performance.now() - start);
      expect(r.ok).toBe(true);
    }
    ms.sort((a, b) => a - b);
    const p95 = ms[Math.ceil(0.95 * ms.length) - 1] ?? Infinity;
    console.log(`board p95=${p95.toFixed(1)}ms (runs=${String(RUNS)})`);
    expect(p95).toBeLessThan(300);
  });
});
