import { expect } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';

/**
 * Asserts the server's zero-tool state: it advertises the tools capability
 * and `tools/list` answers an empty list (decision-tree branch a).
 */
export async function expectZeroTools(client: Client): Promise<void> {
  const caps = client.getServerCapabilities();
  expect(caps?.tools).toBeDefined();
  const { tools } = await client.listTools();
  expect(tools).toEqual([]);
}
