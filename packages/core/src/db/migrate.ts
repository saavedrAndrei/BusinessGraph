// CLI: `npm run db:migrate -w packages/core`. Applies migrations to DATABASE_URL (required).
import { createDb } from './client.js';

const handle = await createDb({ url: process.env['DATABASE_URL'] });
try {
  await handle.migrate();
  console.info('db:migrate: migrations applied');
} finally {
  await handle.close();
}
