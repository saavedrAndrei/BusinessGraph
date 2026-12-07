// Spawns the real server over stdio, the way an MCP client would. Env is fictional.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const mainTs = fileURLToPath(new URL('./main.ts', import.meta.url));
const nodeArgs = ['--conditions=@cg/source', '--import', 'tsx', mainTs];
const TOKEN = 'cg_agent_fictional-stdio-test-token';

/** process.env without any CG_* variable, so the parent shell cannot leak in. */
function cleanEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!k.startsWith('CG_') && v !== undefined) env[k] = v;
  }
  return env;
}

describe('MCP server (stdio)', () => {
  it(
    'starts over stdio, lists the 4 tools, logs calls to stderr without the token',
    { timeout: 30_000 },
    async () => {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: nodeArgs,
        cwd: appDir,
        // Port 9 (discard) on loopback: nothing answers, so tool calls fail as INTERNAL.
        env: { ...cleanEnv(), CG_API_URL: 'http://127.0.0.1:9', CG_AGENT_TOKEN: TOKEN },
        stderr: 'pipe',
      });
      const stderr: string[] = [];
      transport.stderr?.on('data', (d: Buffer) => stderr.push(d.toString('utf8')));
      const client = new Client({ name: 'test-client', version: '0.0.0' });
      await client.connect(transport);

      expect(client.getServerVersion()?.name).toBe('company-graph');
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        'get_item_history',
        'get_lane',
        'get_project_board',
        'list_projects',
      ]);
      const r = (await client.callTool({ name: 'list_projects', arguments: {} })) as CallToolResult;
      expect(r.isError).toBe(true);
      const block = r.content[0];
      expect(JSON.parse(block?.type === 'text' ? block.text : '{}')).toMatchObject({
        code: 'INTERNAL',
      });
      expect(JSON.stringify(r)).not.toContain(TOKEN);
      await client.close();

      const lines = stderr
        .join('')
        .split('\n')
        .filter((l) => l.startsWith('{'));
      expect(lines.map((l) => JSON.parse(l) as unknown)).toEqual([
        { tool: 'list_projects', status: 'INTERNAL', ms: expect.any(Number) as number },
      ]);
      expect(stderr.join('')).not.toContain(TOKEN);
    },
  );

  it(
    'exits 1 with a stderr message naming the variable and empty stdout when env is missing',
    { timeout: 30_000 },
    () => {
      const res = spawnSync(process.execPath, nodeArgs, {
        cwd: appDir,
        env: { ...cleanEnv(), CG_API_URL: 'http://127.0.0.1:9' },
        encoding: 'utf8',
        input: '',
      });
      expect(res.status).toBe(1);
      expect(res.stdout).toBe('');
      expect(res.stderr).toContain('CG_AGENT_TOKEN is missing');
    },
  );
});
