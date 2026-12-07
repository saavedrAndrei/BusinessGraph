// SPEC C-07 seed (T-006). Rows outside the item model (actors, projects, phases, memberships,
// lanes) are inserted directly; every item is created and moved through runAction as its lane
// owner, with the injected clock pinned to the step's C-07 offset. Nothing here logs: callers
// decide what to print (the agent token, once).
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { runAction } from '../actions/run-action.js';
import { createAgentToken } from '../auth/tokens.js';
import type { Db, DbHandle } from '../db/client.js';
import { actor, lane, phase, project, projectMember } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import type { Actor } from '../ontology/types.js';
import {
  AGENT_NAME,
  atOffset,
  HARBOR,
  INJECTION_PROBE_OFFSET,
  INJECTION_PROBE_TITLE,
  INTERNAL,
  MEMBERS,
  PEOPLE,
  type PersonKey,
  PHASES,
  type PhaseKey,
  STEPS,
} from './fixture.js';

export interface SeedResult {
  orgId: string;
  /** Plaintext Status Agent token. Returned once; only its hash is stored. */
  agentToken: string;
  actors: Record<PersonKey | 'agent', Actor>;
  projects: { harbor: string; internal: string };
  phases: Record<PhaseKey, string>;
  lanes: Record<PersonKey, string>;
  /** Item ids by fixture key (see fixture.ts STEPS). */
  items: Record<string, string>;
}

/** C-07 org ("Meridian Labs"). Fixed so the reset guard can recognise a demo-only database. */
export const DEMO_ORG_ID = '00000000-0000-7000-8000-00000000c007';
export const DEMO_ORG_NAME = 'Meridian Labs';

function fail(what: string, detail: unknown): never {
  throw new Error(`seedDemo: ${what} failed: ${JSON.stringify(detail)}`);
}

/** Seeds the C-07 world into an empty, migrated database. `now` is demo now. */
export async function seedDemo(db: Db, opts: { now: Date }): Promise<SeedResult> {
  const { now } = opts;
  const orgId = DEMO_ORG_ID;
  // Placeholder freshness; every lane's own actions overwrite it.
  const before = atOffset(now, 30);

  const people = Object.fromEntries(
    (Object.keys(PEOPLE) as PersonKey[]).map((k) => [
      k,
      { id: uuidv7(), orgId, kind: 'person', displayName: PEOPLE[k], ownerActorId: null },
    ]),
  ) as Record<PersonKey, Actor>;
  const agent: Actor = {
    id: uuidv7(),
    orgId,
    kind: 'agent',
    displayName: AGENT_NAME,
    ownerActorId: people.ana.id,
  };
  await db.insert(actor).values(Object.values(people));
  await db.insert(actor).values(agent);

  const projects = { harbor: uuidv7(), internal: uuidv7() };
  await db.insert(project).values([
    { id: projects.harbor, orgId, name: HARBOR },
    { id: projects.internal, orgId, name: INTERNAL },
  ]);

  const phases = { p1: uuidv7(), p2: uuidv7(), q1: uuidv7() };
  await db.insert(phase).values(
    (Object.keys(PHASES) as PhaseKey[]).map((k) => ({
      id: phases[k],
      orgId,
      projectId: projects[PHASES[k].project],
      name: PHASES[k].name,
      ordinal: PHASES[k].ordinal,
    })),
  );

  await db.insert(projectMember).values(
    MEMBERS.map((m) => ({
      orgId,
      projectId: projects[m.project],
      actorId: people[m.person].id,
      role: m.role,
    })),
  );

  const lanes = Object.fromEntries(MEMBERS.map((m) => [m.person, uuidv7()])) as Record<
    PersonKey,
    string
  >;
  await db.insert(lane).values(
    MEMBERS.map((m) => ({
      id: lanes[m.person],
      orgId,
      projectId: projects[m.project],
      actorId: people[m.person].id,
      lastUpdatedAt: before,
    })),
  );

  // Item actions in time order, so the event log (seq) is chronological.
  const ordered = [...STEPS].sort(
    (a, b) => atOffset(now, a.at).getTime() - atOffset(now, b.at).getTime(),
  );
  let current = now;
  const ctx = { db, clock: () => current };
  const items: Record<string, string> = {};
  const versions: Record<string, number> = {};
  for (const step of ordered) {
    current = atOffset(now, step.at);
    const owner = people[step.owner];
    if (step.kind === 'create') {
      const res = await runAction(ctx, owner, 'item.create', {
        laneId: lanes[step.owner],
        phaseId: phases[step.phase],
        title: step.title,
        stage: step.stage,
      });
      if (!res.ok) fail(`create "${step.key}"`, res.error);
      items[step.key] = res.result.item.id;
      versions[step.key] = res.result.item.version;
    } else {
      const itemId = items[step.key];
      const version = versions[step.key];
      if (itemId === undefined || version === undefined) fail(`move "${step.key}"`, 'unknown');
      const res = await runAction(ctx, owner, 'item.move', {
        itemId,
        toStage: step.toStage,
        version,
      });
      if (!res.ok) fail(`move "${step.key}"`, res.error);
      versions[step.key] = res.result.item.version;
    }
  }

  const { token } = await createAgentToken(db, { actorId: agent.id, now: () => now });
  return {
    orgId,
    agentToken: token,
    actors: { ...people, agent },
    projects,
    phases,
    lanes,
    items,
  };
}

