import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from './server.js';
import { expectZeroTools } from './zero-tools.test-helper.js';

describe('MCP server (in memory)', () => {
  it('identifies as company-graph and exposes zero tools', async () => {
    const server = createServer();
    const client = new Client({ name: 'test-client', version: '0.0.0' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

    expect(client.getServerVersion()?.name).toBe('company-graph');
    await expectZeroTools(client);

    await client.close();
    await server.close();
  });
});
