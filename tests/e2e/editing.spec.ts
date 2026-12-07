// T-012 owner editing through the UI against the real seeded API (GC-04, GC-06 UI).
// Isolation: these tests write to Harbor. They run in the `editing` Playwright project, which
// depends on the read-only project, so they start only after every read-only spec finished on
// the shared in-memory API (one API per `npm run test:e2e`, never reused). Tests here run
// serially and restore what they change in `finally` (added items removed, GC-06 item moved
// back to Done, renames undone) so a CI retry of the serial group starts from the seed.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { E2E_DEMO_PASSCODE } from './demo-env.js';

test.describe.configure({ mode: 'serial' });

const CSRF = { 'X-CG-CSRF': '1' };

async function signIn(page: Page, name: string) {
  await page.goto('/signin');
  await page.getByLabel('Passcode').fill(E2E_DEMO_PASSCODE);
  await page.getByLabel('Sign in as').selectOption({ label: name });
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Harbor Ops Rollout' })).toBeVisible();
}

const row = (page: Page, name: string) => page.getByRole('region', { name });
const cell = (r: Locator, stage: 'Done' | 'Now' | 'Next') => r.getByRole('group', { name: stage });
const titles = (c: Locator) => c.locator('.item-title');
const itemIn = (c: Locator, title: string) =>
  c.locator('li.item').filter({ has: c.page().getByText(title, { exact: true }) });
const addForm = (r: Locator) => r.getByRole('form', { name: 'Add an item' });

interface ApiItem {
  id: string;
  title: string;
  stage: string;
  version: number;
}

/** Kenji's items in Harbor, read with the page's own session (same cookie jar). */
async function kenjiItems(page: Page): Promise<ApiItem[]> {
  const { projects } = (await (await page.request.get('/api/projects')).json()) as {
    projects: { id: string; name: string }[];
  };
  const harbor = projects.find((p) => p.name === 'Harbor Ops Rollout');
  const board = (await (
    await page.request.get(`/api/projects/${harbor?.id ?? ''}/board`)
  ).json()) as {
    lanes: { actor: { displayName: string }; items: Record<string, ApiItem[]> }[];
  };
  const lane = board.lanes.find((l) => l.actor.displayName === 'Kenji Sato');
  return lane ? Object.values(lane.items).flat() : [];
}

async function act(page: Page, name: string, input: unknown) {
  const res = await page.request.post(`/api/actions/${name}`, { headers: CSRF, data: { input } });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { result: { item?: ApiItem } }).result;
}

/** Remove every Kenji item with this title (done items go back to next first). */
async function removeByTitle(page: Page, title: string) {
  for (const it of (await kenjiItems(page)).filter((i) => i.title === title)) {
    let version = it.version;
    if (it.stage === 'done') {
      version =
        (await act(page, 'item.move', { itemId: it.id, toStage: 'next', version })).item?.version ??
        version;
    }
    await act(page, 'item.delete', { itemId: it.id, version });
  }
}

test('controls appear only in the signed-in person’s own row', async ({ page }) => {
  await signIn(page, 'Kenji Sato');
  const kenji = row(page, 'Kenji Sato');
  await expect(addForm(kenji)).toBeVisible();
  await expect(kenji.getByRole('button', { name: /^Move / })).toHaveCount(4); // C-07: 2 done + 1 now + 1 next
  for (const name of ['Amara Okafor', 'Ana Ríos', 'Lucas Weber']) {
    await expect(row(page, name).getByRole('button')).toHaveCount(0);
    await expect(row(page, name).getByRole('textbox')).toHaveCount(0);
  }
});

