// SPEC C-04 / D-009: the framework-neutral auth boundary. Web `Headers` in, C-01 `Actor` out.
// No Hono, cookies or demo details leak through this interface, so an OIDC provider can
// replace the demo provider without touching middleware, routes or policy.
import type { Actor } from '../ontology/types.js';

/** `write` is internal only (person sessions); it is never stored on a token row. */
export type Scope = 'read' | 'write';

/** How the caller authenticated. */
export type CredentialKind = 'session' | 'token';

export interface RequestIdentity {
  /** The C-01 actor. Policy (T-004) receives exactly this object. */
  actor: Actor;
  /**
   * The CREDENTIAL kind (`session` cookie or bearer `token`), NOT the actor kind.
   * The actor kind is `actor.kind`; the NFR log field `actorKind` must come from
   * `identity.actor.kind`, never from this field.
   */
  kind: CredentialKind;
  /**
   * `write` only means the caller may attempt actions; lane ownership is still
   * checked by policy. Person sessions: `['read','write']`. Agent tokens: row scopes.
   */
  scopes: readonly Scope[];
}

/** Failure reasons are for the structured request log only, never for the response body. */
export type AuthFailureReason = 'missing' | 'invalid' | 'expired' | 'revoked';

export type AuthResult =
  { ok: true; identity: RequestIdentity } | { ok: false; reason: AuthFailureReason };

export interface AuthProvider {
  /** Resolves the caller from request headers. Never throws on bad credentials. */
  authenticate(headers: Headers): Promise<AuthResult>;
}
