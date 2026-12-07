// T-011 tester additions: filter round trip, tooltip exact date on focus, item order,
// AA contrast from computed styles, 375 px columns, probe created and cleaned up.
// Avoids global item counts: board.spec.ts adds a temporary probe in another worker.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { E2E_DEMO_PASSCODE } from './demo-env.js';

const CSRF = { 'X-CG-CSRF': '1' };

async function signIn(page: Page, name: string) {
  await page.goto('/signin');
  await page.getByLabel('Passcode').fill(E2E_DEMO_PASSCODE);
  await page.getByLabel('Sign in as').selectOption({ label: name });
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
}
// Browser-side (a string, so the e2e tsconfig needs no DOM lib): WCAG contrast ratio of an
// element's text colour against the first opaque background found up its ancestors.
interface Styled {
  parentElement: Styled | null;
}
declare const getComputedStyle: (e: Styled) => { color: string; backgroundColor: string };
function contrastOf(el: Styled): number {
  const parse = (c: string) => (c.match(/[0-9.]+/g) ?? []).map(Number);
  const lin = (v = 0) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  let bg = [255, 255, 255];
  for (let p: Styled | null = el; p; p = p.parentElement) {
    const c = parse(getComputedStyle(p).backgroundColor);
    if (c.length >= 3 && (c.length === 3 || (c[3] ?? 0) > 0.99)) {
      bg = c;
      break;
    }
  }
  const a = lum(parse(getComputedStyle(el).color));
  const b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const row = (page: Page, name: string) => page.getByRole('region', { name });
const cell = (r: Locator, stage: 'Done' | 'Now' | 'Next') => r.getByRole('group', { name: stage });
const filter = (page: Page, name: RegExp) => page.getByRole('radio', { name });

test('filter keeps all rows for each option, All restores everything', async ({ page }) => {
  await signIn(page, 'Ana Ríos');
  const kenjiTitles = page.getByRole('region', { name: 'Kenji Sato' }).locator('.item-title');
  await expect(kenjiTitles.first()).toBeVisible();
  const before = await kenjiTitles.allTextContents();
  expect(before.length).toBeGreaterThan(3);
  for (const f of [/^Phase 1/, /^Phase 2/]) {
    await filter(page, f).check();
    await expect(page.locator('section.lane')).toHaveCount(4);
    await expect(kenjiTitles).not.toHaveCount(before.length);
  }
  await filter(page, /^All$/).check();
  await expect(page.locator('section.lane')).toHaveCount(4);
  expect(await kenjiTitles.allTextContents()).toEqual(before);
});

test('items are in server position order and tooltip shows exact date on focus', async ({
  page,
}) => {
  await signIn(page, 'Ana Ríos');
  const done = cell(row(page, 'Kenji Sato'), 'Done');
  await expect(done.locator('.item-title')).toHaveText([
    'Ingest shipment feed',
    'Build data quality checks',
  ]);
  const when = done.locator('.when-text').first();
  await when.focus();
  const tip = done.getByRole('tooltip').first();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText(/^Done on \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
  await when.blur();
  await expect(tip).toBeHidden();
});

test('375 px: all three columns readable inside the viewport, AA contrast of Stale and chips', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await signIn(page, 'Ana Ríos');
  const lucas = row(page, 'Lucas Weber');
  for (const s of ['Done', 'Now', 'Next'] as const) {
    const box = await cell(lucas, s).boundingBox();
    expect(box).not.toBeNull();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 999) <= 375).toBe(true);
    await expect(cell(lucas, s)).toBeVisible();
  }
  const contrast = async (loc: Locator): Promise<number> => loc.evaluate(contrastOf);
  const stale = lucas.getByText('Stale', { exact: true });
  await expect(stale).toBeVisible();
  expect(await contrast(stale)).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page.locator('li.item .chip').first())).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page.locator('.updated').first())).toBeGreaterThanOrEqual(4.5);
  const overflow = await page.evaluate(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('probe with HTML renders literally everywhere on the page, and is gone after cleanup', async ({
  page,
  playwright,
  baseURL,
}) => {
  const title = 'Tester probe <i>italic</i> <img src=x onerror=alert(1)>';
  const api = await playwright.request.newContext({ baseURL: baseURL ?? '' });
  try {
    const actors = (await (await api.get('/api/demo/actors')).json()) as {
      actors: { id: string; displayName: string }[];
    };
    const session = await api.post('/api/session', {
      headers: CSRF,
      data: {
        passcode: E2E_DEMO_PASSCODE,
        actorId: actors.actors.find((a) => a.displayName === 'Priya Nair')?.id,
      },
    });
    expect(session.status()).toBe(204);
    const { projects } = (await (await api.get('/api/projects')).json()) as {
      projects: { id: string; name: string }[];
    };
    const pid = projects.find((p) => p.name === 'Internal Tools')?.id ?? '';
    const board = (await (await api.get(`/api/projects/${pid}/board`)).json()) as {
      phases: { id: string; ordinal: number }[];
      lanes: { lane: { id: string }; actor: { displayName: string } }[];
    };
    const created = await api.post('/api/actions/item.create', {
      headers: CSRF,
      data: {
        input: {
          laneId: board.lanes.find((l) => l.actor.displayName === 'Priya Nair')?.lane.id,
          phaseId: board.phases[0]?.id,
          title,
          stage: 'next',
        },
      },
    });
    expect(created.status()).toBe(200);
    const { result } = (await created.json()) as {
      result: { item: { id: string; version: number } };
    };
    try {
      // Priya's own project (hidden from the Harbor tests, so no cross-test interference).
      await signIn(page, 'Priya Nair');
      const probe = page.locator('.item-title', { hasText: 'Tester probe' });
      await expect(probe).toHaveText(title);
      await expect(probe.locator('i, img')).toHaveCount(0);
      await expect(page.locator('img')).toHaveCount(0);
    } finally {
      const del = await api.post('/api/actions/item.delete', {
        headers: CSRF,
        data: { input: { itemId: result.item.id, version: result.item.version } },
      });
      expect(del.status()).toBe(200);
      const after = await (await api.get(`/api/projects/${pid}/board`)).text();
      expect(after).not.toContain('Tester probe');
    }
  } finally {
    await api.dispose();
  }
});
