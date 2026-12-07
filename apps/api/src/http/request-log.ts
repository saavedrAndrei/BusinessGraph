// SPEC §5: one structured line per request. Mounted first, so 401/403/404/429/500 are logged too.
// Only the fields below are ever logged: no headers, cookies, tokens, bodies, titles or messages.
import type { AuthFailureReason } from '@cg/core/auth';
import type { MiddlewareHandler } from 'hono';
import type { ClientIpAnomaly } from '../auth/client-ip.js';
import type { AppEnv } from '../auth/middleware.js';

export interface RequestLogLine {
  method: string;
  path: string;
  actorId: string | null;
  actorKind: 'person' | 'agent' | null;
  status: number;
  ms: number;
  authFailure?: AuthFailureReason;
  clientIpAnomaly?: ClientIpAnomaly;
  errorName?: string;
}

export type RequestLog = (line: RequestLogLine) => void;

export const MAX_LOGGED_PATH = 256;

/** Default sink. JSON.stringify keeps attacker-chosen path text on one line. */
export const consoleRequestLog: RequestLog = (line) => {
  console.log(JSON.stringify(line));
};

export function requestLogger(
  log: RequestLog,
  timer: () => number = () => performance.now(),
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const start = timer();
    try {
      await next();
    } finally {
      const identity = c.get('identity') as AppEnv['Variables']['identity'] | undefined;
      const line: RequestLogLine = {
        method: c.req.method,
        path: c.req.path.slice(0, MAX_LOGGED_PATH),
        actorId: identity?.actor.id ?? null,
        actorKind: identity?.actor.kind ?? null,
        status: c.res.status,
        ms: Math.max(0, timer() - start),
      };
      const authFailure = c.get('authFailure') as AuthFailureReason | undefined;
      const anomaly = c.get('clientIpAnomaly') as ClientIpAnomaly | undefined;
      const errorName = c.get('errorName') as string | undefined;
      if (authFailure) line.authFailure = authFailure;
      if (anomaly) line.clientIpAnomaly = anomaly;
      if (errorName) line.errorName = errorName;
      try {
        log(line);
      } catch {
        // Logging never changes the response.
      }
    }
  };
}
