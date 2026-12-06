// Client address for the passcode rate limit.
// - On Vercel (VERCEL=1): `x-real-ip`, which Vercel's edge overwrites with the real client.
//   A missing header there is an anomaly: it is noted on the context (`clientIpAnomaly`, for
//   T-008's request logger) and the request falls into the shared `unknown` bucket (fail safe).
// - Elsewhere: the socket address only. No header is trusted (X-Forwarded-For is never read).
// - Neither available (e.g. `app.request()` in tests): `unknown`.
// Revisit the trusted-proxy rule if the API moves to containers (D-010).
import type { Context } from 'hono';

export const UNKNOWN_CLIENT = 'unknown';
export type ClientIpAnomaly = 'missing_x_real_ip';

export type ClientIpResolver = (c: Context) => { ip: string; anomaly?: ClientIpAnomaly };

/** `::ffff:192.0.2.1` → `192.0.2.1`, so v4 clients share one bucket across socket families. */
export function normaliseIp(address: string): string {
  const trimmed = address.trim().toLowerCase();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(trimmed);
  return mapped?.[1] ?? trimmed;
}

function socketAddress(env: unknown): string | undefined {
  if (typeof env !== 'object' || env === null) return undefined;
  const bindings = env as { incoming?: { socket?: { remoteAddress?: unknown } } };
  const address = bindings.incoming?.socket?.remoteAddress;
  return typeof address === 'string' && address.length > 0 ? address : undefined;
}

export function defaultClientIp(opts: { onVercel: boolean }): ClientIpResolver {
  return (c) => {
    if (opts.onVercel) {
      const real = c.req.header('x-real-ip')?.trim();
      if (!real) return { ip: UNKNOWN_CLIENT, anomaly: 'missing_x_real_ip' };
      return { ip: normaliseIp(real.slice(0, 64)) };
    }
    const address = socketAddress(c.env);
    return { ip: address ? normaliseIp(address) : UNKNOWN_CLIENT };
  };
}
