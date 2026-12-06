// Tester additions (T-003 round 1): constraints the implementer's tests left unproven.
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import { createTestDb, type TestDb } from '../testing/index.js';
import { actor, event } from './schema.js';

async function pgCode(p: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    const err = (e instanceof Error && e.cause instanceof Error ? e.cause : e) as {
      code?: unknown;
    };
    return typeof err.code === 'string' ? err.code : 'unknown';
  }
  return undefined;
}

let t: TestDb;
const orgId = uuidv7();
let actorId: string;
beforeEach(async () => {
  t = await createTestDb();
  const [a] = await t.db
    .insert(actor)
    .values({ orgId, kind: 'person', displayName: 'Ana Ríos' })
    .returning();
  if (!a) throw new Error('seed failed');
  actorId = a.id;
});
afterEach(async () => {
  await t.close();
});

describe('event and item extra constraints', () => {
  it('rejects unknown event action and object type', async () => {
    const objectId = uuidv7();
    const payload = { before: null, after: null };
    expect(
      await pgCode(
        t.db
          .execute(sql`INSERT INTO event (id, org_id, actor_id, action, object_type, object_id, payload)
          VALUES (${uuidv7()}, ${orgId}, ${actorId}, 'item.explode', 'item', ${objectId}, ${JSON.stringify(payload)}::jsonb)`),
      ),
    ).toBe('23514');
    expect(
      await pgCode(
        t.db
          .execute(sql`INSERT INTO event (id, org_id, actor_id, action, object_type, object_id, payload)
          VALUES (${uuidv7()}, ${orgId}, ${actorId}, 'item.create', 'lane', ${objectId}, ${JSON.stringify(payload)}::jsonb)`),
      ),
    ).toBe('23514');
  });

  it('rejects an event for a non-existent actor (FK)', async () => {
    expect(
      await pgCode(
        t.db.insert(event).values({
          orgId,
          actorId: uuidv7(),
          action: 'item.create',
          objectType: 'item',
          objectId: uuidv7(),
          payload: { before: null, after: null },
        }),
      ),
    ).toBe('23503');
  });
});
