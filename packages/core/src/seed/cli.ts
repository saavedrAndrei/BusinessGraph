// CLI: `npm run demo:reset` (root). See reset.ts for the guards and what is printed.
import { createDb } from '../db/client.js';
import { runDemoReset } from './reset.js';

process.exitCode = await runDemoReset(process.env, {
  openDb: (url) => createDb({ url }),
  stdout: (line) => {
    process.stdout.write(`${line}\n`);
  },
  stderr: (line) => {
    process.stderr.write(`${line}\n`);
  },
});
