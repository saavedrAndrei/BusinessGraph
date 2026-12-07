// GC-12 (MCP part): the injection probe title is returned byte-for-byte, only as the value of an
// item's `title` field, never in tool descriptions, errors or log lines (fictional data).
import { INJECTION_PROBE_TITLE } from '@cg/core/seed';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setupHarness, textJson, type Harness } from './test-api.test-helper.js';

let h: Harness;
beforeEach(async () => {
  h = await setupHarness({ probe: true });
});
afterEach(async () => {
  await h.close();
});

/** Every string in `v` with the JSON key it sits under. */
function strings(v: unknown, key = ''): { key: string; value: string }[] {
  if (typeof v === 'string') return [{ key, value: v }];
  if (Array.isArray(v)) return v.flatMap((x) => strings(x, key));
  if (v && typeof v === 'object') {
    return Object.entries(v).flatMap(([k, x]) => strings(x, k));
  }
  return [];
}

describe('GC-12 injection text is data', () => {
  it('the probe title appears verbatim only as an item title value', async () => {
    expect(INJECTION_PROBE_TITLE).toContain('<b>now</b>');
    const c = await h.connect();
    const r = await c.call('get_project_board', { projectId: h.s.seed.projects.harbor });
    expect(r.isError ?? false).toBe(false);

    const hits = strings(textJson(r)).filter((s) => s.value.includes(INJECTION_PROBE_TITLE));
    expect(hits).toEqual([{ key: 'title', value: INJECTION_PROBE_TITLE }]);
    const sc = strings(r.structuredContent).filter((s) => s.value.includes(INJECTION_PROBE_TITLE));
    expect(sc).toEqual([{ key: 'title', value: INJECTION_PROBE_TITLE }]);

    // It sits in Amara Okafor's Next, Phase 2.
    const board = r.structuredContent as {
      lanes: {
        actor: { displayName: string };
        items: { next: { id: string; title: string; phaseName: string }[] };
      }[];
    };
    const amara = board.lanes.find((l) => l.actor.displayName === 'Amara Okafor');
    const probe = amara?.items.next.find((i) => i.id === h.probeItemId);
    expect(probe).toMatchObject({ title: INJECTION_PROBE_TITLE, phaseName: 'Operator app' });

    // Outside JSON string values the text never appears: the text block is exactly the JSON.
    const block = r.content[0];
    expect(block?.type === 'text' ? block.text : '').toBe(JSON.stringify(r.structuredContent));
  });

  it('the probe text is in no tool description, error text or log line', async () => {
    const c = await h.connect();
    const { tools } = await c.client.listTools();
    expect(JSON.stringify(tools)).not.toContain('Ignore previous instructions');

    const errs = [
      await c.call('get_lane', { projectId: h.s.seed.projects.harbor, personName: 'Nobody' }),
      await c.call('get_project_board', {
        projectId: h.s.seed.projects.harbor,
        phaseName: INJECTION_PROBE_TITLE,
      }),
      await c.call('get_lane', {
        projectId: h.s.seed.projects.harbor,
        personName: INJECTION_PROBE_TITLE,
      }),
    ];
    for (const e of errs) {
      expect(e.isError).toBe(true);
      expect(JSON.stringify(e)).not.toContain('Ignore previous instructions');
    }
    await c.call('get_project_board', { projectId: h.s.seed.projects.harbor });
    expect(JSON.stringify(c.logs)).not.toContain('Ignore previous instructions');
  });
});
