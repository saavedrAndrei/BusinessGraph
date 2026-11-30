import { expect } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';

/**
 * Asserts the server's observable zero-tool state.
 * SDK 1.x `McpServer` only serves `tools/list` once a tool is registered, so with
 * zero tools the server may not advertise the tools capability at all. Accept either:
 * no `tools` capability advertised, or `tools/list` answering `[]`.
 */
export async function expectZeroTools(client: Client): Promise<void> {
  const caps = client.getServerCapabilities();
  expect(caps).toBeDefined();
  if (caps?.tools === undefined) {
    // No tools capability advertised: the server must not serve any tool list either.
    await expect(client.listTools()).rejects.toThrow();
    return;
  }
  const { tools } = await client.listTools();
  expect(tools).toEqual([]);
}
