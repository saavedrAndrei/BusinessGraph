// T-017 tester: createTestDb() returns a migrated, isolated database whether or not a snapshot
// was injected. Under the normal config it uses the snapshot; to exercise the migrate-in-place
// fallback, run it with a config that has no globalSetup (see reports/T-017-test.md).
import { describe, expect, it } from 'vitest';
import { createTestDb } from './test-db.js';

describe('createTestDb snapshot / fallback', () => {
  it('returns a migrated, empty database and two calls share no data', async () => {
    const a = await createTestDb();
    const b = await createTestDb();
    try {
      await a.client.exec('create table t017_probe (x int); insert into t017_probe values (1);');
      const inA = await a.client.query<{ n: number }>('select count(*)::int as n from t017_probe');
      expect(inA.rows[0]?.n).toBe(1);
      await expect(b.client.query('select * from t017_probe')).rejects.toThrow();
      // migrated: the ontology tables exist in a fresh clone
      const tables = await b.client.query<{ n: number }>(
        "select count(*)::int as n from information_schema.tables where table_name = 'actor'",
      );
      expect(tables.rows[0]?.n).toBe(1);
    } finally {
      await a.close();
      await b.close();
    }
  });
});
