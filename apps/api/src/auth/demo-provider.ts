// Demo AuthProvider (D-009): passcode-gated session cookie for persons, hashed bearer tokens
// for agents. An OIDC provider replaces this file and the demo routes; nothing else changes.
import type { AuthProvider, AuthResult } from '@cg/core/auth';
import { findActorById, resolveAgentToken } from '@cg/core/auth';
import type { Db } from '@cg/core/db';
import type { AuthConfig } from './config.js';
import { readSessionCookie } from './session.js';

const BEARER_RE = /^Bearer (\S+)$/;

export function createDemoAuthProvider(deps: {
  db: Db;
  config: AuthConfig;
  now: () => Date;
}): AuthProvider {
  return {
    async authenticate(headers: Headers): Promise<AuthResult> {
      // An explicit Authorization header wins and never falls back to the ambient cookie.
      const authorization = headers.get('authorization');
      if (authorization !== null) {
        const token = BEARER_RE.exec(authorization)?.[1];
        if (!token) return { ok: false, reason: 'invalid' };
        return resolveAgentToken(deps.db, token);
      }

      const session = await readSessionCookie({
        cookieHeader: headers.get('cookie'),
        secret: deps.config.sessionSecret,
        now: deps.now(),
      });
      if (!session.ok) return session;
      const actor = await findActorById(deps.db, session.actorId);
      // Covers actors removed by demo:reset and any non-person subject.
      if (actor?.kind !== 'person') return { ok: false, reason: 'invalid' };
      return { ok: true, identity: { actor, kind: 'session', scopes: ['read', 'write'] } };
    },
  };
}
