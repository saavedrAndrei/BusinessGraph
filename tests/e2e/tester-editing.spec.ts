// T-012 tester probes. Runs in the `editing` project (name matches /editing\.spec\.ts/).
// Writes go to Ana's row only, so they never disturb editing.spec.ts (Kenji) running in parallel.
// Every item added here is removed in `finally`.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { E2E_DEMO_PASSCODE } from './demo-env.js';

const CSRF = { 'X-CG-CSRF': '1' };
const ANA = 'Ana Ríos';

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
const itemIn = (c: Locator, title: string) =>
  c.locator('li.item').filter({ has: c.page().getByText(title, { exact: true }) });
const addForm = (r: Locator) => r.getByRole('form', { name: 'Add an item' });

interface ApiItem {
  id: string;
  title: string;
  stage: string;
  version: number;
}
async function laneItems(page: Page, who: string): Promise<ApiItem[]> {
  const { projects } = (await (await page.request.get('/api/projects')).json()) as {
    projects: { id: string; name: string }[];
  };
  const harbor = projects.find((p) => p.name === 'Harbor Ops Rollout');
  const board = (await (
    await page.request.get(`/api/projects/${harbor?.id ?? ''}/board`)
  ).json()) as {
    lanes: { actor: { displayName: string }; items: Record<string, ApiItem[]> }[];
  };
  const lane = board.lanes.find((l) => l.actor.displayName === who);
  return lane ? Object.values(lane.items).flat() : [];
}
async function cleanup(page: Page, title: string) {
  for (const it of (await laneItems(page, ANA)).filter((i) => i.title === title)) {
    let version = it.version;
    if (it.stage === 'done') {
      const r = await page.request.post('/api/actions/item.move', {
        headers: CSRF,
        data: { input: { itemId: it.id, toStage: 'next', version } },
      });
      version = ((await r.json()) as { result: { item: ApiItem } }).result.item.version;
    }
    await page.request.post('/api/actions/item.delete', {
      headers: CSRF,
      data: { input: { itemId: it.id, version } },
    });
  }
}

test('Ana sees controls only in Ana’s row', async ({ page }) => {
  await signIn(page, ANA);
  await expect(addForm(row(page, ANA))).toBeVisible();
  for (const name of ['Kenji Sato', 'Amara Okafor', 'Lucas Weber']) {
    await expect(row(page, name).getByRole('button')).toHaveCount(0);
    await expect(row(page, name).getByRole('textbox')).toHaveCount(0);
    await expect(row(page, name).getByRole('form')).toHaveCount(0);
  }
});

test('double click on Add creates exactly one item (API count)', async ({ page }) => {
  const TITLE = 'Tester dblclick probe';
  await signIn(page, ANA);
  const form = addForm(row(page, ANA));
  await page.route('**/api/actions/item.create', async (route) => {
    await new Promise((r) => setTimeout(r, 400));
    await route.continue();
  });
  try {
    await form.getByLabel('New item title').fill(TITLE);
    await form.getByRole('button', { name: 'Add' }).dblclick({ force: true });
    await expect(itemIn(cell(row(page, ANA), 'Next'), TITLE)).toHaveCount(1);
    await page.waitForTimeout(600);
    expect((await laneItems(page, ANA)).filter((i) => i.title === TITLE)).toHaveLength(1);
  } finally {
    await page.unroute('**/api/actions/item.create');
    await cleanup(page, TITLE);
  }
});

