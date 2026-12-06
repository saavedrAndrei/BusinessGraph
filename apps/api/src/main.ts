import { createDb } from '@cg/core/db';
import { createApp } from './app.js';
import { loadAuthConfig } from './auth/config.js';
import { start } from './server.js';

const PORT = 8787;

// Fails closed: a missing DATABASE_URL or bad auth config crashes at startup.
const config = loadAuthConfig(process.env);
const { db } = await createDb({ url: process.env['DATABASE_URL'] });

const { port } = await start({ port: PORT, app: createApp({ db, config }) });
console.log(`api listening on http://127.0.0.1:${String(port)}`);
