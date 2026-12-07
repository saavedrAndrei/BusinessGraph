// CLI: `npm run db:migrate -w packages/core`. Applies migrations to DATABASE_URL (required).
// A non-local host needs DEMO_RESET_CONFIRM_HOST; a -pooler host is refused (D-027).
import { createDb } from './client.js';
import { checkTargetHost } from './target-guard.js';

const url = process.env['DATABASE_URL'];
const refusal = url ? checkTargetHost('db:migrate', url, process.env) : null;
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

const handle = await createDb({ url });
try {
  await handle.migrate();
  console.info('db:migrate: migrations applied');
} finally {
  await handle.close();
}
