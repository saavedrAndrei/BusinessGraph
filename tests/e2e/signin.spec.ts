// T-010 sign-in, session and shell, against the real API seeded with the C-07 demo.
// GC-13 (UI part): 401 redirect → wrong passcode → sign in → shell → sign out → redirected.
import { expect, test, type Page } from '@playwright/test';
import { E2E_DEMO_PASSCODE } from './demo-env.js';

const NO_SUCH_PROJECT = '00000000-0000-7000-8000-000000000000';

async function sessionCookie(page: Page) {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === 'cg_session');
}

test('GC-13 UI: redirect, wrong passcode, sign in, shell, sign out', async ({ page }) => {
  // (1) No session: protected API calls are 401, and the app sends us to sign-in.
  const board = await page.request.get(`/api/projects/${NO_SUCH_PROJECT}/board`);
  expect(board.status()).toBe(401);
  expect(await board.json()).toMatchObject({ ok: false, error: { code: 'UNAUTHENTICATED' } });

  await page.goto('/');
  await expect(page).toHaveURL(/\/signin$/);
  const passcode = page.getByLabel('Passcode');
  const person = page.getByLabel('Sign in as');

  // The picker lists persons only (C-07: four Harbor people + Priya; never the Status Agent).
  await expect(person.locator('option', { hasText: 'Ana Ríos' })).toHaveCount(1);
  await expect(person.locator('option', { hasText: 'Status Agent' })).toHaveCount(0);

  // (2) Wrong passcode: message, input kept, focus on the error, no session cookie.
  await passcode.fill('not-the-passcode');
  await person.selectOption({ label: 'Ana Ríos' });
  await page.getByRole('button', { name: 'Sign in' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toHaveText('Wrong passcode');
  await expect(alert).toBeFocused();
  await expect(passcode).toHaveValue('not-the-passcode');
  expect(await sessionCookie(page)).toBeUndefined();

  // (3) Correct passcode: shell says who we are; the session is real on the API.
  await passcode.fill(E2E_DEMO_PASSCODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Signed in as Ana Ríos')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  // GC-13 step 3: "board shown". Ana is in one project, so its board opens directly (T-011).
  await expect(page.getByRole('heading', { level: 1, name: 'Harbor Ops Rollout' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Kenji Sato' })).toBeVisible();
  const cookie = await sessionCookie(page);
  expect(cookie?.httpOnly).toBe(true);
  const projects = await page.request.get('/api/projects');
  expect(projects.status()).toBe(200);
  const { projects: list } = (await projects.json()) as {
    projects: { id: string; name: string }[];
  };
  const harbor = list.find((p) => p.name === 'Harbor Ops Rollout');
  expect(harbor).toBeDefined();
  const harborBoard = `/api/projects/${harbor?.id ?? ''}/board`;
  expect((await page.request.get(harborBoard)).status()).toBe(200);

  // The passcode is never kept in browser storage.
  const stored = await page.evaluate('JSON.stringify({ ...localStorage, ...sessionStorage })');
  expect(String(stored)).not.toContain(E2E_DEMO_PASSCODE);

  // Reload keeps the session (checked with the API, not client state).
  await page.reload();
  await expect(page.getByText('Signed in as Ana Ríos')).toBeVisible();

  // (4) Sign out: back to sign-in, cookie gone, protected calls are 401 again.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByLabel('Passcode')).toBeVisible();
  expect(await sessionCookie(page)).toBeUndefined();
  expect((await page.request.get(harborBoard)).status()).toBe(401);
  expect((await page.request.get('/api/session')).status()).toBe(401);

  // Unauthenticated deep link redirects to sign-in.
  await page.goto('/');
  await expect(page).toHaveURL(/\/signin$/);
});

test('sign-in works with the keyboard only', async ({ page }) => {
  await page.goto('/signin');
  const person = page.getByLabel('Sign in as');
  await expect(person.locator('option', { hasText: 'Kenji Sato' })).toHaveCount(1);

  // Tab order: passcode → person → Sign in.
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Passcode')).toBeFocused();
  await page.keyboard.type('wrong-again');
  await page.keyboard.press('Tab');
  await expect(person).toBeFocused();
  await person.selectOption({ label: 'Kenji Sato' }); // native select; keyboard picks options
  // Tab to the button and press Enter. Enter on a focused <select> does not submit the
  // form on Linux Chromium (it does on macOS), so don't rely on it.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Wrong passcode');
  await expect(page.getByRole('alert')).toBeFocused();

  // Back to the passcode with Shift+Tab, fix it, submit with Enter.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByLabel('Passcode')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(E2E_DEMO_PASSCODE);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Signed in as Kenji Sato')).toBeVisible();

  // Sign out with the keyboard.
  const signOut = page.getByRole('button', { name: 'Sign out' });
  await signOut.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/signin$/);
});

test('sign-in and shell are usable at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/signin');
  await page.getByLabel('Passcode').fill(E2E_DEMO_PASSCODE);
  await page.getByLabel('Sign in as').selectOption({ label: 'Amara Okafor' });
  const submit = page.getByRole('button', { name: 'Sign in' });
  await expect(submit).toBeInViewport();
  await submit.click();

  const signOut = page.getByRole('button', { name: 'Sign out' });
  await expect(page.getByText('Signed in as Amara Okafor')).toBeInViewport();
  await expect(signOut).toBeInViewport();
  // No horizontal scrolling.
  // String expression: the e2e tsconfig has no DOM lib (it runs in the page, not in Node).
  const overflow = await page.evaluate(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await signOut.click();
  await expect(page).toHaveURL(/\/signin$/);
});
