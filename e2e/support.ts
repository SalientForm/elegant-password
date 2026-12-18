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

/**
 * Opens the app and waits until it has started. Its page mounts after its domains load, which is after the load event
 * `goto` waits for, and then saves its settings: a test that wrote to the storage before that would be overwritten.
 */
export async function openApp(page: Page): Promise<void> {
  await page.goto('/');
  await settledPasswords(page);
}

/** Submits the draft from the bar at the foot of the page, and waits for the batch it makes. */
export async function submit(page: Page): Promise<string[]> {
  // The pointer rests where it last clicked: on this button, and once the bar has gone, on whatever is drawn under
  // it. A badge there shows its tip for as long as the pointer stays, and the tip can lie over the button when the
  // bar comes back. A person's pointer would be on its way here, so this one leaves the page's content first.
  await page.mouse.move(0, 0);
  await applyBar(page).getByRole('button', { name: 'Submit changes', exact: true }).click();
  await expect(applyBar(page)).toHaveCount(0);
  return settledPasswords(page);
}

export const openWhy = (page: Page, index = 0) => cards(page).nth(index).getByRole('button', { name: 'Why?', exact: true }).click();

export const SESSION_KEY = 'elegant-passwords:session:v1';
/** The round that marks a stored session as the one `crashOnRender` fails on: a count no session reaches by itself. */
export const CRASH_ROUND = 424242;
export const CRASH_MESSAGE = 'This render fails because the test says so';

/** Marks this tab's stored session as the one `crashOnRender` fails on. The record stays one the app reads back whole. */
export const markSessionToCrash = (page: Page) =>
  page.evaluate(([key, round]) => sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(key)!), round })), [SESSION_KEY, CRASH_ROUND] as const);

/**
 * From the next load on, drawing a figure throws while this tab's stored session is the marked one: a render error
 * that comes back on every reload and goes once the session is forgotten, with nothing wrong in the record itself.
 * `when` is which figures throw: every one ('load': the page fails as it is drawn), or only those written with no
 * decimals ('why': a card's difficulty table, so the page loads and fails when "Why?" is opened).
 */
export async function crashOnRender(page: Page, when: 'load' | 'why') {
  await page.addInitScript(
    ([key, round, message, wholeOnly]) => {
      const toFixed = Number.prototype.toFixed;
      Number.prototype.toFixed = function (digits?: number) {
        if ((!wholeOnly || digits === 0) && (sessionStorage.getItem(key) ?? '').includes(`"round":${round},`)) throw new Error(message);
        return toFixed.call(this, digits);
      };
    },
    [SESSION_KEY, CRASH_ROUND, CRASH_MESSAGE, when === 'why'] as const,
  );
}

/** Every check on every card is met: opens each card's "Why?" in turn. */
export async function everyCheckMet(page: Page) {
  for (const card of await cards(page).all()) {
    await card.getByRole('button', { name: 'Why?', exact: true }).click();
    await expect(card.locator('.checks li.met').first()).toBeVisible();
    await expect(card.locator('.checks li.unmet')).toHaveCount(0);
  }
}
