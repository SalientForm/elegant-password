// Everything around the Options form, the suggestion cards and the Testing column (those have specs of their own):
// the header and the three pages, the Scoring and Fun pages in full, accessibility and the keyboard, what happens
// when something fails, the network and the browser's storage, the columns at each width, and the phone bar.
// smoke.spec.ts and mobile.spec.ts cover the main journeys and the layout; nothing here repeats them.
//
// Where the app states a figure twice (the Scoring page's tables against the Options form, the cards and the typing
// test; the rebuild prompt against the page it describes), the two are read from the live page and compared. The
// literals pinned here are the app's own constants, so a change to one fails a test.

import { chromium, type Locator, type Page } from '@playwright/test';
import { applyBar, cards, CONFIG_KEY, CRASH_MESSAGE, CRASH_ROUND, crashOnRender, expect, markSessionToCrash, openWhy, passwords, savedConfig, settledPasswords, submit, test as base } from './support';

/**
 * support.ts fails a test on any console error. The tests of failure handling cause some on purpose (a page whose
 * code cannot load, a render error, a request the Content-Security-Policy blocks): they name the errors they
 * expect with `test.use({ expectedErrors })`, and only those are taken out before the shared check runs. Any other
 * console error still fails the test, and so does every console error in a test that names none.
 */
const test = base.extend<{ expectedErrors: RegExp | undefined }>({
  expectedErrors: [undefined, { option: true }],
  // Still an automatic fixture, as in support.ts: an override keeps that.
  consoleErrors: async ({ consoleErrors, expectedErrors }, use) => {
    await use(consoleErrors);
    if (!expectedErrors) return;
    const unexpected = consoleErrors.filter((error) => !expectedErrors.test(error));
    consoleErrors.splice(0, consoleErrors.length, ...unexpected);
  },
});

const TITLE = '7he Eleg@nt Pa$$word!';
const PAGES = ['Passwords', 'Scoring', 'Fun'] as const;
type PageName = (typeof PAGES)[number];
/** A heading only that page shows. */
const HEADING: Record<PageName, string> = { Passwords: 'Suggestions', Scoring: 'Difficulty, 0 to 100', Fun: 'Rebuild this app from two prompts' };
const MODES = ['Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick'] as const;
type Mode = (typeof MODES)[number];
const LEVELS = ['Effortless', 'Easy', 'Moderate', 'Demanding', 'Hard'];
/** Everything the app keeps in the browser: four keys in localStorage and the session in sessionStorage. */
const STORED = {
  local: [CONFIG_KEY, 'elegant-passwords:count:v1', 'elegant-passwords:selected:v1', 'elegant-passwords:sort:v1'],
  session: 'elegant-passwords:session:v1',
};
const COPY_FAILED = 'Could not copy. The text is selected: copy it from the selection.';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Pages' });
const pageLink = (page: Page, name: PageName) => nav(page).getByRole('link', { name, exact: true });
/** The Passwords page: the main landmark while it shows, mounted and hidden behind the other two pages. */
const main = (page: Page) => page.locator('main.columns');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** That page is the one on screen, marked current, and the other two are not showing. */
async function showing(page: Page, name: PageName) {
  await expect(page.getByRole('heading', { name: HEADING[name], exact: true })).toBeVisible();
  await expect(pageLink(page, name)).toHaveAttribute('aria-current', 'page');
  for (const other of PAGES) if (other !== name) await expect(page.getByRole('heading', { name: HEADING[other], exact: true })).toBeHidden();
}

async function visit(page: Page, name: PageName) {
  await pageLink(page, name).click();
  await showing(page, name);
}

/** Opens the Passwords page and returns its first batch. */
async function start(page: Page): Promise<string[]> {
  await page.goto('/');
  return settledPasswords(page);
}

/** An element's text with every run of white space as one space. */
const textOf = async (locator: Locator) => ((await locator.textContent()) ?? '').replace(/\s+/g, ' ').trim();
/** The numbers a sentence of the app states, by the groups of `pattern`. */
const numbersIn = (text: string, pattern: RegExp): number[] => (pattern.exec(text) ?? []).slice(1).map(Number);
const headOf = (table: Locator) => table.locator('thead th').allTextContents();
/** A table's body as rows of cell text. */
const rowsOf = (table: Locator) =>
  table.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [...(row as HTMLTableRowElement).cells].map((cell) => (cell.textContent ?? '').trim())));

// ---------- the Scoring page ----------

/** The Scoring page: the main landmark while it shows. */
const scoring = (page: Page) => page.locator('main.scoring');
const rubricTable = (page: Page) => scoring(page).getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Weight', exact: true }) });
const rubricModes = (page: Page) => scoring(page).getByRole('group', { name: 'Typing mode', exact: true });

interface Criterion {
  name: string;
  measures: string;
  weight: number;
  levels: string[];
}

/** The rubric the Scoring page shows for a typing mode, and the line that describes the mode. */
async function rubricFor(page: Page, mode: Mode): Promise<{ hint: string; criteria: Criterion[] }> {
  const toggle = rubricModes(page).getByRole('button', { name: mode, exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const criteria = await rubricTable(page)
    .locator('tbody tr')
    .evaluateAll((rows) =>
      rows.map((row) => {
        const cells = [...(row as HTMLTableRowElement).cells];
        return {
          name: cells[0]?.querySelector('strong')?.textContent ?? '',
          measures: cells[0]?.querySelector('small')?.textContent ?? '',
          weight: Number(cells[1]?.textContent),
          levels: cells.slice(2).map((cell) => cell.textContent ?? ''),
        };
      }),
    );
  return { hint: await textOf(rubricModes(page).locator('xpath=following-sibling::p[1]')), criteria };
}

/** The "Options by mode" table as shown: its head, its rows, and the footnotes for options a mode cannot use. */
async function optionsByMode(page: Page) {
  const table = page.getByRole('table', { name: 'Options by mode', exact: true });
  await expect(table).toBeVisible();
  return { head: await headOf(table), rows: await rowsOf(table), footnotes: await table.locator('xpath=following::ol[1]/li').allTextContents() };
}

/** Checks one row of the "Options by mode" table against the Options form: `value` is what the table says the mode sets. */
async function expectOption(page: Page, option: string, value: string, footnotes: string[], mode: Mode) {
  const where = `${mode}: ${option}`;
  const pressedIn = (group: string) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { pressed: true });
  // Three choices of the Style group are a row of buttons beside a plain label, with no group of their own.
  const pressedBeside = (label: string) => page.locator(`span.field-label:text-is("${label}") + .segmented`).getByRole('button', { pressed: true });
  const ticked = async (box: Locator) => {
    const unused = /^— (\d+)$/.exec(value);
    if (unused) {
      // The mode cannot use the option: it is locked, and the footnote's reason stands beside it.
      await expect(box, where).toBeDisabled();
      await expect(page.getByText(footnotes[Number(unused[1]) - 1] ?? 'a footnote the table does not have', { exact: true }), where).toBeVisible();
      return;
    }
    expect(['On', 'Off'], where).toContain(value);
    await expect(box, where).toBeEnabled();
    await expect(box, where).toBeChecked({ checked: value === 'On' });
  };
  switch (option) {
    case 'Strength target': {
      const [, bits = 'no figure', preset = 'no name'] = /^(\d+) bits \((.+)\)$/.exec(value) ?? [];
      await expect(page.getByRole('spinbutton', { name: 'Strength target in bits', exact: true }), where).toHaveValue(bits);
      await expect(pressedIn('Strength').locator('strong'), where).toHaveText(preset);
      break;
    }
    case 'Shortest that meets the target':
    case 'Avoid pinky stretches':
    case 'Keep Shift within reach':
    case 'Ease awkward words with deliberate swaps':
      await ticked(page.getByRole('checkbox', { name: option }));
      break;
    case 'Include a number':
      await ticked(page.getByRole('checkbox', { name: /^Include a number/ }));
      break;
    case 'Glue':
      await ticked(page.getByRole('checkbox', { name: /^Glue / }));
      break;
    case 'Typing comfort':
      await expect(pressedIn('Typing comfort'), where).toHaveText(value);
      break;
    case 'Separator':
      // "Space if allowed, else Auto": these tests keep the Typical site rules, which allow spaces, unless they say otherwise.
      await expect(pressedIn('Separator between words'), where).toHaveText(value === 'Space if allowed, else Auto' ? 'Space' : value);
      break;
    case 'Minimum swaps':
      await expect(pressedIn('Minimum swaps'), where).toHaveText(value);
      break;
    case 'Capital initials':
    case 'Two-letter words':
    case 'Made-up nouns':
      await expect(pressedBeside(option), where).toHaveText(value);
      break;
    default:
      throw new Error(`The "Options by mode" table has a row this test does not check: ${option}`);
  }
}

// ---------- the typing test, used to score a known password ----------

const testing = (page: Page) => page.getByRole('region', { name: 'Test a password' });
type Reading = 'Strength' | 'Raw' | 'Difficulty' | 'Memorability';
/** A score badge: an image whose name is the whole reading. */
const badge = (scope: Locator, kind: Reading) => scope.getByRole('img', { name: new RegExp(`^${kind} `) });
/** zxcvbn's badge: "zxcvbn: checking…" until the library has loaded, then one of its four words. */
const zxcvbnBadge = (scope: Locator) => scope.getByRole('img', { name: /^zxcvbn: / });
const ZXCVBN_WORD = /^zxcvbn (very weak|weak|good|strong)$/;
/** A badge's colour is its band: high is green, mid yellow, low red, none no colour. */
const band = (name: 'high' | 'mid' | 'low' | 'none') => new RegExp(`(^|\\s)band-${name}(\\s|$)`);

/** Makes `password` the one under test (with a hint when given) and returns the result, badges and all. Scores come from the password and hint alone, so they never change. */
async function underTest(page: Page, password: string, hint?: string): Promise<Locator> {
  const result = testing(page).getByRole('status');
  if (await result.count()) {
    await result.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(result).toHaveCount(0);
  }
  const field = testing(page).getByLabel('Typing test', { exact: true });
  await field.fill(password);
  await field.press('Enter');
  await expect(result.getByText(password, { exact: true })).toBeVisible();
  if (hint !== undefined) await result.getByLabel('Hint for the password under test', { exact: true }).fill(hint);
  return result;
}

// ---------- the Fun page ----------

const PROMPTS = {
  app: { tab: '1. The web app', title: 'Build "Elegant Passwords"', file: 'elegant-passwords-spec.md' },
  cli: { tab: '2. The command line', title: 'Build "tep", the Elegant Passwords command line', file: 'tep-cli-spec.md' },
} as const;
type PromptId = keyof typeof PROMPTS;
const promptTab = (page: Page, id: PromptId) => page.getByRole('tablist', { name: 'Prompts' }).getByRole('tab', { name: PROMPTS[id].tab, exact: true });
/** The panel of the chosen prompt: the other one is hidden. */
const promptPanel = (page: Page) => page.getByRole('tabpanel');
/** The prompt rendered as a document. */
const prose = (page: Page) => promptPanel(page).locator('.prose');
/** A prompt is drawn one heading level under the page's title: its "#" title at level 2, its "##" sections at 3, their "###" parts at 4. */
const PROMPT_LEVEL = { title: 2, section: 3, part: 4 } as const;
/** The Copy button's message: empty (and not displayed) until a copy succeeds or fails. */
const copyStatus = (scope: Locator) => scope.getByRole('status', { includeHidden: true });

async function openFun(page: Page) {
  await page.goto('/#/fun');
  await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.title })).toHaveText(PROMPTS.app.title);
}

/** Presses "Download .md" and reads the file it saves. */
async function downloadMarkdown(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), promptPanel(page).getByRole('button', { name: 'Download .md', exact: true }).click()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  return { name: download.suggestedFilename(), bytes: Buffer.concat(chunks) };
}

/** Makes the clipboard refuse, as it does outside a secure context or when the page is not focused. */
const refuseClipboard = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new DOMException('refused by the test', 'NotAllowedError')) });
  });

// ---------- columns ----------

type Column = 'options' | 'suggestions' | 'list';
const column = (page: Page, id: Column) => page.locator(`#section-panel-${id}`);
/** The buttons that shrunken columns have become, left to right. */
const strips = (page: Page) => page.locator('main > .strip > button');
const strip = (page: Page, name: string) => page.getByRole('button', { name, exact: true, expanded: false });
const resize = (page: Page, width: number, height = 720) => page.setViewportSize({ width, height });

/** Makes the engine's next draw of random numbers hold the thread for `ms`, once: its work then takes that long. */
const stallOnce = (page: Page, ms: number) =>
  page.evaluate((hold) => {
    const original = crypto.getRandomValues.bind(crypto);
    let stalled = false;
    Object.defineProperty(crypto, 'getRandomValues', {
      configurable: true,
      value: (array: never) => {
        if (!stalled) {
          stalled = true;
          const end = Date.now() + hold;
          while (Date.now() < end) {
            // hold the thread
          }
        }
        return original(array);
      },
    });
  }, ms);

test.describe('Header and document', () => {
  test('the header shows the title, the tagline, the credit and the licence link on every page', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    const header = page.getByRole('banner');
    for (const name of PAGES) {
      await visit(page, name);
      await expect(header.getByRole('heading', { level: 1 })).toHaveText(TITLE);
      await expect(header.getByText('Passwords that read like a sentence, sit comfortably under your fingers, and are still hard to guess.', { exact: true })).toBeVisible();
      await expect(header.getByText('brought to you by SalientForm', { exact: true })).toBeVisible();
      const licence = header.getByRole('link', { name: 'MIT License', exact: true });
      await expect(licence).toHaveAttribute('href', 'https://github.com/SalientForm/elegant-password/blob/main/LICENSE');
      await expect(licence).toHaveAttribute('target', '_blank');
      await expect(licence).toHaveAttribute('rel', 'noreferrer');
    }
  });

  test('the document has its title, language and meta tags, and the title is the same on every page', { tag: '@feature:passwords' }, async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Elegant Passwords');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await page.evaluate(() => document.characterSet)).toBe('UTF-8');
    const meta = (name: string) => page.locator(`head > meta[name="${name}"]`);
    await expect(meta('description')).toHaveAttribute('content', 'Passwords that read like a sentence, are fast to type and hard to guess. Generated in your browser; nothing is sent anywhere.');
    await expect(meta('viewport')).toHaveAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
    await expect(meta('color-scheme')).toHaveAttribute('content', 'light dark');
    await expect(meta('referrer')).toHaveAttribute('content', 'no-referrer');
    for (const name of ['Scoring', 'Fun'] as const) {
      await visit(page, name);
      await expect(page).toHaveTitle('Elegant Passwords');
    }
  });

  test('dark mode is the dark class on the root, set from the OS setting before the body is parsed and kept in step with it', { tag: '@feature:passwords' }, async ({ page }) => {
    // The class as it stood when <body> arrived: set by then, it was set before anything was painted.
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        if (!document.body) return;
        (window as unknown as { classAtBody: string }).classAtBody = document.documentElement.className;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    const root = page.locator('html');
    const look = () => page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return { scheme: style.colorScheme, bg: style.getPropertyValue('--bg').trim() };
    });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    expect(await page.evaluate(() => (window as unknown as { classAtBody: string }).classAtBody)).toBe('dark');
    await expect(root).toHaveClass('dark');
    expect(await look()).toEqual({ scheme: 'dark', bg: '#15171a' });
    // The OS changes while the page is open: the page follows, with nothing to press.
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(root).not.toHaveClass(/dark/);
    expect(await look()).toEqual({ scheme: 'light', bg: '#f6f4ef' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(root).toHaveClass('dark');
    // And a light OS loads light: no class at all.
    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    expect(await page.evaluate(() => (window as unknown as { classAtBody: string }).classAtBody)).toBe('');
    await expect(root).not.toHaveClass(/dark/);
  });
});

