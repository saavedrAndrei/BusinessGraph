import { health } from '@cg/core';
import type { Db } from '@cg/core/db';
import { Hono } from 'hono';
import { defaultClientIp, type ClientIpResolver } from './auth/client-ip.js';
import type { AuthConfig } from './auth/config.js';
import { createDemoAuthProvider } from './auth/demo-provider.js';
import { csrfGuard, requireAuth, type AppEnv } from './auth/middleware.js';
import { demoAuthRoutes } from './auth/routes.js';

export type { AppEnv } from './auth/middleware.js';

export interface AppDeps {
  db: Db;
  config: AuthConfig;
  now?: () => Date;
  clientIp?: ClientIpResolver;
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const now = deps.now ?? (() => new Date());
  const clientIp = deps.clientIp ?? defaultClientIp({ onVercel: deps.config.onVercel });
  const provider = createDemoAuthProvider({ db: deps.db, config: deps.config, now });

  const app = new Hono<AppEnv>();
  // CSRF first, so a forged write never reaches auth or the DB.
  app.use('/api/*', csrfGuard());
  app.use('/api/*', requireAuth(provider));

  app.get('/api/health', (c) => c.json(health()));
  app.route('/', demoAuthRoutes({ db: deps.db, config: deps.config, now, clientIp }));
  return app;
}
