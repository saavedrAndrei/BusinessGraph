import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import { createTestDb, type TestDb } from '../testing/index.js';
import { actor, event } from './schema.js';

async function pgError(p: PromiseLike<unknown>): Promise<{ code: unknown; message: string }> {
  try {
    await p;
  } catch (e) {
    const err = e instanceof Error && e.cause instanceof Error ? e.cause : e;
    if (err instanceof Error)
      return { code: (err as { code?: unknown }).code, message: err.message };
    return { code: undefined, message: String(err) };
  }
  throw new Error('expected the statement to fail');
}
const RESTRICT = '23001';

let t: TestDb;
let eventId: string;
beforeEach(async () => {
  t = await createTestDb();
  const orgId = uuidv7();
  const [person] = await t.db
    .insert(actor)
    .values({ orgId, kind: 'person', displayName: 'Ana Ríos' })
    .returning();
  if (!person) throw new Error('seed failed');
  const objectId = uuidv7();
  const [ev] = await t.db
    .insert(event)
    .values({
      orgId,
      actorId: person.id,
      action: 'item.create',
      objectType: 'item',
      objectId,
      payload: { before: null, after: { id: objectId, stage: 'next', title: 'Run kickoff' } },
    })
    .returning();
  if (!ev) throw new Error('seed failed');
  eventId = ev.id;
});
afterEach(async () => {
  await t.close();
});

describe('event is append-only (DB trigger)', () => {
  it('rejects UPDATE', async () => {
    const err = await pgError(
      t.db.update(event).set({ action: 'item.delete' }).where(eq(event.id, eventId)),
    );
    expect(err.code).toBe(RESTRICT);
    expect(err.message).toContain('event is append-only (UPDATE blocked)');
  });

  it('rejects DELETE', async () => {
    const err = await pgError(t.db.delete(event).where(eq(event.id, eventId)));
    expect(err.code).toBe(RESTRICT);
    expect(err.message).toContain('DELETE blocked');
  });

  it('rejects TRUNCATE', async () => {
    const err = await pgError(t.client.query('TRUNCATE event'));
    expect(err.code).toBe(RESTRICT);
    expect(err.message).toContain('TRUNCATE blocked');
  });

  it('still allows INSERT and keeps the row unchanged', async () => {
    expect(await t.db.select().from(event)).toHaveLength(1);
    const [row] = await t.db.select().from(event).where(eq(event.id, eventId));
    expect(row?.action).toBe('item.create');
  });

  it('allows reset by dropping schemas and re-migrating (C-06 demo:reset path)', async () => {
    await t.client.exec(
      'DROP SCHEMA public CASCADE; DROP SCHEMA drizzle CASCADE; CREATE SCHEMA public;',
    );
    await t.migrate();
    expect(await t.db.select().from(event)).toHaveLength(0);
    const triggers = await t.client.query<{ tgname: string }>(
      `SELECT tgname FROM pg_trigger WHERE tgrelid = 'event'::regclass AND NOT tgisinternal
       ORDER BY tgname`,
    );
    expect(triggers.rows.map((r) => r.tgname)).toEqual([
      'event_no_truncate',
      'event_no_update_delete',
    ]);
  });
});
