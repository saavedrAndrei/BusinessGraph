// Default-deny auth on /api/* plus the CSRF guard (C-04).
//
// Nothing here logs. On failure the reason is put on the context (`authFailure`) for T-008's
// single structured request logger. Tokens, passcodes and cookies are never logged anywhere.
import type { AuthFailureReason, AuthProvider, RequestIdentity } from '@cg/core/auth';
import type { MiddlewareHandler } from 'hono';
import type { ClientIpAnomaly } from './client-ip.js';
import { errorBody } from './errors.js';

export interface AppEnv {
  Variables: {
    identity: RequestIdentity;
    /** Why auth failed (log only, never in the body). */
    authFailure: AuthFailureReason;
    /** Set when the client address source looked wrong (log only). */
    clientIpAnomaly: ClientIpAnomaly;
    /** Name (and SQLSTATE) of an unexpected error (log only; see http/errors.ts nameOf). */
    errorName: string;
  };
}

/** Exact `"METHOD /path"` matches. No prefixes: every route T-008 adds is protected. */
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set([
  'GET /api/health',
  'GET /api/demo/actors',
  'POST /api/session',
  'DELETE /api/session',
]);

const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

function hasBearer(authorization: string | undefined): boolean {
  return authorization?.startsWith('Bearer ') ?? false;
}

/**
 * Non-safe methods must send `X-CG-CSRF: 1` unless they carry a Bearer token (the browser
 * never attaches one on its own, and a Bearer request never falls back to the cookie).
 * Applies to the public POST/DELETE /api/session too (blocks login- and logout-CSRF).
 */
export function csrfGuard(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (
      !SAFE_METHODS.has(c.req.method) &&
      !hasBearer(c.req.header('authorization')) &&
      c.req.header('x-cg-csrf') !== '1'
    ) {
      return c.json(errorBody('FORBIDDEN', 'Missing CSRF header.'), 403);
    }
    await next();
  };
}

export function requireAuth(provider: AuthProvider): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    // Hono serves HEAD through GET routes, so HEAD shares the GET allowlist entry.
    const method = c.req.method === 'HEAD' ? 'GET' : c.req.method;
    if (PUBLIC_ROUTES.has(`${method} ${c.req.path}`)) {
      await next();
      return;
    }
    const result = await provider.authenticate(c.req.raw.headers);
    if (!result.ok) {
      c.set('authFailure', result.reason);
      return c.json(errorBody('UNAUTHENTICATED', 'Sign in required.'), 401);
    }
    c.set('identity', result.identity);
    await next();
  };
}
