// T-015 hosted smoke. Runs ONLY when BASE_URL is set (Andrei, against the deployed demo);
// CI never sets BASE_URL, so it is skipped there and in `scripts/verify.sh`.
// Run: BASE_URL=https://<project>.vercel.app SMOKE_PASSCODE=<passcode> npm run test:e2e -- smoke
// The passcode must never be persisted: list reporter only, trace/video/screenshot off
// (playwright.config.ts), and only boolean checks against it, so no failure message prints it.
import { expect, test, type Page } from '@playwright/test';

const BASE_URL = process.env['BASE_URL'];
const PASSCODE = process.env['SMOKE_PASSCODE'] ?? '';
const CSRF = { 'X-CG-CSRF': '1' };
const NAME = 'Kenji Sato'; // fictional C-07 person, same as editing.spec.ts

test.skip(!BASE_URL, 'hosted smoke: set BASE_URL (never in CI)');
test.describe.configure({ mode: 'serial' });

interface ApiItem {
  id: string;
  stage: string;
  version: number;
}

async function kenjiNowItem(page: Page): Promise<ApiItem | undefined> {
  const { projects } = (await (await page.request.get('/api/projects')).json()) as {
    projects: { id: string; name: string }[];
  };
  const harbor = projects.find((p) => p.name === 'Harbor Ops Rollout');
  const board = (await (
    await page.request.get(`/api/projects/${harbor?.id ?? ''}/board`)
  ).json()) as {
    lanes: { actor: { displayName: string }; items: Record<string, ApiItem[]> }[];
  };
  const lane = board.lanes.find((l) => l.actor.displayName === NAME);
  return lane
    ? Object.values(lane.items)
        .flat()
        .find((i) => i.stage === 'now')
    : undefined;
}

async function itemById(page: Page, id: string): Promise<ApiItem | undefined> {
  const { projects } = (await (await page.request.get('/api/projects')).json()) as {
    projects: { id: string }[];
  };
  for (const p of projects) {
    const board = (await (await page.request.get(`/api/projects/${p.id}/board`)).json()) as {
      lanes: { items: Record<string, ApiItem[]> }[];
    };
    const hit = board.lanes.flatMap((l) => Object.values(l.items).flat()).find((i) => i.id === id);
    if (hit) return hit;
  }
  return undefined;
}

const move = (page: Page, itemId: string, toStage: string, version: number) =>
  page.request.post('/api/actions/item.move', {
    headers: CSRF,
    data: { input: { itemId, toStage, version } },
  });

test('health is public and returns 200', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
});

test('GC-13 steps 1–2: no session → 401; a wrong passcode is rejected', async ({ request }) => {
  expect((await request.get('/api/session')).status()).toBe(401);
  // One wrong attempt only: well under the 10/10-min limit.
  const res = await request.post('/api/session', {
    headers: CSRF,
    data: {
      passcode: 'definitely-not-the-demo-passcode-0',
      actorId: '00000000-0000-7000-8000-000000000000',
    },
  });
  expect(res.status()).toBe(401);
  expect(res.headers()['set-cookie'] ?? '').not.toContain('cg_session=');
});

test('sign in, GC-01 owner move, restore, sign out clears the cookie', async ({ page }) => {
  expect(PASSCODE.length > 0, 'set SMOKE_PASSCODE').toBe(true);
  await page.goto('/signin');
  await page.getByLabel('Passcode').fill(PASSCODE);
  await page.getByLabel('Sign in as').selectOption({ label: NAME });
  const signInResponse = page.waitForResponse(
    (r) => r.url().endsWith('/api/session') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Sign in' }).click();
  const setCookie = (await (await signInResponse).allHeaders())['set-cookie'] ?? '';
  expect(/cg_session=/.test(setCookie)).toBe(true);
  expect(/;\s*Secure/i.test(setCookie)).toBe(true);
  expect(/;\s*HttpOnly/i.test(setCookie)).toBe(true);
  await expect(page.getByText(`Signed in as ${NAME}`)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Harbor Ops Rollout' })).toBeVisible();

  // GC-01: the owner moves their own item now → next, through the hosted API (pooled DB).
  const item = await kenjiNowItem(page);
  expect(item, 'C-07 seed: Kenji has one item in Now (run demo:reset first)').toBeDefined();
  if (!item) return;
  try {
    const res = await move(page, item.id, 'next', item.version);
    expect(res.status()).toBe(200);
    expect((await itemById(page, item.id))?.stage).toBe('next');
  } finally {
    // Move back using the current version, whatever the move above did.
    const current = await itemById(page, item.id);
    if (current && current.stage !== 'now') {
      expect((await move(page, item.id, 'now', current.version)).status()).toBe(200);
    }
  }

  // GC-13: sign out. Sessions are stateless, so assert the browser state, not cookie replay.
  expect((await page.request.delete('/api/session', { headers: CSRF })).status()).toBe(204);
  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.name === 'cg_session')).toBe(false);
  expect((await page.request.get('/api/session')).status()).toBe(401);
});

test('web bundle holds no secrets or connection strings', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1] ?? '');
  expect(assets.length > 0).toBe(true);
  const forbidden = [
    /postgres(ql)?:\/\//,
    /neon\.tech/,
    /DATABASE_URL/,
    /SESSION_SECRET/,
    /DEMO_PASSCODE/,
  ];
  for (const path of ['/', ...assets]) {
    const body = await (await request.get(path)).text();
    for (const re of forbidden) expect(re.test(body), `${path} matches ${String(re)}`).toBe(false);
    // Boolean only: a failure message must never print the passcode.
    expect(PASSCODE.length > 0 && body.includes(PASSCODE), `${path} contains the passcode`).toBe(
      false,
    );
  }
});