test.describe('Pages and routing', () => {
  test('the three page links carry their hashes, and only the open page is marked current', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await expect(nav(page).getByRole('link')).toHaveText([...PAGES]);
    expect(await nav(page).getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual(['#/', '#/scoring', '#/fun']);
    // With no hash at all the Passwords page is the one open.
    await expect(nav(page).locator('[aria-current]')).toHaveText(['Passwords']);
    for (const [name, hash] of [['Scoring', /#\/scoring$/], ['Fun', /#\/fun$/], ['Passwords', /#\/$/]] as const) {
      await visit(page, name);
      await expect(page).toHaveURL(hash);
      await expect(nav(page).locator('[aria-current]')).toHaveText([name]);
      await expect(nav(page).locator('[aria-current]')).toHaveAttribute('aria-current', 'page');
    }
  });

  test('a link straight to the Scoring or the Fun page opens that page, and a reload stays on it', { tag: ['@feature:scoring', '@feature:fun'] }, async ({ page }) => {
    for (const [name, hash] of [['Scoring', '/#/scoring'], ['Fun', '/#/fun']] as const) {
      await page.goto('about:blank'); // so each is a fresh load, not a change of hash
      await page.goto(hash);
      await showing(page, name);
      await expect(main(page)).toBeHidden(); // the Passwords page is there, behind
      await page.reload();
      await showing(page, name);
      await expect(page).toHaveURL(new RegExp(`${hash.slice(1)}$`));
    }
  });

  test('an unknown or misspelt hash opens the Passwords page', { tag: '@feature:passwords' }, async ({ page }) => {
    // Loaded with one: the Passwords page, and its batch.
    await page.goto('/#/nope');
    await showing(page, 'Passwords');
    await settledPasswords(page);
    // And arriving at one from another page: only the exact hashes "#/scoring" and "#/fun" are pages.
    for (const hash of ['#scoring', '#/scoring/', '#/Scoring', '#/fun?tab=cli', '#/scoring#rubric', '#']) {
      await page.goto('/#/scoring');
      await showing(page, 'Scoring');
      await page.goto(`/${hash}`);
      await showing(page, 'Passwords');
    }
  });

  test('Back and Forward move through the pages visited', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await visit(page, 'Scoring');
    await visit(page, 'Fun');
    await page.goBack();
    await showing(page, 'Scoring');
    await page.goBack();
    await showing(page, 'Passwords');
    await page.goForward();
    await showing(page, 'Scoring');
    await page.goForward();
    await showing(page, 'Fun');
    await expect(page).toHaveURL(/#\/fun$/);
  });

  test('the Scoring and Fun pages fetch their code on the first visit only, behind the loading animation', { tag: ['@feature:scoring', '@feature:fun'] }, async ({ page }) => {
    await start(page);
    await expect(zxcvbnBadge(cards(page).first())).toHaveText(ZXCVBN_WORD); // the zxcvbn library is in: no script is still on its way
    const scripts: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(request.url());
    });
    // Hold every script back, so the moment between asking for a page and having its code can be seen.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() === 'script') await held;
      await route.continue();
    });
    await pageLink(page, 'Scoring').click();
    await expect(page.getByText('Loading…', { exact: true })).toHaveCount(1); // for those who cannot see the animation
    await expect(page.locator('#loader')).toBeVisible();
    await expect(pageLink(page, 'Scoring')).toHaveAttribute('aria-current', 'page');
    await expect(main(page)).toBeHidden();
    expect(scripts.length, 'the Scoring page asks for its code').toBeGreaterThan(0);
    release();
    await showing(page, 'Scoring');
    await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0);
    await expect(page.locator('#loader')).toBeHidden();
    const afterScoring = scripts.length;
    await visit(page, 'Fun');
    await expect(prose(page)).toBeVisible();
    expect(scripts.length, 'the Fun page asks for its own').toBeGreaterThan(afterScoring);
    await page.unrouteAll({ behavior: 'wait' });
    // Every later visit uses what was fetched.
    const fetched = scripts.length;
    for (const name of ['Passwords', 'Scoring', 'Fun', 'Scoring'] as const) await visit(page, name);
    expect(scripts.length).toBe(fetched);
  });

  test.describe('while the app loads', () => {
    const loader = (page: Page) => page.locator('#loader');
    const opacity = (page: Page) => loader(page).evaluate((el) => Number(getComputedStyle(el).opacity));
    /** Holds every script that `which` matches until the returned function is called. */
    const hold = async (page: Page, which: RegExp) => {
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(which, async (route) => {
        if (route.request().resourceType() === 'script') await held;
        await route.continue();
      });
      return release;
    };

    test('the animation shows before any script has run, then goes on unbroken under the layout until the passwords are there', { tag: '@feature:passwords' }, async ({ page }) => {
      // The passwords' page: its code or its data, a chunk when built, a module in dev. The app's first file is the rest.
      const releasePage = await hold(page, /\/(PasswordsPage|common-passwords)[-.]/);
      const releaseApp = await hold(page, /\/(index-[\w-]+\.js|src\/main\.tsx)/);
      await page.goto('/', { waitUntil: 'commit' });
      await expect.poll(() => opacity(page)).toBe(1);
      await expect(page.getByRole('banner')).toHaveCount(0);
      const before = await loader(page).evaluate((el) => {
        (el as HTMLElement & { seen?: boolean }).seen = true;
        return { box: JSON.stringify(el.getBoundingClientRect()), time: Number(el.getAnimations()[0]!.currentTime) };
      });

      releaseApp();
      await expect(page.getByRole('banner')).toBeVisible();
      await expect(pageLink(page, 'Passwords')).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toHaveCount(1);
      const during = await loader(page).evaluate((el) => ({ seen: (el as HTMLElement & { seen?: boolean }).seen, box: JSON.stringify(el.getBoundingClientRect()), time: Number(el.getAnimations()[0]!.currentTime), opacity: getComputedStyle(el).opacity }));
      expect(during).toMatchObject({ seen: true, box: before.box, opacity: '1' });
      expect(during.time, 'the same run of the animation, not a new one').toBeGreaterThanOrEqual(before.time);
      await expect(cards(page)).toHaveCount(0);

      releasePage();
      await settledPasswords(page);
      await expect(loader(page)).toBeHidden();
      await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0);
      await page.unrouteAll({ behavior: 'wait' });
    });

    test('the animation waits a moment before it appears, so a quick load shows none of it, and keeps still for those who ask for less motion', { tag: '@feature:passwords' }, async ({ page }) => {
      await start(page);
      const look = () => loader(page).evaluate((el) => {
        (el as HTMLElement).hidden = false;
        const own = getComputedStyle(el);
        const dot = getComputedStyle(el.firstElementChild!);
        const out = { delay: own.animationDelay, opacity: own.opacity, dots: dot.animationName };
        (el as HTMLElement).hidden = true;
        return out;
      });
      expect(await look()).toEqual({ delay: '0.2s', opacity: '0', dots: 'loader-press' });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await look()).toEqual({ delay: '0.2s', opacity: '0', dots: 'none' });
    });
  });

  test('each page loads its own part of the configuration library: the Passwords page none of the Scoring or Fun page\'s words, each of those its own on the first visit', { tag: ['@feature:scoring', '@feature:fun'] }, async ({ page }) => {
    // A domain of the catalogue is a chunk of its own when built (assets/prompts-<hash>.js), a JSON module in dev.
    const domain = (name: string) => new RegExp(`/${name}(?:-[\\w-]+\\.js|\\.json\\?import)$`);
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname + new URL(request.url()).search));
    const loaded = (name: string) => asked.some((url) => domain(name).test(url));
    await start(page);
    await expect(zxcvbnBadge(cards(page).first())).toHaveText(ZXCVBN_WORD); // nothing else is on its way
    expect(loaded('common-passwords'), 'the Passwords page checks every password against the common ones').toBe(true);
    expect(loaded('scoring-page')).toBe(false);
    expect(loaded('prompts')).toBe(false);
    expect(loaded('cli')).toBe(false);
    await visit(page, 'Scoring');
    expect(loaded('scoring-page')).toBe(true);
    expect(loaded('prompts')).toBe(false);
    await visit(page, 'Fun');
    await expect(prose(page)).toBeVisible();
    expect(loaded('prompts')).toBe(true);
    expect(loaded('cli')).toBe(true);
    // Straight to the Fun page: its words and the Passwords page's behind it, never the Scoring page's.
    asked.length = 0;
    await page.goto('about:blank');
    await page.goto('/#/fun');
    await showing(page, 'Fun');
    await expect(prose(page)).toBeVisible();
    expect(['prompts', 'cli', 'common-passwords'].filter((name) => !loaded(name))).toEqual([]);
    expect(loaded('scoring-page')).toBe(false);
  });

  test('the Passwords page stays as it was left behind the other pages: a draft, an open Why, a half-typed sentence and the typing test', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await start(page);
    const result = await underTest(page, 'Sleepy;otters');
    const field = testing(page).getByLabel('Typing test', { exact: true });
    await field.fill('Sleepy;ot'); // half a second run, not entered
    await openWhy(page);
    await button(page, 'Strict').click();
    const sentence = page.getByRole('textbox', { name: 'Sentence', exact: true });
    await sentence.fill('quiet harbours keep old boats'); // typed, not submitted
    await expect(applyBar(page)).toBeVisible();

    for (const name of ['Scoring', 'Fun'] as const) {
      await visit(page, name);
      await expect(main(page)).toBeAttached();
      await expect(main(page)).toBeHidden();
      await expect(applyBar(page)).toBeHidden(); // the bar belongs to the Passwords page: it does not float over the others
    }

    await visit(page, 'Passwords');
    await expect(applyBar(page)).toBeVisible();
    await expect(button(page, 'Strict')).toHaveAttribute('aria-pressed', 'true');
    await expect(sentence).toHaveValue('quiet harbours keep old boats');
    await expect(cards(page).first().getByRole('button', { name: 'Hide why', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(cards(page).first().getByRole('heading', { name: 'Fast to type', exact: true })).toBeVisible();
    await expect(field).toHaveValue('Sleepy;ot');
    await expect(result.getByText('Sleepy;otters', { exact: true })).toBeVisible();
    await expect(result.getByText('Typed correctly', { exact: true })).toBeVisible();
    expect(await passwords(page)).toEqual(before);
  });

  test('keys do nothing to the Passwords page while another page shows: Escape discards nothing and Enter submits nothing', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await start(page);
    await button(page, 'Strict').click();
    await expect(applyBar(page)).toBeVisible();
    for (const name of ['Scoring', 'Fun'] as const) {
      await visit(page, name);
      await page.getByRole('heading', { name: HEADING[name], exact: true }).click(); // focus on the page itself, not on a link
      for (const key of ['Escape', 'Enter', 'Control+Enter', 'Meta+Enter']) await page.keyboard.press(key);
    }
    await page.waitForTimeout(300); // a submit would have started a batch by now
    await visit(page, 'Passwords');
    await expect(applyBar(page)).toBeVisible();
    await expect(button(page, 'Strict')).toHaveAttribute('aria-pressed', 'true');
    expect(await passwords(page)).toEqual(before);
    expect((await savedConfig(page)).options.comfort).toBe('balanced');
    // Back on the Passwords page the keys are its own again.
    await page.keyboard.press('Escape');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(button(page, 'Balanced')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Scoring page', () => {
  test('the Scoring page has three sections, each under its heading, with their parts in order', { tag: '@feature:scoring' }, async ({ page }) => {
    await page.goto('/#/scoring');
    await showing(page, 'Scoring');
    await expect(scoring(page).locator('section')).toHaveCount(3);
    await expect(scoring(page).locator('section > :first-child')).toHaveText(['Strength, Raw and bits', 'Difficulty, 0 to 100', 'Memorability, 0 to 100']);
    await expect(scoring(page).getByRole('heading', { level: 2 })).toHaveText(['Strength, Raw and bits', 'Difficulty, 0 to 100', 'Memorability, 0 to 100']);
    await expect(scoring(page).getByRole('heading', { level: 3 })).toHaveText([
      'Raw: the attacker knows nothing',
      'Strength: the attacker knows English and the usual habits, not this tool',
      'zxcvbn: a second opinion',
      'Bits: the attacker knows this tool exactly',
      'Deliberate swaps',
      'A hint only ever lowers the bits',
      'Choosing a favourite',
      'Time to guess',
      'Options by mode',
      'Measured',
    ]);
    await expect(scoring(page).getByRole('table')).toHaveCount(4); // time to guess, the rubric, options by mode, measured
  });

  test('the Scoring page links only to the common-password list and to zxcvbn, each in a new tab with no referrer', { tag: '@feature:scoring' }, async ({ page }) => {
    await page.goto('/#/scoring');
    const links = scoring(page).getByRole('link');
    await expect(links).toHaveText(['10,001 most common passwords', 'zxcvbn']);
    await expect(links.first()).toHaveAttribute('href', /^https:\/\/github\.com\/danielmiessler\/SecLists\/blob\/[0-9a-f]{40}\/Passwords\/Common-Credentials\/10k-most-common\.txt$/); // one commit of the list, never "master"
    await expect(links.last()).toHaveAttribute('href', 'https://github.com/dropbox/zxcvbn');
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noreferrer');
    }
    await expect(scoring(page).locator('a[href^="#"]')).toHaveCount(0); // no links within the page
    // A card's own check counts the same list.
    await visit(page, 'Passwords');
    await settledPasswords(page);
    await openWhy(page);
    await expect(cards(page).first().getByRole('listitem').filter({ hasText: 'Not a common password' })).toContainText('not one of the 10,001 most common passwords');
  });

  test('the Strength text gives the alphabet sizes, the bits per letter and the badge thresholds, and typed passwords land on the right side of them', { tag: '@feature:scoring' }, async ({ page }) => {
    await page.goto('/#/scoring');
    await expect(scoring(page)).toContainText('lower case 26, upper case 26, digits 10, symbols 33, anything else about 50');
    await expect(scoring(page)).toContainText('English-like text at 2.3 bits a letter');
    await expect(scoring(page)).toContainText('its digits at 3.3 bits each');
    await expect(scoring(page)).toContainText('its tip says high, fair or low');
    const [green = NaN, yellow = NaN] = numbersIn(await textOf(scoring(page)), /The badge is green from (\d+) bits, yellow from (\d+) and red below, judged on the figure as shown/);
    expect([green, yellow]).toEqual([50, 40]);

    await visit(page, 'Passwords');
    await settledPasswords(page);
    // 50 is green and 45 yellow: "from" counts the threshold itself.
    for (const [password, bits] of [['Sleepy;otters;swim;daily', 50], ['Sleepy;otters;swim;far', 45], ['Sleepy;otters;swim', 38], ['aaaaaaaaaaaa', 5]] as const) {
      const strength = badge(await underTest(page, password), 'Strength');
      const [word, colour] = bits >= green ? (['high', 'high'] as const) : bits >= yellow ? (['fair', 'mid'] as const) : (['low', 'low'] as const);
      await expect(strength).toHaveText(`Strength ${bits}`);
      await expect(strength).toHaveAccessibleName(new RegExp(`^Strength ${bits} bits, ${word}: `));
      await expect(strength).toHaveClass(band(colour));
    }
    // Raw, as the text says: "aaaaaaaaaaaa is one a", one pick from 26, and the badge has no colour.
    const raw = badge(testing(page), 'Raw');
    await expect(raw).toHaveText('Raw 5');
    await expect(raw).toHaveClass(band('none'));
    await expect(badge(await underTest(page, 'Sleepy;otters'), 'Raw')).toHaveText('Raw 71');
  });

  test('the zxcvbn text names the library, its version and its four words, and a password reads as one of them', { tag: '@feature:scoring' }, async ({ page }) => {
    await page.goto('/#/scoring');
    await expect(scoring(page)).toContainText("library (Dropbox's password strength estimator, 4.4.2) says about it, run here in your browser");
    await expect(scoring(page)).toContainText('(10,000 guesses a second) reads as one of four words: very weak (seconds to minutes), weak (hours to weeks), good (months to years), strong (centuries).');
    await visit(page, 'Passwords');
    await settledPasswords(page);
    for (const [password, word, colour] of [['aaaaaaaaaaaa', 'very weak', 'low'], ['Sleepy;otters', 'weak', 'mid'], ['Sleepy;otters;swim;daily;in;wide;rivers', 'strong', 'high']] as const) {
      const reading = zxcvbnBadge(await underTest(page, password));
      await expect(reading).toHaveText(`zxcvbn ${word}`);
      await expect(reading).toHaveClass(band(colour));
      await expect(reading).toHaveAccessibleName(new RegExp(`^zxcvbn: ${word} \\(.+ to crack\\): a second opinion from the zxcvbn library \\(4\\.4\\.2\\)`));
    }
    // Every card carries the reading too, fourth of its badges.
    for (const card of await cards(page).all()) await expect(zxcvbnBadge(card)).toHaveText(ZXCVBN_WORD);
  });

  test('the Bits text says what 40 bits means and counts the built-in swap mappings, as many as the Swaps panel lists', { tag: ['@feature:scoring', '@feature:swaps'] }, async ({ page }) => {
    await page.goto('/#/scoring');
    const text = await textOf(scoring(page));
    expect(text).toContain('40 bits means about a trillion equally likely passwords.');
    expect(text).toContain('Fixed rules add nothing: capitalising the first letter, a separator you chose, and the deliberate swaps that ease awkward words.');
    expect(text).toContain('a long reach (six key widths or more, like w-i)');
    const [withOneMore = NaN, builtIn = NaN] = numbersIn(text, /one custom swap makes the count run over (\d+) mappings, not (\d+)\)/);
    expect([withOneMore, builtIn]).toEqual([65, 64]);
    await visit(page, 'Passwords');
    await settledPasswords(page);
    const mappings = page.getByRole('group', { name: /^Mappings \d+ on$/ });
    await expect(mappings.locator('button[aria-pressed]')).toHaveCount(builtIn); // each built-in mapping is a switch
    // "On" counts the ones that can land in the sentence in the box: some, and never more than there are.
    const [on = NaN] = numbersIn(await textOf(mappings.locator('legend')), /^Mappings (\d+) on$/);
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThanOrEqual(builtIn);
  });

  test('the time-to-guess table has a row for each strength target, named and sized as the strength control names them', { tag: '@feature:scoring' }, async ({ page }) => {
    await start(page);
    const targets = await page
      .getByRole('group', { name: 'Strength', exact: true })
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((b) => ({ label: b.querySelector('strong')?.textContent, bits: b.querySelector('small')?.textContent, hint: b.getAttribute('title') })));
    expect(targets.map((t) => `${t.label}, ${t.bits}`)).toEqual(['Minimal, 4 bits', 'Everyday, 40 bits', 'Strong, 50 bits', 'Very strong, 60 bits', 'Master password, 72 bits']);
    const scenarios = await page.locator('dl.crack dt').allTextContents(); // the bits panel under the suggestions names the same three attackers
    expect(scenarios).toEqual(['Online attack, rate limited', 'Stolen database, slow hash (bcrypt)', 'Stolen database, fast hash, GPU farm']);

    await visit(page, 'Scoring');
    await expect(scoring(page)).toContainText('Average time to find the password at the bits of each target, half the space, at three attacker speeds; for an attacker who knows the tool.');
    const table = scoring(page).getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Target', exact: true }) });
    expect(await headOf(table)).toEqual(['Target', ...scenarios]);
    await expect(table.locator('tbody td:first-child strong')).toHaveText(targets.map((t) => `${t.label}, ${t.bits}`));
    await expect(table.locator('tbody td:first-child small')).toHaveText(targets.map((t) => t.hint ?? 'a target with no hint'));
    expect((await rowsOf(table)).map((row) => row.slice(1))).toEqual([
      ['instantly', 'instantly', 'instantly'],
      ['1,742 years', '64 days', '5.5 seconds'],
      ['2 million years', '178 years', '1.6 hours'],
      ['2 billion years', '182,669 years', '67 days'],
      ['7 trillion years', '748 million years', '748 years'],
    ]);
  });

  test('the rubric shows one typing mode at a time, ten-finger first, and each mode weighs its own criteria to 100', { tag: ['@feature:scoring', '@feature:typing-modes'] }, async ({ page }) => {
    await page.goto('/#/scoring');
    await expect(rubricModes(page).getByRole('button')).toHaveText([...MODES]);
    await expect(rubricModes(page).getByRole('button', { pressed: true })).toHaveText('Ten-finger');
    expect(await headOf(rubricTable(page))).toEqual(['Criterion', 'Weight', ...LEVELS]);
    const weights: Record<Mode, [string, number][]> = {
      'Two-finger': [['Size', 25], ['Speed', 25], ['Reach', 15], ['Row jumps', 5], ['Shift & case', 10], ['Off-letter keys', 15], ['Memory load', 5]],
      'Ten-finger': [['Size', 15], ['Speed', 15], ['Reach', 10], ['Row jumps', 10], ['Finger rolls', 10], ['Same finger', 10], ['Shift & case', 10], ['Off-letter keys', 10], ['Pinky stretches', 5], ['Memory load', 5]],
      'One-handed': [['Size', 15], ['Speed', 10], ['Reach', 15], ['Finger rolls', 5], ['Shift & case', 15], ['One-hand Shift', 20], ['Off-letter keys', 15], ['Memory load', 5]],
      'Minimal-quick': [['Size', 10], ['Speed', 10], ['Reach', 5], ['Row jumps', 25], ['Finger rolls', 25], ['Same finger', 10], ['Shift & case', 5], ['Off-letter keys', 5], ['Pinky stretches', 5]],
    };
    const used = new Set<string>();
    const hints = new Set<string>();
    let most = 0;
    for (const mode of MODES) {
      const { hint, criteria } = await rubricFor(page, mode);
      await expect(rubricModes(page).getByRole('button', { pressed: true })).toHaveText(mode); // one mode at a time
      expect(criteria.map((c) => [c.name, c.weight]), mode).toEqual(weights[mode]);
      expect(criteria.reduce((sum, c) => sum + c.weight, 0), `${mode}: the weights add up to 100`).toBe(100);
      for (const c of criteria) {
        used.add(c.name);
        expect(c.measures, `${mode}: ${c.name} says what it measures`).toMatch(/\S/);
        // Five levels, each starting where the one before ends: "< a", "a–b", "b–c", "c–d", "≥ d"; or, where more is
        // easier and the row runs downwards, "> a", "a–b", "b–c", "c–d", "≤ d".
        const [first = '', second = '', third = '', fourth = ''] = c.levels;
        const [before, from] = first.startsWith('>') ? ['>', '≤'] : ['<', '≥'];
        const cuts = [first.replace(/^[<>] /, ''), second.split('–')[1], third.split('–')[1], fourth.split('–')[1]];
        expect(c.levels, `${mode}: ${c.name}`).toEqual([`${before} ${cuts[0]}`, `${cuts[0]}–${cuts[1]}`, `${cuts[1]}–${cuts[2]}`, `${cuts[2]}–${cuts[3]}`, `${from} ${cuts[3]}`]);
        expect(before, `${mode}: ${c.name} runs ${c.name === 'Finger rolls' ? 'downwards' : 'upwards'}`).toBe(c.name === 'Finger rolls' ? '>' : '<');
      }
      most = Math.max(most, criteria.length);
      hints.add(hint);
    }
    expect(hints.size, 'each mode has a description of its own').toBe(MODES.length);
    // The page counts the criteria in its opening lines.
    const text = await textOf(scoring(page));
    expect(numbersIn(text, /(\d+) criteria in all, up to (\d+) in one mode/)).toEqual([used.size, most]);
    expect(text).toContain('A criterion earns weight × level ÷ 4 points; the weights add up to 100. Totals: 0–20 effortless, 21–40 easy, 41–60 moderate, 61–80 demanding, 81–100 hard.');

    const { criteria } = await rubricFor(page, 'Ten-finger');
    expect(criteria.find((c) => c.name === 'Size')?.levels).toEqual(['< 20', '20–32', '32–44', '44–56', '≥ 56']);
    // More rolls are easier, so this row runs downwards: a share above 30% is effortless, one of 5% or less is hard.
    expect(criteria.find((c) => c.name === 'Finger rolls')?.levels).toEqual(['> 30%', '30%–20%', '20%–12%', '12%–5%', '≤ 5%']);
  });

  test('a card scores its password with the rubric of the chosen typing mode: the criteria, weights and totals the Scoring page gives', { tag: ['@feature:scoring', '@feature:typing-modes'] }, async ({ page }) => {
    await page.goto('/#/scoring');
    const rubrics = new Map<Mode, Criterion[]>();
    for (const mode of MODES) rubrics.set(mode, (await rubricFor(page, mode)).criteria);
    const totals = [...(await textOf(scoring(page))).matchAll(/(\d+)–(\d+) (effortless|easy|moderate|demanding|hard)\b/g)].map((m) => ({ min: Number(m[1]), max: Number(m[2]), label: m[3] }));
    expect(totals).toHaveLength(5);

    await visit(page, 'Passwords');
    await settledPasswords(page);
    await openWhy(page);
    // The cards are in order of difficulty, so a mode can move them: the card is the one whose Why is open, wherever it is.
    const card = cards(page).filter({ has: page.getByRole('button', { name: 'Hide why', exact: true }) });
    for (const mode of MODES) {
      // Picking a mode is a draft, and every difficulty on screen previews it at once.
      await page.getByRole('group', { name: 'Typing mode', exact: true }).getByRole('button', { name: mode }).click();
      const title = card.getByRole('heading', { name: /^Difficulty score: / });
      await expect(title).toHaveText(new RegExp(`, ${mode.toLowerCase()}$`));
      const [score = NaN, label = ''] = /^Difficulty score: (\d+) \/ 100 \((\w+)\)/.exec(await textOf(title))?.slice(1) ?? [];
      const table = card.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Points', exact: true }) });
      expect(await headOf(table)).toEqual(['Criterion', 'Measured', 'Level', 'Points']);
      const rows = await rowsOf(table);
      const rubric = rubrics.get(mode) ?? [];
      expect(rows.map((row) => row[0]), mode).toEqual(rubric.map((c) => c.name));
      expect(await table.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => tr.getAttribute('title'))), `${mode}: each row's tip is what the criterion measures`).toEqual(rubric.map((c) => c.measures));
      let total = 0;
      for (const [i, row] of rows.entries()) {
        const weight = rubric[i]?.weight ?? NaN;
        const level = LEVELS.indexOf(row[2] ?? '');
        expect(level, `${mode}: ${row[0]} is on one of the five levels`).toBeGreaterThanOrEqual(0);
        const points = (weight * level) / 4;
        expect(row[3], `${mode}: ${row[0]} earns weight × level ÷ 4`).toBe(`${points % 1 ? points.toFixed(1) : points} / ${weight}`);
        total += points;
      }
      expect(Number(score), `${mode}: the score is the points added up`).toBe(Math.round(total));
      expect(label, `${mode}: ${score} is named by the totals`).toBe(totals.find((t) => Number(score) >= t.min && Number(score) <= t.max)?.label);
      await expect(badge(card, 'Difficulty')).toHaveAccessibleName(`Difficulty ${score}, ${label} (${mode.toLowerCase()})`);
    }
  });

  test('difficulty totals name their level, and a typed password reads effortless, easy or moderate at the totals given', { tag: '@feature:scoring' }, async ({ page }) => {
    await start(page);
    await visit(page, 'Scoring');
    const totals = [...(await textOf(scoring(page))).matchAll(/(\d+)–(\d+) (effortless|easy|moderate|demanding|hard)\b/g)].map((m) => ({ min: Number(m[1]), max: Number(m[2]), label: m[3] }));
    expect(totals.map((t) => `${t.min}–${t.max} ${t.label}`)).toEqual(['0–20 effortless', '21–40 easy', '41–60 moderate', '61–80 demanding', '81–100 hard']);
    await visit(page, 'Passwords');
    // 20 is still effortless, 40 still easy and 41 already moderate. Effortless and easy are green, moderate yellow.
    for (const [password, score, label, colour] of [
      ['aaaaaaaaaaaa', 10, 'effortless', 'high'],
      ['Sleepy;otters;swim', 20, 'effortless', 'high'],
      ['Sleepy;otters;swim;daily', 33, 'easy', 'high'],
      ['Far;calm;seas;old;boats', 40, 'easy', 'high'],
      ['Far;calm;seas;old;boats;drift', 41, 'moderate', 'mid'],
      ['Slpy;otrs;swm;dly;in;rvrs;evry;mrng', 55, 'moderate', 'mid'],
    ] as const) {
      expect(totals.find((t) => score >= t.min && score <= t.max)?.label, `${score} by the totals`).toBe(label);
      const difficulty = badge(await underTest(page, password), 'Difficulty');
      await expect(difficulty).toHaveText(`Difficulty ${score}`);
      await expect(difficulty).toHaveAccessibleName(`Difficulty ${score}, ${label} (ten-finger)`);
      await expect(difficulty).toHaveClass(band(colour));
    }
  });

  test('the options-by-mode table has a column for each typing mode and a footnote for each option a mode cannot use', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await page.goto('/#/scoring');
    const { head, rows, footnotes } = await optionsByMode(page);
    expect(head).toEqual(['Option', ...MODES]);
    expect(rows.map((row) => row[0])).toEqual([
      'Strength target',
      'Shortest that meets the target',
      'Typing comfort',
      'Avoid pinky stretches',
      'Keep Shift within reach',
      'Ease awkward words with deliberate swaps',
      'Separator',
      'Include a number',
      'Minimum swaps',
      'Capital initials',
      'Two-letter words',
      'Made-up nouns',
      'Glue',
    ]);
    // Only two-finger typing leaves options unused, and each says why once.
    expect(footnotes).toEqual(['Two index fingers have no pinky to stretch.', 'The awkward moves these swaps remove, same-finger jumps and long reaches, are for ten fingers on the home row.']);
    const unused = rows.flatMap((row) => row.slice(1).map((cell, i) => ({ option: row[0], mode: MODES[i], cell }))).filter((x) => x.cell.startsWith('—'));
    expect(unused).toEqual([
      { option: 'Avoid pinky stretches', mode: 'Two-finger', cell: '— 1' },
      { option: 'Ease awkward words with deliberate swaps', mode: 'Two-finger', cell: '— 2' },
    ]);
    await expect(page.getByRole('table', { name: 'Options by mode', exact: true }).locator('sup')).toHaveText(['1', '2']);
    // The two options that exist for the modes, as the text above the table says.
    await expect(scoring(page)).toContainText('"Shortest that meets the target" gives Minimal-quick the shortest sentence the site\'s rules allow, and "Keep Shift within reach" keeps every One-handed Shift stroke within reach of the hand holding Shift.');
    const cell = (option: string, mode: Mode) => rows.find((row) => row[0] === option)?.[head.indexOf(mode)];
    expect(MODES.map((mode) => cell('Shortest that meets the target', mode))).toEqual(['Off', 'Off', 'Off', 'On']);
    expect(MODES.map((mode) => cell('Keep Shift within reach', mode))).toEqual(['Off', 'Off', 'On', 'Off']);
    expect(MODES.map((mode) => cell('Strength target', mode))).toEqual(['40 bits (Everyday)', '40 bits (Everyday)', '40 bits (Everyday)', '4 bits (Minimal)']);
  });

  test('picking a typing mode fills in the Options form exactly as its column of the Scoring table says, for all four modes', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await page.goto('/#/scoring');
    const { head, rows, footnotes } = await optionsByMode(page);
    const hints = new Map<Mode, string>();
    for (const mode of MODES) hints.set(mode, (await rubricFor(page, mode)).hint);

    await visit(page, 'Passwords');
    await settledPasswords(page);
    const modes = page.getByRole('group', { name: 'Typing mode', exact: true });
    // As loaded, before anything is picked: ten-finger, whose column is the defaults.
    await expect(modes.getByRole('button', { pressed: true })).toHaveText('Ten-finger');
    for (const row of rows) if (row[0] !== 'Include a number') await expectOption(page, row[0] ?? '', row[head.indexOf('Ten-finger')] ?? '', footnotes, 'Ten-finger');
    // "Include a number" is ticked and locked while the site requires a digit; with that rule lifted it shows what a mode sets.
    await page.getByRole('checkbox', { name: 'Digits', exact: true }).uncheck();
    for (const mode of ['Two-finger', 'One-handed', 'Minimal-quick', 'Ten-finger'] as const) {
      await test.step(mode, async () => {
        await modes.getByRole('button', { name: mode }).click();
        await expect(modes.getByRole('button', { pressed: true })).toHaveText(mode); // exactly the mode's options: not marked "(changed)"
        for (const row of rows) await expectOption(page, row[0] ?? '', row[head.indexOf(mode)] ?? '', footnotes, mode);
        // The line under the buttons describes the mode in the words the Scoring page uses.
        await expect(page.getByRole('region', { name: 'Typing mode' }).locator('p')).toContainText(hints.get(mode) ?? 'no description');
        await expect(applyBar(page)).toBeVisible(); // a draft, like any other change
      });
    }
  });

  test('a mode that asks for a space between words takes Auto where the site allows no spaces', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await page.goto('/#/scoring');
    const { head, rows } = await optionsByMode(page);
    const asked = rows.find((row) => row[0] === 'Separator') ?? [];
    expect(MODES.map((mode) => asked[head.indexOf(mode)])).toEqual(['Space if allowed, else Auto', 'Auto', 'Space if allowed, else Auto', 'Space if allowed, else Auto']);
    await visit(page, 'Passwords');
    await settledPasswords(page);
    const separator = page.getByRole('group', { name: 'Separator between words', exact: true }).getByRole('button', { pressed: true });
    const modes = page.getByRole('group', { name: 'Typing mode', exact: true });
    await modes.getByRole('button', { name: 'One-handed' }).click();
    await expect(separator).toHaveText('Space');
    await page.getByRole('button', { name: /^No spaces/ }).click();
    for (const mode of ['Two-finger', 'One-handed', 'Minimal-quick'] as const) {
      await modes.getByRole('button', { name: mode }).click();
      await expect(modes.getByRole('button', { pressed: true })).toHaveText(mode);
      await expect(separator, mode).toHaveText('Auto');
    }
  });

  test('the measured table gives each mode five figures to one decimal, from a dated measurement', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await page.goto('/#/scoring');
    await expect(scoring(page)).toContainText(/At the Typical site rules, 600 suggestions per mode, measured \d{4}-\d{2}-\d{2}\. Difficulty is the mean in the mode's own rubric/);
    const table = page.getByRole('table', { name: 'Measured by mode', exact: true });
    expect(await headOf(table)).toEqual(['Mode', 'Difficulty', 'Defaults, in this mode', 'Bits', 'Memorability', 'Length']);
    const rows = await rowsOf(table);
    expect(rows).toEqual([
      ['Two-finger', '32.9', '48.5', '43.9', '70.7', '20.9'],
      ['Ten-finger', '45.7', '45.7', '53.3', '70.9', '24.1'],
      ['One-handed', '37.2', '61.9', '52.1', '66.7', '26.2'],
      ['Minimal-quick', '47.6', '58.0', '25.3', '78.2', '12.2'],
    ]);
    for (const [mode, difficulty, defaults] of rows) {
      // "Defaults" is the figure a mode's options have to beat; ten-finger's options are the defaults.
      if (mode === 'Ten-finger') expect(difficulty).toBe(defaults);
      else expect(Number(difficulty), `${mode}: its own options make typing easier than the defaults do`).toBeLessThan(Number(defaults));
    }
  });

  test('the Memorability text gives the weights, the brevity range and the cost of a swap, and each card works its score out with them', { tag: '@feature:scoring' }, async ({ page }) => {
    await page.goto('/#/scoring');
    const text = await textOf(scoring(page));
    const [fidelityWeight = NaN, brevityWeight = NaN, shortAt = NaN, longAt = NaN, swapCost = NaN, mostCost = NaN] = numbersIn(
      text,
      /worth (\d+)% of the score\. Brevity is worth the other (\d+)%: 1 at (\d+) characters or fewer, falling to 0 at (\d+) or more\. Each word with a random swap then costs (\d+) points, up to (\d+); a deliberate swap costs nothing\./,
    );
    expect([fidelityWeight, brevityWeight, shortAt, longAt, swapCost, mostCost]).toEqual([60, 40, 16, 48, 5, 20]);
    const [green = NaN, yellow = NaN, red = NaN] = numbersIn(text, /The badge is green above (\d+), yellow above (\d+), and red at (\d+) or below\./);
    expect([green, yellow, red]).toEqual([75, 45, 45]);

    await visit(page, 'Passwords');
    await settledPasswords(page);
    for (const card of await cards(page).all()) {
      await card.getByRole('button', { name: 'Why?', exact: true }).click();
      const password = (await card.locator('.password').textContent()) ?? '';
      const section = card.locator('section').filter({ has: page.getByRole('heading', { name: /^Memorability: \d+ \/ 100$/ }) });
      const working = await textOf(section);
      const [score = NaN] = numbersIn(working, /Memorability: (\d+) \/ 100/);
      const [kept = NaN, words = NaN, fidelity = NaN, worth = NaN] = numbersIn(working, /(\d+) of (\d+) hint words keep their full length.*\. Fidelity (\d+)%, worth (\d+)% of the score\./);
      expect(kept, password).toBeLessThanOrEqual(words);
      expect(worth, password).toBe(fidelityWeight);
      const [length = NaN, brevity = NaN] = numbersIn(working, new RegExp(`(\\d+) characters: brevity (\\d+)% \\(full marks at ${shortAt} or fewer, none at ${longAt} or more\\), worth ${brevityWeight}%\\.`));
      expect(length, `${password}: its length`).toBe([...password].length);
      expect(brevity, `${password}: brevity falls evenly from ${shortAt} to ${longAt} characters`).toBe(Math.round(100 * Math.min(1, Math.max(0, 1 - (length - shortAt) / (longAt - shortAt)))));
      const swapped = /(\d+) words? ha(?:s|ve) random swaps: −(\d+) points\./.exec(working);
      const penalty = swapped ? Number(swapped[2]) : 0;
      if (swapped) expect(penalty, `${password}: each swapped word costs ${swapCost}, up to ${mostCost}`).toBe(Math.min(mostCost, Number(swapped[1]) * swapCost));
      else expect(working, password).toContain('No random swaps, so no penalty.');
      // Fidelity and brevity are shown as whole percentages, so the sum can be half a point either side.
      const expected = (fidelityWeight * fidelity + brevityWeight * brevity) / 100 - penalty;
      expect(Math.abs(score - expected), `${password}: ${score} against ${expected}`).toBeLessThanOrEqual(1);
      await expect(badge(card, 'Memorability')).toHaveText(`Memorability ${score}`);
      await expect(badge(card, 'Memorability')).toHaveClass(band(score > green ? 'high' : score > yellow ? 'mid' : 'low'));
    }
  });

  test('the memorability badge is green above 75, yellow above 45, red below, and reads n/a until there is a hint', { tag: '@feature:scoring' }, async ({ page }) => {
    await start(page);
    const none = badge(await underTest(page, 'Sleepy;otters'), 'Memorability');
    await expect(none).toHaveText('Memorability n/a');
    await expect(none).toHaveClass(band('none'));
    await expect(none).toHaveAccessibleName(/^Memorability needs a hint: /);
    // 36 characters with every word whole is 60 + 40 × 12/32 = 75 exactly: "above 75" leaves it yellow.
    for (const [password, hint, score, colour] of [
      ['Sleepy;otters', 'sleepy otters', 100, 'high'],
      ['Sleepy;otters;swim;daily', 'sleepy otters swim daily', 90, 'high'],
      ['Sleepy;otters;swim;daily;in;old;boat', 'sleepy otters swim daily in old boat', 75, 'mid'],
      ['Sleepy;otters;swim;daily;in;wide;rivers', 'sleepy otters swim daily in wide rivers', 71, 'mid'],
      ['Sleepy;otters;swim;far', 'unrelated words entirely different', 33, 'low'],
    ] as const) {
      const memorability = badge(await underTest(page, password, hint), 'Memorability');
      await expect(memorability).toHaveText(`Memorability ${score}`);
      await expect(memorability).toHaveAccessibleName(`Memorability ${score} of 100: how closely it still looks like its hint`);
      await expect(memorability).toHaveClass(band(colour));
    }
  });
});

