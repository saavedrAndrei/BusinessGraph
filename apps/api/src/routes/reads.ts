// C-03 read routes. Scoping (who sees which project) is core's `resolveReader`; this layer only
// requires the `read` scope and maps errors. Hidden and missing give the same 404 (D-016).
import {
  getBoard,
  getItemHistory,
  getLane,
  listProjects,
  type QueryContext,
  type QueryResult,
} from '@cg/core/queries';
import type { Context } from 'hono';
import { Hono, type MiddlewareHandler } from 'hono';
import type { AppEnv } from '../auth/middleware.js';
import { jsonError, nameOf } from '../http/errors.js';

export function readRoutes(deps: { ctx: Omit<QueryContext, 'onInternalError'> }): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();

  const readerGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (!c.var.identity.scopes.includes('read')) {
      return jsonError(c, 'FORBIDDEN', 'Missing read scope');
    }
    await next();
  };
  const ctxFor = (c: Context<AppEnv>): QueryContext => ({
    ...deps.ctx,
    onInternalError: (e) => {
      c.set('errorName', nameOf(e));
    },
  });
  const send = <T>(c: Context<AppEnv>, res: QueryResult<T>) =>
    res.ok ? c.json(res.result as object, 200) : jsonError(c, res.error.code, res.error.message);

  routes.get('/api/projects', readerGuard, async (c) =>
    send(c, await listProjects(ctxFor(c), c.var.identity.actor)),
  );
  routes.get('/api/projects/:projectId/board', readerGuard, async (c) => {
    const phaseId = c.req.query('phaseId');
    const opts = phaseId ? { phaseId } : {};
    return send(c, await getBoard(ctxFor(c), c.var.identity.actor, c.req.param('projectId'), opts));
  });
  routes.get('/api/lanes/:laneId', readerGuard, async (c) =>
    send(c, await getLane(ctxFor(c), c.var.identity.actor, c.req.param('laneId'))),
  );
  routes.get('/api/items/:itemId/history', readerGuard, async (c) =>
    send(c, await getItemHistory(ctxFor(c), c.var.identity.actor, c.req.param('itemId'))),
  );

  return routes;
}
