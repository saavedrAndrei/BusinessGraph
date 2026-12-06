// Auth configuration. Fails closed: there is no default secret anywhere, and errors name the
// bad variables but never their values.
//
// Ops note: sessions are stateless signed cookies (C-04). Signing out clears the cookie in the
// browser, but a copied cookie stays valid until its `exp` (at most 12 h). Rotating
// SESSION_SECRET is the "revoke all sessions" lever: every existing cookie stops verifying.

/** The `.env.example` placeholder. Publicly known, so it is refused in production/Vercel. */
export const EXAMPLE_SESSION_SECRET = 'fake-session-secret-replace-with-32-plus-random-chars';
export const MIN_SESSION_SECRET_LENGTH = 32;

export interface AuthConfig {
  sessionSecret: string;
  /** Only the exact string `DEMO_MODE=true` enables demo sign-in and the actor picker. */
  demoMode: boolean;
  /** Present iff `demoMode`. */
  demoPasscode: string | null;
  /** `Secure` cookie flag: `NODE_ENV=production` or `VERCEL=1`. */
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

export function loadAuthConfig(env: Env): AuthConfig {
  const bad: string[] = [];
  const onVercel = env['VERCEL'] === '1';
  const production = env['NODE_ENV'] === 'production' || onVercel;

  const sessionSecret = env['SESSION_SECRET'] ?? '';
  if (sessionSecret.length < MIN_SESSION_SECRET_LENGTH) bad.push('SESSION_SECRET');
  else if (
    production &&
    (sessionSecret === EXAMPLE_SESSION_SECRET || sessionSecret.includes('fake-'))
  ) {
    bad.push('SESSION_SECRET');
  }

  const demoMode = env['DEMO_MODE'] === 'true';
  const passcode = env['DEMO_PASSCODE'] ?? '';
  if (demoMode && passcode.length === 0) bad.push('DEMO_PASSCODE');

  if (bad.length > 0) throw new AuthConfigError(bad);
  return {
    sessionSecret,
    demoMode,
    demoPasscode: demoMode ? passcode : null,
    secureCookies: production,
    onVercel,
  };
}