test.describe('Fun page', () => {
  test('the Fun page says what the two prompts are for and how the app was made, each figure in its format', { tag: '@feature:fun' }, async ({ page }) => {
    await openFun(page);
    await expect(page.getByRole('heading', { level: 2, name: HEADING.Fun, exact: true })).toBeVisible();
    await expect(page.getByText(/generated from the app’s own settings, so it always matches\. Paste the first into an AI coding assistant to build Elegant Passwords from scratch, then the second to add tep, its command line\./)).toBeVisible();
    const stats = page.getByRole('region', { name: 'How this app was made' });
    await expect(stats.getByRole('term')).toHaveText(['Estimated tokens used', /^LLM models? used$/, 'Estimated cost over the API', 'Lines of code', 'Time in development', 'Commits', 'Tests', 'Prompts']);
    const figures = await stats.locator('dl > div').evaluateAll((rows) => rows.map((row) => ({ value: row.querySelector('dd')?.textContent ?? '', detail: row.querySelector('dd.hint')?.textContent ?? '' })));
    const [tokens, models, cost, lines, time, commits, tests, prompts] = figures;
    const count = /^\d{1,3}(,\d{3})*$/;
    const number = (text: string | undefined) => Number((text ?? '').replace(/,/g, ''));

    expect(tokens?.value).toMatch(/^\d+(\.\d)?[KMB]$/);
    const calls = /^[\d.]+[KMB]? written by the models, [\d.]+[KMB]? re-read from cache, [\d.]+[KMB]? cached, [\d.]+[KMB]? fresh input, over ([\d,]+) calls$/.exec(tokens?.detail ?? '');
    expect(calls, tokens?.detail).not.toBeNull();

    const names = (models?.value ?? '').split(', ');
    for (const name of names) expect(name).toMatch(/^[A-Z][a-z]+( [A-Z][a-z]+)* \d+(\.\d+)*$/); // "Claude Opus 5.5", never a raw model id
    const shares = (models?.detail ?? '').split('; ').map((part) => /^(.+): (\d+) % of tokens, ([\d,]+) calls$/.exec(part));
    expect(shares.map((share) => share?.[1])).toEqual(names);
    expect(Math.abs(shares.reduce((sum, share) => sum + Number(share?.[2]), 0) - 100)).toBeLessThanOrEqual(names.length); // whole percentages
    expect(shares.reduce((sum, share) => sum + number(share?.[3]), 0), 'the calls per model add up to the total').toBe(number(calls?.[1]));

    expect(cost?.value).toMatch(/^\$(\d{1,3}(,\d{3})*|\d\.\d\d)$/);
    expect(cost?.detail).toMatch(/: \$[\d,.]+ output, \$[\d,.]+ cache writes, \$[\d,.]+ cache reads, \$[\d,.]+ input, at list prices as of \d{4}-\d{2}-\d{2}$/);
    for (const name of names) expect(cost?.detail).toContain(`${name} $`);

    expect(lines?.value).toMatch(count);
    const [appLines = NaN, testLines = NaN] = [.../^([\d,]+) app, ([\d,]+) tests, in [\d,]+ files \(non-blank lines\)$/.exec(lines?.detail ?? '')?.slice(1) ?? []].map(number);
    expect(appLines + testLines, 'app and test lines add up to the total').toBe(number(lines?.value));

    expect(time?.value).toMatch(/^(\d+ h )?\d+ min$/);
    expect(time?.detail).toMatch(/^from the first prompt to the last commit; (\d+ h )?\d+ min of it with the AI at work$/);
    expect(commits).toEqual({ value: expect.stringMatching(count), detail: 'on main' });
    expect(tests).toEqual({ value: expect.stringMatching(count), detail: 'unit and end-to-end' });
    expect(prompts?.value).toMatch(count);
    expect(prompts?.detail).toMatch(/^typed by a person, answered with [\d,]+ tool calls across [\d,]+ sessions and [\d,]+ subagents$/);
    await expect(stats.locator('> p')).toHaveText(/^As of [A-Z][a-z]{2} \d{1,2}, \d{4}, from this project’s AI coding transcripts and git history\.$/);
  });

  test('the two prompts are tabs: one tab stop, the arrow keys, Home and End choose, and only the chosen panel has anything in it', { tag: '@feature:fun' }, async ({ page }) => {
    await openFun(page);
    const tabs = page.getByRole('tablist', { name: 'Prompts' }).getByRole('tab');
    await expect(tabs).toHaveText([PROMPTS.app.tab, PROMPTS.cli.tab]);
    const chosen = async (id: PromptId) => {
      const other: PromptId = id === 'app' ? 'cli' : 'app';
      await expect(promptTab(page, id)).toHaveAttribute('aria-selected', 'true');
      await expect(promptTab(page, id)).toHaveAttribute('tabindex', '0');
      await expect(promptTab(page, id)).toHaveAttribute('aria-controls', `prompt-panel-${id}`);
      await expect(promptTab(page, id)).toHaveAttribute('id', `prompt-tab-${id}`);
      await expect(promptTab(page, other)).toHaveAttribute('aria-selected', 'false');
      await expect(promptTab(page, other)).toHaveAttribute('tabindex', '-1');
      // One panel shows, named by its tab; the other is in the document, hidden and empty.
      await expect(page.getByRole('tabpanel', { name: PROMPTS[id].tab, exact: true })).toHaveAttribute('id', `prompt-panel-${id}`);
      await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.title })).toHaveText(PROMPTS[id].title);
      await expect(page.locator(`#prompt-panel-${other}`)).toBeHidden();
      await expect(page.locator(`#prompt-panel-${other}`)).toBeEmpty();
      await expect(page.locator(`#prompt-panel-${other}`)).toHaveAttribute('aria-labelledby', `prompt-tab-${other}`);
    };
    await chosen('app');
    await promptTab(page, 'app').focus();
    for (const [key, id] of [['ArrowRight', 'cli'], ['ArrowRight', 'app'], ['ArrowLeft', 'cli'], ['Home', 'app'], ['End', 'cli'], ['ArrowUp', 'app'], ['ArrowDown', 'cli'], ['End', 'cli'], ['Home', 'app']] as const) {
      await page.keyboard.press(key);
      await expect(promptTab(page, id), `${key} moves focus with the choice`).toBeFocused();
      await chosen(id);
    }
    // The pair is one tab stop: Tab leaves for the panel, Shift+Tab comes back to the chosen tab.
    await page.keyboard.press('Tab');
    await expect(promptPanel(page).getByRole('button', { name: 'Copy prompt', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(promptTab(page, 'app')).toBeFocused();
    await promptTab(page, 'cli').click();
    await chosen('cli');
    // Other keys are not the tabs' to take.
    await page.keyboard.press('a');
    await chosen('cli');
  });

  test('the web app prompt reads as a document: its title, eighteen numbered sections, tables, and the algorithm flow with its diagrams as code', { tag: '@feature:fun' }, async ({ page }) => {
    await openFun(page);
    await expect(promptPanel(page)).toContainText('Every option and feature of this app and how each works, with the shared core every algorithm lives in.');
    const sections = await prose(page).getByRole('heading', { level: PROMPT_LEVEL.section }).allTextContents();
    expect(sections).toHaveLength(18);
    for (const [i, section] of sections.entries()) expect(section).toMatch(new RegExp(`^${i + 1}\\. \\S`));
    expect([sections[0], sections[2], sections[10], sections[14], sections[16], sections[17]]).toEqual(['1. Principles', '3. Pages and layout', '11. Difficulty rubric (0-100)', '15. Algorithm flow (validation)', '17. Tests', '18. Acceptance']);

    // The algorithm flow is the validation section: its own numbered steps, between sections 15 and 16.
    const outline = await prose(page).getByRole('heading').evaluateAll((all) => all.map((h) => `${h.tagName} ${h.textContent}`));
    expect(outline.slice(outline.indexOf('H3 15. Algorithm flow (validation)') + 1, outline.indexOf('H3 16. Security and accessibility'))).toEqual([
      'H4 1. The criteria',
      'H4 1a. Rules that contradict each other',
      'H4 1b. Pasted rules: a choice of kinds',
      'H4 2. Drawing a sentence (Generated)',
      'H4 3. Fitting (every sentence)',
      'H4 4. Scoring a password cold',
      'H4 5. When the flow runs',
      'H4 6. Guarantees that tests hold',
    ]);
    const diagrams = prose(page).locator('pre > code.language-mermaid');
    await expect(diagrams).toHaveCount(3);
    for (const diagram of await diagrams.all()) await expect(diagram).toHaveText(/^flowchart TD\n/);

    // Markdown became markup: real tables, no leftover syntax, and nothing that loads or leads anywhere.
    const tables = prose(page).getByRole('table');
    expect(await tables.count()).toBeGreaterThanOrEqual(5);
    for (const table of await tables.all()) {
      expect((await headOf(table)).length).toBeGreaterThan(1);
      expect(await table.locator('tbody tr').count()).toBeGreaterThan(0);
    }
    await expect(prose(page).locator('a, img, script, iframe, style, svg')).toHaveCount(0);
    const text = (await prose(page).textContent()) ?? '';
    expect(text).not.toMatch(/^#{1,6} /m);
    expect(text).not.toContain('**');
    expect(text).not.toContain('|---');
  });

  test('the web app prompt lists every test by file, the smoke tests by their titles among them', { tag: '@feature:fun' }, async ({ page }) => {
    await openFun(page);
    await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.part, name: 'Every test, by file', exact: true })).toBeVisible();
    // Each file is a line in bold with its titles as a list beneath.
    const files = await prose(page).locator('p > strong:only-child').allTextContents();
    const specs = files.filter((file) => /\.(test|spec)\.tsx?$/.test(file));
    expect(specs.length).toBeGreaterThan(20);
    expect(specs).toEqual(expect.arrayContaining(['e2e/smoke.spec.ts', 'e2e/mobile.spec.ts']));
    expect(specs.filter((file) => file.startsWith('src/')).length).toBeGreaterThan(10);
    const smoke = prose(page).locator('p:has(> strong:text-is("e2e/smoke.spec.ts")) + ul > li');
    expect(await smoke.count()).toBeGreaterThan(20);
    await expect(smoke.first()).toHaveText('loads a batch of passwords that pass their checks, and is never stuck working');
    await expect(smoke.filter({ hasText: /^the Scoring page explains bits and shows the rubric$/ })).toHaveCount(1);
    await expect(smoke.filter({ hasText: /^the Fun page shows both specs, the app first, and downloads each$/ })).toHaveCount(1);
  });

  test('the web app prompt states the live constants: the site presets, strength targets, typing modes and storage keys of this very page', { tag: '@feature:fun' }, async ({ page }) => {
    await start(page);
    const sitePresets = await page.getByRole('region', { name: 'Site rules' }).locator('button strong').allTextContents();
    expect(sitePresets[0]).toBe('Typical site');
    expect(sitePresets.length).toBeGreaterThanOrEqual(6);
    const targets = await page
      .getByRole('group', { name: 'Strength', exact: true })
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((b) => `${b.querySelector('strong')?.textContent} ${parseInt(b.querySelector('small')?.textContent ?? '', 10)}`));
    const modes = await page.getByRole('group', { name: 'Typing mode', exact: true }).getByRole('button').allTextContents();
    expect(modes).toEqual([...MODES]);
    await cards(page).first().getByRole('button', { name: 'Add', exact: true }).click(); // so that every store has been written
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).length)).toBe(4);
    const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    expect(keys).toHaveLength(5);

    await visit(page, 'Fun');
    for (const name of sitePresets) await expect(prose(page)).toContainText(`"${name}" (`);
    await expect(prose(page)).toContainText(`Presets: ${targets.join(', ')}; or custom (0-256).`);
    expect(targets.join(', ')).toBe('Minimal 4, Everyday 40, Strong 50, Very strong 60, Master password 72');
    for (const mode of modes) await expect(prose(page)).toContainText(`${mode} (`);
    for (const key of keys) await expect(prose(page)).toContainText(key);
    await expect(prose(page)).toContainText(TITLE);
  });

  test('the web app prompt carries the same options-by-mode table as the Scoring page, footnotes and all', { tag: ['@feature:fun', '@feature:typing-modes'] }, async ({ page }) => {
    await page.goto('/#/scoring');
    const live = await optionsByMode(page);
    await visit(page, 'Fun');
    const table = prose(page)
      .getByRole('table')
      .filter({ has: page.getByRole('columnheader', { name: 'Option', exact: true }) })
      .filter({ has: page.getByRole('columnheader', { name: 'Minimal-quick', exact: true }) });
    expect(await headOf(table)).toEqual(live.head);
    // The prompt is plain markdown, so a footnote mark is "(1)" there and a superscript on the page.
    expect((await rowsOf(table)).map((row) => row.map((cell) => cell.replace(/^— \((\d+)\)$/, '— $1')))).toEqual(live.rows);
    const notes = table.locator('xpath=following-sibling::p[1]');
    for (const [i, note] of live.footnotes.entries()) await expect(notes).toContainText(`(${i + 1}) ${note}`);
  });

  test('the command-line prompt is a document of its own: its title, eight sections, a config file in YAML and the command-line tests', { tag: '@feature:fun' }, async ({ page }) => {
    await openFun(page);
    await promptTab(page, 'cli').click();
    await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.title })).toHaveText(PROMPTS.cli.title);
    await expect(promptPanel(page)).toContainText('tep, the command line: built after the web app, on its shared core, which it reuses by name instead of redefining.');
    await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.section })).toHaveText(['1. Principles', '2. Layout', '3. Commands and exit codes', '4. tep g', '5. The config file', '6. tep config [file]', '7. Tests', '8. Acceptance']);
    const config = prose(page).locator('pre > code.language-yaml');
    await expect(config).toHaveCount(1);
    await expect(config).toContainText(/^typing-mode: (two-finger|ten-finger|one-handed|quick)\b/m);
    await expect(prose(page).locator('pre > code').filter({ hasText: /^Usage: tep g \[flags\]/ })).toHaveCount(1);
    // It lists the tests of the command line, and none of the browser's.
    const files = (await prose(page).locator('p > strong:only-child').allTextContents()).filter((file) => /\.(test|spec)\.tsx?$/.test(file));
    expect(files).toEqual(expect.arrayContaining(['src/cli/generate.test.ts', 'src/cli/config.test.ts', 'src/cli/wizard.test.ts']));
    expect(files.filter((file) => file.startsWith('e2e/'))).toEqual([]);
    await expect(prose(page).locator('a, img, script, iframe, style, svg')).toHaveCount(0);
  });

  test('Copy puts on the clipboard, byte for byte, the file Download saves, for each prompt under its own name', { tag: '@feature:fun' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openFun(page);
    const saved: Buffer[] = [];
    for (const id of ['app', 'cli'] as const) {
      await test.step(PROMPTS[id].file, async () => {
        await promptTab(page, id).click();
        await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.title })).toHaveText(PROMPTS[id].title);
        const file = await downloadMarkdown(page);
        expect(file.name).toBe(PROMPTS[id].file);
        await promptPanel(page).getByRole('button', { name: 'Copy prompt', exact: true }).click();
        await expect(promptPanel(page).getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
        const copied = await page.evaluate(() => navigator.clipboard.readText());
        expect(Buffer.from(copied, 'utf8').equals(file.bytes), 'the clipboard and the file are the same bytes').toBe(true);
        // The file is the markdown itself: the title first, Unix line ends, and the sections the page renders.
        const text = file.bytes.toString('utf8');
        expect(text.startsWith(`# ${PROMPTS[id].title}\n\n`)).toBe(true);
        expect(text).not.toContain('\r');
        expect(text.match(/^## .+$/gm)).toEqual((await prose(page).getByRole('heading', { level: PROMPT_LEVEL.section }).allTextContents()).map((title) => `## ${title}`));
        // And the word count beside the buttons is this text's.
        await expect(promptPanel(page).getByText(/^[\d,]+ words$/)).toHaveText(`${text.split(/\s+/).length.toLocaleString('en')} words`);
        saved.push(file.bytes);
      });
    }
    expect(saved[0]?.equals(saved[1] ?? Buffer.alloc(0)), 'the two prompts are different files').toBe(false);
  });

  test('Copy says Copied for a moment, on the button and to a screen reader, then offers to copy again', { tag: '@feature:fun' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openFun(page);
    const copy = promptPanel(page).getByRole('button', { name: 'Copy prompt', exact: true });
    const status = copyStatus(promptPanel(page));
    await expect(status).toHaveText('');
    await expect(status).toBeHidden(); // nothing to say yet: it takes no room
    await copy.click();
    // One look, since it lasts a second and a half: the button itself now reads "Copied", and the status beside it
    // says so too, for a screen reader (the button already shows it).
    await expect(promptPanel(page).locator('button:text-is("Copied") + [role="status"]')).toHaveText('Copied');
    await expect(copy).toBeVisible(); // and back
    await expect(status).toHaveText('');
    await expect(promptPanel(page).getByRole('button', { name: 'Copied', exact: true })).toHaveCount(0);
  });

  test('when the clipboard refuses, Copy selects the whole prompt and says so, and the message clears by itself', { tag: '@feature:fun' }, async ({ page }) => {
    await openFun(page);
    await refuseClipboard(page);
    await promptPanel(page).getByRole('button', { name: 'Copy prompt', exact: true }).click();
    const status = copyStatus(promptPanel(page));
    await expect(status).toHaveText(COPY_FAILED);
    await expect(status).toBeVisible();
    await expect(promptPanel(page).getByRole('button', { name: 'Copy prompt', exact: true })).toBeVisible(); // never "Copied"
    // The selection is the prompt, all of it and nothing else: one keystroke finishes the job.
    const selection = await prose(page).evaluate((el) => {
      const chosen = window.getSelection();
      const range = chosen && chosen.rangeCount === 1 ? chosen.getRangeAt(0) : undefined;
      return { whole: !!range && range.startContainer === el && range.endContainer === el && range.startOffset === 0 && range.endOffset === el.childNodes.length, text: chosen?.toString() ?? '' };
    });
    expect(selection.whole).toBe(true);
    expect(selection.text).toContain(PROMPTS.app.title);
    expect(selection.text).toContain('18. Acceptance');
    await expect(status).toHaveText('', { timeout: 10_000 }); // four seconds on
    await expect(status).toBeHidden();
  });

  test('Copy sentence copies the sentence in the box, and selects it there when the clipboard refuses', { tag: '@feature:sentence-passwords' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await start(page);
    const box = page.getByRole('textbox', { name: 'Sentence', exact: true });
    const sentence = await box.inputValue();
    expect(sentence.trim().split(/\s+/).length).toBeGreaterThan(2);
    await button(page, 'Copy sentence').click();
    await expect(button(page, 'Copied')).toHaveAttribute('title', 'Copied'); // an icon button: its name and its tip change together
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sentence);
    await expect(button(page, 'Copy sentence')).toBeVisible();

    await refuseClipboard(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await button(page, 'Copy sentence').click();
    await expect(page.getByText(COPY_FAILED, { exact: true })).toBeVisible();
    await expect(box).toBeFocused();
    expect(await box.evaluate((el) => [(el as HTMLTextAreaElement).selectionStart, (el as HTMLTextAreaElement).selectionEnd])).toEqual([0, sentence.length]);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sentence); // what was copied before is untouched
  });
});

