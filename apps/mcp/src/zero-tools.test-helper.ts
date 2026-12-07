// Historical file name from T-002 (the server then had zero tools). Since T-009 the contract is
// four read tools (C-05); this helper asserts that. Rename/delete when convenient.
import { expect } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';

export const READ_TOOL_NAMES = [
  'get_item_history',
  'get_lane',
  'get_project_board',
  'list_projects',
];

/** The server advertises the tools capability and lists exactly the four C-05 read tools. */
export async function expectReadTools(client: Client): Promise<void> {
  expect(client.getServerCapabilities()?.tools).toBeDefined();
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual(READ_TOOL_NAMES);
}
