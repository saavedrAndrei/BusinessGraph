import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { actor } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import { createTestDb } from './index.js';

describe('createTestDb', () => {
  it('returns a migrated database: warm calls < 1 s (AC), cold call < 3 s', async () => {
    let start = performance.now();
    const cold = await createTestDb();
    const coldMs = performance.now() - start;
    await cold.close();

    const warm: number[] = [];
    for (let i = 0; i < 5; i++) {
      start = performance.now();
      const db = await createTestDb();
      warm.push(performance.now() - start);
      const tables = await db.client.query(
        `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public'`,
      );
      expect(tables.rows).toHaveLength(8);
      await db.close();
    }
    const warmMax = Math.max(...warm);
    console.info(`createTestDb cold=${coldMs.toFixed(0)} warm_max=${warmMax.toFixed(0)}`);
    expect(warmMax).toBeLessThan(1000);
    expect(coldMs).toBeLessThan(3000);
  });

  it('gives every call an isolated database', async () => {
    const [a, b] = await Promise.all([createTestDb(), createTestDb()]);
    await a.db
      .insert(actor)
      .values({ orgId: uuidv7(), kind: 'person', displayName: 'Amara Okafor' });
    expect(await a.db.select().from(actor)).toHaveLength(1);
    expect(await b.db.select().from(actor)).toHaveLength(0);
    await Promise.all([a.close(), b.close()]);
  });
});