test.describe('Accessibility and keyboard', () => {
  test('every page has one banner, one navigation named Pages and one main landmark, which holds the page', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    for (const name of PAGES) {
      await visit(page, name);
      await expect(page.getByRole('banner')).toHaveCount(1);
      await expect(page.getByRole('navigation')).toHaveCount(1);
      await expect(nav(page)).toBeVisible();
      await expect(page.getByRole('banner').getByRole('navigation', { name: 'Pages' })).toHaveCount(1); // the page links are part of the header
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('main').getByRole('heading', { name: HEADING[name], exact: true })).toBeVisible();
      await expect(page.locator('main:not([hidden])'), 'the Passwords page behind is a hidden main').toHaveCount(1);
    }
    // The cards of the Passwords page are regions by their headings, so each can be reached by name.
    await visit(page, 'Passwords');
    for (const region of ['Presets', 'Typing mode', 'Site rules', 'Fitting the sentence', 'Source text', 'Test a password', 'My list', 'This session']) {
      await expect(page.getByRole('region', { name: region, exact: true }), region).toBeVisible();
    }
  });

  test('headings run in order with no level skipped: one title, sections beneath it, and on the Fun page the prompt under a title of its own one level down', { tag: '@feature:passwords' }, async ({ page }) => {
    const outline = () => page.getByRole('heading').evaluateAll((all) => all.map((h) => ({ level: Number(h.tagName.slice(1)), text: (h.textContent ?? '').trim() })));
    const sections = (list: { level: number; text: string }[]) => list.filter((h) => h.level === 2).map((h) => h.text);
    const skips = (list: { level: number; text: string }[]) => list.filter((h, i) => i > 0 && h.level - (list[i - 1]?.level ?? 0) > 1).map((h) => h.text);

    await start(page);
    const first = await outline();
    expect(first[0]).toEqual({ level: 1, text: TITLE });
    expect(first.filter((h) => h.level === 1)).toHaveLength(1);
    expect(sections(first)).toEqual(['Presets', 'Requirement options', 'Fitting the sentence', 'Swaps', 'Source text', 'Suggestions', 'Bits: for an attacker who knows this tool', 'Test a password', 'My list', 'This session']);
    expect(skips(first)).toEqual([]);
    expect(first.every((h) => h.text !== '')).toBe(true);

    await visit(page, 'Scoring'); // the hidden Passwords page gives no headings here
    const second = await outline();
    expect(second[0]).toEqual({ level: 1, text: TITLE });
    expect(second.filter((h) => h.level === 1)).toHaveLength(1);
    expect(sections(second)).toEqual(['Strength, Raw and bits', 'Difficulty, 0 to 100', 'Memorability, 0 to 100']);
    expect(skips(second)).toEqual([]);

    await visit(page, 'Fun');
    await expect(prose(page).getByRole('heading', { level: PROMPT_LEVEL.title })).toBeVisible();
    const third = await outline();
    expect(third.slice(0, 5)).toEqual([
      { level: 1, text: TITLE },
      { level: 2, text: HEADING.Fun },
      { level: 3, text: 'How this app was made' },
      { level: PROMPT_LEVEL.title, text: PROMPTS.app.title },
      { level: PROMPT_LEVEL.section, text: '1. Principles' },
    ]);
    expect(third.filter((h) => h.level === 1)).toHaveLength(1);
    expect(skips(third)).toEqual([]);
  });

  test('every button and link on every page has an accessible name', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    // With everything a session can put on screen: an open Why, a list entry, a password under test and a draft.
    await underTest(page, 'Sleepy;otters');
    await openWhy(page);
    await cards(page).nth(1).getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('list', { name: 'My passwords' }).getByRole('listitem')).toHaveCount(1);
    await button(page, 'Strict').click();
    await expect(applyBar(page)).toBeVisible();
    for (const name of PAGES) {
      await visit(page, name);
      const controls = [...(await page.getByRole('button').all()), ...(await page.getByRole('link').all()), ...(await page.getByRole('tab').all())];
      expect(controls.length, name).toBeGreaterThanOrEqual(name === 'Passwords' ? 100 : 6);
      for (const control of controls) await expect(control, name).toHaveAccessibleName(/\S/);
      // An icon alone names nothing: each icon button has a label, and its icon is hidden from the name.
      for (const icon of await page.locator('button:visible:has(> svg:only-child)').all()) {
        await expect(icon, name).toHaveAttribute('aria-label', /\S/);
        await expect(icon.locator('svg'), name).toHaveAttribute('aria-hidden', 'true');
      }
    }
  });

  test('every field, tick box and number box on the Passwords page has a label', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await underTest(page, 'Sleepy;otters'); // brings the hint field
    const fields = await main(page).locator('input:visible, select:visible, textarea:visible').all();
    expect(fields.length).toBeGreaterThanOrEqual(25);
    for (const field of fields) await expect(field).toHaveAccessibleName(/\S/);
    // Fieldsets are groups named by their legends.
    for (const group of ['Length', 'Must contain', 'Site allows', 'Strength', 'Typing comfort', 'Style', 'Minimum swaps']) {
      await expect(page.getByRole('group', { name: group, exact: true }), group).toBeVisible();
    }
    await expect(page.getByRole('textbox', { name: 'Sentence', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Typing test', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Hint for the password under test', exact: true })).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Strength target in bits', exact: true })).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Suggestions', exact: true })).toBeVisible();
  });

  test('a row of choices says which one is pressed: exactly one in each, and pressing another moves it', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    const onePressed = async (group: Locator, choices: number, pressed: string) => {
      // The choices are the buttons that say whether they are pressed (an option changed from its mode's also gets a button that puts it back).
      const states = await group.locator('button[aria-pressed]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-pressed')));
      expect(states).toHaveLength(choices);
      expect(states.filter((state) => state === 'true'), 'one choice is pressed').toHaveLength(1);
      expect(states.filter((state) => state === 'false'), 'and every other says it is not').toHaveLength(choices - 1);
      await expect(group.getByRole('button', { pressed: true })).toHaveText(pressed);
    };
    const group = (name: string) => page.getByRole('group', { name, exact: true });
    await onePressed(group('Typing mode'), 4, 'Ten-finger');
    await onePressed(group('Typing comfort'), 3, 'Balanced');
    await onePressed(group('Separator between words'), 3, 'Auto');
    await onePressed(group('Minimum swaps'), 4, '2');
    await onePressed(group('Order by'), 3, 'Difficulty');
    await expect(group('Strength').getByRole('button', { pressed: true }).locator('strong')).toHaveText('Everyday');

    await group('Order by').getByRole('button', { name: 'Strength', exact: true }).click();
    await onePressed(group('Order by'), 3, 'Strength');
    await group('Typing comfort').getByRole('button', { name: 'Relaxed', exact: true }).click();
    await onePressed(group('Typing comfort'), 3, 'Relaxed');
    await group('Separator between words').getByRole('button', { name: 'None', exact: true }).click();
    await onePressed(group('Separator between words'), 3, 'None');

    await visit(page, 'Scoring');
    await onePressed(rubricModes(page), 4, 'Ten-finger');
    await rubricModes(page).getByRole('button', { name: 'One-handed', exact: true }).click();
    await onePressed(rubricModes(page), 4, 'One-handed');
    // The rubric's own choice is for reading the table: the mode chosen on the Passwords page is not changed by it.
    // (It is marked "changed" there because two of its options were, above.)
    await visit(page, 'Passwords');
    await onePressed(group('Typing mode'), 4, 'Ten-finger (changed)');
  });

  test('Tab goes through the header links and on into the options, each with a focus ring that shows, and Enter follows a link', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    const ring = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return 'nothing has focus';
        const style = getComputedStyle(el);
        return el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 1 ? 'ring' : `no ring: ${style.outline}`;
      });
    const modes = page.getByRole('group', { name: 'Typing mode', exact: true });
    const stops = [
      page.getByRole('banner').getByRole('link', { name: 'MIT License', exact: true }),
      ...PAGES.map((name) => pageLink(page, name)),
      ...MODES.map((mode) => modes.getByRole('button', { name: mode, exact: true })),
      page.getByRole('button', { name: /^Typical site/ }),
    ];
    for (const stop of stops) {
      await page.keyboard.press('Tab');
      await expect(stop).toBeFocused();
      expect(await ring()).toBe('ring');
    }
    for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+Tab');
    await expect(pageLink(page, 'Fun')).toBeFocused();
    await page.keyboard.press('Enter');
    await showing(page, 'Fun');
    await expect(pageLink(page, 'Fun')).toBeFocused(); // focus stays on the link followed
  });

  test('on the Scoring page Tab stops only at the header, the two links and the rubric choices, never inside the hidden Passwords page', { tag: '@feature:scoring' }, async ({ page }) => {
    await start(page);
    await button(page, 'Strict').click(); // a draft: its bar must not take focus from behind either
    await visit(page, 'Scoring');
    await page.getByRole('heading', { name: HEADING.Scoring, exact: true }).click(); // focus off the link
    const stops: string[] = [];
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press('Tab');
      stops.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return '(the page)';
          return el.closest('main.columns') ? `inside the Passwords page: ${el.outerHTML.slice(0, 80)}` : (el.textContent ?? '').trim();
        }),
      );
    }
    const cycle = ['MIT License', ...PAGES, '10,001 most common passwords', 'zxcvbn', ...MODES];
    expect(stops.filter((stop) => stop.startsWith('inside'))).toEqual([]);
    expect(new Set(stops.filter((stop) => stop !== '(the page)'))).toEqual(new Set(cycle));
    // In order, wherever the first Tab landed.
    const from = stops.indexOf('MIT License');
    expect(stops.slice(from, from + cycle.length)).toEqual(cycle);
  });

  test('About this sentence opens and closes from the keyboard', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await start(page);
    const summary = page.getByText('About this sentence', { exact: true });
    const about = page.locator('details').filter({ has: summary });
    const body = about.getByText(/^Every suggestion below is built from the sentence in this box/);
    await expect(about).toHaveJSProperty('open', false);
    await expect(body).toBeHidden();
    await button(page, 'Generate sentence').focus();
    await page.keyboard.press('Tab');
    await expect(summary).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(about).toHaveJSProperty('open', true);
    await expect(body).toBeVisible();
    await expect(about).toContainText('Type your own sentence, or edit the generated one, and submit it (Enter submits): it is then labelled Custom.');
    await page.keyboard.press('Space');
    await expect(about).toHaveJSProperty('open', false);
    await expect(body).toBeHidden();
    await expect(summary).toBeFocused();
  });

  test('with unapplied changes, Enter and Space on About this sentence open and close it and keep them, while Ctrl+Enter there submits', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    // The bar's "Enter anywhere submits" leaves a <summary> its own Enter, as it does buttons, links and selects.
    await start(page);
    const summary = page.getByText('About this sentence', { exact: true });
    const about = page.locator('details').filter({ has: summary });
    await button(page, 'Strict').click();
    await expect(applyBar(page)).toBeVisible();
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(about).toHaveJSProperty('open', true);
    await expect(applyBar(page)).toBeVisible();
    expect((await savedConfig(page)).options.comfort).toBe('balanced');
    await page.keyboard.press('Enter');
    await expect(about).toHaveJSProperty('open', false);
    await page.keyboard.press('Space');
    await expect(about).toHaveJSProperty('open', true);
    await expect(applyBar(page)).toBeVisible();
    expect((await savedConfig(page)).options.comfort).toBe('balanced');

    await page.keyboard.press('Control+Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await settledPasswords(page);
    expect((await savedConfig(page)).options.comfort).toBe('strict');
    await expect(about).toHaveJSProperty('open', true);
  });
});

