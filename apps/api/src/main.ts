import { createApp } from './app.js';
import { loadAuthConfig } from './auth/config.js';
import { openDb } from './db.js';
import { start } from './server.js';

const PORT = 8787;

// Fails closed: bad auth config, or no DATABASE_URL outside local demo dev, crashes at startup.
const config = loadAuthConfig(process.env);
const { db } = await openDb(process.env);

const { port } = await start({ port: PORT, app: createApp({ db, config }) });
console.log(`api listening on http://127.0.0.1:${String(port)}`);
