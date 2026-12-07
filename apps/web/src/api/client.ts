// Typed browser client for the Company Graph API (C-02 envelope, C-04 session).
// Minimal client types on purpose: importing @cg/core would pull zod/DB code into the bundle.

export type ActorKind = 'person' | 'agent';

export interface Actor {
  id: string;
  orgId: string;
  kind: ActorKind;
  displayName: string;
  ownerActorId: string | null;
}

// C-01 / C-03 read shapes (client copies, see the note above).
export type Stage = 'next' | 'now' | 'done';
export type Freshness = 'fresh' | 'stale';

export interface Project {
  id: string;
  orgId: string;
  name: string;
}

export interface Phase {
  id: string;
  projectId: string;
  name: string;
  ordinal: number;
}

export interface Lane {
  id: string;
  projectId: string;
  actorId: string;
  parentLaneId: string | null;
  lastUpdatedAt: string;
}

export interface Item {
  id: string;
  laneId: string;
  phaseId: string;
  title: string;
  stage: Stage;
  position: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
}

export interface BoardLane {
  lane: Lane;
  actor: Actor;
  freshness: Freshness;
  items: Record<Stage, Item[]>;
}

export interface Board {
  project: Project;
  phases: Phase[];
  generatedAt: string;
  staleAfterDays: number;
  lanes: BoardLane[];
}

export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'RULE_VIOLATION',
  'RATE_LIMITED',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** The API answered with a C-02 error (or an unparseable 4xx). */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** The API could not be reached (fetch rejected, or a gateway 5xx without the C-02 envelope). */
export class NetworkError extends Error {
  override readonly name = 'NetworkError';
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isErrorCode = (v: unknown): v is ErrorCode =>
  typeof v === 'string' && (ERROR_CODES as readonly string[]).includes(v);

async function readJson(res: Response): Promise<unknown> {
  try {
    return (await res.json()) as unknown;
  } catch {
    return undefined;
  }
}

async function toError(res: Response): Promise<Error> {
  const body = await readJson(res);
  const error = isRecord(body) && body['ok'] === false ? body['error'] : undefined;
  if (!isRecord(error)) {
    if (res.status >= 500)
      return new NetworkError(`Server unreachable (HTTP ${String(res.status)})`);
    return new ApiError(res.status, 'INTERNAL', `Unexpected response (HTTP ${String(res.status)})`);
  }
  const code = isErrorCode(error['code']) ? error['code'] : 'INTERNAL';
  const message = typeof error['message'] === 'string' ? error['message'] : 'Request failed';
  return new ApiError(res.status, code, message, error['details']);
}

export function createApiClient(fetchImpl: FetchLike = (i, init) => fetch(i, init)) {
  async function request(method: string, path: string, body?: unknown): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    // C-04: every non-GET carries the CSRF header, sign-in and sign-out included.
    if (method !== 'GET') headers['X-CG-CSRF'] = '1';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
      res = await fetchImpl(path, {
        method,
        headers,
        credentials: 'include',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new NetworkError("Can't reach the server");
    }
    if (!res.ok) throw await toError(res);
    return res;
  }

  return {
    /** Current session actor, or null when not signed in (401). Checked with the API every time. */
    async getSession(): Promise<Actor | null> {
      try {
        const res = await request('GET', '/api/session');
        return ((await res.json()) as { actor: Actor }).actor;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    /** Demo actors for the picker; persons only (the API already filters, this is a guard). */
    async listDemoActors(): Promise<Actor[]> {
      const res = await request('GET', '/api/demo/actors');
      const { actors } = (await res.json()) as { actors: Actor[] };
      return actors.filter((a) => a.kind === 'person');
    },
    async signIn(input: { passcode: string; actorId: string }): Promise<void> {
      await request('POST', '/api/session', input);
    },
    async signOut(): Promise<void> {
      await request('DELETE', '/api/session');
    },
    /** C-03: projects the caller is a member of. */
    async listProjects(): Promise<Project[]> {
      const res = await request('GET', '/api/projects');
      return ((await res.json()) as { projects: Project[] }).projects;
    },
    /** C-03: the full board (all phases). 404 for unknown and non-member alike (D-016). */
    async getBoard(projectId: string): Promise<Board> {
      const res = await request('GET', `/api/projects/${encodeURIComponent(projectId)}/board`);
      return (await res.json()) as Board;
    },
    /** C-02 actions (POST with CSRF). The server enforces ownership (GC-05). */
    async createItem(input: {
      laneId: string;
      phaseId: string;
      title: string;
      stage: Stage;
    }): Promise<Item> {
      return ((await action('item.create', input)) as { item: Item }).item;
    },
    async renameItem(input: { itemId: string; title: string; version: number }): Promise<Item> {
      return ((await action('item.rename', input)) as { item: Item }).item;
    },
    async moveItem(input: { itemId: string; toStage: Stage; version: number }): Promise<Item> {
      return ((await action('item.move', input)) as { item: Item }).item;
    },
    async deleteItem(input: { itemId: string; version: number }): Promise<void> {
      await action('item.delete', input);
    },
  };

  async function action(name: string, input: unknown): Promise<unknown> {
    const res = await request('POST', `/api/actions/${name}`, { input });
    return ((await res.json()) as { result: unknown }).result;
  }
}

export type ApiClient = ReturnType<typeof createApiClient>;
export const api = createApiClient();
