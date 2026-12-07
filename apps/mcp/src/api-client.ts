// Read-only client for the C-03 API. The token goes only into the Authorization header; it is
// never logged or put into errors. Redirects are refused so the token is not forwarded.
import { codeFromResponse, ToolError } from './errors.js';

export type FetchLike = (url: string, init: RequestInit) => Response | Promise<Response>;

export interface ApiClient {
  /** GET a path under the API base URL. Resolves the parsed JSON body; throws `ToolError`. */
  get(path: string): Promise<unknown>;
}

export interface ApiClientOptions {
  apiUrl: string;
  token: string;
  fetch?: FetchLike;
  timeoutMs?: number;
}

function parseJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return null;
  }
}

export function createApiClient(opts: ApiClientOptions): ApiClient {
  const base = opts.apiUrl.replace(/\/+$/, '');
  const doFetch: FetchLike = opts.fetch ?? ((url, init) => fetch(url, init));
  const timeoutMs = opts.timeoutMs ?? 10_000;
  return {
    async get(path: string): Promise<unknown> {
      let res: Response;
      let text: string;
      try {
        res = await doFetch(`${base}${path}`, {
          method: 'GET',
          headers: { authorization: `Bearer ${opts.token}`, accept: 'application/json' },
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
        text = await res.text();
      } catch {
        throw new ToolError('INTERNAL');
      }
      const parsed = parseJson(text);
      if (!res.ok) throw new ToolError(codeFromResponse(res.status, parsed?.value));
      if (!parsed) throw new ToolError('INTERNAL');
      return parsed.value;
    },
  };
}
