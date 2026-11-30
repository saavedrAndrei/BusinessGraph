import { Hono } from 'hono';
import { health } from '@cg/core';

export const app = new Hono();

app.get('/api/health', (c) => c.json(health()));
