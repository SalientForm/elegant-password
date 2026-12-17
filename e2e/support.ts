// What every browser spec shares: a `test` that fails on any console error, and the page's landmarks.

import { expect, test as base, type Page } from '@playwright/test';

export { expect };

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});

/** The applied settings as stored: one configuration, in `tep.yml`'s format. */
export const CONFIG_KEY = 'elegant-passwords:config:v1';
export const savedConfig = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), CONFIG_KEY);

export const cards = (page: Page) => page.locator('article.card');
export const passwords = (page: Page) => page.locator('article.card .password').allTextContents();
export const applyBar = (page: Page) => page.getByRole('region', { name: 'Unapplied changes' });

/** The passwords on screen once a batch has settled: made from the applied inputs, and no "Working…". */
export async function settledPasswords(page: Page): Promise<string[]> {
  await expect(cards(page).first()).toBeVisible();
  await expect(page.locator('.batch.stale')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Working' })).toHaveCount(0);
  return passwords(page);
}

/** Submits the draft from the bar at the foot of the page, and waits for the batch it makes. */
export async function submit(page: Page): Promise<string[]> {
  await applyBar(page).getByRole('button', { name: 'Submit changes', exact: true }).click();
  await expect(applyBar(page)).toHaveCount(0);
  return settledPasswords(page);
}

export const openWhy = (page: Page, index = 0) => cards(page).nth(index).getByRole('button', { name: 'Why?', exact: true }).click();

/** Every check on every card is met: opens each card's "Why?" in turn. */
export async function everyCheckMet(page: Page) {
  for (const card of await cards(page).all()) {
    await card.getByRole('button', { name: 'Why?', exact: true }).click();
    await expect(card.locator('.checks li.met').first()).toBeVisible();
    await expect(card.locator('.checks li.unmet')).toHaveCount(0);
  }
}
