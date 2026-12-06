// `@cg/core/queries`: the C-03 read layer (uses the DB). API, web and MCP all project this.
export { getBoard, getItemHistory, getLane, listProjects } from './queries.js';
export type { QueryContext, QueryErrorCode, QueryResult } from './queries.js';
export { freshnessOf, STALE_AFTER_DAYS } from './freshness.js';
export * from './shapes.js';
export { canReadProject, resolveReader, type Reader } from '../policy/read-policy.js';
