// Entry point for `npm run test:golden [-- GC-NN …]`. Logic lives in runner.ts (self-tested).
import { main } from './runner.js';

process.exitCode = main(process.argv.slice(2), process.env, process.cwd(), {
  log: (line) => {
    console.log(line);
  },
});