test('move menu: Escape closes and refocuses; Tab closes; rename/delete show "updated just now"', async ({
  page,
}) => {
  const TITLE = 'Tester menu probe';
  await signIn(page, ANA);
  const ana = row(page, ANA);
  try {
    const form = addForm(ana);
    await form.getByLabel('New item title').fill(TITLE);
    await form.getByLabel('New item title').press('Enter');
    const item = itemIn(cell(ana, 'Next'), TITLE);
    await expect(item).toBeVisible();
    const trigger = item.getByRole('button', { name: `Move ${TITLE}` });
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Space');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('menu')).toHaveCount(0);

    // Keyboard move Next -> Done, then back via keyboard.
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Move to Now' })).toBeFocused(); // [Now, Done]
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Move to Done' })).toBeFocused();
    await page.keyboard.press('Enter');
    const done = itemIn(cell(ana, 'Done'), TITLE);
    await expect(done).toBeVisible();
    await expect(done.getByRole('button', { name: /^Delete / })).toHaveCount(0);
    await expect(ana.locator('.updated')).toHaveText('updated just now');
    await done.getByRole('button', { name: `Move ${TITLE}` }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Move to Next' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Move to Done' })).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(itemIn(cell(ana, 'Next'), TITLE)).toBeVisible();

    // Delete confirm, Escape cancels.
    const back = itemIn(cell(ana, 'Next'), TITLE);
    await back.getByRole('button', { name: `Delete ${TITLE}` }).click();
    await page.keyboard.press('Escape');
    await expect(back).toBeVisible();
    await back.getByRole('button', { name: `Delete ${TITLE}` }).click();
    await back.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(itemIn(cell(ana, 'Next'), TITLE)).toHaveCount(0);
    await expect(ana.locator('.updated')).toHaveText('updated just now');
  } finally {
    await cleanup(page, TITLE);
  }
});

test('409 on rename with a stale version refreshes and keeps a message', async ({ page }) => {
  const TITLE = 'Tester stale rename';
  await signIn(page, ANA);
  const ana = row(page, ANA);
  try {
    await addForm(ana).getByLabel('New item title').fill(TITLE);
    await addForm(ana).getByLabel('New item title').press('Enter');
    const item = itemIn(cell(ana, 'Next'), TITLE);
    await expect(item).toBeVisible();
    const it = (await laneItems(page, ANA)).find((i) => i.title === TITLE);
    const res = await page.request.post('/api/actions/item.move', {
      headers: CSRF,
      data: { input: { itemId: it?.id, toStage: 'now', version: it?.version } },
    });
    expect(res.status()).toBe(200);
    await item.getByRole('button', { name: `Rename ${TITLE}` }).click();
    await ana.getByLabel(`New title for ${TITLE}`).fill('Renamed stale');
    await ana.getByLabel(`New title for ${TITLE}`).press('Enter');
    await expect(ana.getByRole('alert')).toHaveText('This item changed, try again');
    await expect(itemIn(cell(ana, 'Now'), TITLE)).toBeVisible();
  } finally {
    await cleanup(page, TITLE);
  }
});

test('network failure on add keeps the input', async ({ page }) => {
  await signIn(page, ANA);
  await page.route('**/api/actions/item.create', (route) => route.abort('connectionrefused'));
  const form = addForm(row(page, ANA));
  await form.getByLabel('New item title').fill('Offline keep');
  await form.getByLabel('New item title').press('Enter');
  await expect(form.getByRole('alert')).toHaveText("Couldn't save, try again");
  await expect(form.getByLabel('New item title')).toHaveValue('Offline keep');
  await page.unroute('**/api/actions/item.create');
});

test('375 px: add, move and delete controls are usable by tap', async ({ page }) => {
  const TITLE = 'Tester mobile probe';
  await page.setViewportSize({ width: 375, height: 667 });
  await signIn(page, ANA);
  const ana = row(page, ANA);
  try {
    await addForm(ana).getByLabel('New item title').fill(TITLE);
    await addForm(ana).getByRole('button', { name: 'Add' }).click();
    const item = itemIn(cell(ana, 'Next'), TITLE);
    await expect(item).toBeVisible();
    await item.getByRole('button', { name: `Move ${TITLE}` }).click();
    const entry = page.getByRole('menuitem', { name: 'Move to Now' });
    await expect(entry).toBeVisible();
    const box = await entry.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true);
    await entry.click();
    const now = itemIn(cell(ana, 'Now'), TITLE);
    await expect(now).toBeVisible();
    await now.getByRole('button', { name: `Delete ${TITLE}` }).click();
    await now.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(itemIn(cell(ana, 'Now'), TITLE)).toHaveCount(0);
    const overflow = await page.evaluate(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    );
    expect(overflow).toBeLessThanOrEqual(0);
  } finally {
    await cleanup(page, TITLE);
  }
});