test.describe('Failure handling', () => {
  const errorPage = (page: Page) => page.getByRole('alert').filter({ has: page.getByRole('heading', { level: 1, name: 'Something went wrong', exact: true }) });
  const forget = (page: Page) => errorPage(page).getByRole('button', { name: 'Forget this session and reload', exact: true });

  test.describe('a page whose code cannot be fetched', () => {
    // The browser reports the script that failed, React the error it became, and the app's error page logs what it caught.
    test.use({ expectedErrors: /Failed to load resource: net::ERR_FAILED|Failed to fetch dynamically imported module|Elegant Passwords hit an unexpected error/ });

    test('a page whose code cannot load shows the error page, and its button reloads into that page with the session forgotten and the rest kept', { tag: '@feature:passwords' }, async ({ page }) => {
      const first = await start(page);
      const kept = first[0] ?? '';
      await cards(page).first().getByRole('button', { name: 'Add', exact: true }).click();
      await button(page, 'Strict').click();
      const batch = await submit(page);
      await expect(zxcvbnBadge(cards(page).first())).toHaveText(ZXCVBN_WORD); // nothing else is on its way

      await page.route('**/*', (route) => (route.request().resourceType() === 'script' ? route.abort() : route.continue()));
      await pageLink(page, 'Fun').click();
      await expect(errorPage(page)).toBeVisible(); // its code or one of its domains, whichever fails first
      await expect(errorPage(page).getByRole('paragraph').first()).toHaveText(/^Failed to fetch dynamically imported module: http:\/\/127\.0\.0\.1:\d+\/\S*(FunPage|prompts|cli)\S*$/);
      await expect(errorPage(page)).toContainText('This is a bug in the app, not a problem with your settings. Nothing has been sent anywhere. Starting again forgets the passwords on screen and the sentences in this tab; My list and your settings stay.');
      // The error page stands in for the whole app: no header, no page links, nothing of the pages.
      await expect(page.getByRole('banner')).toHaveCount(0);
      await expect(page.getByRole('navigation')).toHaveCount(0);
      await expect(page.getByRole('button')).toHaveCount(1);

      await page.unrouteAll({ behavior: 'wait' });
      await forget(page).click();
      await showing(page, 'Fun'); // the page asked for, now that its code can load
      await expect(page).toHaveURL(/#\/fun$/);
      await expect(prose(page)).toBeVisible();
      await visit(page, 'Passwords');
      const after = await settledPasswords(page);
      expect(after, 'the session was forgotten: a new sentence, new passwords').not.toEqual(batch);
      await expect(page.getByRole('list', { name: 'My passwords' }).getByRole('listitem')).toHaveCount(1);
      await expect(page.getByRole('list', { name: 'My passwords' })).toContainText(kept);
      await expect(button(page, 'Strict')).toHaveAttribute('aria-pressed', 'true');
      expect((await savedConfig(page)).options.comfort).toBe('strict');
    });
  });

  test.describe('a stored session that cannot be drawn', () => {
    test.use({ expectedErrors: new RegExp(`${CRASH_MESSAGE}|Elegant Passwords hit an unexpected error`) });

    test('a stored session the page cannot draw brings the error page back on every reload, until its button forgets the session', { tag: '@feature:passwords' }, async ({ page }) => {
      // A record the store's checks turn away never reaches a render, so the failure is planted in the page: while the
      // tab's stored session is the marked one, drawing a figure throws. What this test holds is the way out.
      const before = await start(page);
      await expect.poll(() => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? '{}').outcome?.ok, STORED.session)).toBe(true);
      await markSessionToCrash(page);
      await crashOnRender(page, 'load');
      const marked = await page.evaluate((key) => sessionStorage.getItem(key), STORED.session);

      await page.reload();
      await expect(errorPage(page)).toBeVisible();
      await expect(errorPage(page).getByRole('paragraph').first()).toHaveText(CRASH_MESSAGE); // the error's own message, shown as it is
      await expect(errorPage(page)).toContainText('Nothing has been sent anywhere.');
      expect(await page.evaluate((key) => sessionStorage.getItem(key), STORED.session), 'the record is still there').toBe(marked);
      await page.reload(); // a plain reload reads the same record and fails the same way
      await expect(errorPage(page)).toBeVisible();

      await forget(page).click();
      const after = await settledPasswords(page);
      await showing(page, 'Passwords');
      expect(after).not.toEqual(before);
      await expect(page.getByRole('alert')).toHaveCount(0);
      const stored = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? '{}') as { round?: number; outcome?: { ok: boolean } | null }, STORED.session);
      await expect.poll(async () => (await stored()).outcome?.ok, { message: 'a fresh session is stored' }).toBe(true);
      expect((await stored()).round).not.toBe(CRASH_ROUND);
      await page.reload();
      expect(await settledPasswords(page), 'and a reload keeps it, as usual').toEqual(after);
    });
  });

  test('work that takes over two seconds raises a notice naming it and how long it took, on every page until dismissed', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await start(page);
    const notice = page.getByRole('region', { name: 'Slow work' });
    await expect(notice).toHaveCount(0);
    await stallOnce(page, 2100);
    await button(page, 'Refresh').click();
    const message = notice.getByRole('alert');
    await expect(message).toHaveText(/^Making passwords took \d+\.\d s, over the 2\.0 s this app allows\. Looser settings, shorter text or a faster device make it quicker\.$/);
    const [seconds = NaN] = numbersIn(await textOf(message), /took (\d+\.\d) s/);
    expect(seconds).toBeGreaterThanOrEqual(2.1);
    expect(seconds).toBeLessThan(10);
    // Slow is not failed: the batch arrived.
    expect(await settledPasswords(page)).not.toEqual(before);
    for (const name of ['Scoring', 'Fun', 'Passwords'] as const) {
      await visit(page, name);
      await expect(notice, name).toBeVisible();
    }
    // A newer report takes the place of the one showing: still one notice, with the new figure.
    await stallOnce(page, 2700);
    await button(page, 'Refresh').click();
    await expect.poll(async () => numbersIn(await textOf(message), /took (\d+\.\d) s/)[0]).toBeGreaterThanOrEqual(2.7);
    await expect(notice).toHaveCount(1);
    await expect(notice.getByRole('button')).toHaveText(['Dismiss']);
    await notice.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await expect(notice).toHaveCount(0);
    // Quick work afterwards raises nothing.
    await button(page, 'Refresh').click();
    await settledPasswords(page);
    await expect(notice).toHaveCount(0);
  });

  test('Escape inside the slow notice dismisses it and leaves unapplied changes alone; the notice stands above their bar', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await stallOnce(page, 2100);
    await button(page, 'Refresh').click();
    const notice = page.getByRole('region', { name: 'Slow work' });
    await expect(notice).toBeVisible();
    await settledPasswords(page);
    await button(page, 'Strict').click();
    await expect(applyBar(page)).toBeVisible();
    const [above, below] = [await notice.getByRole('button', { name: 'Dismiss', exact: true }).boundingBox(), await applyBar(page).getByRole('button', { name: 'Discard', exact: true }).boundingBox()];
    expect((above?.y ?? 0) + (above?.height ?? 0), 'the notice ends above the bar').toBeLessThanOrEqual(below?.y ?? 0);

    await notice.getByRole('button', { name: 'Dismiss', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(notice).toHaveCount(0);
    await page.waitForTimeout(200); // a discard would have happened by now
    await expect(applyBar(page)).toBeVisible();
    await expect(button(page, 'Strict')).toHaveAttribute('aria-pressed', 'true');
    // With the notice gone, Escape is the page's again.
    await page.keyboard.press('Escape');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(button(page, 'Balanced')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the slow notice stands above the bar of unapplied changes only where the bar shows: on Scoring and Fun it is at the foot of the page', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await stallOnce(page, 2100);
    await button(page, 'Refresh').click();
    const notice = page.getByRole('region', { name: 'Slow work' });
    await expect(notice).toBeVisible();
    await settledPasswords(page);
    /** How far the notice ends above the foot of the window. */
    const lift = async () => {
      const box = (await notice.boundingBox())!;
      return Math.round(page.viewportSize()!.height - (box.y + box.height));
    };
    const atFoot = await lift();
    await button(page, 'Strict').click();
    await expect(applyBar(page)).toBeVisible();
    await expect.poll(lift, 'lifted clear of the bar').toBeGreaterThan(atFoot + 40);
    for (const name of ['Scoring', 'Fun'] as const) {
      await visit(page, name);
      await expect(applyBar(page)).toBeHidden(); // the draft is still there, behind
      await expect.poll(lift, `${name}: no bar to stand above`).toBe(atFoot);
    }
    await visit(page, 'Passwords');
    await expect(applyBar(page)).toBeVisible();
    await expect.poll(lift, 'and above the bar again').toBeGreaterThan(atFoot + 40);
  });
});