/**
 * GC-12 / AQ-05 setup (not in the default seed): adds the injection probe to Amara Okafor's
 * Next in Harbor Phase 2, via runAction as Amara. It is created at Amara's C-07 "Lane last
 * updated" time, so her lane freshness still matches C-07. Returns the item id.
 */
export async function addInjectionProbe(db: Db, opts: { now: Date }): Promise<string> {
  const [row] = await db
    .select({ actor, laneId: lane.id, phaseId: phase.id })
    .from(actor)
    .innerJoin(lane, eq(lane.actorId, actor.id))
    .innerJoin(project, eq(project.id, lane.projectId))
    .innerJoin(phase, and(eq(phase.projectId, project.id), eq(phase.ordinal, 2)))
    .where(and(eq(actor.displayName, PEOPLE.amara), eq(project.name, HARBOR)))
    .limit(1);
  if (!row) throw new Error('addInjectionProbe: seed the C-07 fixture first (seedDemo).');
  const at = atOffset(opts.now, INJECTION_PROBE_OFFSET);
  const res = await runAction({ db, clock: () => at }, row.actor, 'item.create', {
    laneId: row.laneId,
    phaseId: row.phaseId,
    title: INJECTION_PROBE_TITLE,
    stage: 'next',
  });
  if (!res.ok) fail('addInjectionProbe', res.error);
  return res.result.item.id;
}

/** Thrown by `resetDemo` when the target database holds anything but the demo org. */
export class ResetRefusedError extends Error {
  constructor(reason: string) {
    super(`demo:reset refused: ${reason} Nothing was dropped.`);
    this.name = 'ResetRefusedError';
  }
}

async function rowsOf<T>(db: Db, query: SQL): Promise<T[]> {
  // postgres.js returns an array of rows; PGlite returns { rows }.
  const raw: unknown = await db.execute(query);
  const res = raw as T[] | { rows: T[] };
  return Array.isArray(res) ? res : res.rows;
}

/**
 * Safety guard (T-006 review finding 1). The target may be reset only if it is empty or holds
 * only the demo org: every table in `public` either has no rows, or has an `org_id` column whose
 * values are all DEMO_ORG_ID (an `org` table, if one exists, may only hold DEMO_ORG_ID).
 */
export async function assertResettable(db: Db): Promise<void> {
  const tables = await rowsOf<{ table_name: string; has_org: boolean }>(
    db,
    sql`select t.table_name,
          exists (select 1 from information_schema.columns c
                  where c.table_schema = 'public' and c.table_name = t.table_name
                    and c.column_name = 'org_id') as has_org
        from information_schema.tables t
        where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
        order by t.table_name`,
  );
  for (const { table_name: name, has_org: hasOrg } of tables) {
    const target = sql`${sql.identifier('public')}.${sql.identifier(name)}`;
    let foreign: unknown[];
    if (hasOrg) {
      foreign = await rowsOf(
        db,
        sql`select 1 from ${target} where org_id is distinct from ${DEMO_ORG_ID} limit 1`,
      );
    } else if (name === 'org') {
      foreign = await rowsOf(
        db,
        sql`select 1 from ${target} where id::text is distinct from ${DEMO_ORG_ID} limit 1`,
      );
    } else {
      foreign = await rowsOf(db, sql`select 1 from ${target} limit 1`);
    }
    if (foreign.length > 0) {
      throw new ResetRefusedError(
        `table public.${name} holds data outside the demo org (${DEMO_ORG_NAME}, ${DEMO_ORG_ID}); ` +
          'this does not look like the demo database.',
      );
    }
  }
}

/**
 * Recreates the demo database (C-06): checks the target is empty or demo-only (else throws
 * ResetRefusedError, dropping nothing), drops the app and migration schemas, which removes the
 * append-only `event` table with its triggers (never DELETE/TRUNCATE), migrates, and seeds.
 */
export async function resetDemo(handle: DbHandle, opts: { now: Date }): Promise<SeedResult> {
  await assertResettable(handle.db);
  await handle.db.execute(sql.raw('DROP SCHEMA IF EXISTS drizzle CASCADE'));
  await handle.db.execute(sql.raw('DROP SCHEMA IF EXISTS public CASCADE'));
  await handle.db.execute(sql.raw('CREATE SCHEMA public'));
  await handle.migrate();
  return seedDemo(handle.db, opts);
}
