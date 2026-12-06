// `cg_session` cookie (C-04). Value = base64url(JSON {v,sub,iat,exp}) + "." + HMAC-SHA256
// (Hono's signed-cookie format, verified with crypto.subtle.verify). Expiry lives inside the
// signed payload and is checked against the injected clock, not only via Max-Age.
import { parseSigned, serialize, serializeSigned } from 'hono/utils/cookie';

export const SESSION_COOKIE = 'cg_session';
export const SESSION_TTL_S = 43_200; // 12 h
/** Allowed clock skew for `iat` in the future. */
export const IAT_SKEW_S = 60;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SessionPayload {
  v: 1;
  sub: string;
  iat: number;
  exp: number;
}

function cookieFlags(secure: boolean, maxAge: number) {
  return { httpOnly: true, sameSite: 'Lax', path: '/', maxAge, secure } as const;
}

export async function issueSessionCookie(opts: {
  actorId: string;
  secret: string;
  secure: boolean;
  now: Date;
}): Promise<string> {
  const iat = Math.floor(opts.now.getTime() / 1000);
  const payload: SessionPayload = { v: 1, sub: opts.actorId, iat, exp: iat + SESSION_TTL_S };
  const value = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return serializeSigned(
    SESSION_COOKIE,
    value,
    opts.secret,
    cookieFlags(opts.secure, SESSION_TTL_S),
  );
}

/** Same name, path and flags as the session cookie, with Max-Age=0. */
export function clearSessionCookie(secure: boolean): string {
  return serialize(SESSION_COOKIE, '', cookieFlags(secure, 0));
}

export type SessionCheck =
  { ok: true; actorId: string } | { ok: false; reason: 'missing' | 'invalid' | 'expired' };

function decodePayload(value: string): SessionPayload | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    if (p['v'] !== 1) return null;
    const { sub, iat, exp } = p;
    if (typeof sub !== 'string' || !UUID_RE.test(sub)) return null;
    if (!Number.isSafeInteger(iat) || !Number.isSafeInteger(exp)) return null;
    return { v: 1, sub, iat: iat as number, exp: exp as number };
  } catch {
    return null;
  }
}

/** Verifies the signature and payload of `cg_session` from a Cookie header. */
export async function readSessionCookie(opts: {
  cookieHeader: string | null;
  secret: string;
  now: Date;
}): Promise<SessionCheck> {
  if (!opts.cookieHeader) return { ok: false, reason: 'missing' };
  const parsed = await parseSigned(opts.cookieHeader, opts.secret, SESSION_COOKIE);
  const raw: unknown = parsed[SESSION_COOKIE];
  if (raw === undefined) {
    // Absent, or present with a malformed signature (Hono skips those).
    return opts.cookieHeader.includes(`${SESSION_COOKIE}=`)
      ? { ok: false, reason: 'invalid' }
      : { ok: false, reason: 'missing' };
  }
  if (typeof raw !== 'string') return { ok: false, reason: 'invalid' }; // bad signature
  const payload = decodePayload(raw);
  if (!payload) return { ok: false, reason: 'invalid' };
  const nowS = Math.floor(opts.now.getTime() / 1000);
  if (payload.exp - payload.iat !== SESSION_TTL_S) return { ok: false, reason: 'invalid' };
  if (payload.iat > nowS + IAT_SKEW_S) return { ok: false, reason: 'invalid' };
  if (payload.exp <= nowS) return { ok: false, reason: 'expired' };
  return { ok: true, actorId: payload.sub };
}
