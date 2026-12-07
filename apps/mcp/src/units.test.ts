// Unit tests for config (AC2), error mapping (AC4) and the stderr log (AC5). Fake fetch only.
import { describe, expect, it } from 'vitest';
import { createApiClient, type FetchLike } from './api-client.js';
import { readConfig } from './config.js';
import { codeFromResponse, ERROR_CODES, ERROR_MESSAGES, errorResult, ToolError } from './errors.js';
import { createStderrLog } from './log.js';

const TOKEN = 'cg_agent_fictional-unit-test-token';

describe('readConfig', () => {
  it('accepts http(s) URL + token and trims a trailing slash', () => {
    expect(readConfig({ CG_API_URL: 'http://127.0.0.1:8787/', CG_AGENT_TOKEN: TOKEN })).toEqual({
      ok: true,
      config: { apiUrl: 'http://127.0.0.1:8787', token: TOKEN },
    });
  });

  it('names the missing or invalid variable, never its value', () => {
    const none = readConfig({});
    expect(none.ok).toBe(false);
    if (!none.ok) {
      expect(none.message).toContain('CG_API_URL');
      expect(none.message).toContain('CG_AGENT_TOKEN');
    }
    const badUrl = readConfig({ CG_API_URL: 'file:///etc/secret-path', CG_AGENT_TOKEN: TOKEN });
    expect(badUrl.ok).toBe(false);
    if (!badUrl.ok) {
      expect(badUrl.message).toContain('CG_API_URL');
      expect(badUrl.message).not.toContain('secret-path');
      expect(badUrl.message).not.toContain(TOKEN);
    }
    const noToken = readConfig({ CG_API_URL: 'https://api.example.test', CG_AGENT_TOKEN: ' ' });
    expect(noToken.ok).toBe(false);
    if (!noToken.ok) expect(noToken.message).toBe('company-graph MCP: CG_AGENT_TOKEN is missing');
  });
});

describe('error mapping', () => {
  it('uses the envelope code when valid, else the HTTP status', () => {
    const env = (code: string) => ({ ok: false, error: { code, message: 'secret title here' } });
    expect(codeFromResponse(404, env('NOT_FOUND'))).toBe('NOT_FOUND');
    expect(codeFromResponse(500, env('RULE_VIOLATION'))).toBe('RULE_VIOLATION');
    expect(codeFromResponse(401, env('NOPE'))).toBe('UNAUTHENTICATED');
    expect(codeFromResponse(400, null)).toBe('VALIDATION_FAILED');
    expect(codeFromResponse(403, 'x')).toBe('FORBIDDEN');
    expect(codeFromResponse(409, {})).toBe('VERSION_CONFLICT');
    expect(codeFromResponse(422, {})).toBe('RULE_VIOLATION');
    expect(codeFromResponse(429, {})).toBe('RATE_LIMITED');
    expect(codeFromResponse(502, {})).toBe('INTERNAL');
  });

  it('error results carry only { code, fixed message }', () => {
    for (const code of ERROR_CODES) {
      const r = errorResult(code);
      expect(r.isError).toBe(true);
      expect(r.content).toEqual([
        { type: 'text', text: JSON.stringify({ code, message: ERROR_MESSAGES[code] }) },
      ]);
    }
  });
});

describe('api client', () => {
  const client = (fetch: FetchLike) =>
    createApiClient({ apiUrl: 'http://api.test/', token: TOKEN, fetch });
  const codeOf = async (p: Promise<unknown>) => {
    try {
      await p;
      return 'resolved';
    } catch (e) {
      expect(e).toBeInstanceOf(ToolError);
      expect((e as Error).message).not.toContain(TOKEN);
      return (e as ToolError).code;
    }
  };

  it('sends the bearer token, refuses redirects, never passes API messages through', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const ok = client((url, init) => {
      seen = { url, init };
      return new Response('{"projects":[]}', { status: 200 });
    });
    expect(await ok.get('/api/projects')).toEqual({ projects: [] });
    expect(seen).not.toBeNull();
    const s = seen as unknown as { url: string; init: RequestInit };
    expect(s.url).toBe('http://api.test/api/projects');
    expect((s.init.headers as Record<string, string>)['authorization']).toBe(`Bearer ${TOKEN}`);
    expect(s.init.redirect).toBe('error');
    expect(s.init.method).toBe('GET');

    const notFound = client(
      () =>
        new Response(
          JSON.stringify({ ok: false, error: { code: 'NOT_FOUND', message: 'Ana title' } }),
          { status: 404 },
        ),
    );
    expect(await codeOf(notFound.get('/x'))).toBe('NOT_FOUND');
  });

  it('network failure, non-JSON body and non-JSON error → INTERNAL or status code', async () => {
    expect(
      await codeOf(
        client(() => {
          throw new Error(`connect ECONNREFUSED with ${TOKEN}`);
        }).get('/x'),
      ),
    ).toBe('INTERNAL');
    expect(await codeOf(client(() => new Response('<html>', { status: 200 })).get('/x'))).toBe(
      'INTERNAL',
    );
    expect(await codeOf(client(() => new Response('<html>', { status: 401 })).get('/x'))).toBe(
      'UNAUTHENTICATED',
    );
    expect(await codeOf(client(() => new Response('oops', { status: 503 })).get('/x'))).toBe(
      'INTERNAL',
    );
  });
});

describe('createStderrLog', () => {
  it('writes one JSON line with only tool, status and ms', () => {
    const out: string[] = [];
    const log = createStderrLog((c) => out.push(c));
    log({ tool: 'get_lane', status: 'ok', ms: 12, extra: TOKEN } as never);
    expect(out).toEqual(['{"tool":"get_lane","status":"ok","ms":12}\n']);
  });
});
