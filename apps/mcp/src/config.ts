// SPEC C-05 config: env CG_API_URL and CG_AGENT_TOKEN. Messages name the variable, never its value.
export interface McpConfig {
  apiUrl: string;
  token: string;
}

export type ConfigResult = { ok: true; config: McpConfig } | { ok: false; message: string };

const PREFIX = 'company-graph MCP:';

export function readConfig(env: Record<string, string | undefined>): ConfigResult {
  const rawUrl = env['CG_API_URL']?.trim() ?? '';
  const token = env['CG_AGENT_TOKEN']?.trim() ?? '';
  const problems: string[] = [];
  let apiUrl = '';
  if (rawUrl === '') {
    problems.push('CG_API_URL is missing');
  } else {
    const parsed = URL.canParse(rawUrl) ? new URL(rawUrl) : null;
    if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
      problems.push('CG_API_URL is not a valid http(s) URL');
    } else {
      apiUrl = rawUrl.replace(/\/+$/, '');
    }
  }
  if (token === '') problems.push('CG_AGENT_TOKEN is missing');
  if (problems.length > 0) return { ok: false, message: `${PREFIX} ${problems.join('; ')}` };
  return { ok: true, config: { apiUrl, token } };
}
