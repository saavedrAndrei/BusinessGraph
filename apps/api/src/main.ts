import { start } from './server.js';

const PORT = 8787;

const { port } = await start({ port: PORT });
console.log(`api listening on http://127.0.0.1:${String(port)}`);
