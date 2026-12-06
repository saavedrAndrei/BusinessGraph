import { serve } from '@hono/node-server';
import type { Hono } from 'hono';
import type { AddressInfo } from 'node:net';
import type { AppEnv } from './app.js';

export interface RunningServer {
  port: number;
  close: () => Promise<void>;
}

/** Starts the API on 127.0.0.1. Port 0 picks a free port (tests). */
export function start(opts: { port: number; app: Hono<AppEnv> }): Promise<RunningServer> {
  return new Promise((resolve) => {
    const server = serve(
      { fetch: opts.app.fetch, port: opts.port, hostname: '127.0.0.1' },
      (info: AddressInfo) => {
        resolve({
          port: info.port,
          close: () =>
            new Promise<void>((done, fail) => {
              server.close((err) => {
                if (err) fail(err);
                else done();
              });
            }),
        });
      },
    );
  });
}
