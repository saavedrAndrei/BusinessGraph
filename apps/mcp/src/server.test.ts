import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { ToolError } from './errors.js';
import type { CallLogLine } from './log.js';
import { createServer } from './server.js';
import { expectReadTools } from './zero-tools.test-helper.js';

describe('MCP server (in memory, fake API)', () => {
  it('identifies as company-graph, lists 4 tools, and never throws to the SDK', async () => {
    const logs: CallLogLine[] = [];
    let t = 0;
    const server = createServer({
      api: {
        get: (path) =>
          path === '/api/projects'
            ? Promise.reject(new Error('boom: internal detail'))
            : Promise.reject(new ToolError('NOT_FOUND')),
      },
      log: (l) => logs.push(l),
      timer: () => (t += 5),
    });
    const client = new Client({ name: 'test-client', version: '0.0.0' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

    expect(client.getServerVersion()?.name).toBe('company-graph');
    await expectReadTools(client);

    const r = (await client.callTool({ name: 'list_projects', arguments: {} })) as CallToolResult;
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r)).not.toContain('boom');
    expect(logs).toEqual([{ tool: 'list_projects', status: 'INTERNAL', ms: 5 }]);

    await client.close();
    await server.close();
  });
});
