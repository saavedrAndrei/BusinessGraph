// Auth configuration. Fails closed: there is no default secret anywhere, and errors name the
// bad variables but never their values.
//
// Ops note: sessions are stateless signed cookies (C-04). Signing out clears the cookie in the
// browser, but a copied cookie stays valid until its `exp` (at most 12 h). Rotating
// SESSION_SECRET is the "revoke all sessions" lever: every existing cookie stops verifying.

/** The `.env.example` placeholder. Publicly known, so it is refused unless `isLocalDev`. */
export const EXAMPLE_SESSION_SECRET = 'fake-session-secret-replace-with-32-plus-random-chars';
export const MIN_SESSION_SECRET_LENGTH = 32;
/** Strict (deployed) mode only; local dev accepts any non-empty passcode (SPEC §5, D-027). */
export const MIN_DEMO_PASSCODE_LENGTH = 20;

export interface AuthConfig {
  sessionSecret: string;
  /** Only the exact string `DEMO_MODE=true` enables demo sign-in and the actor picker. */
  demoMode: boolean;
  /** Present iff `demoMode`. */
  demoPasscode: string | null;
  /** `Secure` cookie flag: on unless `isLocalDev(env)`. */
  secureCookies: boolean;
  /** `VERCEL=1`: trust `x-real-ip` for the client address. */
  onVercel: boolean;
}

export class AuthConfigError extends Error {
  constructor(readonly variables: readonly string[]) {
    super(`Invalid auth configuration: check ${variables.join(', ')}.`);
    this.name = 'AuthConfigError';
  }
}

export type Env = Readonly<Record<string, string | undefined>>;

/**
 * Local dev is opt-in (T-005 security #3): `CG_LOCAL_DEV=1` AND `DEMO_MODE=true` AND no
 * `DATABASE_URL` AND not Vercel AND `NODE_ENV` not production. Only then: in-memory PGlite,
 * a non-`Secure` cookie, and the `.env.example` placeholder secret. A missing variable fails
 * closed.
 */
export function isLocalDev(env: Env): boolean {
  return (
    env['CG_LOCAL_DEV'] === '1' &&
    env['DEMO_MODE'] === 'true' &&
    !env['DATABASE_URL'] &&
    env['VERCEL'] !== '1' &&
    env['NODE_ENV'] !== 'production'
  );
}

export function loadAuthConfig(env: Env): AuthConfig {
  const bad: string[] = [];
  const onVercel = env['VERCEL'] === '1';
  const strict = !isLocalDev(env);

  const sessionSecret = env['SESSION_SECRET'] ?? '';
  if (sessionSecret.length < MIN_SESSION_SECRET_LENGTH) bad.push('SESSION_SECRET');
  else if (
    strict &&
    (sessionSecret === EXAMPLE_SESSION_SECRET || sessionSecret.includes('fake-'))
  ) {
    bad.push('SESSION_SECRET');
  }

  const demoMode = env['DEMO_MODE'] === 'true';
  const passcode = env['DEMO_PASSCODE'] ?? '';
  // D-027: the rate limit is per instance on serverless, so a deployed passcode must be long.
  if (demoMode && (passcode.length === 0 || (strict && passcode.length < MIN_DEMO_PASSCODE_LENGTH)))
    bad.push('DEMO_PASSCODE');

  if (bad.length > 0) throw new AuthConfigError(bad);
  return {
    sessionSecret,
    demoMode,
    demoPasscode: demoMode ? passcode : null,
    secureCookies: strict,
    onVercel,
  };
}
