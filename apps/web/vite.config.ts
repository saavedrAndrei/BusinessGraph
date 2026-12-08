import { defaultClientConditions, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The browser calls the API same-origin (`/api/...`), so the cg_session cookie stays
// first-party. Locally and in e2e, Vite forwards `/api` to the API on 127.0.0.1:8787.
const apiProxy = { '/api': { target: 'http://127.0.0.1:8787' } };

export default defineConfig({
  plugins: [react()],
  resolve: { conditions: ['@cg/source', ...defaultClientConditions] },
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  // No source maps in the production bundle (T-015); this is Vite's default, made explicit.
  build: { sourcemap: false },
});
