// T-010 tester additions: failure states and request hygiene, simulated with page.route.
import { expect, test } from '@playwright/test';
import { E2E_DEMO_PASSCODE } from './demo-env.js';

const envelope = (code: string, message: string) =>
  JSON.stringify({ ok: false, error: { code, message } });

async function fillForm(page: import('@playwright/test').Page, passcode: string) {
  await page.goto('/signin');
  await expect(
    page.getByLabel('Sign in as').locator('option', { hasText: 'Ana Ríos' }),
  ).toHaveCount(1);
  await page.getByLabel('Passcode').fill(passcode);
  await page.getByLabel('Sign in as').selectOption({ label: 'Ana Ríos' });
}

test('API down on sign-in → "Can\'t reach the server, try again", input kept', async ({ page }) => {
  await fillForm(page, 'keep-me');
  await page.route('**/api/session', (route) =>
    route.request().method() === 'POST' ? route.abort('connectionrefused') : route.fallback(),
  );
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText("Can't reach the server, try again");
  await expect(page.getByLabel('Passcode')).toHaveValue('keep-me');
  await expect(page.getByLabel('Sign in as')).toHaveValue(/.+/);
});

test('gateway 502 without envelope on sign-in → unreachable message', async ({ page }) => {
  await fillForm(page, 'keep-me');
  await page.route('**/api/session', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad gateway</h1>' })
      : route.fallback(),
  );
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText("Can't reach the server, try again");
});

test('API down while loading the picker → message + retry works', async ({ page }) => {
  let down = true;
  await page.route('**/api/demo/actors', (route) =>
    down ? route.abort('connectionrefused') : route.fallback(),
  );
  await page.goto('/signin');
  await expect(page.getByRole('alert')).toHaveText("Can't reach the server, try again");
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel('Passcode')).toBeVisible();
});

test('429 on sign-in → clear rate-limit message, input kept', async ({ page }) => {
  await fillForm(page, 'keep-me');
  await page.route('**/api/session', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: envelope('RATE_LIMITED', 'slow down'),
        })
      : route.fallback(),
  );
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Too many sign-in attempts');
  await expect(page.getByLabel('Passcode')).toHaveValue('keep-me');
});

test('browser requests: CSRF header on every non-GET, never in a URL or storage', async ({
  page,
}) => {
  const seen: { method: string; url: string; csrf: string | undefined }[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/'))
      seen.push({ method: r.method(), url: r.url(), csrf: r.headers()['x-cg-csrf'] });
  });
  await fillForm(page, E2E_DEMO_PASSCODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Signed in as Ana Ríos')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/signin$/);

  const writes = seen.filter((r) => r.method !== 'GET');
  expect(writes.map((w) => w.method)).toEqual(expect.arrayContaining(['POST', 'DELETE']));
  for (const w of writes) expect(w.csrf).toBe('1');
  for (const r of seen) expect(r.url).not.toContain(E2E_DEMO_PASSCODE);
  expect(page.url()).not.toContain(E2E_DEMO_PASSCODE);
  const stored = await page.evaluate('JSON.stringify({ ...localStorage, ...sessionStorage })');
  expect(String(stored)).not.toContain(E2E_DEMO_PASSCODE);
});

test('signing in 401 on session expiry in shell redirects to sign-in', async ({ page }) => {
  await fillForm(page, E2E_DEMO_PASSCODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Signed in as Ana Ríos')).toBeVisible();
  await page.context().clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByText('Signed in as')).toHaveCount(0);
});
