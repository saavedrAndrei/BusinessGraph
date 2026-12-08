// D-027 reset/migrate host guard. URLs are fictional.
import { describe, expect, it, vi } from 'vitest';
import { runDemoReset } from '../seed/reset.js';
import { postgresClientOptions } from './client.js';
import { checkTargetHost, CONFIRM_HOST_VAR } from './target-guard.js';

const REMOTE = 'postgres://u:pw@ep-fake-123.eu-central-1.aws.example.test/demo';
const REMOTE_HOST = 'ep-fake-123.eu-central-1.aws.example.test';
const POOLER = 'postgres://u:pw@ep-fake-123-pooler.eu-central-1.aws.example.test/demo';

describe('checkTargetHost', () => {
  it.each([
    'postgres://u:pw@localhost:5432/cg',
    'postgres://u:pw@127.0.0.1:5432/cg',
    'postgres://u:pw@[::1]:5432/cg',
  ])('allows a local host without the variable (%s)', (url) => {
    expect(checkTargetHost('demo:reset', url, {})).toBeNull();
  });

  it('refuses a remote host without the variable, naming the host but no credentials', () => {
    const msg = checkTargetHost('demo:reset', REMOTE, {});
    expect(msg).toMatch(/demo:reset refused/);
    expect(msg).toContain(REMOTE_HOST);
    expect(msg?.includes('pw')).toBe(false);
  });

  it('refuses a remote host with a mismatched value', () => {
    for (const v of ['ep-other.example.test', `${REMOTE_HOST}.`, ' ' + REMOTE_HOST, '']) {
      expect(checkTargetHost('db:migrate', REMOTE, { [CONFIRM_HOST_VAR]: v })).toMatch(
        /db:migrate refused/,
      );
    }
  });

  it('allows a remote host with an exactly matching value', () => {
    expect(checkTargetHost('db:migrate', REMOTE, { [CONFIRM_HOST_VAR]: REMOTE_HOST })).toBeNull();
  });

  it('refuses a -pooler host even when the variable matches', () => {
    const host = 'ep-fake-123-pooler.eu-central-1.aws.example.test';
    for (const env of [{}, { [CONFIRM_HOST_VAR]: host }]) {
      expect(checkTargetHost('demo:reset', POOLER, env)).toMatch(/pooled/);
    }
  });

  it.each([
    ['empty host (socket or PGHOST)', 'postgres://u:pw@/cg'],
    ['host query param', `postgres://u:pw@localhost/cg?host=${REMOTE_HOST}`],
    ['HOST query param, any case', `postgres://u:pw@localhost/cg?HOST=${REMOTE_HOST}`],
    ['hostaddr query param', 'postgres://u:pw@localhost/cg?hostaddr=203.0.113.7'],
  ])('refuses a URL whose real target can differ from its host: %s', (_n, url) => {
    for (const env of [{}, { [CONFIRM_HOST_VAR]: REMOTE_HOST }, { [CONFIRM_HOST_VAR]: '' }]) {
      const msg = checkTargetHost('db:migrate', url, env);
      expect(msg).toMatch(
        /^db:migrate refused: DATABASE_URL (must name the host directly|is not a valid URL)/,
      );
      expect(msg?.includes('pw')).toBe(false);
    }
  });

  it('refuses an unparseable URL', () => {
    expect(checkTargetHost('demo:reset', 'not a url', {})).toMatch(/not a valid URL/);
  });
});

describe('runDemoReset applies the guard before connecting', () => {
  it.each([
    ['remote, no variable', { DATABASE_URL: REMOTE }],
    ['remote, mismatch', { DATABASE_URL: REMOTE, [CONFIRM_HOST_VAR]: 'ep-other.example.test' }],
    [
      'pooler',
      {
        DATABASE_URL: POOLER,
        [CONFIRM_HOST_VAR]: 'ep-fake-123-pooler.eu-central-1.aws.example.test',
      },
    ],
  ])('%s: exit 1, never opens the DB', async (_n, extra) => {
    const d = { openDb: vi.fn(), stdout: vi.fn(), stderr: vi.fn() };
    expect(await runDemoReset({ DEMO_MODE: 'true', ...extra }, d)).toBe(1);
    expect(d.openDb).not.toHaveBeenCalled();
    expect(d.stdout).not.toHaveBeenCalled();
    expect(String(d.stderr.mock.calls[0]?.[0])).toMatch(/^demo:reset refused/);
  });
});

describe('postgresClientOptions (createDb)', () => {
  it('keeps the local defaults: pool of 5, prepared statements on', () => {
    expect(postgresClientOptions()).toEqual({ max: 5, prepare: true });
  });
  it('passes serverless options through: max 1, prepare off (transaction pooler)', () => {
    expect(postgresClientOptions({ max: 1, prepare: false })).toEqual({ max: 1, prepare: false });
  });
});
