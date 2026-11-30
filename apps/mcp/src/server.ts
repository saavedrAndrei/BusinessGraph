import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export const SERVER_NAME = 'company-graph';
export const SERVER_VERSION = '0.0.0';

/**
 * The Company Graph MCP server. Tools arrive in later tickets (SPEC C-05).
 * Declaring the tools capability up front makes `McpServer` install its own
 * `tools/list` handler now, so a server with zero tools answers `{ tools: [] }`.
 */
export function createServer(): McpServer {
  return new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { capabilities: { tools: {} } },
  );
}
