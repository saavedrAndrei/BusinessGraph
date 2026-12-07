// stdio entry point. stdout carries the MCP protocol, so logs go to stderr only.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createApiClient } from './api-client.js';
import { readConfig } from './config.js';
import { createStderrLog } from './log.js';
import { createServer } from './server.js';

const cfg = readConfig(process.env);
if (!cfg.ok) {
  process.stderr.write(`${cfg.message}\n`);
  process.exitCode = 1;
} else {
  const server = createServer({
    api: createApiClient({ apiUrl: cfg.config.apiUrl, token: cfg.config.token }),
    log: createStderrLog(),
  });
  await server.connect(new StdioServerTransport());
  process.stderr.write('company-graph MCP server running on stdio\n');
}
