// C-04 demo routes. GET /api/demo/actors and POST /api/session exist only when
// DEMO_MODE=true (otherwise 404), so a non-demo deployment exposes no passcode surface.
import { findActorById, listPersonActors, SessionRequest } from '@cg/core/auth';
import type { Db } from '@cg/core/db';
import { Hono } from 'hono';
import type { ClientIpResolver } from './client-ip.js';
import type { AuthConfig } from './config.js';
import { errorBody } from './errors.js';
import type { AppEnv } from './middleware.js';
import { createPasscodeMatcher } from './passcode.js';
import { createFailureLimiter } from './rate-limit.js';
import { clearSessionCookie, issueSessionCookie } from './session.js';

export const RATE_LIMIT_MAX_FAILURES = 10;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

/** One body for every sign-in failure (wrong passcode, unknown actor, agent actor). */
const SIGN_IN_FAILED = errorBody('UNAUTHENTICATED', 'Wrong passcode or unknown person.');
const DEMO_OFF = errorBody('NOT_FOUND', 'Not found.');

export function demoAuthRoutes(deps: {
  db: Db;
  config: AuthConfig;
  now: () => Date;
  clientIp: ClientIpResolver;
}): Hono<AppEnv> {
  const { db, config, now } = deps;
  const routes = new Hono<AppEnv>();
  const limiter = createFailureLimiter({
    max: RATE_LIMIT_MAX_FAILURES,
    windowMs: RATE_LIMIT_WINDOW_MS,
    now,
  });
  const matches = config.demoPasscode === null ? null : createPasscodeMatcher(config.demoPasscode);

  routes.get('/api/demo/actors', async (c) => {
    if (!config.demoMode) return c.json(DEMO_OFF, 404);
    return c.json({ actors: await listPersonActors(db) });
  });

  routes.post('/api/session', async (c) => {
    if (!config.demoMode || matches === null) return c.json(DEMO_OFF, 404);

    const { ip, anomaly } = deps.clientIp(c);
    if (anomaly) c.set('clientIpAnomaly', anomaly);
    const limit = limiter.check(ip);
    if (limit.limited) {
      c.header('Retry-After', String(limit.retryAfterS));
      return c.json(errorBody('RATE_LIMITED', 'Too many attempts, try again later.'), 429);
    }
    // Reserve the attempt before the first await, so concurrent requests see it in `check`.
    // It stays counted on every failure path (and if anything throws); success releases it.
    const attempt = limiter.recordFailure(ip);

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = undefined;
    }
    const parsed = SessionRequest.safeParse(body);
    if (!parsed.success) {
      // The reserved attempt stays counted, so malformed bodies can't be used to probe for free.
      const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.') || '(body)'))];
      return c.json(errorBody('VALIDATION_FAILED', 'Invalid sign-in request.', { fields }), 400);
    }

    // Both checks always run (no short-circuit), and either failure gets the same body.
    const [passcodeOk, actor] = await Promise.all([
      Promise.resolve(matches(parsed.data.passcode)),
      findActorById(db, parsed.data.actorId),
    ]);
    if (!passcodeOk || actor?.kind !== 'person') {
      return c.json(SIGN_IN_FAILED, 401);
    }
    limiter.release(ip, attempt);

    c.header(
      'Set-Cookie',
      await issueSessionCookie({
        actorId: actor.id,
        secret: config.sessionSecret,
        secure: config.secureCookies,
        now: now(),
      }),
    );
    return c.body(null, 204);
  });

  // Protected by requireAuth (not in PUBLIC_ROUTES).
  routes.get('/api/session', (c) => c.json({ actor: c.var.identity.actor }));

  // Public and idempotent: 204 even without a session.
  routes.delete('/api/session', (c) => {
    c.header('Set-Cookie', clearSessionCookie(config.secureCookies));
    return c.body(null, 204);
  });

  return routes;
}
