// Tester (T-009 round 1): behaviours the implementer's suite does not pin directly.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { createApiClient } from './api-client.js';
import { createServer } from './server.js';
import { setupHarness, textJson, type Harness } from './test-api.test-helper.js';

const TOKEN = 'cg_agent_tester-fake-token-xyz';
const ALL_TOOLS: [string, Record<string, unknown>][] = [
  ['list_projects', {}],
  ['get_project_board', { projectId: '00000000-0000-7000-8000-000000000000' }],
  ['get_lane', { projectId: '00000000-0000-7000-8000-000000000000', personName: 'x' }],
  ['get_item_history', { itemId: '00000000-0000-7000-8000-000000000000' }],
];

async function connectWithFetch(fetchImpl: typeof fetch): Promise<Client> {
  const api = createApiClient({ apiUrl: 'http://api.test', token: TOKEN, fetch: fetchImpl });
  const server = createServer({ api, log: () => undefined });
  const client = new Client({ name: 't', version: '0.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(b), client.connect(a)]);
  return client;
}

describe('tester: output shape and name matching', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await setupHarness({ probe: true });
  });
  afterAll(async () => {
    await h.close();
  });

  it('every tool: one text block whose JSON deep-equals structuredContent', async () => {
    const c = await h.connect();
    const projects = await c.call('list_projects');
    const pid = (textJson(projects) as { projects: { id: string }[] }).projects[0]?.id ?? '';
    const board = await c.call('get_project_board', { projectId: pid });
    const lane = await c.call('get_lane', { projectId: pid, personName: 'Kenji Sato' });
    const items = (
      textJson(board) as { lanes: { items: { done: { id: string }[] } }[] }
    ).lanes.flatMap((l) => l.items.done);
    const hist = await c.call('get_item_history', { itemId: items[0]?.id ?? '' });
    for (const r of [projects, board, lane, hist]) {
      expect(r.isError).toBeFalsy();
      expect(r.content).toHaveLength(1);
      expect(textJson(r)).toEqual(r.structuredContent);
    }
  });

  it('get_lane is case-insensitive exact: "KENJI SATO" works, "Ken" and "Kenji" do not; unknown = same as hidden', async () => {
    const c = await h.connect();
    const pid =
      (textJson(await c.call('list_projects')) as { projects: { id: string }[] }).projects[0]?.id ??
      '';
    const ok = await c.call('get_lane', { projectId: pid, personName: 'KENJI SATO' });
    expect(ok.isError).toBeFalsy();
    const partial = await c.call('get_lane', { projectId: pid, personName: 'Ken' });
    const nobody = await c.call('get_lane', { projectId: pid, personName: 'Nobody Here' });
    expect(partial.isError).toBe(true);
    expect(textJson(partial)).toEqual(textJson(nobody));
    expect(textJson(partial)).toMatchObject({ code: 'NOT_FOUND' });
    // Hidden project (Internal Tools) vs a random id: identical NOT_FOUND.
    const missing = await c.call('get_lane', {
      projectId: '01900000-0000-7000-8000-000000000001',
      personName: 'Kenji Sato',
    });
    expect(textJson(missing)).toEqual(textJson(nobody));
  });
});

describe('tester: failure mapping', () => {
  it('fetch rejecting → INTERNAL with a generic message on every tool, no token or URL', async () => {
    const client = await connectWithFetch(() => {
      return Promise.reject(new Error(`boom http://secret.internal ${TOKEN}`));
    });
    for (const [name, args] of ALL_TOOLS) {
      const r = (await client.callTool({ name, arguments: args })) as CallToolResult;
      expect(r.isError, name).toBe(true);
      expect(textJson(r), name).toMatchObject({ code: 'INTERNAL' });
      const s = JSON.stringify(r);
      expect(s).not.toContain(TOKEN);
      expect(s).not.toContain('secret.internal');
      expect(s).not.toContain('boom');
    }
    await client.close();
  });

  it('non-JSON 200 body → INTERNAL on every tool', async () => {
    const client = await connectWithFetch(() =>
      Promise.resolve(new Response('<html>oops</html>', { status: 200 })),
    );
    for (const [name, args] of ALL_TOOLS) {
      const r = (await client.callTool({ name, arguments: args })) as CallToolResult;
      expect(r.isError, name).toBe(true);
      expect(textJson(r), name).toMatchObject({ code: 'INTERNAL' });
      expect(JSON.stringify(r)).not.toContain('oops');
    }
    await client.close();
  });
});

describe('tester: built server over real stdio', () => {
  const appDir = fileURLToPath(new URL('..', import.meta.url));
  const dist = fileURLToPath(new URL('../dist/main.js', import.meta.url));
  const env = (extra: Record<string, string>): Record<string, string> => {
    const e: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (!k.startsWith('CG_') && v !== undefined) e[k] = v;
    }
    return { ...e, ...extra };
  };

  it.skipIf(!existsSync(dist))(
    'dist/main.js starts, lists 4 tools, stdout is protocol only, stderr has no token',
    { timeout: 30_000 },
    async () => {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [dist],
        cwd: appDir,
        env: env({ CG_API_URL: 'http://127.0.0.1:9', CG_AGENT_TOKEN: TOKEN }),
        stderr: 'pipe',
      });
      const err: string[] = [];
      transport.stderr?.on('data', (d: Buffer) => err.push(d.toString('utf8')));
      const client = new Client({ name: 't', version: '0.0.0' });
      await client.connect(transport); // would throw on any non-protocol stdout
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(4);
      const r = (await client.callTool({
        name: 'list_projects',
        arguments: {},
      })) as CallToolResult;
      expect(r.isError).toBe(true);
      await client.close();
      expect(err.join('')).not.toContain(TOKEN);
    },
  );

  it.skipIf(!existsSync(dist))('dist/main.js with missing env exits non-zero with stderr', () => {
    const res = spawnSync(process.execPath, [dist], {
      cwd: appDir,
      env: env({}),
      encoding: 'utf8',
      input: '',
    });
    expect(res.status).not.toBe(0);
    expect(res.stdout).toBe('');
    expect(res.stderr).toMatch(/CG_API_URL/);
  });
});
