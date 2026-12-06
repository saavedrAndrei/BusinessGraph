// `npm run demo:reset` logic (US-09), kept separate from the CLI entry so the guards are unit
// tested. Prints only the agent token, once, to stdout. Refusals go to stderr and change nothing.
import type { DbHandle } from '../db/client.js';
import { resetDemo } from './seed.js';

export type ResetEnv = Record<string, string | undefined>;

export interface ResetDeps {
  openDb: (url: string) => Promise<DbHandle>;
  stdout: (line: string) => void;
  stderr: (line: string) => void;
  now?: () => Date;
}

export const REFUSE_DEMO_MODE =
  'demo:reset refused: set DEMO_MODE=true to reset the demo database.';
export const REFUSE_NO_DB =
  'demo:reset refused: DATABASE_URL is required. An in-memory database would vanish when ' +
  'this command exits; for a local in-memory demo, start the API with CG_LOCAL_DEV=1 instead.';

/** Returns the process exit code. */
export async function runDemoReset(env: ResetEnv, deps: ResetDeps): Promise<number> {
  if (env['DEMO_MODE'] !== 'true') {
    deps.stderr(REFUSE_DEMO_MODE);
    return 1;
  }
  const url = env['DATABASE_URL'];
  if (!url) {
    deps.stderr(REFUSE_NO_DB);
    return 1;
  }
  const handle = await deps.openDb(url);
  try {
    const { agentToken } = await resetDemo(handle, { now: (deps.now ?? (() => new Date()))() });
    deps.stdout(agentToken);
    return 0;
  } finally {
    await handle.close();
  }
}
