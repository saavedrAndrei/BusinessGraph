// Test-only harness: in-process MCP client → MCP server → injected fetch → the real API app over
// the seeded C-07 world (fictional Meridian Labs). No port is opened. Excluded from the build.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { addInjectionProbe } from '@cg/core/seed';
import { DEMO_NOW, setupSeeded, type SeededApp } from '../../api/src/test-support/seeded-app.js';
import { createApiClient } from './api-client.js';
import type { CallLogLine } from './log.js';
import { createServer } from './server.js';

export { DEMO_NOW };

export interface Harness {
  s: SeededApp;
  probeItemId: string | null;
  connect: (token?: string) => Promise<Connected>;
  close: () => Promise<void>;
}

export interface Connected {
  client: Client;
  logs: CallLogLine[];
  call: (name: string, args?: Record<string, unknown>) => Promise<CallToolResult>;
  close: () => Promise<void>;
}

export async function setupHarness(opts: { probe?: boolean } = {}): Promise<Harness> {
  const s = await setupSeeded();
  const probeItemId = opts.probe ? await addInjectionProbe(s.h.db, { now: DEMO_NOW }) : null;
  const open: Connected[] = [];
  return {
    s,
    probeItemId,
    async connect(token = s.seed.agentToken) {
      const logs: CallLogLine[] = [];
      const api = createApiClient({
        apiUrl: 'http://api.test',
        token,
        fetch: (url, init) => s.app.request(url, init),
      });
      const server = createServer({ api, log: (l) => logs.push(l) });
      const client = new Client({ name: 'test-client', version: '0.0.0' });
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
      const c: Connected = {
        client,
        logs,
        call: async (name, args = {}) =>
          (await client.callTool({ name, arguments: args })) as CallToolResult,
        close: async () => {
          await client.close();
          await server.close();
        },
      };
      open.push(c);
      return c;
    },
    async close() {
      for (const c of open) await c.close();
      await s.close();
    },
  };
}

/** The single text block of a result, parsed as JSON. */
export function textJson(r: CallToolResult): unknown {
  expectOneText(r);
  const block = r.content[0];
  return JSON.parse(block && block.type === 'text' ? block.text : 'null');
}

export function expectOneText(r: CallToolResult): void {
  if (r.content.length !== 1 || r.content[0]?.type !== 'text') {
    throw new Error('expected exactly one text content block');
  }
}