test.describe('Network and storage', () => {
  test('the build carries a Content-Security-Policy, first in its head, that allows its own files and no connection; the dev server carries none', { tag: '@feature:passwords' }, async ({ page }, info) => {
    await start(page);
    const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(page.locator('head > meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    if (info.project.name !== 'built') {
      await expect(policy).toHaveCount(0); // the dev server needs inline scripts for hot reloading
      return;
    }
    await expect(policy).toHaveAttribute('content', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
    await expect(page.locator('head > :first-child')).toHaveAttribute('http-equiv', 'Content-Security-Policy'); // before anything it has to govern
    // And the page asks for nothing the policy would have to stop: no inline script or style, every file its own.
    await expect(page.locator('script:not([src]), style, [style*="url("]')).toHaveCount(0);
    const files = await page.locator('script[src], link[href]').evaluateAll((all) => all.map((el) => new URL(el.getAttribute('src') ?? el.getAttribute('href') ?? '', location.href).origin === location.origin));
    expect(files.length).toBeGreaterThan(1);
    expect(files.every(Boolean)).toBe(true);
  });

  test('a whole session asks nothing of any other origin, sends nothing and opens no socket to one', { tag: '@feature:passwords' }, async ({ page, context, baseURL }, info) => {
    const origin = new URL(baseURL ?? '').origin;
    const elsewhere: string[] = [];
    const methods = new Set<string>();
    const sockets: string[] = [];
    page.on('request', (request) => {
      methods.add(request.method());
      const url = request.url();
      if (!url.startsWith(`${origin}/`) && !url.startsWith(`blob:${origin}/`) && !url.startsWith('data:')) elsewhere.push(url);
    });
    page.on('websocket', (socket) => sockets.push(socket.url()));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await start(page);
    await button(page, 'Strict').click();
    await submit(page);
    await button(page, 'Refresh').click();
    await settledPasswords(page);
    await button(page, 'Generate sentence').click();
    await settledPasswords(page);
    const sentence = page.getByRole('textbox', { name: 'Sentence', exact: true });
    await sentence.fill('quiet harbours keep old boats');
    await sentence.press('Enter');
    await expect(page.getByTestId('sentence-source')).toHaveText('Custom');
    await settledPasswords(page);
    await openWhy(page);
    await underTest(page, 'Sleepy;otters;swim', 'sleepy otters swim');
    await cards(page).first().getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('list', { name: 'My passwords' }).getByRole('listitem')).toHaveCount(1);
    await button(page, 'Copy sentence').click();
    await visit(page, 'Scoring');
    await rubricFor(page, 'One-handed');
    await visit(page, 'Fun');
    await promptPanel(page).getByRole('button', { name: 'Copy prompt', exact: true }).click();
    await downloadMarkdown(page);
    await promptTab(page, 'cli').click();
    await downloadMarkdown(page);
    await page.reload();
    await showing(page, 'Fun');
    await visit(page, 'Passwords');
    await settledPasswords(page);
    await button(page, 'Forget this session').click();
    await settledPasswords(page);

    expect(elsewhere).toEqual([]);
    expect([...methods], 'the page only ever fetches its own files').toEqual(['GET']);
    // The dev server's hot reloading keeps a socket to itself; the build opens none at all.
    expect(sockets.filter((url) => new URL(url).host !== new URL(origin).host)).toEqual([]);
    if (info.project.name === 'built') expect(sockets).toEqual([]);
    expect(await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => !name.startsWith('data:') && new URL(name).origin !== location.origin))).toEqual([]);
  });

  test.describe('a request to another origin', () => {
    // Chromium logs each request the policy stops as a console error; those are the point of the test.
    test.use({ expectedErrors: /Content Security Policy/ });

    test('the Content-Security-Policy of the build stops a request to another origin, whatever makes it: fetch, a socket, a beacon or an image', { tag: '@feature:passwords' }, async ({ page }, info) => {
      test.skip(info.project.name !== 'built', 'the dev server has no Content-Security-Policy');
      await start(page);
      // example.invalid is reserved and resolves nowhere: even unblocked, nothing would be reached.
      const outcome = await page.evaluate(async () => {
        const stopped: string[] = [];
        document.addEventListener('securitypolicyviolation', (e) => stopped.push(`${e.effectiveDirective} ${e.disposition} ${e.blockedURI}`));
        const fetched = await fetch('https://example.invalid/collect', { method: 'POST', body: 'x' }).then(
          () => 'sent',
          (error: unknown) => String(error),
        );
        const image = await new Promise<string>((resolve) => {
          const img = new Image();
          img.onload = () => resolve('loaded');
          img.onerror = () => resolve('refused');
          img.src = 'https://example.invalid/pixel.png';
        });
        const socket = await new Promise<string>((resolve) => {
          const ws = new WebSocket('wss://example.invalid/');
          ws.onopen = () => resolve('opened');
          ws.onerror = () => resolve('refused');
        });
        navigator.sendBeacon('https://example.invalid/beacon', 'x');
        await new Promise((resolve) => setTimeout(resolve, 200));
        return { fetched, image, socket, stopped };
      });
      expect(outcome.fetched).toBe('TypeError: Failed to fetch');
      expect(outcome.image).toBe('refused');
      expect(outcome.socket).toBe('refused');
      expect(outcome.stopped).toEqual([
        'connect-src enforce https://example.invalid/collect',
        'img-src enforce https://example.invalid/pixel.png',
        'connect-src enforce wss://example.invalid/',
        'connect-src enforce https://example.invalid/beacon',
      ]);
      // The app itself is none the worse.
      await button(page, 'Refresh').click();
      await settledPasswords(page);
    });
  });

  test('on its own origin the app keeps exactly five records: settings, count, order and My list in localStorage, the session in sessionStorage', { tag: '@feature:passwords' }, async ({ page, context }) => {
    const batch = await start(page);
    const typed = 'Sleepy;otters;swim';
    await underTest(page, typed, 'sleepy otters swim'); // typed into the typing test: kept nowhere
    await cards(page).first().getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('list', { name: 'My passwords' }).getByRole('listitem')).toHaveCount(1);
    await button(page, 'Strict').click(); // a draft: kept nowhere until submitted
    await expect(applyBar(page)).toBeVisible();

    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).sort())).toEqual([...STORED.local].sort());
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([STORED.session]);
    const stored = await page.evaluate(() => ({ local: { ...localStorage } as Record<string, string>, session: { ...sessionStorage } as Record<string, string> }));
    const read = (key: string) => JSON.parse(stored.local[key] ?? stored.session[key] ?? 'null');

    const config = read(CONFIG_KEY);
    expect(config).toMatchObject({ version: 2, 'app-mode': 'sentences', 'typing-mode': 'ten-finger', options: { strength: 'everyday', comfort: 'balanced' } });
    expect(Object.keys(config).sort()).toEqual(['app-mode', 'options', 'rules', 'sentence', 'typing-mode', 'version']);
    expect(read('elegant-passwords:count:v1')).toBe(batch.length);
    expect(read('elegant-passwords:sort:v1')).toBe('difficulty');
    const list = read('elegant-passwords:selected:v1');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ password: batch[0], config }); // an entry carries the settings it was made with
    expect(typeof list[0].hint).toBe('string');
    const session = read(STORED.session);
    expect(Object.keys(session).sort()).toEqual(['generated', 'key', 'outcome', 'round']);
    expect(session.outcome.ok).toBe(true);
    expect(session.outcome.suggestions.map((s: { password: string }) => s.password).sort()).toEqual([...batch].sort());
    const everything = JSON.stringify(stored);
    expect(everything).not.toContain(typed);
    expect(everything).not.toContain('sleepy otters');
    expect(everything).not.toContain('"comfort":"strict"');

    // Nowhere else: no cookie, no database, no cache, no service worker.
    expect(await page.evaluate(() => document.cookie)).toBe('');
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(async () => ({ databases: (await indexedDB.databases()).length, caches: (await caches.keys()).length, workers: (await navigator.serviceWorker.getRegistrations()).length }))).toEqual({ databases: 0, caches: 0, workers: 0 });
    // The other pages keep nothing of their own.
    await visit(page, 'Scoring');
    await rubricFor(page, 'Two-finger');
    await visit(page, 'Fun');
    await promptTab(page, 'cli').click();
    expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].sort())).toEqual([...STORED.local, STORED.session].sort());
  });
});

