import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ApiClient } from './api-client.js';
import { errorResult, ToolError } from './errors.js';
import type { CallLog } from './log.js';
import { toolDefs } from './tools.js';

export const SERVER_NAME = 'company-graph';
export const SERVER_VERSION = '0.0.0';

export interface ServerDeps {
  api: ApiClient;
  log?: CallLog;
  /** Monotonic clock in ms, for the call duration. */
  timer?: () => number;
}

const ANNOTATIONS = { readOnlyHint: true, openWorldHint: false } as const;

/**
 * The Company Graph MCP server (SPEC C-05): four read-only tools over the C-03 API.
 * Every call logs exactly one line and never throws, so no internal message reaches the model.
 */
export function createServer(deps: ServerDeps): McpServer {
  const log = deps.log ?? (() => undefined);
  const timer = deps.timer ?? (() => performance.now());
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { capabilities: { tools: {} } },
  );

  async function call<T extends Record<string, unknown>>(
    tool: string,
    run: () => Promise<T>,
  ): Promise<CallToolResult> {
    const t0 = timer();
    const ms = () => Math.max(0, Math.round(timer() - t0));
    try {
      const obj = await run();
      log({ tool, status: 'ok', ms: ms() });
      return { content: [{ type: 'text', text: JSON.stringify(obj) }], structuredContent: obj };
    } catch (err) {
      const code = err instanceof ToolError ? err.code : 'INTERNAL';
      log({ tool, status: code, ms: ms() });
      return errorResult(code);
    }
  }

  const { list_projects, get_project_board, get_lane, get_item_history } = toolDefs;
  const meta = { annotations: ANNOTATIONS };

  server.registerTool(
    'list_projects',
    {
      ...meta,
      description: list_projects.description,
      inputSchema: list_projects.inputSchema,
      outputSchema: list_projects.outputSchema,
    },
    () => call('list_projects', () => list_projects.run(deps.api)),
  );
  server.registerTool(
    'get_project_board',
    {
      ...meta,
      description: get_project_board.description,
      inputSchema: get_project_board.inputSchema,
      outputSchema: get_project_board.outputSchema,
    },
    (args) => call('get_project_board', () => get_project_board.run(deps.api, args)),
  );
  server.registerTool(
    'get_lane',
    {
      ...meta,
      description: get_lane.description,
      inputSchema: get_lane.inputSchema,
      outputSchema: get_lane.outputSchema,
    },
    (args) => call('get_lane', () => get_lane.run(deps.api, args)),
  );
  server.registerTool(
    'get_item_history',
    {
      ...meta,
      description: get_item_history.description,
      inputSchema: get_item_history.inputSchema,
      outputSchema: get_item_history.outputSchema,
    },
    (args) => call('get_item_history', () => get_item_history.run(deps.api, args)),
  );
  return server;
}
