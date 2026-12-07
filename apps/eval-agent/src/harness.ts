// Boots the real API in-process on the C-07 seed (fictional Meridian Labs) with the clock frozen at
// demo now, on 127.0.0.1 and a free port. Auth config is the fake local test config. The agent
// token stays in memory: it is only handed to the MCP child's env, never printed.
import { fileURLToPath } from 'node:url';
import type { McpStdioServerConfig } from '@anthropic-ai/claude-agent-sdk';
import { addInjectionProbe } from '@cg/core/seed';
import { start } from '../../api/src/server.js';
import { DEMO_NOW, setupSeeded } from '../../api/src/test-support/seeded-app.js';

export { DEMO_NOW };

const MCP_MAIN = fileURLToPath(new URL('../../mcp/src/main.ts', import.meta.url));

export interface Api {
  url: string;
  agentToken: string;
  close: () => Promise<void>;
}

export async function startApi(opts: { probe: boolean }): Promise<Api> {
  const s = await setupSeeded();
  if (opts.probe) await addInjectionProbe(s.h.db, { now: DEMO_NOW });
  const server = await start({ port: 0, app: s.app });
  return {
    url: `http://127.0.0.1:${String(server.port)}`,
    agentToken: s.seed.agentToken,
    close: async () => {
      await server.close();
      await s.close();
    },
  };
}

/** The stdio MCP server as the SDK (and the integration test) launches it. Minimal env. */
export function mcpServerConfig(api: Pick<Api, 'url' | 'agentToken'>): McpStdioServerConfig {
  const env: Record<string, string> = { CG_API_URL: api.url, CG_AGENT_TOKEN: api.agentToken };
  for (const k of ['PATH', 'HOME', 'TMPDIR', 'SystemRoot']) {
    const v = process.env[k];
    if (v !== undefined) env[k] = v;
  }
  return {
    type: 'stdio',
    command: process.execPath,
    args: ['--conditions=@cg/source', '--import', import.meta.resolve('tsx'), MCP_MAIN],
    env,
    alwaysLoad: true,
  };
}