test('GC-04: Kenji adds "Validate berth IDs" (P2, Next) and moves it Next → Now → Done', async ({
  page,
}) => {
  const TITLE = 'Validate berth IDs';
  await signIn(page, 'Kenji Sato');
  const kenji = row(page, 'Kenji Sato');
  try {
    const form = addForm(kenji);
    await form.getByLabel('New item title').fill(TITLE);
    await form.getByLabel('Phase').selectOption({ label: 'Phase 2: Operator app' });
    await form.getByLabel('Stage').selectOption({ label: 'Next' });
    await form.getByLabel('New item title').press('Enter');
    await expect(titles(cell(kenji, 'Next')).last()).toHaveText(TITLE);
    await expect(form.getByLabel('New item title')).toHaveValue('');
    await expect(kenji.locator('.updated')).toHaveText('updated just now');

    // Move by keyboard: Enter on the menu button opens it, arrows pick, Enter chooses.
    const moveBy = async (from: 'Next' | 'Now', to: 'Now' | 'Done') => {
      const trigger = itemIn(cell(kenji, from), TITLE).getByRole('button', { name: /^Move / });
      await trigger.focus();
      await page.keyboard.press('Enter');
      const menu = page.getByRole('menu');
      await expect(menu).toBeVisible();
      // Entries keep Next, Now, Done order without the current stage; the first has focus.
      const entries = menu.getByRole('menuitem');
      await expect(entries.first()).toBeFocused();
      if (to === 'Done') await page.keyboard.press('ArrowDown'); // from Now: [Next, Done]
      await expect(menu.getByRole('menuitem', { name: `Move to ${to}` })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(itemIn(cell(kenji, to), TITLE)).toBeVisible();
      await expect(itemIn(cell(kenji, from), TITLE)).toHaveCount(0);
      // Focus follows the moved item.
      await expect(itemIn(cell(kenji, to), TITLE)).toBeFocused();
    };
    await moveBy('Next', 'Now');
    await moveBy('Now', 'Done');

    const done = itemIn(cell(kenji, 'Done'), TITLE);
    await expect(done.locator('.when-text')).toHaveText('done just now');
    await expect(done.getByRole('button', { name: /^Delete / })).toHaveCount(0);
    await expect(kenji.locator('.updated')).toHaveText('updated just now');

    const id = (await kenjiItems(page)).find((i) => i.title === TITLE)?.id ?? '';
    const { events } = (await (await page.request.get(`/api/items/${id}/history`)).json()) as {
      events: { action: string; actorId: string }[];
    };
    expect(events.map((e) => e.action)).toEqual(['item.create', 'item.move', 'item.move']);
    expect(new Set(events.map((e) => e.actorId)).size).toBe(1);
  } finally {
    await removeByTitle(page, TITLE);
  }
});

test('GC-06: a done item has no delete control and can move back to Now', async ({ page }) => {
  const TITLE = 'Build data quality checks';
  await signIn(page, 'Kenji Sato');
  const kenji = row(page, 'Kenji Sato');
  const done = itemIn(cell(kenji, 'Done'), TITLE);
  await expect(done).toBeVisible();
  await expect(done.getByRole('button', { name: /^Delete / })).toHaveCount(0);
  await expect(done.getByRole('button', { name: `Rename ${TITLE}` })).toBeVisible();

  try {
    await done.getByRole('button', { name: `Move ${TITLE}` }).click();
    await page.getByRole('menuitem', { name: 'Move to Now' }).click();
    const now = itemIn(cell(kenji, 'Now'), TITLE);
    await expect(now).toBeVisible();
    await expect(itemIn(cell(kenji, 'Done'), TITLE)).toHaveCount(0);
    // Back in Now it can be deleted again (control offered), but we keep it.
    await expect(now.getByRole('button', { name: `Delete ${TITLE}` })).toBeVisible();

    const id = (await kenjiItems(page)).find((i) => i.title === TITLE)?.id ?? '';
    const { events } = (await (await page.request.get(`/api/items/${id}/history`)).json()) as {
      events: {
        action: string;
        payload: { before?: { stage?: string }; after?: { stage?: string } };
      }[];
    };
    const moves = events.filter((e) => e.action === 'item.move');
    expect(moves.map((e) => e.payload.after?.stage)).toEqual(
      expect.arrayContaining(['done', 'now']),
    );
    expect(moves.at(-1)?.payload).toMatchObject({
      before: { stage: 'done' },
      after: { stage: 'now' },
    });
  } finally {
    // Retry-safe: put the item back in Done so a rerun starts from the seeded state.
    const it = (await kenjiItems(page)).find((i) => i.title === TITLE);
    if (it && it.stage !== 'done') {
      await act(page, 'item.move', { itemId: it.id, toStage: 'done', version: it.version });
    }
  }
});

test('double submit (Enter twice, slow server) creates one item; delete asks first', async ({
  page,
}) => {
  const TITLE = 'Double submit probe';
  await signIn(page, 'Kenji Sato');
  const kenji = row(page, 'Kenji Sato');
  let posts = 0;
  await page.route('**/api/actions/item.create', async (route) => {
    posts += 1;
    await new Promise((r) => setTimeout(r, 500));
    await route.continue();
  });
  try {
    const input = addForm(kenji).getByLabel('New item title');
    await input.fill(TITLE);
    await input.press('Enter');
    await input.press('Enter');
    await addForm(kenji).getByRole('button', { name: 'Add' }).click({ force: true });
    await expect(titles(cell(kenji, 'Next')).filter({ hasText: TITLE })).toHaveCount(1);
    expect(posts).toBe(1);
    expect((await kenjiItems(page)).filter((i) => i.title === TITLE)).toHaveLength(1);

    // Delete: confirm step, Cancel keeps it, Confirm removes it.
    const item = itemIn(cell(kenji, 'Next'), TITLE);
    await item.getByRole('button', { name: `Delete ${TITLE}` }).click();
    await item.getByRole('button', { name: 'Cancel' }).click();
    await expect(item).toBeVisible();
    await expect(item.getByRole('button', { name: `Delete ${TITLE}` })).toBeFocused();
    await item.getByRole('button', { name: `Delete ${TITLE}` }).click();
    await expect(item.getByText(`Delete "${TITLE}"?`)).toBeVisible();
    await item.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(titles(cell(kenji, 'Next')).filter({ hasText: TITLE })).toHaveCount(0);
    await expect(addForm(kenji).getByLabel('New item title')).toBeFocused();
  } finally {
    await page.unroute('**/api/actions/item.create');
    await removeByTitle(page, TITLE);
  }
});

test('validation errors are inline and keep the typed text', async ({ page }) => {
  await signIn(page, 'Kenji Sato');
  const form = addForm(row(page, 'Kenji Sato'));
  const input = form.getByLabel('New item title');
  const long = 'x'.repeat(201);
  await input.fill(long);
  await input.press('Enter');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toHaveAccessibleDescription('Title must be 1–200 characters.');
  await expect(input).toHaveValue(long);
  await input.fill('   ');
  await form.getByRole('button', { name: 'Add' }).click();
  await expect(form.getByText('Title must be 1–200 characters.')).toBeVisible();
  await expect(input).toHaveValue('   ');
});

test('a server error keeps the input and says so', async ({ page }) => {
  await signIn(page, 'Kenji Sato');
  await page.route('**/api/actions/item.create', (route) =>
    route.fulfill({
      status: 500,
      json: { ok: false, error: { code: 'INTERNAL', message: 'Internal error' } },
    }),
  );
  const form = addForm(row(page, 'Kenji Sato'));
  await form.getByLabel('New item title').fill('Kept after a failure');
  await form.getByLabel('New item title').press('Enter');
  await expect(form.getByRole('alert')).toHaveText("Couldn't save, try again");
  await expect(form.getByLabel('New item title')).toHaveValue('Kept after a failure');
  await expect(form.getByRole('button', { name: 'Add' })).toBeEnabled();
  await page.unroute('**/api/actions/item.create');
});

test('409: a concurrent change refreshes the board and says "This item changed, try again"', async ({
  page,
}) => {
  const TITLE = 'Expose shipments API for operator app';
  const ELSEWHERE = 'Expose shipments API (changed elsewhere)';
  await signIn(page, 'Kenji Sato');
  const kenji = row(page, 'Kenji Sato');
  await expect(itemIn(cell(kenji, 'Next'), TITLE)).toBeVisible();
  const before = (await kenjiItems(page)).find((i) => i.title === TITLE);
  expect(before).toBeDefined();
  // A real concurrent change (another tab) through the API with the same session.
  const renamed = await act(page, 'item.rename', {
    itemId: before?.id,
    title: ELSEWHERE,
    version: before?.version,
  });
  try {
    await itemIn(cell(kenji, 'Next'), TITLE)
      .getByRole('button', { name: `Move ${TITLE}` })
      .click();
    await page.getByRole('menuitem', { name: 'Move to Now' }).click();
    await expect(kenji.getByRole('alert')).toHaveText('This item changed, try again');
    await expect(itemIn(cell(kenji, 'Next'), ELSEWHERE)).toBeVisible();
    await expect(itemIn(cell(kenji, 'Now'), ELSEWHERE)).toHaveCount(0);
    // Focus returns to the Move trigger after the failed move (not lost to <body>).
    await expect(
      itemIn(cell(kenji, 'Next'), ELSEWHERE).getByRole('button', { name: `Move ${ELSEWHERE}` }),
    ).toBeFocused();
  } finally {
    await act(page, 'item.rename', {
      itemId: before?.id,
      title: TITLE,
      version: renamed.item?.version,
    });
  }
});

test('rename inline: Escape cancels, Enter saves, focus returns to Rename', async ({ page }) => {
  const TITLE = 'Backfill 2025 shipments';
  const NEW = 'Backfill 2025 shipments (all ports)';
  await signIn(page, 'Kenji Sato');
  const now = cell(row(page, 'Kenji Sato'), 'Now');
  const renameBtn = (t: string) => itemIn(now, t).getByRole('button', { name: `Rename ${t}` });

  try {
    await renameBtn(TITLE).click();
    const field = now.getByLabel(`New title for ${TITLE}`);
    await expect(field).toBeFocused();
    await field.fill('Discard me');
    await field.press('Escape');
    await expect(itemIn(now, TITLE)).toBeVisible();
    await expect(titles(now).filter({ hasText: 'Discard me' })).toHaveCount(0);
    await expect(renameBtn(TITLE)).toBeFocused();

    await renameBtn(TITLE).click();
    await now.getByLabel(`New title for ${TITLE}`).fill(NEW);
    await now.getByLabel(`New title for ${TITLE}`).press('Enter');
    await expect(itemIn(now, NEW)).toBeVisible();
    await expect(itemIn(now, TITLE)).toHaveCount(0);
    await expect(renameBtn(NEW)).toBeFocused();

    await renameBtn(NEW).click();
    await now.getByLabel(`New title for ${NEW}`).fill(TITLE);
    await now.getByLabel(`New title for ${NEW}`).press('Enter');
    await expect(itemIn(now, TITLE)).toBeVisible();
  } finally {
    // Retry-safe: restore the seeded title if the test stopped half way.
    const it = (await kenjiItems(page)).find((i) => i.title === NEW);
    if (it) await act(page, 'item.rename', { itemId: it.id, title: TITLE, version: it.version });
  }
});

test('375 px: own-row controls fit without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await signIn(page, 'Kenji Sato');
  await expect(addForm(row(page, 'Kenji Sato'))).toBeVisible();
  const overflow = await page.evaluate(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
