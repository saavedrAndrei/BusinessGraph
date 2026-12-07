// Vercel Node function entry (D-010: the only Vercel-specific code, with vercel.json).
// `vercel.json` rewrites /api/* here; Hono routes on the original /api/... path. Vercel's Node
// runtime calls web-standard method exports with a `Request`, so no adapter is needed.
// Pooled Neon URL (PgBouncer, transaction mode): one connection per instance, no named
// prepared statements.
import { createLazyHandler } from '../apps/api/src/serverless.js';

const handler = createLazyHandler(process.env, { max: 1, prepare: false });

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
