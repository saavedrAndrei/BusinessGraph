// C-02 POST /api/actions/:name. Thin layer: core `runAction` is the only write path and its
// policy is authoritative. Order: agent/write guard → unknown name → body limit → envelope.
import { ActionInputSchemas, runAction, type ActionContext } from '@cg/core/actions';
import type { ActionName } from '@cg/core';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv } from '../auth/middleware.js';
import { jsonError, nameOf } from '../http/errors.js';

/** Largest valid action input is ~1 KiB. */
export const MAX_ACTION_BODY_BYTES = 16 * 1024;

const isJson = (contentType: string | undefined): boolean =>
  /^application\/json\s*(;|$)/i.test(contentType ?? '');

export function actionRoutes(deps: { ctx: Omit<ActionContext, 'onInternalError'> }): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();

  // 1. Agents and tokens without `write` never reach name or body handling (GC-09).
  const writerGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
    const { actor, scopes } = c.var.identity;
    if (actor.kind !== 'person' || !scopes.includes('write')) {
      return jsonError(c, 'FORBIDDEN', 'Agents and read-only credentials cannot write');
    }
    await next();
  };
  // 2. Unknown action name (person caller).
  const knownName: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (!Object.hasOwn(ActionInputSchemas, c.req.param('name') ?? '')) {
      return jsonError(c, 'NOT_FOUND', 'Unknown action');
    }
    await next();
  };
  // 3. Size limit (C-02 has no 413: oversized is a VALIDATION_FAILED).
  const limit = bodyLimit({
    maxSize: MAX_ACTION_BODY_BYTES,
    onError: (c) => jsonError(c, 'VALIDATION_FAILED', 'Request body too large'),
  });

  routes.post('/api/actions/:name', writerGuard, knownName, limit, async (c) => {
    const name = c.req.param('name') as ActionName;
    // 4. Envelope `{ input }`. Input itself is validated only by core's schemas.
    let body: unknown;
    try {
      if (!isJson(c.req.header('content-type'))) throw new Error('content-type');
      body = await c.req.json();
    } catch {
      body = undefined;
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body) || !('input' in body)) {
      return jsonError(c, 'VALIDATION_FAILED', 'Invalid request body', {
        body: ['Expected a JSON object { "input": … } with content-type application/json'],
      });
    }
    const res = await runAction(
      {
        ...deps.ctx,
        onInternalError: (e) => {
          c.set('errorName', nameOf(e));
        },
      },
      c.var.identity.actor,
      name,
      body.input as never,
    );
    if (!res.ok) return jsonError(c, res.error.code, res.error.message, res.error.details);
    return c.json(res, 200);
  });

  return routes;
}
