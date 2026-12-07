// Platform-neutral lazy entry for serverless hosts (D-010). Only Hono and Node: the Vercel
// wrapper lives in the repo-root `api/index.ts`. Init (auth config → DB → app) runs on the
// first request and is reused while it succeeds. A failed init is NOT cached: the request
// gets 500 {code:"INTERNAL"} (no message, no stack) and the next request retries.
import type { PostgresOptions } from '@cg/core/db';
import { createApp } from './app.js';
import { loadAuthConfig, type Env } from './auth/config.js';
import { openDb } from './db.js';
import { errorBody, nameOf } from './http/errors.js';

export type FetchHandler = (req: Request) => Promise<Response>;

export interface LazyHandlerDeps {
  /** Builds the app's fetch handler. Defaults to the real startup path. */
  init?: () => Promise<FetchHandler>;
  /** Error log sink. Gets only the error name. */
  logError?: (line: string) => void;
}

export function createLazyHandler(
  env: Env,
  dbOptions: PostgresOptions,
  deps: LazyHandlerDeps = {},
): FetchHandler {
  const init =
    deps.init ??
    (async () => {
      const config = loadAuthConfig(env);
      const { db } = await openDb(env, undefined, dbOptions);
      const app = createApp({ db, config });
      return (req: Request) => Promise.resolve(app.fetch(req));
    });
  const logError =
    deps.logError ??
    ((line: string) => {
      console.error(line);
    });
  let ready: Promise<FetchHandler> | null = null;

  return async (req) => {
    const pending = (ready ??= init());
    let handler: FetchHandler;
    try {
      handler = await pending;
    } catch (err) {
      if (ready === pending) ready = null; // retry on the next request; never drop a newer init
      logError(`serverless init failed: ${nameOf(err)}`);
      return new Response(JSON.stringify(errorBody('INTERNAL', 'Internal error')), {
        status: 500,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
    }
    return handler(req);
  };
}