test.describe('Columns and scrolling', () => {
  test('the layout changes exactly at 1100, 800 and 600 px, and a draft, an open Why and the passwords stay through every change', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await start(page);
    await openWhy(page);
    await button(page, 'Strict').click();
    const layouts: [width: number, layout: string, shrunk: string[]][] = [
      [1101, 'columns', []],
      [1100, 'columns medium outer-options', ['Testing']],
      [801, 'columns medium outer-options', ['Testing']],
      [800, 'columns narrow focus-suggestions', ['Options', 'Testing']],
      [601, 'columns narrow focus-suggestions', ['Options', 'Testing']],
      [600, 'columns narrow phone focus-suggestions', []],
      [1280, 'columns', []],
    ];
    for (const [width, layout, shrunk] of layouts) {
      await resize(page, width);
      await expect(main(page), `${width} px`).toHaveClass(layout);
      await expect(strips(page), `${width} px`).toHaveCount(shrunk.length);
      if (shrunk.length) await expect(strips(page), `${width} px`).toHaveText(shrunk);
      // On a phone the bar's tabs choose the column and the page links fold behind its menu.
      await expect(page.getByRole('tablist', { name: 'Sections' }), `${width} px`).toHaveCount(width <= 600 ? 1 : 0);
      await expect(nav(page), `${width} px`).toHaveCount(width <= 600 ? 0 : 1);
      await expect(applyBar(page), `${width} px`).toBeVisible();
      await expect(cards(page).first().getByRole('button', { name: 'Hide why', exact: true }), `${width} px`).toBeVisible();
      expect(await passwords(page), `${width} px`).toEqual(before);
    }
    await expect(button(page, 'Strict')).toHaveAttribute('aria-pressed', 'true');
    expect((await savedConfig(page)).options.comfort).toBe('balanced'); // still a draft
  });

  test('the medium range starts over with Options open each time the width enters it, while the narrow range keeps the column chosen', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await resize(page, 1000);
    await expect(main(page)).toHaveClass('columns medium outer-options');
    await strip(page, 'Testing').click();
    await expect(main(page)).toHaveClass('columns medium outer-list');
    await resize(page, 1280);
    await expect(main(page)).toHaveClass('columns');
    for (const heading of ['Requirement options', 'Suggestions', 'Test a password']) await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await resize(page, 1000);
    await expect(main(page)).toHaveClass('columns medium outer-options'); // not where it was left

    await resize(page, 700);
    await expect(main(page)).toHaveClass('columns narrow focus-suggestions');
    await strip(page, 'Testing').click();
    await expect(main(page)).toHaveClass('columns narrow focus-list');
    await resize(page, 500); // the same choice, now made by the phone bar's tabs
    await expect(main(page)).toHaveClass('columns narrow phone focus-list');
    await expect(page.getByRole('tab', { name: 'Testing', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Options', exact: true }).click();
    await resize(page, 1000);
    await expect(main(page)).toHaveClass('columns medium outer-options');
    await resize(page, 700);
    await expect(main(page)).toHaveClass('columns narrow focus-options'); // as chosen on the phone bar
    await expect(strips(page)).toHaveText(['Suggestions', 'Testing']);
  });

  test('a column opened from its strip button takes keyboard focus, and Tab goes on into it', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await resize(page, 1000);
    await expect(strip(page, 'Testing')).toHaveAttribute('aria-controls', 'section-panel-list');
    await expect(column(page, 'list')).toBeHidden();
    await strip(page, 'Testing').click();
    await expect(column(page, 'list')).toBeVisible();
    await expect(column(page, 'list')).toBeFocused(); // the button it was on is gone
    await page.keyboard.press('Tab');
    await expect(testing(page).getByLabel('Typing test', { exact: true })).toBeFocused();
    // By keyboard alone: Enter on the button that Options has become.
    await expect(strips(page)).toHaveText(['Options']);
    await expect(strip(page, 'Options')).toHaveAttribute('aria-controls', 'section-panel-options');
    await strip(page, 'Options').focus();
    await page.keyboard.press('Enter');
    await expect(column(page, 'options')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('group', { name: 'Typing mode', exact: true }).getByRole('button', { name: 'Two-finger', exact: true })).toBeFocused();

    await resize(page, 700);
    await expect(main(page)).toHaveClass('columns narrow focus-suggestions');
    await strip(page, 'Testing').focus();
    await page.keyboard.press('Space');
    await expect(main(page)).toHaveClass('columns narrow focus-list');
    await expect(column(page, 'list')).toBeFocused();
    await strip(page, 'Suggestions').click();
    await expect(column(page, 'suggestions')).toBeFocused();
    // Focus was moved without scrolling the page under the reader.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('a wheel that counts in lines or screens moves the page first like one that counts in pixels; a zooming wheel and a wheel upwards are left alone', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    /** Sends one wheel step to the middle column from the top of the page, and says whether the app took it and where the page went. */
    const wheel = (step: { deltaY: number; deltaMode?: number; ctrlKey?: boolean; metaKey?: boolean }, from = 0) =>
      page.evaluate(
        ([init, top]) => {
          window.scrollTo(0, top);
          const target = document.querySelector('main > .results');
          const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
          target?.dispatchEvent(event);
          return { taken: event.defaultPrevented, pageY: window.scrollY, column: target?.scrollTop };
        },
        [step, from] as const,
      );
    // Where the page stops: the columns have reached the top and stick there.
    const stop = await page.evaluate(() => {
      const columns = document.querySelector('main');
      const stickyTop = parseFloat(getComputedStyle(columns?.firstElementChild ?? document.body).top) || 0;
      return Math.min((columns?.getBoundingClientRect().top ?? 0) + window.scrollY - stickyTop, document.documentElement.scrollHeight - window.innerHeight);
    });
    expect(stop).toBeGreaterThan(100);

    expect(await wheel({ deltaY: 25 })).toEqual({ taken: true, pageY: 25, column: 0 });
    expect(await wheel({ deltaY: 1, deltaMode: 1 }), 'a line is 40 px').toEqual({ taken: true, pageY: 40, column: 0 });
    expect(await wheel({ deltaY: 2, deltaMode: 1 })).toEqual({ taken: true, pageY: 80, column: 0 });
    const screen = await wheel({ deltaY: 1, deltaMode: 2 });
    expect(screen.taken).toBe(true);
    expect(Math.abs(screen.pageY - stop), 'a screen goes as far as the page goes: to where the columns stick').toBeLessThanOrEqual(1);
    // Not the app's to take: pinch zoom and Ctrl or Cmd + wheel, a wheel upwards, and any wheel once the header is gone.
    expect(await wheel({ deltaY: 100, ctrlKey: true })).toEqual({ taken: false, pageY: 0, column: 0 });
    expect(await wheel({ deltaY: 100, metaKey: true })).toEqual({ taken: false, pageY: 0, column: 0 });
    expect(await wheel({ deltaY: -100 })).toEqual({ taken: false, pageY: 0, column: 0 });
    expect(await wheel({ deltaY: -100 }, 50)).toEqual({ taken: false, pageY: 50, column: 0 });
    expect((await wheel({ deltaY: 100 }, Math.ceil(stop))).taken).toBe(false);
  });

  test('in the medium range the wheel moves the page first and then the column; in the narrow range it only ever moves the page', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    const state = () =>
      page.evaluate(() => {
        const top = (selector: string) => document.querySelector(selector)?.scrollTop ?? -1;
        const columns = document.querySelector('main');
        const stickyTop = parseFloat(getComputedStyle(columns?.firstElementChild ?? document.body).top) || 0;
        const stop = Math.min((columns?.getBoundingClientRect().top ?? 0) + window.scrollY - stickyTop, document.documentElement.scrollHeight - window.innerHeight);
        return { pageY: window.scrollY, options: top('main > .sidebar'), middle: top('main > .results'), stop };
      });
    const over = async (selector: string) => {
      const box = await page.locator(selector).boundingBox();
      await page.mouse.move((box?.x ?? 0) + 60, Math.max(10, (box?.y ?? 0) + 40)); // by coordinates: hover() would scroll first
    };

    await resize(page, 1000, 600);
    await expect(main(page)).toHaveClass('columns medium outer-options');
    await page.evaluate(() => window.scrollTo(0, 0));
    const { stop } = await state();
    await over('main > .results');
    await page.mouse.wheel(0, 60);
    await expect.poll(async () => (await state()).pageY).toBe(60);
    expect((await state()).middle, 'the column waits for the header to go').toBe(0);
    for (let i = 0; i < 15; i++) await page.mouse.wheel(0, 200);
    await expect.poll(async () => (await state()).middle).toBeGreaterThan(0);
    const scrolled = await state();
    expect(Math.abs(scrolled.pageY - stop), 'the page stopped where the columns stick').toBeLessThanOrEqual(1);
    expect(scrolled.options, 'the other open column did not move').toBe(0);

    await resize(page, 700, 600);
    await expect(main(page)).toHaveClass('columns narrow focus-suggestions');
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('main > *')) el.scrollTop = 0;
      window.scrollTo(0, 0);
    });
    expect(await page.locator('main > .results').evaluate((el) => getComputedStyle(el).overflowY), 'the open column is part of the page, with no scroller of its own').toBe('visible');
    await over('main > .results');
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 200);
    await expect.poll(async () => (await state()).pageY).toBeGreaterThan(1500);
    expect((await state()).middle).toBe(0);
  });

  test('where scroll bars take up room, an area shows its bar only while the pointer is over it or it scrolls; overlay scroll bars are left alone', { tag: '@feature:passwords' }, async ({ page, baseURL }) => {
    // The test's own browser hides scroll bars (Playwright's headless default), as a Mac or a phone overlays them: nothing is marked.
    await start(page);
    await expect(page.locator('html')).not.toHaveClass(/classic-scrollbars/);
    await page.locator('main > .sidebar').hover();
    await page.locator('main > .sidebar').evaluate((el) => {
      el.scrollTop = 200;
    });
    await expect.poll(() => page.locator('main > .sidebar').evaluate((el) => el.scrollTop)).toBe(200);
    await expect(page.locator('.scrollbar-shown')).toHaveCount(0);

    // Scroll bars that take up room need a browser started without that default.
    const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
    try {
      const classic = await browser.newPage({ baseURL, viewport: { width: 1280, height: 600 } });
      const errors: string[] = [];
      classic.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      classic.on('pageerror', (error) => errors.push(error.message));
      await start(classic);
      await expect(classic.locator('html')).toHaveClass(/(^|\s)classic-scrollbars(\s|$)/);
      const shown = classic.locator('.scrollbar-shown');
      const options = classic.locator('main > .sidebar');
      const middle = classic.locator('main > .results');
      const over = async (area: Locator) => {
        const box = await area.boundingBox();
        await classic.mouse.move((box?.x ?? 0) + 50, (box?.y ?? 0) + 100);
      };
      await classic.mouse.move(640, 5); // over the header: no area that scrolls
      await expect(shown).toHaveCount(0);
      await over(options);
      await expect(options).toHaveClass(/scrollbar-shown/);
      await expect(shown).toHaveCount(1);
      await over(middle);
      await expect(middle).toHaveClass(/scrollbar-shown/);
      await expect(shown).toHaveCount(1); // the one left is hidden again
      await classic.mouse.move(640, 5);
      await expect(shown).toHaveCount(0);
      // Scrolling shows the bar without the pointer, and for a little under a second after the scrolling stops.
      const scrolledAt = Date.now();
      await options.evaluate((el) => {
        el.scrollTop = 200;
      });
      await expect(options).toHaveClass(/scrollbar-shown/);
      await expect(options).not.toHaveClass(/scrollbar-shown/, { timeout: 5000 });
      expect(Date.now() - scrolledAt, 'shown for 900 ms after the scroll').toBeGreaterThanOrEqual(850);
      expect(await options.evaluate((el) => el.scrollTop), 'redrawing the bar leaves the column where it was').toBe(200);
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
});

test.describe('Phone bar', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });

  const menu = (page: Page) => page.getByRole('button', { name: 'Pages', exact: true });
  /** The page links: in the document while the menu is closed, hidden. */
  const links = (page: Page) => page.locator('#phone-pages');
  const sectionTab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name, exact: true });

  test('phone: the menu button opens and closes the page links, and a tap anywhere else closes them', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await expect(main(page)).toHaveClass('columns narrow phone focus-suggestions');
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(links(page)).toBeHidden();
    await menu(page).click();
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(links(page)).toBeVisible();
    await expect(nav(page).getByRole('link')).toHaveText([...PAGES]);
    await expect(nav(page).locator('[aria-current="page"]')).toHaveText(['Passwords']);
    await menu(page).click(); // the button again
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(links(page)).toBeHidden();
    await menu(page).click();
    await expect(links(page)).toBeVisible();
    await page.getByRole('banner').getByRole('heading', { level: 1 }).tap(); // outside the menu
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(links(page)).toBeHidden();
    // A tap on the open menu itself, between its links, is not "anywhere else".
    await menu(page).click();
    await links(page).dispatchEvent('pointerdown');
    await page.waitForTimeout(200); // it would have closed by now
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('tablist', { name: 'Sections' })).toBeVisible(); // the column tabs stay beside the menu
  });

  test('phone: Escape closes the menu, hands focus back to its button and leaves unapplied changes alone', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await sectionTab(page, 'Options').click();
    await button(page, 'Strict').click();
    await expect(applyBar(page)).toBeVisible();
    await menu(page).click();
    await expect(links(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(menu(page)).toBeFocused();
    await expect(applyBar(page)).toBeVisible();
    // From a link inside the menu too: focus never drops to the page.
    await menu(page).click();
    await nav(page).getByRole('link', { name: 'Fun', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(links(page)).toBeHidden();
    await expect(menu(page)).toBeFocused();
    await page.waitForTimeout(200); // a discard would have happened by now
    await expect(applyBar(page)).toBeVisible();
    await expect(button(page, 'Strict')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/); // no page was chosen
    // With the menu closed, Escape is the page's again: it discards.
    await page.keyboard.press('Escape');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(button(page, 'Balanced')).toHaveAttribute('aria-pressed', 'true');
  });

  test('phone: choosing a page closes the menu, names the page in the bar and marks it current; the column chosen is open again on return', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    await sectionTab(page, 'Testing').click();
    await expect(main(page)).toHaveClass('columns narrow phone focus-list');
    await expect(page.locator('.phone-page')).toHaveCount(0);

    await menu(page).click();
    await nav(page).getByRole('link', { name: 'Fun', exact: true }).click();
    await expect(page.getByRole('heading', { name: HEADING.Fun, exact: true })).toBeVisible();
    await expect(page).toHaveURL(/#\/fun$/);
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(links(page)).toBeHidden();
    await expect(page.locator('.phone-page')).toHaveText('Fun');
    await expect(page.getByRole('tablist', { name: 'Sections' })).toHaveCount(0); // the page's name stands where the column tabs were
    await expect(page.getByRole('tablist')).toHaveCount(1); // the Fun page's own
    await menu(page).click();
    await expect(nav(page).locator('[aria-current="page"]')).toHaveText(['Fun']);
    // The page already open: the menu closes all the same.
    await nav(page).getByRole('link', { name: 'Fun', exact: true }).click();
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.phone-page')).toHaveText('Fun');

    await menu(page).click();
    await nav(page).getByRole('link', { name: 'Scoring', exact: true }).click();
    await expect(page.locator('.phone-page')).toHaveText('Scoring');
    await expect(page.getByRole('heading', { name: HEADING.Scoring, exact: true })).toBeVisible();
    await menu(page).click();
    await nav(page).getByRole('link', { name: 'Passwords', exact: true }).click();
    await expect(page.locator('.phone-page')).toHaveCount(0);
    await expect(sectionTab(page, 'Testing')).toHaveAttribute('aria-selected', 'true');
    await expect(main(page)).toHaveClass('columns narrow phone focus-list');
    await expect(testing(page).getByLabel('Typing test', { exact: true })).toBeVisible();
  });

  test('phone: the section tabs are a tab list: the arrow keys, Home and End choose the column, and each tab names its panel', { tag: '@feature:passwords' }, async ({ page }) => {
    await start(page);
    const ids: Record<string, Column> = { Options: 'options', Suggestions: 'suggestions', Testing: 'list' };
    await expect(page.getByRole('tablist', { name: 'Sections' }).getByRole('tab')).toHaveText(Object.keys(ids));
    const chosen = async (name: string) => {
      await expect(main(page)).toHaveClass(`columns narrow phone focus-${ids[name]}`);
      for (const [tab, id] of Object.entries(ids)) {
        await expect(sectionTab(page, tab)).toHaveAttribute('aria-selected', String(tab === name));
        await expect(sectionTab(page, tab)).toHaveAttribute('tabindex', tab === name ? '0' : '-1'); // one tab stop
        await expect(sectionTab(page, tab)).toHaveAttribute('aria-controls', `section-panel-${id}`);
        await expect(column(page, id)).toHaveAttribute('aria-labelledby', `section-tab-${id}`);
        await expect(column(page, id)).toHaveAttribute('role', 'tabpanel');
        if (tab === name) await expect(column(page, id)).toBeVisible();
        else await expect(column(page, id)).toBeHidden();
      }
      await expect(page.getByRole('tabpanel', { name, exact: true })).toHaveCount(1);
    };
    await chosen('Suggestions');
    await sectionTab(page, 'Suggestions').focus();
    for (const [key, name] of [['ArrowRight', 'Testing'], ['ArrowRight', 'Options'], ['End', 'Testing'], ['Home', 'Options'], ['ArrowLeft', 'Testing'], ['ArrowUp', 'Suggestions'], ['ArrowDown', 'Testing']] as const) {
      await page.keyboard.press(key);
      await expect(sectionTab(page, name), `${key} moves focus with the choice`).toBeFocused();
      await chosen(name);
    }
  });
});
