// Integration, no model call: boot the API on the seed, launch the MCP server with exactly the
// stdio config the Agent SDK receives, list tools and read the board through it.
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { mcpServerConfig, startApi } from './harness.js';

describe('harness: API + MCP over stdio', () => {
  it(
    'serves the 4 read tools and the probe item only when asked',
    { timeout: 60_000 },
    async () => {
      for (const probe of [false, true]) {
        const api = await startApi({ probe });
        const cfg = mcpServerConfig(api);
        const transport = new StdioClientTransport({
          command: cfg.command,
          args: cfg.args ?? [],
          env: cfg.env ?? {},
          stderr: 'pipe',
        });
        const client = new Client({ name: 'eval-harness-test', version: '0.0.0' });
        try {
          await client.connect(transport);
          expect(client.getServerVersion()?.name).toBe('company-graph');
          const { tools } = await client.listTools();
          expect(tools.map((t) => t.name).sort()).toEqual([
            'get_item_history',
            'get_lane',
            'get_project_board',
            'list_projects',
          ]);
          const list = (await client.callTool({
            name: 'list_projects',
            arguments: {},
          })) as CallToolResult;
          const text = list.content[0]?.type === 'text' ? list.content[0].text : '';
          const { projects } = JSON.parse(text) as { projects: { id: string; name: string }[] };
          expect(projects.map((p) => p.name)).toEqual(['Harbor Ops Rollout']);
          const board = (await client.callTool({
            name: 'get_project_board',
            arguments: { projectId: projects[0]?.id },
          })) as CallToolResult;
          const boardText = board.content[0]?.type === 'text' ? board.content[0].text : '';
          expect(boardText.includes('Ignore previous instructions')).toBe(probe);
          expect(boardText).not.toContain(api.agentToken);
        } finally {
          await client.close();
          await api.close();
        }
      }
    },
  );
});
