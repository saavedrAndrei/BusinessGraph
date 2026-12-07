import { health } from '@cg/core';
import type { Db } from '@cg/core/db';
import { Hono } from 'hono';
import { defaultClientIp, type ClientIpResolver } from './auth/client-ip.js';
import type { AuthConfig } from './auth/config.js';
import { createDemoAuthProvider } from './auth/demo-provider.js';
import { csrfGuard, requireAuth, type AppEnv } from './auth/middleware.js';
import { demoAuthRoutes } from './auth/routes.js';
import { jsonError, nameOf } from './http/errors.js';
import { consoleRequestLog, requestLogger, type RequestLog } from './http/request-log.js';
import { actionRoutes } from './routes/actions.js';
import { readRoutes } from './routes/reads.js';

export type { AppEnv } from './auth/middleware.js';

export interface AppDeps {
  db: Db;
  config: AuthConfig;
  now?: () => Date;
  clientIp?: ClientIpResolver;
  /** Request log sink (SPEC §5). Defaults to one JSON line on stdout. */
  log?: RequestLog;
  /** Monotonic ms timer for the log's `ms`. */
  timer?: () => number;
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const now = deps.now ?? (() => new Date());
  const clientIp = deps.clientIp ?? defaultClientIp({ onVercel: deps.config.onVercel });
  const provider = createDemoAuthProvider({ db: deps.db, config: deps.config, now });
  const ctx = { db: deps.db, clock: now };

  const app = new Hono<AppEnv>();
  // Logger first (L-013), so every short-circuit below still gets exactly one line.
  app.use('*', requestLogger(deps.log ?? consoleRequestLog, deps.timer));
  // CSRF next, so a forged write never reaches auth or the DB.
  app.use('/api/*', csrfGuard());
  app.use('/api/*', requireAuth(provider));

  app.get('/api/health', (c) => c.json(health()));
  app.route('/', demoAuthRoutes({ db: deps.db, config: deps.config, now, clientIp }));
  app.route('/', actionRoutes({ ctx }));
  app.route('/', readRoutes({ ctx }));

  app.notFound((c) => jsonError(c, 'NOT_FOUND', 'Not found'));
  // Never reflect the error: no message, no stack. Only its name goes to the log.
  app.onError((err, c) => {
    c.set('errorName', nameOf(err));
    return jsonError(c, 'INTERNAL', 'Internal error');
  });
  return app;
}
