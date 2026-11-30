import { expect, test } from '@playwright/test';

test('web root shows the placeholder page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Company Graph' })).toBeVisible();
});
