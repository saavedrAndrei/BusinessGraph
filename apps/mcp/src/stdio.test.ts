// Spawns the real server over stdio, the way an MCP client would.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expectZeroTools } from './zero-tools.test-helper.js';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const mainTs = fileURLToPath(new URL('./main.ts', import.meta.url));

describe('MCP server (stdio)', () => {
  it('starts over stdio and exposes zero tools', { timeout: 30_000 }, async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--conditions=@cg/source', '--import', 'tsx', mainTs],
      cwd: appDir,
      stderr: 'pipe',
    });
    const client = new Client({ name: 'test-client', version: '0.0.0' });
    await client.connect(transport);

    expect(client.getServerVersion()?.name).toBe('company-graph');
    await expectZeroTools(client);

    await client.close();
  });
});
