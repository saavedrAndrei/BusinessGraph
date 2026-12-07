// AC2: runtime code in apps/mcp talks to the API only. It imports no DB code, no API app code,
// and nothing outside apps/mcp/src by relative path. Test files are exempt (test harness).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcDir = fileURLToPath(new URL('.', import.meta.url));

const runtimeFiles = readdirSync(srcDir, { recursive: true, encoding: 'utf8' }).filter(
  (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('.test-helper.ts'),
);

const SPEC_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;

export function forbidden(spec: string): boolean {
  if (spec.startsWith('../') || spec.startsWith('/')) return true; // escapes apps/mcp/src
  if (/(^|\/)apps\/(api|web)(\/|$)/.test(spec) || spec.startsWith('@cg/api')) return true;
  if (spec.startsWith('@cg/core/')) return true; // only the pure-Zod root export is allowed
  if (/packages\/core/.test(spec)) return true;
  return /^(drizzle-orm|drizzle-kit|@electric-sql\/pglite|postgres|pg|hono)(\/|$)/.test(spec);
}

describe('no DB or API-app imports in apps/mcp runtime code', () => {
  it('the scan sees the runtime files', () => {
    expect(runtimeFiles).toEqual(expect.arrayContaining(['main.ts', 'server.ts', 'tools.ts']));
  });

  it('the rule catches the imports it must catch', () => {
    for (const bad of [
      '../../api/src/app.js',
      '../x.js',
      '@cg/core/db',
      '@cg/core/queries',
      'drizzle-orm/pg-core',
      '@electric-sql/pglite',
      'postgres',
      'hono',
    ]) {
      expect(forbidden(bad), bad).toBe(true);
    }
    for (const ok of ['./tools.js', '@cg/core', 'zod', '@modelcontextprotocol/sdk/types.js']) {
      expect(forbidden(ok), ok).toBe(false);
    }
  });

  it.each(runtimeFiles)('%s imports nothing forbidden', (file) => {
    const text = readFileSync(`${srcDir}/${file}`, 'utf8');
    const specs = [...text.matchAll(SPEC_RE)].map((m) => m[1] ?? '');
    expect(specs.filter(forbidden)).toEqual([]);
  });
});
