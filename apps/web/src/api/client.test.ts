import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, NetworkError } from './client.js';

type FetchArgs = [input: string, init: RequestInit];

function fakeFetch(response: Response | Error) {
  return vi.fn<(...args: FetchArgs) => Promise<Response>>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

const ANA = {
  id: 'a-1',
  orgId: 'o-1',
  kind: 'person',
  displayName: 'Ana Ríos',
  ownerActorId: null,
};

describe('api client', () => {
  it('sends credentials and the CSRF header on sign-in (POST)', async () => {
    const fetch = fakeFetch(new Response(null, { status: 204 }));
    await createApiClient(fetch).signIn({ passcode: 'fake-pass', actorId: 'a-1' });
    const [url, init] = fetch.mock.calls[0] as FetchArgs;
    expect(url).toBe('/api/session');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(header(init, 'X-CG-CSRF')).toBe('1');
    expect(header(init, 'Content-Type')).toBe('application/json');
    expect(typeof init.body).toBe('string');
    expect(JSON.parse(init.body as string)).toEqual({ passcode: 'fake-pass', actorId: 'a-1' });
  });

  it('sends the CSRF header on sign-out (DELETE)', async () => {
    const fetch = fakeFetch(new Response(null, { status: 204 }));
    await createApiClient(fetch).signOut();
    const [url, init] = fetch.mock.calls[0] as FetchArgs;
    expect(url).toBe('/api/session');
    expect(init.method).toBe('DELETE');
    expect(init.credentials).toBe('include');
    expect(header(init, 'X-CG-CSRF')).toBe('1');
  });

  it('does not send the CSRF header on GET, but includes credentials', async () => {
    const fetch = fakeFetch(json(200, { actors: [ANA] }));
    const actors = await createApiClient(fetch).listDemoActors();
    const [url, init] = fetch.mock.calls[0] as FetchArgs;
    expect(url).toBe('/api/demo/actors');
    expect(init.credentials).toBe('include');
    expect(header(init, 'X-CG-CSRF')).toBeNull();
    expect(actors).toEqual([ANA]);
  });

  it('keeps only persons from the demo actor list', async () => {
    const agent = { ...ANA, id: 'g-1', kind: 'agent', displayName: 'Status Agent' };
    const fetch = fakeFetch(json(200, { actors: [ANA, agent] }));
    expect(await createApiClient(fetch).listDemoActors()).toEqual([ANA]);
  });

  it('returns the session actor, or null on 401', async () => {
    expect(await createApiClient(fakeFetch(json(200, { actor: ANA }))).getSession()).toEqual(ANA);
    const unauth = json(401, { ok: false, error: { code: 'UNAUTHENTICATED', message: 'x' } });
    expect(await createApiClient(fakeFetch(unauth)).getSession()).toBeNull();
  });

  it('parses the C-02 error envelope into a typed ApiError', async () => {
    const body = {
      ok: false,
      error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later.' },
    };
    const err = await createApiClient(fakeFetch(json(429, body)))
      .signIn({ passcode: 'x', actorId: 'a-1' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('keeps details from the envelope', async () => {
    const body = {
      ok: false,
      error: { code: 'VALIDATION_FAILED', message: 'Invalid.', details: { fields: ['actorId'] } },
    };
    const err = await createApiClient(fakeFetch(json(400, body)))
      .signIn({ passcode: 'x', actorId: '' })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: ['actorId'] } });
  });

  it('treats a 5xx without the C-02 envelope (proxy/gateway, API not reached) as a NetworkError', async () => {
    const res = new Response('<html>bad gateway</html>', { status: 502 });
    const err = await createApiClient(fakeFetch(res))
      .listDemoActors()
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NetworkError);
  });

  it('maps a 4xx without the envelope to INTERNAL with the HTTP status', async () => {
    const res = new Response('nope', { status: 400 });
    const err = await createApiClient(fakeFetch(res))
      .listDemoActors()
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'INTERNAL' });
  });

  it('keeps a real INTERNAL envelope from the API as an ApiError', async () => {
    const body = { ok: false, error: { code: 'INTERNAL', message: 'Internal error' } };
    const err = await createApiClient(fakeFetch(json(500, body)))
      .getSession()
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 500, code: 'INTERNAL' });
  });

  it('maps an unknown error code to INTERNAL', async () => {
    const body = { ok: false, error: { code: 'SOMETHING_NEW', message: 'x' } };
    const err = await createApiClient(fakeFetch(json(418, body)))
      .signOut()
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 418, code: 'INTERNAL' });
  });

  it('turns a fetch rejection into a NetworkError', async () => {
    const err = await createApiClient(fakeFetch(new TypeError('Failed to fetch')))
      .getSession()
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NetworkError);
  });

  it('lists projects with a GET and no CSRF header', async () => {
    const harbor = { id: 'p-1', orgId: 'o-1', name: 'Harbor Ops Rollout' };
    const fetch = fakeFetch(json(200, { projects: [harbor] }));
    expect(await createApiClient(fetch).listProjects()).toEqual([harbor]);
    const [url, init] = fetch.mock.calls[0] as FetchArgs;
    expect(url).toBe('/api/projects');
    expect(init.method).toBe('GET');
    expect(header(init, 'X-CG-CSRF')).toBeNull();
  });

  it('gets the full board for an encoded project id, and 404 is a NOT_FOUND ApiError', async () => {
    const board = { project: { id: 'p-1' }, phases: [], generatedAt: 'x', lanes: [] };
    const ok = fakeFetch(json(200, board));
    expect(await createApiClient(ok).getBoard('p-1')).toEqual(board);
    expect((ok.mock.calls[0] as FetchArgs)[0]).toBe('/api/projects/p-1/board');

    const odd = fakeFetch(json(200, board));
    await createApiClient(odd).getBoard('../x?y');
    expect((odd.mock.calls[0] as FetchArgs)[0]).toBe('/api/projects/..%2Fx%3Fy/board');

    const missing = fakeFetch(
      json(404, { ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } }),
    );
    const err = await createApiClient(missing)
      .getBoard('p-2')
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('item actions POST { input } to /api/actions/:name with CSRF and return the result', async () => {
    const item = { id: 'i-1', version: 2 };
    const cases = [
      [
        'item.create',
        (c: ReturnType<typeof createApiClient>) =>
          c.createItem({ laneId: 'l', phaseId: 'p', title: 't', stage: 'next' }),
        { laneId: 'l', phaseId: 'p', title: 't', stage: 'next' },
      ],
      [
        'item.rename',
        (c: ReturnType<typeof createApiClient>) =>
          c.renameItem({ itemId: 'i-1', title: 'u', version: 1 }),
        { itemId: 'i-1', title: 'u', version: 1 },
      ],
      [
        'item.move',
        (c: ReturnType<typeof createApiClient>) =>
          c.moveItem({ itemId: 'i-1', toStage: 'done', version: 1 }),
        { itemId: 'i-1', toStage: 'done', version: 1 },
      ],
    ] as const;
    for (const [name, call, input] of cases) {
      const fetch = fakeFetch(json(200, { ok: true, result: { item }, eventId: 'e' }));
      expect(await call(createApiClient(fetch))).toEqual(item);
      const [url, init] = fetch.mock.calls[0] as FetchArgs;
      expect(url).toBe(`/api/actions/${name}`);
      expect(init.method).toBe('POST');
      expect(header(init, 'X-CG-CSRF')).toBe('1');
      expect(JSON.parse(init.body as string)).toEqual({ input });
    }
    const del = fakeFetch(json(200, { ok: true, result: { deletedItemId: 'i-1' }, eventId: 'e' }));
    await createApiClient(del).deleteItem({ itemId: 'i-1', version: 3 });
    const [url, init] = del.mock.calls[0] as FetchArgs;
    expect(url).toBe('/api/actions/item.delete');
    expect(JSON.parse(init.body as string)).toEqual({ input: { itemId: 'i-1', version: 3 } });
  });

  it('a 409 action is a VERSION_CONFLICT ApiError', async () => {
    const body = { ok: false, error: { code: 'VERSION_CONFLICT', message: 'Version mismatch' } };
    const err = await createApiClient(fakeFetch(json(409, body)))
      .moveItem({ itemId: 'i-1', toStage: 'now', version: 1 })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 409, code: 'VERSION_CONFLICT' });
  });
});
