// The Suggestions and Testing columns of the Passwords page, in detail: the sentence card, a suggestion card and its
// "Why?", the order and Refresh, the bits panel, the rules that leave nothing to make, the typing test, My list, the
// session card, and what happens when the browser's storage or clipboard fails, the work is slow or a render crashes.
// smoke.spec.ts and mobile.spec.ts cover the basics of each; these pin what a card, a panel or a stored record says
// exactly, and that the figures on screen agree with each other. Passwords are random, so nothing here expects a
// particular one: a known sentence or a typed password is used where a known input is needed.
//
// Two tests pin what the app does today though it looks wrong (a "$" separator read as a swap, a Shift press given no
// reason); each says so above its title, so that a fix changes it on purpose.

import type { Locator, Page } from '@playwright/test';
import { applyBar, cards, CONFIG_KEY, CRASH_MESSAGE, CRASH_ROUND, crashOnRender, everyCheckMet, expect, markSessionToCrash, openWhy, passwords, savedConfig, SESSION_KEY, settledPasswords, submit, test } from './support';

const SENTENCE = 'Sally eats sweets on Sundays';
const SELECTED_KEY = 'elegant-passwords:selected:v1';
const SORT_KEY = 'elegant-passwords:sort:v1';
const ZXCVBN_WORD = /^zxcvbn (very weak|weak|good|strong)$/;

const results = (page: Page) => page.locator('main > .results');
const sentenceBox = (page: Page) => page.getByLabel('Sentence', { exact: true });
const source = (page: Page) => page.getByTestId('sentence-source');
const die = (page: Page) => page.getByRole('button', { name: 'Generate sentence', exact: true });
const refresh = (page: Page) => page.getByRole('button', { name: 'Refresh', exact: true });
const orderBy = (page: Page, name: string) => page.getByRole('group', { name: 'Order by' }).getByRole('button', { name, exact: true });
/** The alert that takes the cards' place when the rules leave nothing to make. */
const failure = (page: Page) => results(page).getByRole('alert');
const warnings = (page: Page) => page.locator('.batch > p.warning');
const bitsPanel = (page: Page) => page.locator('section.panel.strength');
const typingField = (page: Page) => page.getByLabel('Typing test', { exact: true });
const underTest = (page: Page) => page.locator('.typing-result');
const stats = (page: Page) => underTest(page).locator('.typing-stats li');
const hintField = (page: Page) => page.getByLabel('Hint for the password under test', { exact: true });
const myList = (page: Page) => page.getByRole('list', { name: 'My passwords' });
const entries = (page: Page) => myList(page).getByRole('listitem');
const add = (card: Locator) => card.getByRole('button', { name: 'Add', exact: true });
const cardOf = (page: Page, password: string) => cards(page).filter({ has: page.getByText(password, { exact: true }) });
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const figure = (text: string) => Number(text.match(/\d+(\.\d+)?/)![0]);

/** Submits the draft where the result may be no passwords at all (support's `submit` waits for cards). */
async function submitDraft(page: Page) {
  await applyBar(page).getByRole('button', { name: 'Submit changes', exact: true }).click();
  await expect(applyBar(page)).toHaveCount(0);
}

/** Types a sentence of the user's own into the box and submits it with Enter. */
async function useSentence(page: Page, text: string): Promise<string[]> {
  await sentenceBox(page).fill(text);
  await sentenceBox(page).press('Enter');
  await expect(applyBar(page)).toHaveCount(0);
  return settledPasswords(page);
}

/** The badges in a card, a list entry or the typing test, as they read once zxcvbn's has been worked out. */
async function badgeTexts(scope: Locator): Promise<string[]> {
  await expect(scope.locator('.badge.zxcvbn')).toHaveText(ZXCVBN_WORD);
  return scope.locator('.badge').allTextContents();
}

/** Every card's password and the three figures the orders sort by. */
const figures = (page: Page) =>
  cards(page).evaluateAll((els) =>
    els.map((el) => {
      const n = (badge: string) => Number(el.querySelector(`.badge.${badge}`)!.textContent!.match(/\d+/)![0]);
      return { password: el.querySelector('.password')!.textContent!, strength: n('strength'), difficulty: n('difficulty'), memorability: n('memorability') };
    }),
  );
type Figures = Awaited<ReturnType<typeof figures>>[number];

interface StoredSession {
  key: string;
  round: number;
  outcome: { ok: boolean; suggestions: { password: string; hint: string; twists: unknown[]; twistOptions: number }[]; plan?: { bits: number } } | null;
  generated?: { slots: string[]; words: string[] };
  edited?: string;
}
interface StoredEntry {
  password: string;
  hint: string;
  zxcvbn?: { label: string; crackTime: string; estimator: string; checkedAt: string };
  config?: { options: { comfort: string } };
}
const storedSession = (page: Page): Promise<StoredSession> => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)!), SESSION_KEY);
const storedList = (page: Page): Promise<StoredEntry[] | null> => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), SELECTED_KEY);

/** Puts text on the clipboard and pastes it into the typing test's field. The context needs the clipboard permissions. */
async function pasteIntoTest(page: Page, text: string) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await typingField(page).click();
  await page.keyboard.press('Control+V');
}

/** Types a run into the typing test and ends it with Enter. */
async function run(page: Page, text: string) {
  await typingField(page).click();
  await typingField(page).pressSequentially(text, { delay: 15 });
  await page.keyboard.press('Enter');
}

/**
 * From the next load on, a write to any of these storage keys throws, as a full or blocked store does; `unblockStorage`
 * lets writes through again. The app reports a failed write on the page and logs nothing.
 */
async function blockStorage(page: Page, keys: string[]) {
  await page.addInitScript((blocked) => {
    const state = window as unknown as { blockedKeys: string[] };
    state.blockedKeys = blocked;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (state.blockedKeys.includes(key)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  }, keys);
  await page.reload();
}
const unblockStorage = (page: Page) => page.evaluate(() => void ((window as unknown as { blockedKeys: string[] }).blockedKeys = []));

/** From the next load on, the clipboard refuses every write, as it does on an insecure page or one that is not focused. */
async function refuseClipboard(page: Page) {
  await page.addInitScript(() => {
    Clipboard.prototype.writeText = () => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
  });
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test.describe('the sentence card', () => {
  test('an edit labels the sentence Custom, and edited back to the generated words it is Generated again', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    const before = await settledPasswords(page);
    const box = sentenceBox(page);
    await expect(source(page)).toHaveText('Generated');
    await expect(source(page)).toHaveClass('badge sentence-source drawn');
    await expect(box).toHaveAttribute('aria-describedby', 'sentence-source'); // the label describes the box
    const drawn = await box.inputValue();
    expect(drawn).toMatch(/^[a-z0-9]+( [a-z0-9]+){2,}$/); // the words as drawn, one space apart

    await box.fill(`${drawn} twice`);
    await expect(source(page)).toHaveText('Custom');
    await expect(source(page)).toHaveClass('badge sentence-source own');
    await expect(applyBar(page)).toBeVisible();
    await box.fill(drawn);
    await expect(source(page)).toHaveText('Generated');
    await expect(applyBar(page)).toHaveCount(0); // back to the words as drawn: nothing left to submit

    await box.fill(drawn.toUpperCase()); // a capital is an edit
    await expect(source(page)).toHaveText('Custom');

    // Spacing alone does not make the sentence the user's own: still Generated, and submitting it puts the words back as drawn.
    await box.fill(`  ${drawn.replaceAll(' ', '   ')}  `);
    await expect(source(page)).toHaveText('Generated');
    await expect(applyBar(page)).toBeVisible();
    await box.press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(box).toHaveValue(drawn);
    await page.waitForTimeout(300); // past the debounce: a batch wrongly made again would have landed
    expect(await passwords(page)).toEqual(before);
    expect((await storedSession(page)).edited).toBeUndefined();
  });

  test('an empty sentence box has no label, and submitted as spaces alone it draws a new sentence', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    const before = await settledPasswords(page);
    const box = sentenceBox(page);
    const drawn = await box.inputValue();
    await box.fill('');
    await expect(source(page)).toHaveCount(0);
    expect(await box.getAttribute('aria-describedby')).toBeNull();
    await expect(box).toHaveAttribute('placeholder', 'Type a sentence of your own, or generate one');
    await box.fill('   ');
    await expect(source(page)).toHaveCount(0);
    await box.press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(source(page)).toHaveText('Generated');
    const after = await settledPasswords(page);
    const next = await box.inputValue();
    expect(next).toMatch(/^[a-z0-9]+( [a-z0-9]+){2,}$/);
    expect(next).not.toBe(drawn);
    expect(after).not.toEqual(before);
    // The new passwords are made from the new sentence: it is their hint.
    await openWhy(page);
    await expect(cards(page).first().locator('.hint-line')).toHaveText(`Hint: ${next}`);
  });

  test('the sentence box takes at most 512 characters, typed or pasted, and a pasted line break becomes a space', { tag: '@feature:sentence-passwords' }, async ({ page, context }) => {
    await settledPasswords(page);
    const box = sentenceBox(page);
    await expect(box).toHaveAttribute('maxlength', '512');
    const long = `${SENTENCE} `.repeat(20).slice(0, 510);
    await box.fill(long);
    await box.press('Control+End');
    await box.pressSequentially('wxyz');
    await expect(box).toHaveValue(`${long}wx`); // two more fit, the rest are not taken

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const pasted = 'word '.repeat(150);
    await box.fill('');
    await page.evaluate((text) => navigator.clipboard.writeText(text), pasted);
    await box.click();
    await page.keyboard.press('Control+V');
    await expect(box).toHaveValue(pasted.slice(0, 512));

    // A sentence is one line: line breaks in a paste, and the spaces around them, become one space.
    await box.fill('');
    await page.evaluate(() => navigator.clipboard.writeText('one two\nthree four\r\n  five'));
    await box.click();
    await page.keyboard.press('Control+V');
    await expect(box).toHaveValue('one two three four five');

    // At the cap, a sentence still makes passwords that keep the rules.
    const made = await useSentence(page, `${long}wx`);
    await expect(failure(page)).toHaveCount(0);
    expect(made.length).toBeGreaterThan(0);
    for (const password of made) expect(password.length, password).toBeLessThanOrEqual(32);
  });

  test('Enter in the sentence box submits the whole draft and never adds a line; Escape first leaves the box, then discards', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await settledPasswords(page);
    const box = sentenceBox(page);
    const drawn = await box.inputValue();
    const strict = page.getByRole('button', { name: 'Strict', exact: true });

    await strict.click();
    await box.fill(SENTENCE);
    await box.press('Escape'); // in a text field Escape means back
    await expect(box).not.toBeFocused();
    await expect(box).toHaveValue(SENTENCE);
    await expect(applyBar(page)).toBeVisible();
    await page.keyboard.press('Escape'); // outside one it discards the draft, the sentence included
    await expect(applyBar(page)).toHaveCount(0);
    await expect(box).toHaveValue(drawn);
    await expect(source(page)).toHaveText('Generated');
    await expect(strict).toHaveAttribute('aria-pressed', 'false');
    expect(await passwords(page)).toEqual(before);

    await strict.click();
    await box.fill(SENTENCE);
    await box.press('Shift+Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(box).toHaveValue(SENTENCE); // no line break was typed
    expect((await savedConfig(page)).options.comfort).toBe('strict');
    const mine = await settledPasswords(page);
    expect(mine).not.toEqual(before);
    await expect(source(page)).toHaveText('Custom');
    expect((await storedSession(page)).edited).toBe(SENTENCE);

    // Ctrl+Enter, the page's "submit" from anywhere, does the same from the box.
    await box.fill(`${SENTENCE} twice`);
    await box.press('Control+Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(box).toHaveValue(`${SENTENCE} twice`);
    await expect.poll(async () => (await storedSession(page)).edited).toBe(`${SENTENCE} twice`);
    expect(await settledPasswords(page)).not.toEqual(mine);
  });

  test('the die says what a press will do: replace a custom sentence, submit a draft too, or nothing while the rules contradict', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(die(page)).toHaveAttribute('title', 'Generate a new sentence');
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    await expect(die(page)).toHaveAttribute('title', 'Generate a new sentence (submits your changes too)');
    await sentenceBox(page).fill(SENTENCE);
    await expect(die(page)).toHaveAttribute('title', 'Generate a new sentence, replacing yours (submits your changes too)');
    await sentenceBox(page).press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(die(page)).toHaveAttribute('title', 'Generate a new sentence, replacing yours');

    // A symbol required with none allowed: nothing can be applied, so the die and Refresh are off and say why.
    await page.getByRole('textbox', { name: 'Symbols', exact: true }).fill('');
    await expect(die(page)).toBeDisabled();
    await expect(die(page)).toHaveAttribute('title', 'Fix the problems in the options first');
    await expect(refresh(page)).toBeDisabled();
    await expect(refresh(page)).toHaveAttribute('title', 'Fix the problems in the options first');
  });

  test('the die replaces a custom sentence with a generated one, submits a draft with it, and draws another on each press', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const mine = await useSentence(page, SENTENCE);
    const box = sentenceBox(page);
    await page.getByRole('button', { name: 'Relaxed', exact: true }).click(); // a draft
    await die(page).click();
    await expect(applyBar(page)).toHaveCount(0);
    await expect(source(page)).toHaveText('Generated');
    const after = await settledPasswords(page);
    expect(after).not.toEqual(mine);
    const first = await box.inputValue();
    expect(first).not.toBe(SENTENCE);
    expect((await savedConfig(page)).options.comfort).toBe('relaxed');
    // The tab's stored session holds the generated sentence and no custom one.
    const session = await storedSession(page);
    expect(session.edited).toBeUndefined();
    expect(session.generated!.words.join(' ')).toBe(first);

    await die(page).click();
    await expect(box).not.toHaveValue(first);
    await expect(box).toHaveValue(/\S/);
    await expect(source(page)).toHaveText('Generated');
    expect(await settledPasswords(page)).not.toEqual(after);
  });

  test('Copy sentence puts the text in the box on the clipboard, an unsubmitted edit included', { tag: '@feature:sentence-passwords' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await settledPasswords(page);
    const box = sentenceBox(page);
    const copy = page.getByRole('button', { name: 'Copy sentence', exact: true });
    const status = page.locator('.sentence-row .copy-status'); // empty, it is not displayed, so it has no role to find it by
    const drawn = await box.inputValue();
    await expect(status).toHaveAttribute('role', 'status');
    await expect(status).toBeHidden();
    await expect(copy).toHaveAttribute('title', 'Copy sentence');
    await copy.click();
    const copied = page.getByRole('button', { name: 'Copied', exact: true });
    await expect(copied).toBeVisible();
    await expect(copied).toHaveAttribute('title', 'Copied');
    await expect(status).toHaveText('Copied'); // said to a screen reader; the button's tick shows it
    await expect(status).toHaveClass('copy-status sr-only');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(drawn);
    await expect(copy).toBeVisible(); // the button is itself again a moment later
    await expect(status).toHaveText('');
    await expect(status).toBeHidden();

    await box.fill(SENTENCE); // a draft: copied as it stands, and still a draft
    await copy.click();
    await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(SENTENCE);
    await expect(applyBar(page)).toBeVisible();
  });

  test('when the clipboard refuses, Copy sentence selects the sentence and says so', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await refuseClipboard(page);
    await settledPasswords(page);
    const box = sentenceBox(page);
    const drawn = await box.inputValue();
    const status = page.locator('.sentence-row').getByRole('status');
    await page.getByRole('button', { name: 'Copy sentence', exact: true }).click();
    await expect(status).toHaveText('Could not copy. The text is selected: copy it from the selection.');
    await expect(status).toBeVisible(); // a failure is shown, not only announced
    await expect(status).toHaveClass('copy-status failed');
    await expect(box).toBeFocused();
    expect(await box.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(drawn);
    await expect(page.getByRole('button', { name: 'Copied', exact: true })).toHaveCount(0); // it never claims a copy
    await expect(page.getByRole('button', { name: 'Copy sentence', exact: true })).toBeVisible();
  });

  test('"About this sentence" stays folded until opened, and says what Generated and Custom mean and where the sentence is kept', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const about = page.locator('.sentence-card details');
    await expect(about.locator('summary')).toHaveText('About this sentence');
    expect(await about.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
    await expect(about.locator('p').first()).toBeHidden();
    await about.locator('summary').click();
    await expect(about.locator('p')).toHaveText([
      'Every suggestion below is built from the sentence in this box, and every sentence is fitted to the rules the same way, with the options under “Fitting the sentence”. The die generates one at random from the word lists, sized to the rules, and it is labelled Generated: the bits panel counts the draw exactly, for an attacker who knows this tool. It stays until you generate another, submit the box empty, or apply a new typing mode; changing the rules or refreshing the suggestions keeps it, fitted to the new rules.',
      'Type your own sentence, or edit the generated one, and submit it (Enter submits): it is then labelled Custom. A custom sentence is no longer a random draw, so its bits are counted from the text, an estimate. Edit it back to the generated words and it is Generated again. The sentence stays in this tab until you close it and is never sent anywhere; it is only kept longer if you add a password to your list, as that password’s hint.',
    ]);
    await about.locator('summary').click();
    await expect(about.locator('p').first()).toBeHidden();
  });
});

// How each figure reads, as src/lib/readings.ts and the rubric define it: the word and the colour band follow from the number.
const strengthBand = (bits: number) => (bits >= 50 ? 'high' : bits >= 40 ? 'mid' : 'low');
const STRENGTH_WORD = { high: 'high', mid: 'fair', low: 'low' } as const;
const memorabilityBand = (score: number) => (score > 75 ? 'high' : score > 45 ? 'mid' : 'low');
const DIFFICULTY_WORDS = ['effortless', 'easy', 'moderate', 'demanding', 'hard'] as const;
const difficultyLevel = (score: number) => Math.min(4, Math.floor(score / 20.0001));
const difficultyBand = (level: number) => (level <= 1 ? 'high' : level === 2 ? 'mid' : 'low');
const ZXCVBN_READS: Record<string, { band: string; covers: string }> = {
  'very weak': { band: 'low', covers: 'seconds to minutes' },
  weak: { band: 'mid', covers: 'hours to weeks' },
  good: { band: 'high', covers: 'months to years' },
  strong: { band: 'high', covers: 'centuries' },
};
const BITS_TIP = "bits for an attacker who knows this tool and this session's swaps: the words drawn, the separator when Auto draws one, and where the swaps landed. This session only; not saved with the password. Unlike the plan's figure, it counts this one password, not every length the rules allow";

/** What every card on screen shows in its row of badges, once each zxcvbn reading is in. */
async function shownCards(page: Page) {
  await expect(cards(page).first()).toBeVisible();
  await expect(cards(page).locator('.badge.zxcvbn.pending')).toHaveCount(0);
  return cards(page).evaluateAll((els) =>
    els.map((el) => ({
      label: el.getAttribute('aria-label'),
      password: el.querySelector('.password')!.textContent!,
      badges: [...el.querySelectorAll('.badge')].map((b) => ({ text: b.textContent!, className: b.className, reading: b.getAttribute('aria-label')!, role: b.getAttribute('role') })),
      bits: { text: el.querySelector('.bits')!.textContent!, className: el.querySelector('.bits')!.className, reading: el.querySelector('.bits')!.getAttribute('aria-label')! },
    })),
  );
}

/** Fails unless a card's bits figure says it is below the target exactly when it is. */
function expectBitsAgainst(bits: { text: string; className: string; reading: string }, target: number) {
  const value = figure(bits.text);
  const below = value < target;
  expect(bits.text).toBe(`${value.toFixed(1)} bits if the tool is known${below ? `, below the ${target}-bit target` : ''}`);
  expect(bits.className).toBe(below ? 'bits below' : 'bits');
  expect(bits.reading).toBe(`${value.toFixed(1)} ${BITS_TIP}${below ? `. Below the ${target}-bit target` : ''}`);
}

test.describe('a suggestion card', () => {
  test('a card reads Strength, Raw, Difficulty, zxcvbn and Memorability in that order, then the bits, each with its band and full reading', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    const shown = await shownCards(page);
    expect(shown).toHaveLength(5);
    for (const [i, card] of shown.entries()) {
      expect(card.label).toBe(`Suggestion ${i + 1}`);
      expect(card.badges.map((b) => b.text.replace(/ [\d a-z]+$/, ''))).toEqual(['Strength', 'Raw', 'Difficulty', 'zxcvbn', 'Memorability']);
      expect(card.badges.every((b) => b.role === 'img')).toBe(true);
      const [strength, raw, difficulty, zxcvbn, memorability] = card.badges as [(typeof card.badges)[number], (typeof card.badges)[number], (typeof card.badges)[number], (typeof card.badges)[number], (typeof card.badges)[number]];

      const bits = figure(strength.text);
      expect(strength.text).toBe(`Strength ${bits}`);
      expect(strength.className).toBe(`badge strength band-${strengthBand(bits)}`);
      expect(strength.reading).toBe(`Strength ${bits} bits, ${STRENGTH_WORD[strengthBand(bits)]}: for an attacker who knows English and the usual habits but not this tool; from the password alone`);

      expect(raw.text).toMatch(/^Raw \d+$/);
      expect(raw.className).toBe('badge raw band-none'); // Raw has no band
      expect(raw.reading).toBe(`${raw.text} bits: brute force over the characters used, a repeated character counted once; what a naive meter reads`);

      const score = figure(difficulty.text);
      const level = difficultyLevel(score);
      expect(difficulty.text).toBe(`Difficulty ${score}`);
      expect(difficulty.className).toBe(`badge difficulty band-${difficultyBand(level)}`);
      expect(difficulty.reading).toBe(`Difficulty ${score}, ${DIFFICULTY_WORDS[level]} (ten-finger)`);

      const word = zxcvbn.text.replace('zxcvbn ', '');
      const reads = ZXCVBN_READS[word]!;
      expect(reads, zxcvbn.text).toBeDefined();
      expect(zxcvbn.className).toBe(`badge zxcvbn band-${reads.band}`);
      expect(zxcvbn.reading).toMatch(
        new RegExp(`^zxcvbn: ${word} \\(.+ to crack\\): a second opinion from the zxcvbn library \\(4\\.4\\.2\\), its crack time for an offline attack on a slow hash, 10,000 guesses a second \\(${word}: ${reads.covers}\\)\\. Worked out here in this browser; not one of this app's scores$`),
      );

      const memo = figure(memorability.text);
      expect(memorability.text).toBe(`Memorability ${memo}`);
      expect(memorability.className).toBe(`badge memorability band-${memorabilityBand(memo)}`);
      expect(memorability.reading).toBe(`Memorability ${memo} of 100: how closely it still looks like its hint`);

      expectBitsAgainst(card.bits, 40);
    }
  });

  test('each badge and the bits figure open a tip with the full reading on hover; a focused tip closes on Escape, which leaves a draft alone, and on scroll', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    const [first] = await shownCards(page);
    const anchors = cards(page).first().locator('.pw-tip-anchor');
    const tip = page.getByRole('tooltip');
    await expect(anchors).toHaveCount(6);
    for (const [i, reading] of [...first!.badges.map((b) => b.reading), first!.bits.reading].entries()) {
      await anchors.nth(i).hover();
      await expect(tip).toHaveText(reading);
      expect(await anchors.nth(i).getAttribute('aria-describedby')).toBe(await tip.getAttribute('id')); // the tip describes its badge while open
      await page.mouse.move(0, 0);
      await expect(tip).toHaveCount(0);
      expect(await anchors.nth(i).getAttribute('aria-describedby')).toBeNull();
    }

    // From the keyboard: focus opens the tip, and Escape closes it without discarding the draft; the next Escape discards.
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    await expect(applyBar(page)).toBeVisible();
    await anchors.first().focus();
    await expect(tip).toHaveText(first!.badges[0]!.reading);
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(applyBar(page)).toBeVisible();
    await expect(anchors.first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(applyBar(page)).toHaveCount(0);

    // A tip is fixed to the viewport, so anything scrolling closes it.
    await anchors.nth(1).focus();
    await expect(tip).toHaveText(first!.badges[1]!.reading);
    await page.evaluate(() => window.scrollBy(0, 40));
    await expect(tip).toHaveCount(0);
  });

  test('"Why?" opens one card\'s explanation in five sections and "Hide why" takes it away again', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const card = cards(page).nth(1);
    const why = card.getByRole('button', { name: 'Why?', exact: true });
    await expect(why).toHaveAttribute('aria-expanded', 'false');
    await expect(why).toHaveAttribute('aria-controls', 'why-1');
    await expect(why).toHaveAttribute('title', 'Why?');
    await expect(page.locator('#why-1')).toHaveCount(0);
    await why.click();
    const hide = card.getByRole('button', { name: 'Hide why', exact: true });
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    await expect(hide).toHaveAttribute('aria-controls', 'why-1');
    await expect(card.locator('#why-1')).toBeVisible();
    await expect(card.locator('#why-1 > section > h3')).toHaveText([
      'Easy to remember',
      'Fast to type',
      /^Difficulty score: \d+ \/ 100 \((effortless|easy|moderate|demanding|hard)\), ten-finger$/,
      /^Memorability: \d+ \/ 100$/,
      'Meets the requirements',
    ]);
    await expect(page.locator('.why')).toHaveCount(1); // the other cards stay closed
    await hide.click();
    await expect(page.locator('.why')).toHaveCount(0);
    await expect(why).toHaveAttribute('aria-expanded', 'false');
  });

  test('the "Why?" of a generated password gives the sentence as its hint, a chip for each word in the order typed, and the picture to imagine', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const sentence = await sentenceBox(page).inputValue();
    for (const [i, password] of shown.entries()) {
      const card = cards(page).nth(i);
      await openWhy(page, i);
      const remember = card.locator('.why > section').first();
      await expect(remember.locator('.hint-line')).toHaveText(`Hint: ${sentence}`);
      // One chip per word of the sentence, each named by its part of speech, and each found in the password in turn.
      const chips = await remember.locator('.chip').evaluateAll((els) => els.map((el) => ({ typed: el.querySelector('span')!.textContent!, role: el.querySelector('small')?.textContent ?? '' })));
      expect(chips).toHaveLength(sentence.split(' ').length);
      let at = 0;
      for (const chip of chips) {
        expect(chip.role, password).toMatch(/^(number|adjective|noun|adverb|verb|preposition|ending|made-up noun|[a-z -]+)(: [a-z0-9]+)?$/);
        const found = password.toLowerCase().indexOf(chip.typed.toLowerCase(), at);
        expect(found, `${chip.typed} in ${password}`).toBeGreaterThanOrEqual(at);
        at = found + chip.typed.length;
      }
      await expect(remember.locator('> p').nth(1)).toHaveText(
        /^It is a complete sentence, so you remember one picture instead of a string of characters\. Imagine the scene once: who is doing what, to what(, and where or when)?\. Grammar keeps the words in order for you\.$/,
      );
    }
  });

  test('the "Why?" of a custom sentence says it is your own, shows the number put in front and the capital that stands for a small word', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const mine = await useSentence(page, SENTENCE);
    await openWhy(page);
    const card = cards(page).first();
    const remember = card.locator('.why > section').first();
    // Digits are required, so a number leads the sentence and becomes part of the hint.
    await expect(remember.locator('.hint-line')).toHaveText(/^Hint: \d+ Sally eats sweets on Sundays$/);
    const number = (await remember.locator('.hint-line').textContent())!.match(/\d+/)![0];
    expect(mine[0]!.startsWith(number)).toBe(true);
    await expect(remember).toContainText('It is your own sentence, so you already know it. Remember how it was changed:');
    await expect(remember.locator('.twist-list li').first()).toHaveText(`added ${number} in front: a leading number`);
    await expect(remember).toContainText('Capital letters stand for whole words: picture “on” for O. Any word with that letter works.');
    await expect(remember.locator('.chip.initial')).toHaveText('Oon'); // the chip reads "O", with the word it stands for
    // Your own words carry no part of speech: a chip is labelled only with what the word was, when it changed.
    await expect(remember.locator('.chip')).toHaveCount(6);
    for (const label of await remember.locator('.chip small').allTextContents()) expect(label).toMatch(/^(number|sally|eats|sweets|on|sundays)$/);
  });

  test('"Fast to type" names the separator the password uses and lights exactly its keys on the keyboard map', { tag: '@feature:scoring' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    // US QWERTY: each shifted symbol and the key it is on.
    const shifted = new Map([...'~!@#$%^&*()_+{}|:"<>?'].map((c, i) => [c, '`1234567890-=[]\\;\',./'[i]!]));
    for (const [i, password] of shown.entries()) {
      const card = cards(page).nth(i);
      await openWhy(page, i);
      const fast = card.locator('.why > section').nth(1);
      const lines = await fast.locator('ul li').allTextContents();
      expect(lines).toHaveLength(5);
      // An uppercase letter is required, so Shift is pressed. The reasons in brackets can be empty: see the test of "b2b" below.
      expect(lines[0]).toMatch(/^\d+ Shift press(es)? \(.*\)\. (Case never alternates\.|Capital initials flip the case \d+ times\.)$/);
      expect(lines[1]).toMatch(/^\d+% of letter-to-letter moves stay on the same keyboard row\.$/);
      expect(lines[2]).toMatch(/^Average reach is \d+\.\d key widths, with \d+ same-finger pairs?\.$/);
      expect(lines[3]).toMatch(/^Letters come from the ((number|top|home|bottom) row(, )?)+(, plus short trips to the number row)?\.$/);
      // Auto drew one of the ten comfortable symbols, the same in every gap: the one in this password.
      const separator = lines[4]!.match(/^Words are joined with "(.)"/)?.[1];
      expect(separator, lines[4]).toBeDefined();
      expect(lines[4]).toBe(`Words are joined with "${separator}", the same key every time, so it becomes a rhythm. Auto drew it at random, once for the whole password, from the 10 symbols the site allows that are comfortable to type, which adds 3.3 bits.`);
      expect(password.split(separator!).length, password).toBeGreaterThanOrEqual(4);

      const keyboard = fast.locator('.keyboard');
      await expect(keyboard).toHaveAttribute('aria-hidden', 'true');
      await expect(keyboard.locator('.key')).toHaveCount(49);
      // How often each key is pressed: a shifted symbol is its key and Shift, a capital its letter and Shift.
      const presses = new Map<string, number>();
      const press = (key: string) => presses.set(key, (presses.get(key) ?? 0) + 1);
      for (const c of password) {
        press(c === ' ' ? 'space' : (shifted.get(c) ?? c.toLowerCase()));
        if (shifted.has(c) || c !== c.toLowerCase()) press('shift');
      }
      const lit = await keyboard.locator('.key.used').evaluateAll((els) => els.map((el) => ({ key: el.textContent!, heat: Number((el as HTMLElement).style.getPropertyValue('--heat')), hot: el.classList.contains('hot') })));
      expect(lit.map((k) => k.key).sort(), password).toEqual([...presses.keys()].sort());
      // A key is brighter the more it is pressed, measured against the most-pressed key that types a character.
      const most = Math.max(...[...presses].filter(([key]) => key !== 'shift' && key !== 'space').map(([, n]) => n));
      for (const { key, heat, hot } of lit) {
        expect(heat, `${key} in ${password}`).toBeCloseTo(0.3 + (0.7 * presses.get(key)!) / most, 6);
        expect(hot, `${key} in ${password}`).toBe(presses.get(key)! / most > 0.4);
      }
      await expect(keyboard.locator('.key.hot:not(.used)')).toHaveCount(0);
    }
  });

  // The first "Fast to type" line for "b2b" is as the app reads today, and it looks wrong: the one capital is on a word
  // whose second character is a digit, which the line has no words for, so its brackets are empty. A fix changes this
  // test on purpose. (A random swap of a capitalised word's second letter gives the same line now and then.)
  test('a sentence that fits one way makes one card and a warning, each check says how it is met, and a capital before a digit is a Shift press given no reason', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await page.getByRole('group', { name: 'Minimum swaps' }).getByRole('button', { name: 'None', exact: true }).click();
    await page.getByRole('textbox', { name: 'Symbols', exact: true }).fill(';');
    // With no swaps and one symbol there is nothing to vary but the number in front.
    const shiftLine = async (sentence: string, typed: string) => {
      const made = await useSentence(page, sentence);
      expect(made).toHaveLength(1); // five were asked for
      expect(made[0]).toMatch(new RegExp(`^\\d+;${typed}$`));
      await expect(warnings(page)).toHaveText(['Only 1 different version fits; add twists or initials for more variety.']);
      const card = cards(page).first();
      await openWhy(page);
      await expect(card.locator('.hint-line')).toHaveText(`Hint: ${made[0]!.match(/^\d+/)![0]} ${sentence}`);
      await expect(card.locator('.checks li')).toHaveText([
        `12-32 characters: ${made[0]!.length} characters`,
        'Only allowed symbols: uses ";"',
        'Uppercase letter: one word starts with a capital, one Shift press, like the start of a sentence',
        'Digit: a number counts something in the sentence',
        'Symbol: words are separated by ";"',
        'Not a common password: not one of the 10,001 most common passwords',
      ]);
      const fast = card.locator('.why > section').nth(1).locator('ul li');
      await expect(fast.nth(4)).toHaveText('Words are joined with ";", the same key every time, so it becomes a rhythm.'); // one symbol to draw from: no draw to count
      return fast.nth(0);
    };
    await expect(await shiftLine('bob sales grow fast', 'Bob;sales;grow;fast')).toHaveText('1 Shift press (the opening capital). Case never alternates.');
    await expect(await shiftLine('b2b sales grow fast', 'B2b;sales;grow;fast')).toHaveText('1 Shift press (). Case never alternates.');
  });

  test('the difficulty table in "Why?" adds up to the score on the badge, and its size is the length of the password', { tag: '@feature:scoring' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const weights = [15, 15, 10, 10, 10, 10, 10, 10, 5, 5];
    const levels = ['Effortless', 'Easy', 'Moderate', 'Demanding', 'Hard'];
    for (const [i, password] of shown.entries()) {
      const card = cards(page).nth(i);
      await openWhy(page, i);
      const score = figure((await card.locator('.badge.difficulty').textContent())!);
      await expect(card.locator('.why h3').nth(2)).toHaveText(`Difficulty score: ${score} / 100 (${DIFFICULTY_WORDS[difficultyLevel(score)]}), ten-finger`);
      const table = card.locator('table.rubric');
      await expect(table.locator('thead th')).toHaveText(['Criterion', 'Measured', 'Level', 'Points']);
      const rows = await table.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent!)));
      expect(rows.map((r) => r[0])).toEqual(['Size', 'Speed', 'Reach', 'Row jumps', 'Finger rolls', 'Same finger', 'Shift & case', 'Off-letter keys', 'Pinky stretches', 'Memory load']);
      let total = 0;
      for (const [r, row] of rows.entries()) {
        const level = levels.indexOf(row[2]!);
        expect(level, row.join(' ')).toBeGreaterThanOrEqual(0);
        const points = (weights[r]! * level) / 4; // a criterion's points are its weight times its level, out of four
        total += points;
        expect(row[3], row.join(' ')).toBe(`${points % 1 ? points.toFixed(1) : points} / ${weights[r]}`);
      }
      expect(Math.round(total), password).toBe(score);
      expect(rows[0]![1]).toBe(String(password.length));
      expect(rows[1]![1]).toMatch(/^\d+\.\d s$/);
      expect(rows[7]![1], password).toBe(String([...password].filter((c) => /[^a-z ]/i.test(c)).length)); // digits and symbols
    }
  });

  test('the memorability breakdown in "Why?" works out to the number on the badge', { tag: '@feature:scoring' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const words = (await sentenceBox(page).inputValue()).split(' ').length;
    for (const [i, password] of shown.entries()) {
      const card = cards(page).nth(i);
      await openWhy(page, i);
      const score = figure((await card.locator('.badge.memorability').textContent())!);
      const section = card.locator('.why > section').nth(3);
      await expect(section.locator('h3')).toHaveText(`Memorability: ${score} / 100`);
      await expect(section.locator('p')).toHaveText(
        'How closely it still looks like its hint, and how short it is. Words that keep their full length count in full, shortened words count the fraction kept, dropped words nothing; shorter is better; a random swap costs a little, a deliberate swap nothing.',
      );
      const [fidelityLine, brevityLine, swapLine] = await section.locator('ul li').allTextContents();
      const fidelity = fidelityLine!.match(/^(\d+) of (\d+) hint words keep their full length(: .+)?\. Fidelity (\d+)%, worth 60% of the score\.$/);
      expect(fidelity, fidelityLine).not.toBeNull();
      expect(Number(fidelity![2])).toBe(words);
      expect(fidelity![3] === undefined, fidelityLine).toBe(Number(fidelity![1]) === words); // the words that changed are named, when any did
      if (Number(fidelity![1]) === words) expect(fidelity![4]).toBe('100');
      const brevity = Math.round(100 * Math.min(1, Math.max(0, 1 - (password.length - 16) / 32)));
      expect(brevityLine).toBe(`${password.length} characters: brevity ${brevity}% (full marks at 16 or fewer, none at 48 or more), worth 40%.`);
      const swaps = swapLine!.match(/^(?:No random swaps, so no penalty\.|(\d+) words? ha(?:s|ve) random swaps: −(\d+) points\.)( The (\d+ )?deliberate swaps? costs? nothing: (it|each) comes with its word\.)?$/);
      expect(swaps, swapLine).not.toBeNull();
      const penalty = Number(swaps![2] ?? 0);
      expect(penalty).toBe(Math.min(20, 5 * Number(swaps![1] ?? 0))); // five points a swapped word, twenty at most
      // The percentages are shown rounded, so the sum is within a point of the score.
      expect(Math.abs(0.6 * Number(fidelity![4]) + 0.4 * brevity - penalty - score), `${password}: ${fidelityLine} ${brevityLine} ${swapLine}`).toBeLessThanOrEqual(1);
    }
  });

  test('the checks in "Why?" list each default requirement with how this password meets it', { tag: '@feature:site-rules' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    await everyCheckMet(page);
    for (const [i, password] of shown.entries()) {
      const checks = cards(page).nth(i).locator('.checks li');
      await expect(checks.locator('strong')).toHaveText(['12-32 characters', 'Only allowed symbols', 'Uppercase letter', 'Digit', 'Symbol', 'Not a common password']);
      const symbols = [...new Set([...password].filter((c) => /[^a-z0-9 ]/i.test(c)))];
      expect(symbols.length, password).toBeGreaterThan(0);
      for (const symbol of symbols) expect('!@#$%^&*-_.,?;', password).toContain(symbol);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      await expect(checks.nth(0)).toHaveText(`12-32 characters: ${password.length} characters`);
      await expect(checks.nth(1)).toHaveText(`Only allowed symbols: uses ${symbols.map((c) => `"${c}"`).join(' ')}`);
      await expect(checks.nth(2)).toHaveText(/^Uppercase letter: .+/);
      await expect(checks.nth(3)).toHaveText(/^Digit: .+/);
      await expect(checks.nth(4)).toHaveText(/^Symbol: .+/);
      await expect(checks.nth(5)).toHaveText('Not a common password: not one of the 10,001 most common passwords');
    }
  });

  test('a requirement of several reads "At least N", one not required is not listed, and the passwords keep the counts', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await page.getByLabel('Minimum uppercase letters', { exact: true }).fill('2');
    await page.getByRole('checkbox', { name: 'Lowercase letters', exact: true }).check();
    await page.getByLabel('Minimum digits', { exact: true }).fill('2');
    await page.getByLabel('Minimum symbols', { exact: true }).fill('3');
    const counted = await submit(page);
    await everyCheckMet(page);
    for (const [i, password] of counted.entries()) {
      const count = (pattern: RegExp) => [...password].filter((c) => pattern.test(c)).length;
      expect(count(/[A-Z]/), password).toBeGreaterThanOrEqual(2);
      expect(count(/[a-z]/), password).toBeGreaterThanOrEqual(1);
      expect(count(/[0-9]/), password).toBeGreaterThanOrEqual(2);
      expect(count(/[^a-z0-9 ]/i), password).toBeGreaterThanOrEqual(3);
      const checks = cards(page).nth(i).locator('.checks li');
      await expect(checks.locator('strong')).toHaveText(['12-32 characters', 'Only allowed symbols', 'At least 2 uppercase letters', 'Lowercase letter', 'At least 2 digits', 'At least 3 symbols', 'Not a common password']);
      await expect(checks.nth(3)).toHaveText(`Lowercase letter: ${count(/[a-z]/)} lowercase letter${count(/[a-z]/) === 1 ? '' : 's'}: the words not in capitals`);
    }

    for (const name of ['Uppercase letters', 'Lowercase letters', 'Digits', 'Symbols']) await page.getByRole('checkbox', { name, exact: true }).uncheck();
    const free = await submit(page);
    await everyCheckMet(page);
    for (const i of free.keys()) await expect(cards(page).nth(i).locator('.checks li strong')).toHaveText(['12-32 characters', 'Only allowed symbols', 'Not a common password']);
  });

  test('a card keeps its open "Why?" when the order moves it, and a new batch starts with every card closed', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    // The cards in each order; rolled again in the rare batch that Difficulty and Strength order alike.
    const orders = async () => {
      const shown: Record<string, string[]> = {};
      for (const name of ['Strength', 'Difficulty']) {
        await orderBy(page, name).click();
        shown[name] = await passwords(page);
      }
      return shown as { Strength: string[]; Difficulty: string[] };
    };
    let shown = await orders();
    for (let tries = 0; tries < 5 && shown.Strength.join() === shown.Difficulty.join(); tries++) {
      await refresh(page).click();
      await expect.poll(() => passwords(page)).not.toEqual(shown.Difficulty);
      await settledPasswords(page);
      shown = await orders();
    }
    const password = shown.Difficulty.find((p, i) => shown.Strength[i] !== p)!;
    const from = shown.Difficulty.indexOf(password);
    const to = shown.Strength.indexOf(password);
    expect(to).not.toBe(from);

    const card = cardOf(page, password);
    await card.getByRole('button', { name: 'Why?', exact: true }).click();
    await expect(card.getByRole('button', { name: 'Hide why', exact: true })).toHaveAttribute('aria-controls', `why-${from}`);
    await orderBy(page, 'Strength').click();
    expect(await passwords(page)).toEqual(shown.Strength);
    await expect(page.getByRole('button', { name: 'Hide why', exact: true })).toHaveCount(1);
    await expect(card.getByRole('button', { name: 'Hide why', exact: true })).toHaveAttribute('aria-controls', `why-${to}`); // open still, at its new place
    await expect(card.locator(`#why-${to}`)).toBeVisible();
    await expect(cards(page).nth(to).locator('.password')).toHaveText(password);

    await refresh(page).click();
    await expect.poll(() => passwords(page)).not.toEqual(shown.Strength);
    const next = await settledPasswords(page);
    await expect(page.getByRole('button', { name: 'Hide why', exact: true })).toHaveCount(next.includes(password) ? 1 : 0); // a card is its password: only the same one drawn again would still be open
  });

  test('Add marks its card Added until the entry is removed, through a reload', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const card = cards(page).nth(1);
    await expect(add(card)).toHaveAttribute('title', 'Add to my list');
    await expect(add(card)).toHaveAttribute('aria-pressed', 'false');
    await add(card).click();
    const added = card.getByRole('button', { name: 'Added', exact: true });
    await expect(added).toBeDisabled(); // a password is listed once
    await expect(added).toHaveAttribute('aria-pressed', 'true');
    await expect(added).toHaveAttribute('title', 'Already in my list');
    await expect(page.getByRole('button', { name: 'Added', exact: true })).toHaveCount(1);
    await expect(cards(page).getByRole('button', { name: 'Add', exact: true })).toHaveCount(4);
    await expect(entries(page)).toHaveCount(1);
    await expect.poll(async () => (await storedList(page))?.[0]?.zxcvbn?.label).toBeDefined(); // saved, reading and all

    await page.reload();
    expect(await settledPasswords(page)).toEqual(shown);
    await expect(cards(page).nth(1).getByRole('button', { name: 'Added', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: `Remove ${shown[1]} from my list`, exact: true }).click();
    await expect(add(cards(page).nth(1))).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Added', exact: true })).toHaveCount(0);
  });

  test('a password removed from the list and added again becomes the one under test, like any other addition', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    await add(cards(page).nth(0)).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[0]!);
    await cards(page).nth(1).getByRole('button', { name: 'Practise', exact: true }).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[1]!);
    await page.getByRole('button', { name: `Remove ${shown[0]} from my list`, exact: true }).click();
    await expect(entries(page)).toHaveCount(0);
    await expect(underTest(page).locator('.password')).toHaveText(shown[1]!); // a removal changes nothing here
    await add(cards(page).nth(0)).click();
    await expect(entries(page)).toHaveCount(1);
    await expect(underTest(page).locator('.password')).toHaveText(shown[0]!);
  });

  test('Practise carries the card\'s hint to the typing test, which reads the same badges and the same estimate as the card', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const card = cards(page).nth(2);
    const onCard = await badgeTexts(card);
    expect(onCard).toHaveLength(5);
    await card.getByRole('button', { name: 'Practise', exact: true }).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[2]!);
    expect(await badgeTexts(underTest(page))).toEqual(onCard);
    await expect(underTest(page).locator('.bits')).toHaveCount(0); // the bits are the session's figure for a card, not a score
    await expect(underTest(page).locator('.entry-hint')).toHaveText(`Hint: ${await sentenceBox(page).inputValue()}`);
    await expect(hintField(page)).toHaveCount(0); // a hint that came with the password is not edited
    await expect(entries(page)).toHaveCount(0);

    // The run is measured against the seconds the card's rubric shows as Speed.
    await card.getByRole('button', { name: 'Why?', exact: true }).click();
    const speed = (await card.locator('table.rubric tbody tr').nth(1).locator('td').nth(1).textContent())!;
    await run(page, shown[2]!);
    await expect(stats(page).nth(0)).toHaveText('Typed correctly');
    await expect(stats(page).nth(1)).toHaveText(new RegExp(`^\\d+\\.\\d s for ${shown[2]!.length} characters \\(\\d+ wpm\\); the model expected about ${escaped(speed)}$`));
    await expect(stats(page).nth(2)).toHaveText(`No corrections, 100% accuracy over ${shown[2]!.length} keystrokes`);
  });

  test('picking a typing mode previews its difficulty on the cards, My list and the typing test at once, before anything is submitted', { tag: '@feature:typing-modes' }, async ({ page }) => {
    const before = await settledPasswords(page);
    await add(cards(page).first()).click();
    await expect(underTest(page)).toBeVisible();
    const readings = () => page.locator('.badge.difficulty').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')!));
    for (const reading of await readings()) expect(reading).toMatch(/^Difficulty \d+, [a-z]+ \(ten-finger\)$/);

    await page.getByRole('region', { name: 'Typing mode' }).getByRole('button', { name: 'Two-finger', exact: true }).click();
    await expect(applyBar(page)).toBeVisible(); // a draft: the passwords are the same ones
    expect([...(await passwords(page))].sort()).toEqual([...before].sort());
    const previewed = await readings();
    expect(previewed).toHaveLength(7); // five cards, the list entry and the password under test
    for (const reading of previewed) expect(reading).toMatch(/^Difficulty \d+, [a-z]+ \(two-finger\)$/);
    // "Difficulty" order follows the mode: easiest first by the new figures.
    const scores = (await figures(page)).map((f) => f.difficulty);
    expect([...scores].sort((a, b) => a - b)).toEqual(scores);
    // The rubric in "Why?" is the mode's own: no rolls or same-finger moves, and other weights.
    await openWhy(page);
    const card = cards(page).first();
    await expect(card.locator('.why h3').nth(2)).toHaveText(new RegExp(`^Difficulty score: ${scores[0]} / 100 \\([a-z]+\\), two-finger$`));
    await expect(card.locator('table.rubric tbody tr td:first-child')).toHaveText(['Size', 'Speed', 'Reach', 'Row jumps', 'Shift & case', 'Off-letter keys', 'Memory load']);
    expect((await card.locator('table.rubric tbody tr td:last-child').allTextContents()).map((t) => t.split(' / ')[1])).toEqual(['25', '25', '15', '5', '10', '15', '5']);

    await applyBar(page).getByRole('button', { name: 'Discard', exact: true }).click();
    for (const reading of await readings()) expect(reading).toMatch(/\(ten-finger\)$/);
    expect([...(await passwords(page))].sort()).toEqual([...before].sort());
  });

  test('"Why?" lists each random swap by its letters, word and kind, and says how many ways they could have landed; a password short of the minimum is counted in a warning', { tag: '@feature:swaps' }, async ({ page }) => {
    // The warning counts the passwords with fewer random swaps than the minimum in force, two at first.
    const swapsListed = async () => {
      const shown = await settledPasswords(page);
      const stored = (await storedSession(page)).outcome!.suggestions;
      const counts: number[] = [];
      for (const [i, password] of shown.entries()) {
        const remember = cards(page).nth(i).locator('.why > section').first();
        await openWhy(page, i);
        // A random swap's line ends with its kind in small print; the steps listed before them are plain text.
        const lines = await remember.locator('.twist-list:not(.eased-list) li:has(small)').allTextContents();
        const record = stored.find((s) => s.password === password)!;
        expect(lines.length, password).toBe(record.twists.length); // as many as the tab's session holds for it
        for (const line of lines) {
          const swap = line.match(/^(.+) → (.+) in “(.+)” \((symbol swap|number swap|misspelling)\)$/);
          expect(swap, line).not.toBeNull();
          const [, from, to, word, kind] = swap as unknown as [string, string, string, string, string];
          expect(word, line).toContain(from); // the letters swapped are in the word named
          if (kind === 'symbol swap') expect(to, line).toMatch(/^[^a-z0-9 ]$/i);
          if (kind === 'number swap') expect(to, line).toMatch(/^\d$/);
          if (kind !== 'misspelling') expect(password, line).toContain(to); // and what they became is in the password
        }
        const landed = remember.locator('p').filter({ hasText: 'Where they landed was one of' });
        if (record.twistOptions > 1) {
          await expect(landed).toHaveText(
            `Remember the sentence first, then the swaps. Where they landed was one of ${record.twistOptions.toLocaleString('en')} possibilities, which adds ${Math.log2(record.twistOptions).toFixed(1)} bits.`,
          );
        } else await expect(landed).toHaveCount(0);
        counts.push(lines.length);
      }
      const short = counts.filter((n) => n < 2).length;
      const warned = warnings(page).filter({ hasText: 'not enough swappable letters left' });
      if (short === 0) await expect(warned).toHaveCount(0);
      else await expect(warned).toHaveText(`${short === 1 ? 'One password has' : `${short} passwords have`} fewer than 2 swaps: not enough swappable letters left. Raise the maximum length, use fewer initials or two-letter words, or enable more mappings.`);
      return counts;
    };
    const first = await swapsListed();
    expect(first).toHaveLength(5);
    expect(Math.max(...first)).toBeGreaterThanOrEqual(2); // at the default lengths there is room for the two

    // Eight characters leave a five-word sentence as initials, with nothing left to swap.
    await sentenceBox(page).fill(SENTENCE);
    await page.getByLabel('Minimum', { exact: true }).fill('1');
    await page.getByLabel('Maximum', { exact: true }).fill('8');
    await sentenceBox(page).press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(warnings(page).filter({ hasText: 'not enough swappable letters left' })).toHaveCount(1);
    const cramped = await swapsListed();
    expect(Math.min(...cramped)).toBeLessThan(2);
  });

  // The breakdown is read from the password and its hint alone. "$" is an "s" swapped, but between the initials it is the
  // separator: once "S$" was read as "sweets" shortened to "ss" with a swap, costing five points the card never charged (item 7).
  test('a "$" separator after a shortened word is read as the separator, not a swapped "s": the breakdown and memorability are as with ";"', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    const symbols = page.getByRole('textbox', { name: 'Symbols', exact: true });
    const breakdown = (i: number) => cards(page).nth(i).locator('.why > section').nth(3).locator('ul li');
    const swapLines = (i: number) => cards(page).nth(i).locator('.twist-list:not(.eased-list) li:has(small)');
    // A password's shape, whatever its digit and separator: the memorability of one shape is the same with either separator.
    const byShape = async (passwords: string[]) => {
      const memorability = (await figures(page)).map((f) => f.memorability);
      return new Map(passwords.map((p, i) => [p.replace(/\d/, '#').replace(/[$;]/g, '|'), memorability[i]]));
    };

    // One allowed symbol, so it is Auto's separator in every password; eight characters leave the sentence as initials.
    await symbols.fill('$');
    await page.getByLabel('Minimum', { exact: true }).fill('1');
    await page.getByLabel('Maximum', { exact: true }).fill('8');
    const dollars = await useSentence(page, SENTENCE);
    expect(dollars).toHaveLength(5);
    for (const [i, password] of dollars.entries()) {
      expect(password).toMatch(/^(\d\$E\$S\$S|E\$S\$S\$\d)$/);
      await openWhy(page, i);
      await expect(swapLines(i)).toHaveCount(0);
      await expect(breakdown(i).nth(0)).toContainText('“eats” became “E” (1 of 4 letters), “sweets” became “S” (1 of 6 letters)');
      await expect(breakdown(i).nth(2)).toHaveText('No random swaps, so no penalty.');
    }
    expect((await storedSession(page)).outcome!.suggestions.map((s) => s.twists.length)).toEqual([0, 0, 0, 0, 0]);
    const withDollar = await byShape(dollars);

    // The same passwords with another separator: the same reading, and the same memorability.
    await symbols.fill(';');
    const semicolons = await submit(page);
    for (const [i, password] of semicolons.entries()) {
      expect(password).toMatch(/^(\d;E;S;S|E;S;S;\d)$/);
      await openWhy(page, i);
      await expect(swapLines(i)).toHaveCount(0);
      await expect(breakdown(i).nth(0)).toContainText('“eats” became “E” (1 of 4 letters), “sweets” became “S” (1 of 6 letters)');
      await expect(breakdown(i).nth(2)).toHaveText('No random swaps, so no penalty.');
    }
    for (const [shape, memorability] of await byShape(semicolons)) if (withDollar.has(shape)) expect(memorability, shape).toBe(withDollar.get(shape));
  });

  test('with random swaps off, "Why?" lists only the deliberate swaps, each with what it removes, and memorability takes no penalty', { tag: '@feature:swaps' }, async ({ page }) => {
    await settledPasswords(page);
    await page.getByRole('group', { name: 'Minimum swaps' }).getByRole('button', { name: 'None', exact: true }).click();
    const made = await useSentence(page, 'wise owls stay cool');
    for (const [i, password] of made.entries()) {
      // "wise" and "cool" are typed by their fixed easier spellings; nothing else about the words is random.
      expect(password).toMatch(/^\d+(.)Wyse\1owls\1stay\1cul$/);
      const card = cards(page).nth(i);
      await openWhy(page, i);
      const remember = card.locator('.why > section').first();
      await expect(remember).toContainText('Deliberate swaps make awkward words easier to type. They follow a fixed rule, so they add no strength and nothing to remember: each comes with its word:');
      await expect(remember.locator('.eased-list li')).toHaveText([
        'i → y in “wise” (wyse) removes the long reach w-i (deliberate swap)',
        'oo → u in “cool” (cul) removes the same-finger jump o-l (deliberate swap)',
      ]);
      await expect(remember.locator('.twist-list:not(.eased-list) li')).toHaveText([/^added \d+ in front: a leading number$/]); // no random swap is listed
      await expect(remember).not.toContainText('Remember the sentence first, then the swaps.');
      const memorability = card.locator('.why > section').nth(3).locator('ul li');
      await expect(memorability.nth(0)).toHaveText('5 of 5 hint words keep their full length. Fidelity 100%, worth 60% of the score.');
      await expect(memorability.nth(2)).toHaveText('No random swaps, so no penalty. The 2 deliberate swaps cost nothing: each comes with its word.');
    }
  });
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('every card and list entry has a Copy button that puts its own password on the clipboard', { tag: '@feature:my-list' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const shown = await settledPasswords(page);
    await expect(cards(page).getByRole('button', { name: 'Copy', exact: true })).toHaveCount(5);
    const card = cards(page).nth(3);
    await card.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(card.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown[3]);
    await expect(card.getByRole('button', { name: 'Copy', exact: true })).toBeVisible(); // itself again a moment later

    await add(cards(page).nth(0)).click();
    await add(cards(page).nth(1)).click();
    await expect(entries(page)).toHaveCount(2);
    await expect(myList(page).getByRole('button', { name: 'Copy', exact: true })).toHaveCount(2);
    await entries(page).nth(1).getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(entries(page).nth(1).getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown[1]);
    await entries(page).nth(0).getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(entries(page).nth(0).getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown[0]);
  });

  test('when the clipboard refuses, a card\'s Copy selects its password and says so', { tag: '@feature:passwords' }, async ({ page }) => {
    await refuseClipboard(page);
    const shown = await settledPasswords(page);
    const card = cards(page).nth(2);
    await card.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(card.locator('.copy-status')).toHaveText('Could not copy. The text is selected: copy it from the selection.');
    expect(await page.evaluate(() => window.getSelection()!.toString())).toBe(shown[2]);
    await expect(card.getByRole('button', { name: 'Copied', exact: true })).toHaveCount(0);
  });
});

test.describe('the order and Refresh', () => {
  test('each order sorts by its figure with the next figure breaking ties, and shows the same passwords', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await page.getByLabel('Suggestions', { exact: true }).fill('10'); // more cards, so ties are likely
    const made = await submit(page);
    expect(made).toHaveLength(10);
    const group = page.getByRole('group', { name: 'Order by' });
    await expect(group.getByRole('button')).toHaveText(['Memorability', 'Difficulty', 'Strength']);
    // Each order's keys, first to last, as far as the figures on the badges can tell (Strength is shown rounded, so nothing after it can be checked).
    const keys: Record<string, { title: string; by: ((f: Figures) => number)[] }> = {
      Difficulty: { title: 'Easiest to type first', by: [(f) => f.difficulty, (f) => -f.strength] },
      Memorability: { title: 'Most memorable first', by: [(f) => -f.memorability, (f) => f.difficulty, (f) => -f.strength] },
      Strength: { title: 'Strongest first', by: [(f) => -f.strength] },
    };
    await expect(orderBy(page, 'Difficulty')).toHaveAttribute('aria-pressed', 'true'); // the default
    for (const [name, { title, by }] of Object.entries(keys)) {
      await orderBy(page, name).click();
      await expect(orderBy(page, name)).toHaveAttribute('title', title);
      await expect(group.locator('[aria-pressed="true"]')).toHaveText(name); // one order at a time
      const shown = await figures(page);
      // A stable sort by the keys leaves a correctly ordered list as it is.
      const sorted = [...shown].sort((a, b) => by.map((key) => key(a) - key(b)).find((d) => d !== 0) ?? 0);
      expect(shown, `${name} order`).toEqual(sorted);
      expect(shown.map((f) => f.password).sort()).toEqual([...made].sort());
    }
  });

  test('the order is saved under its own key and restored on reload; an earlier name for it is read, and one that cannot be read falls back to Difficulty', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const stored = () => page.evaluate((key) => localStorage.getItem(key), SORT_KEY);
    expect(await stored()).toBe('"difficulty"');
    await orderBy(page, 'Strength').click();
    expect(await stored()).toBe('"strength"');
    await page.reload();
    await settledPasswords(page);
    await expect(orderBy(page, 'Strength')).toHaveAttribute('aria-pressed', 'true');
    const strengths = (await figures(page)).map((f) => f.strength);
    expect([...strengths].sort((a, b) => b - a)).toEqual(strengths);

    for (const [saved, pressed, rewritten] of [['"easiest"', 'Difficulty', '"difficulty"'], ['"strongest"', 'Strength', '"strength"'], ['not json', 'Difficulty', '"difficulty"'], ['"alphabetical"', 'Difficulty', '"difficulty"']] as const) {
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SORT_KEY, saved] as const);
      await page.reload();
      await settledPasswords(page);
      await expect(orderBy(page, pressed), saved).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('group', { name: 'Order by' }).locator('[aria-pressed="true"]')).toHaveCount(1);
      await expect.poll(stored, saved).toBe(rewritten); // saved again under its current name
    }
  });

  test('Refresh says it keeps the sentence, shows "Working…" and marks the column busy while the batch is made; a rule change dims the old batch meanwhile', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await settledPasswords(page);
    await expect(refresh(page)).toHaveAttribute('title', 'New versions of the same sentence');
    await expect(results(page)).toHaveAttribute('aria-busy', 'false');
    // "Working…" shows for a fraction of a second, so the column's changes are recorded as they happen.
    type Seen = { busy: boolean; working: boolean; stale: boolean };
    const watch = () =>
      page.evaluate(() => {
        const column = document.querySelector('main > .results')!;
        const seen = { busy: false, working: false, stale: false };
        (window as unknown as { seen: Seen }).seen = seen;
        new MutationObserver(() => {
          if (column.getAttribute('aria-busy') === 'true') seen.busy = true;
          if (column.querySelector('.working[role="status"]')?.textContent === 'Working…') seen.working = true;
          if (column.querySelector('.batch.stale')) seen.stale = true;
        }).observe(column, { attributes: true, childList: true, subtree: true });
      });
    const seen = () => page.evaluate(() => (window as unknown as { seen: Seen }).seen);

    await watch();
    await refresh(page).click();
    await expect.poll(() => passwords(page)).not.toEqual(before);
    const rolled = await settledPasswords(page);
    expect(await seen()).toEqual({ busy: true, working: true, stale: false }); // the same inputs, rolled again: the old batch was not out of date
    await expect(results(page)).toHaveAttribute('aria-busy', 'false');
    expect(rolled).toHaveLength(5);

    await page.getByRole('button', { name: 'Relaxed', exact: true }).click();
    await expect(refresh(page)).toHaveAttribute('title', 'New versions of the same sentence (submits your changes too)');
    await watch();
    await submit(page);
    expect(await seen()).toEqual({ busy: true, working: true, stale: true }); // made from other rules: dimmed until the new batch arrived
    await expect(results(page)).toHaveAttribute('aria-busy', 'false');
  });
});

/** A time as the bits panel writes it (src/lib/readings.ts): "instantly", "44 seconds", "5.1 days", "111,103 years", "12 million years". */
function duration(seconds: number): string {
  if (seconds < 1) return 'instantly';
  const units: [string, number][] = [['year', 365.25 * 24 * 3600], ['day', 24 * 3600], ['hour', 3600], ['minute', 60], ['second', 1]];
  const [unit, size] = units.find(([, s]) => seconds >= s)!;
  const n = seconds / size;
  if (unit === 'year' && n >= 1e6) {
    const scales: [string, number][] = [['trillion', 1e12], ['billion', 1e9], ['million', 1e6]];
    const [word, scale] = scales.find(([, s]) => n >= s)!;
    const v = n / scale;
    return v >= 1000 ? `${v.toExponential(1)} ${word} years` : `${Math.round(v)} ${word} years`;
  }
  const rounded = n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return `${rounded.toLocaleString('en')} ${unit}${rounded === 1 ? '' : 's'}`;
}

test.describe('the bits panel', () => {
  test('for a generated sentence the panel\'s rows add up to its total, which sets the times to guess', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    const panel = bitsPanel(page);
    await expect(panel.getByRole('heading')).toHaveText('Bits: for an attacker who knows this tool');
    const exact = (await storedSession(page)).outcome!.plan!.bits; // the plan as the tab keeps it
    expect(exact).toBeGreaterThanOrEqual(40);
    await expect(panel.locator('.bits')).toHaveClass('bits ok');
    await expect(panel.locator('.bits strong')).toHaveText(exact.toFixed(1));
    await expect(panel.locator('.bits span')).toHaveText('bits (target 40)');

    await expect(panel.locator('thead th')).toHaveText(['Word', 'Chosen from', 'Adds']);
    const rows = await panel.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent!)));
    const picks = rows.filter((r) => / options$/.test(r[1]!));
    const cut = rows.filter((r) => !/ options$/.test(r[1]!));
    // A row for each word of the sentence, then where the number goes and Auto's separator, drawn from ten symbols.
    const words = (await sentenceBox(page).inputValue()).split(' ').length;
    expect(picks.map((r) => r[0]).slice(words)).toEqual(['number position', 'separator']);
    expect(picks.at(-1)).toEqual(['separator', '10 options', '3.3 bits']);
    let sum = 0;
    for (const [label, from, adds] of picks as [string, string, string][]) {
      const options = Number(from.replace(/,/g, '').match(/^(\d+) options$/)![1]);
      expect(adds, label).toBe(`${Math.log2(options).toFixed(1)} bits`); // a pick from n options adds log2 n
      sum += Math.log2(options);
    }
    expect(cut.length).toBeLessThanOrEqual(1);
    for (const [label, what, takes] of cut as [string, string, string][]) {
      expect([label, what]).toEqual(['Length limits', 'rule out some combinations']);
      expect(takes).toMatch(/^−\d+\.\d bits$/);
      sum -= figure(takes);
    }
    expect(Math.abs(sum - exact)).toBeLessThan(0.11); // the one cut is shown to a tenth of a bit

    // Half the space, at each attacker's speed.
    const guesses = 2 ** (exact - 1);
    await expect(panel.locator('dl.crack dt')).toHaveText(['Online attack, rate limited', 'Stolen database, slow hash (bcrypt)', 'Stolen database, fast hash, GPU farm']);
    await expect(panel.locator('dl.crack dd')).toHaveText([duration(guesses / 10), duration(guesses / 1e5), duration(guesses / 1e11)]);
    await expect(panel.locator('p.hint').last()).toHaveText('Average time to guess, for an attacker who knows the tool, at 10, 100,000 and 100 billion guesses per second.');
    await expect(panel).toContainText("Capitalisation and the deliberate swaps that ease awkward words follow fixed rules, and the closing symbol, though drawn at random for variety, is not counted, so they add nothing here. The separator row is Auto's draw, once for each password. Random swaps add more on top.");
  });

  test('the panel and the cards follow the applied strength target: a draft changes nothing, a target out of reach is marked and warned about, a low one is met', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    const panel = bitsPanel(page);
    const total = await panel.locator('.bits strong').textContent();
    await page.getByRole('button', { name: /^Master password/ }).click();
    await expect(panel.locator('.bits span')).toHaveText('bits (target 40)'); // still the applied target
    await expect(cards(page).locator('.bits.below')).toHaveCount(0);

    await submit(page);
    // The sentence stays, so its bits do; 32 characters cannot hold 72 bits, and the panel, a warning and every card say so.
    await expect(panel.locator('.bits span')).toHaveText('bits (target 72)');
    await expect(panel.locator('.bits strong')).toHaveText(total!);
    await expect(panel.locator('.bits')).toHaveClass('bits low');
    await expect(warnings(page).first()).toHaveText(`The length limits allow at most ${total} bits, below the 72-bit target. Raise the maximum length, relax typing comfort.`);
    const marked = await shownCards(page);
    for (const card of marked) expectBitsAgainst(card.bits, 72);
    expect(marked.filter((c) => c.bits.className === 'bits below').length).toBe(5);

    await page.getByRole('button', { name: /^Minimal \d+ bits/ }).click();
    await submit(page);
    await expect(panel.locator('.bits span')).toHaveText('bits (target 4)');
    await expect(panel.locator('.bits')).toHaveClass('bits ok');
    await expect(warnings(page)).toHaveCount(0);
    for (const card of await shownCards(page)) expectBitsAgainst(card.bits, 4);
    await expect(cards(page).locator('.bits.below')).toHaveCount(0);
  });

  test('a custom sentence gets "Bits for your sentence": the range of its cards\' bits, an estimate with no draw to count', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    await useSentence(page, SENTENCE);
    const panel = bitsPanel(page);
    await expect(panel.getByRole('heading')).toHaveText('Bits for your sentence');
    await expect(panel.locator('table, dl, .bits')).toHaveCount(0); // no draw: no rows, no target, no times
    await openWhy(page);
    const hint = (await cards(page).first().locator('.hint-line').textContent())!.replace('Hint: ', '');
    await expect(page.getByTestId('sentence-in-question')).toHaveText(hint); // the sentence as the passwords' hint has it, number and all
    const bits = (await shownCards(page)).map((c) => figure(c.bits.text));
    const [lo, hi] = [Math.min(...bits).toFixed(1), Math.max(...bits).toFixed(1)];
    await expect(panel.locator('p').nth(1)).toHaveText(
      `Counted from each password and your sentence, for an attacker who knows this tool: a word on this tool's lists counts as one pick from that list, any other word as English-like text, a capital initial as one letter, a number as its digits, and the swaps as the number of ways they could have landed over the swaps in force. That gives ${lo === hi ? lo : `${lo}–${hi}`} bits here, this session's figure; the Strength and Raw badges assume an attacker who does not know the tool.`,
    );
    await expect(panel.locator('p.hint')).toHaveText(
      'It is an estimate of the text, not of how guessable your sentence is to someone who knows you. A private, slightly odd sentence of five or more words is good. Quotes, lyrics, proverbs and anything about you (names, pets, teams) are weak, because attackers try them first, along with the usual swaps like a → @.',
    );

    // One suggestion: one figure, not a range.
    await page.getByLabel('Suggestions', { exact: true }).fill('1');
    await submit(page);
    await expect(cards(page)).toHaveCount(1);
    const only = figure((await cards(page).first().locator('.bits').textContent())!).toFixed(1);
    await expect(panel.locator('p').nth(1)).toContainText(`That gives ${only} bits here, this session's figure`);
  });

  test('a generated sentence the new rules would not draw is fitted all the same, and its panel says there is no plan to count it against', { tag: '@feature:scoring' }, async ({ page }) => {
    await settledPasswords(page);
    const box = sentenceBox(page);
    const drawn = await box.inputValue();
    expect(drawn).toMatch(/\d/); // digits are required at first, so the sentence has a number
    await page.getByRole('checkbox', { name: 'Digits', exact: true }).uncheck();
    await page.getByRole('checkbox', { name: /^Include a number/ }).uncheck();
    const fitted = await submit(page);
    await expect(box).toHaveValue(drawn); // a rule change keeps the sentence
    await expect(source(page)).toHaveText('Generated');
    const panel = bitsPanel(page);
    await expect(panel.getByRole('heading')).toHaveText('Bits for this sentence');
    await expect(page.getByTestId('sentence-in-question')).toHaveText(drawn);
    await expect(panel.locator('p').nth(1)).toHaveText(/^Counted from each password and its sentence, for an attacker who knows this tool: .+ That gives \d+\.\d(–\d+\.\d)? bits here, this session's figure; the Strength and Raw badges assume an attacker who does not know the tool\.$/);
    await expect(panel.locator('p.hint')).toHaveText(
      'The tool drew this sentence under earlier rules, and these rules would not draw its shape, so there is no plan to count it against: the passwords are fitted to the rules all the same. Generate a new sentence for one these rules draw.',
    );
    expect(fitted).toHaveLength(5);
    await everyCheckMet(page);

    await die(page).click();
    await expect(panel.getByRole('heading')).toHaveText('Bits: for an attacker who knows this tool');
    await settledPasswords(page);
    expect(await box.inputValue()).not.toMatch(/\d/); // drawn for these rules: no number
  });
});

test.describe('rules that leave nothing to make', () => {
  const minimum = (page: Page) => page.getByLabel('Minimum', { exact: true });
  const maximum = (page: Page) => page.getByLabel('Maximum', { exact: true });
  const dropping = (page: Page) => page.getByRole('checkbox', { name: 'Short targets may drop words entirely (small words first)', exact: true });
  const fixes = (page: Page) => failure(page).locator('ul.fixes li');

  test('a custom sentence too long for a small maximum, with dropping off, says why and lists the changes that would make passwords, and each one does', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await useSentence(page, SENTENCE);
    await minimum(page).fill('1');
    await maximum(page).fill('6');
    await dropping(page).uncheck();
    await submitDraft(page);
    await expect(failure(page).locator('p').first()).toHaveText('Even compressed, your sentence makes 11 characters, over the 6 maximum. Use fewer words or raise the maximum.');
    await expect(failure(page).locator('p').nth(1)).toHaveText('Any one of these makes passwords:');
    await expect(fixes(page)).toHaveText(['Turn dropping words on.', 'Raise the maximum length to 11.']);
    await expect(cards(page)).toHaveCount(0);
    await expect(bitsPanel(page)).toHaveCount(0);
    await expect(results(page)).toHaveAttribute('aria-busy', 'false');
    await expect(sentenceBox(page)).toHaveValue(SENTENCE); // the sentence is still there to change
    await expect(source(page)).toHaveText('Custom');
    await expect(refresh(page)).toBeEnabled();

    // The second fix: the smallest maximum that works is the length the alert names.
    await maximum(page).fill('11');
    for (const password of await submit(page)) expect(password.length, password).toBe(11);
    await expect(failure(page)).toHaveCount(0);
    // The first: with words dropped it fits the 6.
    await maximum(page).fill('6');
    await dropping(page).check();
    for (const password of await submit(page)) expect(password.length, password).toBeLessThanOrEqual(6);
    await expect(failure(page)).toHaveCount(0);
    await everyCheckMet(page);
  });

  test('the changes offered for one sentence under one set of rules are the same every time they are worked out', { tag: '@feature:site-rules' }, async ({ page }) => {
    // Item 20. "Turn glue on" makes passwords from this sentence only now and then, and each change was tried twice
    // at random: it was offered in 10 runs of 12. Each try now draws the same way for the same inputs.
    const OFFERED = ['Set the separator to none.', 'Turn glue on.', 'Raise the maximum length to 5.', 'Require no digits.'];
    await settledPasswords(page);
    await useSentence(page, 'sleepy otters swim daily in big lakes');
    await minimum(page).fill('1');
    for (let run = 0; run < 6; run++) {
      await maximum(page).fill('4');
      await submitDraft(page);
      await expect(failure(page).locator('p').first()).toHaveText('Even compressed, your sentence makes 5 characters, over the 4 maximum. Use fewer words or raise the maximum.');
      await expect(fixes(page)).toHaveText(OFFERED);
      // A maximum that fits makes passwords again, so the next round works the changes out afresh.
      await maximum(page).fill('5');
      for (const password of await submit(page)) expect(password.length, password).toBeLessThanOrEqual(5);
      await expect(failure(page)).toHaveCount(0);
    }
  });

  test('a kept generated sentence that cannot be fitted says so with fixes that work, and the die, with no sentence it can fit, leaves the box empty', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const drawn = await sentenceBox(page).inputValue();
    await minimum(page).fill('1');
    await maximum(page).fill('5');
    await dropping(page).uncheck();
    await submitDraft(page);
    await expect(failure(page).locator('p').first()).toHaveText(/^Even compressed, the sentence makes \d+ characters, over the 5 maximum\. Raise the maximum, or require fewer characters\.$/);
    const needed = figure((await failure(page).locator('p').first().textContent())!);
    expect(needed).toBeGreaterThan(5);
    await expect(failure(page).locator('p').nth(1)).toHaveText('Any one of these makes passwords:');
    const offered = await fixes(page).allTextContents();
    expect(offered).toContain('Turn dropping words on.');
    expect(offered).toContain(`Raise the maximum length to ${needed}.`); // the same length the alert names
    for (const fix of offered) expect(fix).toMatch(/^(Set the separator to none|Turn glue on|Turn include a number off|Turn dropping words on|Raise the maximum length to \d+|Use \d capital initials?|Use \d two-letter words?|Shrink long words to their first and last letters|Require no (digit|symbol|uppercase letter)s)\.$/);
    await expect(sentenceBox(page)).toHaveValue(drawn);
    await expect(source(page)).toHaveText('Generated');

    // The die draws again, and no sentence the tool draws fits either: the box is left empty, with no label, under the same alert.
    await die(page).click();
    await expect(sentenceBox(page)).toHaveValue('');
    await expect(failure(page).locator('p').first()).toHaveText(/^Even compressed, the sentence makes \d+ characters, over the 5 maximum\. Raise the maximum, or require fewer characters\.$/);
    await expect(source(page)).toHaveCount(0);
    await expect(cards(page)).toHaveCount(0);

    // A fix it offers: with words dropped a sentence is drawn and fits.
    await dropping(page).check();
    for (const password of await submit(page)) expect(password.length, password).toBeLessThanOrEqual(5);
    await expect(failure(page)).toHaveCount(0);
    await expect(source(page)).toHaveText('Generated');
    await everyCheckMet(page);
  });

  test('a sentence with no letter or digit is refused with the reason and no fixes, and one with accents is taken', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await sentenceBox(page).fill('!!! ???');
    await expect(source(page)).toHaveText('Custom');
    await sentenceBox(page).press('Enter');
    await expect(failure(page)).toHaveText('The sentence has no words made of the letters a-z or digits, which are what the keyboard model types; letters with accents are fine.');
    await expect(fixes(page)).toHaveCount(0); // no change to the rules would help
    await expect(cards(page)).toHaveCount(0);

    const made = await useSentence(page, 'Zoë déjà vécut à Málaga');
    await expect(failure(page)).toHaveCount(0);
    expect(made).toHaveLength(5);
    for (const password of made) expect(password).toMatch(/^[\x21-\x7e]+$/); // typed on the keys: the accents are gone
    await openWhy(page);
    await expect(cards(page).first().locator('.hint-line')).toHaveText(/^Hint: \d+ Zoë déjà vécut à Málaga$/); // and kept in the hint
  });

  test('rules that no drawn sentence fits draw the nearest one, with warnings that give the bits the cards reach', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await minimum(page).fill('4');
    await maximum(page).fill('8');
    await die(page).click(); // submits the draft and draws for the new rules
    await expect(applyBar(page)).toHaveCount(0);
    await expect(warnings(page).first()).toHaveText('No sentence the tool draws fits these rules, so the nearest was drawn and fitted to them.');
    const made = await settledPasswords(page);
    await expect(failure(page)).toHaveCount(0);
    for (const password of made) {
      expect(password.length, password).toBeGreaterThanOrEqual(4);
      expect(password.length, password).toBeLessThanOrEqual(8);
    }
    const shown = await shownCards(page);
    const best = Math.max(...shown.map((c) => figure(c.bits.text)));
    expect(best).toBeLessThan(40);
    await expect(warnings(page).nth(1)).toHaveText(`Fitted to the rules and the fitting options, these passwords reach at most ${best.toFixed(1)} bits, below the 40-bit target. Raise the maximum length or require fewer characters.`);
    for (const text of (await warnings(page).allTextContents()).slice(2)) expect(text).toMatch(/^(One password has|\d+ passwords have) fewer than 2 swaps: not enough swappable letters left\. Raise the maximum length, use fewer initials or two-letter words, or enable more mappings\.$|^Only \d+ different versions? fits?; add twists or initials for more variety\.$/);
    for (const card of shown) expectBitsAgainst(card.bits, 40);
    expect(shown.every((c) => c.bits.className === 'bits below')).toBe(true);
    await everyCheckMet(page);
  });

  test('a short custom sentence under a high target warns that no card reaches it and that short sentences are easy to guess', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await page.getByRole('button', { name: /^Master password/ }).click();
    await useSentence(page, 'Hi there');
    const shown = await shownCards(page);
    const best = Math.max(...shown.map((c) => figure(c.bits.text)));
    await expect(warnings(page).nth(0)).toHaveText(`Fitted to the rules and the fitting options, these passwords reach at most ${best.toFixed(1)} bits, below the 72-bit target. Use a longer sentence, shrink fewer words, or use fewer initials and two-letter words.`);
    await expect(warnings(page).nth(1)).toHaveText('Short sentences are easier to guess. Four or more words, ideally not a famous quote or lyric, is much safer.');
    for (const card of shown) expectBitsAgainst(card.bits, 72);
    expect(shown.every((c) => c.bits.className === 'bits below')).toBe(true);
    // The warnings belong to the batch: a longer sentence under an ordinary target has neither.
    await page.getByRole('button', { name: /^Minimal \d+ bits/ }).click();
    await useSentence(page, SENTENCE);
    await expect(warnings(page)).toHaveCount(0);
  });
});

test.describe('the typing test', () => {
  test('a first run is reported against the rubric\'s estimate: time, words per minute, corrections and accuracy, with keys that are not typing left out', { tag: '@feature:my-list' }, async ({ page }) => {
    const field = typingField(page);
    await expect(field).toHaveAttribute('maxlength', '128');
    await expect(field).toHaveAttribute('placeholder', 'type it here, then Enter');
    await field.click();
    await page.keyboard.press('Enter'); // nothing typed: no run
    await expect(underTest(page)).toHaveCount(0);

    await field.pressSequentially('Sleepy;ottexx', { delay: 40 });
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('ArrowLeft'); // moving the caret and holding Shift are not keystrokes
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift');
    await field.pressSequentially('rs', { delay: 40 });
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('');
    await expect(underTest(page).locator('.password')).toHaveText('Sleepy;otters');
    await expect(stats(page)).toHaveCount(3);
    await expect(stats(page).nth(0)).toHaveText('Typed correctly');
    await expect(stats(page).nth(0)).toHaveClass('met');
    const timing = (await stats(page).nth(1).textContent())!.match(/^(\d+\.\d) s for 13 characters \((\d+) wpm\); the model expected about 2\.9 s$/);
    expect(timing, (await stats(page).nth(1).textContent()) ?? '').not.toBeNull();
    // Words per minute at five characters a word, from the time shown (to a tenth of a second).
    const [seconds, wpm] = [Number(timing![1]), Number(timing![2])];
    expect(seconds).toBeGreaterThan(0.4);
    expect(wpm).toBeGreaterThanOrEqual(Math.floor((13 * 12) / (seconds + 0.05)));
    expect(wpm).toBeLessThanOrEqual(Math.ceil((13 * 12) / (seconds - 0.05)));
    // 13 characters, two wrong ones and the two Backspaces that took them out: 17 keys, 13 of them good.
    await expect(stats(page).nth(2)).toHaveText('2 corrections (Backspace or Delete), 76% accuracy over 17 keystrokes');
    // A password typed in has no hint; its other figures come from the text alone, the same every time.
    expect(await badgeTexts(underTest(page))).toEqual(['Strength 29', 'Raw 71', 'Difficulty 15', 'zxcvbn weak', 'Memorability n/a']);
    await expect(underTest(page).locator('.badge.zxcvbn')).toHaveAttribute('aria-label', /^zxcvbn: weak \(2 days to crack\): a second opinion/);
    await expect(underTest(page)).toHaveAttribute('role', 'status');
  });

  test('later runs are checked against the password under test, which stays through a mismatch, and the last four are listed until Clear', { tag: '@feature:my-list' }, async ({ page }) => {
    await run(page, 'Sleepy;otters');
    await expect(underTest(page).locator('.hint')).toHaveCount(0); // one run: nothing earlier to list
    await run(page, 'Sleepy;otterz');
    await expect(stats(page).nth(0)).toHaveText('Did not match the password under test');
    await expect(stats(page).nth(0)).toHaveClass('unmet');
    await expect(underTest(page).locator('.password')).toHaveText('Sleepy;otters'); // still the first run's
    await expect(stats(page).nth(2)).toHaveText('No corrections, 100% accuracy over 13 keystrokes');
    const previous = underTest(page).locator('p.hint').filter({ hasText: 'Previous runs:' });
    await expect(previous).toHaveText(/^Previous runs: \d+\.\d s, 0 fixes$/);

    await typingField(page).pressSequentially('Sleepy;ottex', { delay: 15 });
    await page.keyboard.press('Backspace');
    await run(page, 'rs');
    await expect(stats(page).nth(0)).toHaveText('Typed correctly');
    await expect(stats(page).nth(2)).toHaveText('1 correction (Backspace or Delete), 87% accuracy over 15 keystrokes');
    await expect(previous).toHaveText(/^Previous runs: \d+\.\d s, 0 fixes, mismatch · \d+\.\d s, 0 fixes$/); // newest first

    for (const text of ['one', 'two', 'three']) await run(page, text);
    // Five runs are kept: the last, and four before it.
    await expect(previous).toHaveText(/^Previous runs: \d+\.\d s, 0 fixes, mismatch · \d+\.\d s, 0 fixes, mismatch · \d+\.\d s, 1 fix · \d+\.\d s, 0 fixes, mismatch$/);
    await expect(underTest(page).locator('.password')).toHaveText('Sleepy;otters');

    const clear = page.getByRole('button', { name: 'Clear', exact: true });
    await expect(clear).toHaveAttribute('title', 'Clear the password under test');
    await clear.click();
    await expect(underTest(page)).toHaveCount(0);
    await run(page, 'Other;words');
    await expect(underTest(page).locator('.password')).toHaveText('Other;words'); // the next run starts afresh
    await expect(stats(page).nth(0)).toHaveText('Typed correctly');
    await expect(previous).toHaveCount(0);
  });

  test('a pasted password is kept exactly, spaces at either end included, with one trailing line break dropped, and is never typed into the field', { tag: '@feature:my-list' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const shown = await settledPasswords(page);
    const target = () => underTest(page).locator('.password').evaluate((el) => el.textContent);
    await pasteIntoTest(page, '  two words  ');
    await expect(underTest(page)).toBeVisible();
    expect(await target()).toBe('  two words  ');
    await expect(typingField(page)).toHaveValue('');
    await expect(hintField(page)).toHaveValue(''); // not a password the page knows: a hint may be typed in
    for (const [pasted, kept] of [['Line;feed9\n', 'Line;feed9'], ['Carriage;return9\r\n', 'Carriage;return9'], ['x'.repeat(128), 'x'.repeat(128)]] as const) {
      await pasteIntoTest(page, pasted);
      await expect.poll(target).toBe(kept);
    }
    // A run is checked against the paste exactly: without its spaces it does not match.
    await pasteIntoTest(page, ' padded ');
    await expect.poll(target).toBe(' padded ');
    await run(page, 'padded');
    await expect(stats(page).nth(0)).toHaveText('Did not match the password under test');
    await run(page, ' padded ');
    await expect(stats(page).nth(0)).toHaveText('Typed correctly');

    // A suggestion's password, pasted, comes with its hint and so its memorability.
    const onCard = await badgeTexts(cards(page).first());
    await pasteIntoTest(page, shown[0]!);
    await expect.poll(target).toBe(shown[0]);
    await expect(hintField(page)).toHaveCount(0);
    await expect(underTest(page).locator('.entry-hint')).toHaveText(`Hint: ${await sentenceBox(page).inputValue()}`);
    expect(await badgeTexts(underTest(page))).toEqual(onCard);
    await expect(stats(page)).toHaveCount(0); // the runs were on the password before
  });

  test('a paste of several lines, of spaces alone or of more than 128 characters is refused with the reason, and the password under test stays', { tag: '@feature:my-list' }, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const problem = page.locator('.typing-test > [role="alert"]');
    await run(page, 'Sleepy;otters');
    for (const [pasted, reason] of [
      ['two\nlines', 'Not set: the pasted text has more than one line. A password is one line; copy just the password and paste again.'],
      ['ends twice\n\n', 'Not set: the pasted text has more than one line. A password is one line; copy just the password and paste again.'],
      ['   ', 'Not set: the pasted text is only spaces.'],
      ['x'.repeat(129), 'Not set: the pasted text is longer than 128 characters.'],
    ] as const) {
      await pasteIntoTest(page, pasted);
      await expect(problem).toHaveText(reason);
      await expect(underTest(page).locator('.password')).toHaveText('Sleepy;otters');
      await expect(typingField(page)).toHaveValue('');
    }
    await expect(stats(page).nth(0)).toHaveText('Typed correctly'); // the run made on it stays too

    // The reason goes with the next run, and with the next paste that is taken.
    await run(page, 'Sleepy;otters');
    await expect(problem).toHaveCount(0);
    await pasteIntoTest(page, '   ');
    await expect(problem).toHaveText('Not set: the pasted text is only spaces.');
    await pasteIntoTest(page, 'Fine;now;7');
    await expect(problem).toHaveCount(0);
    await expect(underTest(page).locator('.password')).toHaveText('Fine;now;7');
    // An empty clipboard line is nothing pasted: no reason, no change.
    await pasteIntoTest(page, '\n');
    await page.waitForTimeout(200);
    await expect(problem).toHaveCount(0);
    await expect(underTest(page).locator('.password')).toHaveText('Fine;now;7');
  });

  test('a password with no hint can be given one, which scores memorability and nothing else; Enter in the hint goes back to the typing field', { tag: '@feature:my-list' }, async ({ page }) => {
    await run(page, 'Sleepy;otters');
    const hint = hintField(page);
    const memorability = underTest(page).locator('.badge.memorability');
    await expect(hint).toHaveAttribute('placeholder', 'none yet: type one to score memorability');
    await expect(hint).toHaveAttribute('maxlength', '512');
    await expect(memorability).toHaveText('Memorability n/a');
    await expect(memorability).toHaveClass('badge memorability band-none');
    await expect(memorability).toHaveAttribute('aria-label', 'Memorability needs a hint: it measures how closely the password still looks like its sentence');

    await hint.fill('sleepy otters');
    await expect(memorability).toHaveText('Memorability 100'); // both words whole, and short
    await expect(memorability).toHaveClass('badge memorability band-high');
    await expect(memorability).toHaveAttribute('aria-label', 'Memorability 100 of 100: how closely it still looks like its hint');
    expect(await badgeTexts(underTest(page))).toEqual(['Strength 29', 'Raw 71', 'Difficulty 15', 'zxcvbn weak', 'Memorability 100']); // a hint never changes the others
    await hint.fill('purple monkey dishwasher');
    await expect(memorability).toHaveText('Memorability 40'); // a hint the password does not look like
    await expect(memorability).toHaveClass('badge memorability band-low');
    expect(await badgeTexts(underTest(page))).toEqual(['Strength 29', 'Raw 71', 'Difficulty 15', 'zxcvbn weak', 'Memorability 40']);
    await hint.fill('   ');
    await expect(memorability).toHaveText('Memorability n/a'); // spaces are no hint

    // Enter in the hint is "back to typing": it neither runs the test nor submits a draft.
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    await hint.fill('sleepy otters');
    await hint.press('Enter');
    await expect(typingField(page)).toBeFocused();
    await expect(applyBar(page)).toBeVisible();
    await expect(hint).toHaveValue('sleepy otters');
    await expect(stats(page).nth(0)).toHaveText('Typed correctly'); // still the one run
    await expect(underTest(page).locator('p.hint').filter({ hasText: 'Previous runs:' })).toHaveCount(0);
    // And Enter in the typing field is a run, never "Submit changes".
    await run(page, 'Sleepy;otters');
    await expect(applyBar(page)).toBeVisible();
    await expect(underTest(page).locator('p.hint').filter({ hasText: 'Previous runs:' })).toBeVisible();
  });

  test('with "Show as typed" off the password under test is a row of dots and the field is masked', { tag: '@feature:my-list' }, async ({ page }) => {
    await run(page, 'Sleepy;otters');
    const shownAsTyped = page.getByRole('checkbox', { name: 'Show as typed', exact: true });
    await expect(shownAsTyped).toBeChecked();
    await expect(typingField(page)).toHaveClass('mono');
    await shownAsTyped.uncheck();
    await expect(underTest(page).locator('.password')).toHaveText('•'.repeat(13));
    await expect(underTest(page)).not.toContainText('Sleepy');
    await expect(typingField(page)).toHaveClass('mono masked');
    await expect(typingField(page)).toHaveAttribute('type', 'text'); // masked by its style: never a password field a manager would offer to save
    await expect(underTest(page).locator('.badge.strength')).toHaveText('Strength 29'); // scored all the same
    await shownAsTyped.check();
    await expect(underTest(page).locator('.password')).toHaveText('Sleepy;otters');
  });

  test('a common password under test is refused with its place on the list and a strength of zero', { tag: '@feature:scoring' }, async ({ page }) => {
    await run(page, 'password');
    await expect(underTest(page).locator('.password')).toHaveText('password');
    await expect(underTest(page).getByRole('alert')).toHaveText('Not allowed: number 1 of the 10,001 most common passwords, which attackers try first.');
    await expect(underTest(page).locator('.badge.strength')).toHaveText('Strength 0');
    await expect(underTest(page).locator('.badge.strength')).toHaveClass('badge strength band-low');
    await expect(underTest(page).locator('.badge.zxcvbn')).toHaveText('zxcvbn very weak');
    // Only an exact match is on the list.
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await run(page, 'Password');
    await expect(underTest(page).locator('.password')).toHaveText('Password');
    await expect(underTest(page).getByRole('alert')).toHaveCount(0);
  });

  test('the newest list entry is the password under test, after a reload too, and removing an entry never swaps it for another', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const sentence = await sentenceBox(page).inputValue();
    await add(cards(page).nth(0)).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[0]!);
    await run(page, 'not it');
    await expect(stats(page).nth(0)).toHaveText('Did not match the password under test');
    await add(cards(page).nth(1)).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[1]!);
    await expect(stats(page)).toHaveCount(0); // the runs were on the other password
    await expect(underTest(page).locator('.entry-hint')).toHaveText(`Hint: ${sentence}`);

    await page.getByRole('button', { name: `Remove ${shown[1]} from my list`, exact: true }).click();
    await expect(entries(page)).toHaveCount(1);
    await expect(underTest(page).locator('.password')).toHaveText(shown[1]!); // still under test, though no longer listed
    await expect.poll(async () => (await storedList(page))?.map((e) => e.password)).toEqual([shown[0]]);

    await page.reload();
    await settledPasswords(page);
    await expect(underTest(page).locator('.password')).toHaveText(shown[0]!); // the last entry of the list as loaded
    await expect(underTest(page).locator('.entry-hint')).toHaveText(`Hint: ${sentence}`);
    await expect(hintField(page)).toHaveCount(0);
  });
});

test.describe('My list', () => {
  test('entries keep the order they were added in, each with its hint, its zxcvbn line and the same badges as its card', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const sentence = await sentenceBox(page).inputValue();
    const announced = page.locator('.selected > p.sr-only');
    await expect(page.getByRole('region', { name: 'My list' })).toContainText('Nothing yet. Use “Add” on a suggestion.');
    await expect(announced).toHaveText('');
    const order = [2, 0, 4];
    for (const i of order) await add(cards(page).nth(i)).click();
    await expect(entries(page)).toHaveCount(3);
    await expect(entries(page).locator('.password')).toHaveText(order.map((i) => shown[i]!));
    await expect(page.getByRole('region', { name: 'My list' })).not.toContainText('Nothing yet');
    for (const [n, i] of order.entries()) {
      const entry = entries(page).nth(n);
      const onCard = await badgeTexts(cards(page).nth(i));
      expect(await badgeTexts(entry), shown[i]).toEqual(onCard); // scored from the password and hint alone, it reads as the card does
      await expect(entry.locator('.bits')).toHaveCount(0); // the bits are not a score, and are not kept
      await expect(entry.locator('p.entry-hint').first()).toHaveText(`Hint: ${sentence}`);
      const word = onCard[3]!.replace('zxcvbn ', '');
      await expect(entry.locator('.zxcvbn-line')).toHaveText(new RegExp(`^zxcvbn: ${word} \\(.+ to crack\\)$`));
      await expect(entry.getByRole('button', { name: 'Copy', exact: true })).toHaveCount(0); // a desktop copies by selecting
      await expect(entry.getByRole('button', { name: `Practise ${shown[i]}`, exact: true })).toHaveAttribute('title', 'Practise typing it in the typing test');
      await expect(entry.getByRole('button', { name: `Remove ${shown[i]} from my list`, exact: true })).toHaveAttribute('title', 'Remove from my list');
    }
    // What zxcvbn says about the last one added is announced once its reading is in.
    await expect(announced).toHaveText(`Added. ${await entries(page).nth(2).locator('.zxcvbn-line').textContent()}.`);
    await expect(announced).toHaveAttribute('role', 'status');

    // A reload brings the list back as it was: the same entries in the same order, reading the same.
    await expect.poll(async () => (await storedList(page))?.filter((e) => e.zxcvbn).length).toBe(3);
    const read = () => entries(page).evaluateAll((els) => els.map((el) => [...el.querySelectorAll('.password, .entry-hint, .badge')].map((part) => part.textContent)));
    const was = await read();
    await page.reload();
    await settledPasswords(page);
    await expect(entries(page)).toHaveCount(3);
    await expect(entries(page).locator('.badge.zxcvbn.pending')).toHaveCount(0);
    expect(await read()).toEqual(was);
    await expect(announced).toHaveText(''); // nothing was added in this visit
  });

  test('the list is stored in localStorage as the password, its hint, zxcvbn\'s reading and the configuration that made it, and nothing else', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const sentence = await sentenceBox(page).inputValue();
    expect(await storedList(page)).toBeNull(); // nothing is written until something is added
    await add(cards(page).nth(0)).click();
    await expect.poll(async () => (await storedList(page))?.[0]?.zxcvbn?.label).toBeDefined();
    const [first] = (await storedList(page))!;
    expect(Object.keys(first!).sort()).toEqual(['config', 'hint', 'password', 'zxcvbn']); // no score, and no bits
    expect(first!.password).toBe(shown[0]);
    expect(first!.hint).toBe(sentence);
    expect(Object.keys(first!.zxcvbn!).sort()).toEqual(['checkedAt', 'crackTime', 'estimator', 'fill', 'guessesLog10', 'label', 'score']);
    expect(first!.zxcvbn!.estimator).toBe('zxcvbn 4.4.2, offline slow hashing (10^4 guesses/s)');
    expect(Math.abs(Date.now() - Date.parse(first!.zxcvbn!.checkedAt))).toBeLessThan(60_000);
    await expect(entries(page).first().locator('.zxcvbn-line')).toHaveText(`zxcvbn: ${first!.zxcvbn!.label} (${first!.zxcvbn!.crackTime} to crack)`);
    expect(first!.config).toEqual(await savedConfig(page)); // the applied settings, in the configuration's own format
    expect(await page.evaluate((key) => sessionStorage.getItem(key), SELECTED_KEY)).toBeNull(); // in localStorage only

    // An entry added under other settings carries those; the first keeps its own.
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    const strict = await submit(page);
    // The new batch is made from the same sentence and can hold the password already listed, whose card reads "Added".
    const fresh = strict.findIndex((password) => password !== shown[0]);
    await add(cards(page).nth(fresh)).click();
    await expect.poll(async () => (await storedList(page))?.[1]?.zxcvbn?.label).toBeDefined();
    const list = (await storedList(page))!;
    expect(list.map((e) => e.password)).toEqual([shown[0], strict[fresh]]);
    expect(list.map((e) => e.config!.options.comfort)).toEqual(['balanced', 'strict']);
    expect(list[0]).toEqual(first);
    expect(list[1]!.config).toEqual(await savedConfig(page));
  });

  test('removing an entry leaves the others in order and frees its card; "Remove all" asks once more, and looking away takes the question back', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    for (const i of [0, 1, 2]) await add(cards(page).nth(i)).click();
    await expect(entries(page)).toHaveCount(3);
    await page.getByRole('button', { name: `Remove ${shown[1]} from my list`, exact: true }).click();
    await expect(entries(page).locator('.password')).toHaveText([shown[0]!, shown[2]!]);
    await expect(add(cards(page).nth(1))).toBeEnabled();
    await expect(cards(page).getByRole('button', { name: 'Added', exact: true })).toHaveCount(2);
    await expect.poll(async () => (await storedList(page))?.map((e) => e.password)).toEqual([shown[0], shown[2]]);

    const removeAll = page.getByRole('button', { name: 'Remove all', exact: true });
    const really = page.getByRole('button', { name: 'Really remove all?', exact: true });
    await removeAll.click();
    await expect(really).toBeVisible();
    await page.getByRole('heading', { name: 'My list' }).click(); // focus leaves the button
    await expect(removeAll).toBeVisible();
    await expect(really).toHaveCount(0);
    await expect(entries(page)).toHaveCount(2);

    await removeAll.click();
    await really.click();
    await expect(page.getByRole('region', { name: 'My list' })).toContainText('Nothing yet. Use “Add” on a suggestion.');
    await expect(myList(page)).toHaveCount(0);
    await expect(removeAll).toHaveCount(0); // nothing to remove
    await expect(really).toHaveCount(0);
    await expect(cards(page).getByRole('button', { name: 'Add', exact: true })).toHaveCount(5);
    await expect.poll(() => storedList(page)).toEqual([]);
    await page.reload();
    await settledPasswords(page);
    await expect(page.getByRole('region', { name: 'My list' })).toContainText('Nothing yet. Use “Add” on a suggestion.');
  });

  test('Practise on a list entry makes it the password under test, with its hint, and changes nothing in the list', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const sentence = await sentenceBox(page).inputValue();
    await add(cards(page).nth(0)).click();
    await add(cards(page).nth(1)).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[1]!); // the one added last
    await expect.poll(async () => (await storedList(page))?.every((e) => e.zxcvbn)).toBe(true);
    const stored = await storedList(page);

    await page.getByRole('button', { name: `Practise ${shown[0]}`, exact: true }).click();
    await expect(underTest(page).locator('.password')).toHaveText(shown[0]!);
    await expect(underTest(page).locator('.entry-hint')).toHaveText(`Hint: ${sentence}`);
    await expect(typingField(page)).toBeFocused();
    expect(await badgeTexts(underTest(page))).toEqual(await badgeTexts(entries(page).nth(0)));
    await expect(entries(page).locator('.password')).toHaveText([shown[0]!, shown[1]!]);
    expect(await storedList(page)).toEqual(stored);
    // Practising the same entry again starts over.
    await run(page, shown[0]!);
    await expect(stats(page).nth(0)).toHaveText('Typed correctly');
    await page.getByRole('button', { name: `Practise ${shown[0]}`, exact: true }).click();
    await expect(stats(page)).toHaveCount(0);
  });

  test('a stored list that is not a list is empty, and one holding garbage shows its usable entries only, once each', { tag: '@feature:my-list' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    const reloadWith = async (raw: string) => {
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SELECTED_KEY, raw] as const);
      await page.reload();
      expect(await settledPasswords(page)).toEqual(shown); // the page itself is untouched
    };
    for (const raw of ['not json {', '{"password":"Lonely;entry;1","hint":"an object, not a list"}', '"text"', 'null']) {
      await reloadWith(raw);
      await expect(page.getByRole('region', { name: 'My list' }), raw).toContainText('Nothing yet. Use “Add” on a suggestion.');
      await expect(underTest(page)).toHaveCount(0);
    }

    await reloadWith(
      JSON.stringify([
        { password: 'Tr0ub4dor&3', hint: 'troubadour and three', zxcvbn: { label: 'mighty' }, config: 'not a configuration', strength: 999 },
        { password: 5, hint: 'a number for a password' },
        'text',
        null,
        [1, 2],
        { password: '', hint: 'no password' },
        { password: 'No;hint;key;4' },
        { password: 'Tr0ub4dor&3', hint: 'the same password again' },
        { password: 'correct horse', hint: '' },
      ]),
    );
    await expect(entries(page).locator('.password')).toHaveText(['Tr0ub4dor&3', 'correct horse']);
    await expect(entries(page).nth(0).locator('p.entry-hint').first()).toHaveText('Hint: troubadour and three'); // the first of a repeated password is the one kept
    await expect(entries(page).nth(1).locator('p.entry-hint').first()).toHaveText('Hint: none');
    await expect(entries(page).nth(1).locator('.badge.memorability')).toHaveText('Memorability n/a'); // no hint to compare with
    await expect(entries(page).nth(0).locator('.badge.strength')).not.toHaveText('Strength 999'); // scores are worked out, never read from storage
    // A reading that is not zxcvbn's is worked out again, and the list is saved as its usable entries.
    await expect(entries(page).nth(0).locator('.badge.zxcvbn')).toHaveText(ZXCVBN_WORD);
    await expect.poll(async () => (await storedList(page))?.every((e) => e.zxcvbn?.estimator === 'zxcvbn 4.4.2, offline slow hashing (10^4 guesses/s)')).toBe(true);
    const saved = (await storedList(page))!;
    expect(saved.map((e) => Object.keys(e).sort())).toEqual([['hint', 'password', 'zxcvbn'], ['hint', 'password', 'zxcvbn']]);
    expect(saved.map((e) => e.password)).toEqual(['Tr0ub4dor&3', 'correct horse']);
    // It is a working list: a card adds to it.
    await add(cards(page).first()).click();
    await expect(entries(page).locator('.password')).toHaveText(['Tr0ub4dor&3', 'correct horse', shown[0]!]);
  });

  test('a change another tab makes to the list shows here at once: an addition, a removal, a clear and a wiped store', { tag: '@feature:my-list' }, async ({ page, context }) => {
    const here = await settledPasswords(page);
    const other = await context.newPage();
    await other.goto('/');
    const there = await settledPasswords(other); // a tab of its own: another sentence, other passwords
    await add(cards(other).nth(0)).click();
    await expect(entries(page).locator('.password')).toHaveText([there[0]!]);
    await expect(entries(page).first().locator('p.entry-hint').first()).toHaveText(`Hint: ${await sentenceBox(other).inputValue()}`);
    await add(cards(page).nth(1)).click();
    await expect(entries(other).locator('.password')).toHaveText([there[0]!, here[1]!]);
    await expect(entries(page).locator('.password')).toHaveText([there[0]!, here[1]!]);

    await other.getByRole('button', { name: `Remove ${there[0]} from my list`, exact: true }).click();
    await expect(entries(page).locator('.password')).toHaveText([here[1]!]);
    await expect(cards(page).nth(1).getByRole('button', { name: 'Added', exact: true })).toBeDisabled();

    await other.getByRole('button', { name: 'Remove all', exact: true }).click();
    await other.getByRole('button', { name: 'Really remove all?', exact: true }).click();
    await expect(page.getByRole('region', { name: 'My list' })).toContainText('Nothing yet. Use “Add” on a suggestion.');
    await expect(add(cards(page).nth(1))).toBeEnabled(); // its card can add it again

    // The other tab's storage wiped whole (the browser's "clear site data") empties the list here too.
    await add(cards(page).nth(2)).click();
    await expect(entries(other)).toHaveCount(1);
    await expect.poll(async () => (await storedList(page))?.[0]?.zxcvbn?.label).toBeDefined(); // nothing of this tab's still waiting to be written
    await other.evaluate(() => localStorage.clear());
    await expect(page.getByRole('region', { name: 'My list' })).toContainText('Nothing yet. Use “Add” on a suggestion.');
  });
});

test.describe('this session', () => {
  const session = (page: Page) => page.getByRole('region', { name: 'This session' });
  const forget = (page: Page) => page.getByRole('button', { name: 'Forget this session', exact: true });
  const really = (page: Page) => page.getByRole('button', { name: 'Really forget?', exact: true });
  const forgotten = (page: Page) => session(page).locator('p.sr-only');

  test('the session card says where the session is kept, and Forget asks once more, taking the question back when focus leaves', { tag: '@feature:passwords' }, async ({ page }) => {
    const shown = await settledPasswords(page);
    await expect(session(page).locator('p.hint')).toHaveText(
      'The passwords on screen and the sentence, drawn or your own, are kept through a reload of this tab, and gone when it closes. Forgetting the session clears them and the password under test, and draws a new sentence; My list and your settings stay.',
    );
    await expect(session(page).getByRole('button')).toHaveCount(1);
    await expect(forget(page)).not.toHaveClass(/danger/);
    await forget(page).click();
    await expect(really(page)).toHaveClass('danger');
    await expect(forget(page)).toHaveCount(0);
    await page.getByRole('heading', { name: 'This session' }).click();
    await expect(forget(page)).toBeVisible();
    await expect(really(page)).toHaveCount(0);
    await page.waitForTimeout(300); // one press forgets nothing
    expect(await passwords(page)).toEqual(shown);
    await expect(forgotten(page)).toHaveText('');
  });

  test('forgetting the session replaces the sentence, the passwords and the stored session, and leaves My list, the settings and the order', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    await submit(page);
    await orderBy(page, 'Strength').click();
    const mine = await useSentence(page, SENTENCE);
    await add(cards(page).first()).click();
    await expect.poll(async () => (await storedList(page))?.[0]?.zxcvbn?.label).toBeDefined();
    await cards(page).nth(1).getByRole('button', { name: 'Practise', exact: true }).click();
    await expect(underTest(page)).toBeVisible();
    const config = await savedConfig(page);
    const list = await storedList(page);
    const old = await storedSession(page);
    expect(Object.keys(old).sort()).toEqual(['edited', 'generated', 'key', 'outcome', 'round']); // the custom sentence beside the generated one it replaced
    expect(old.edited).toBe(SENTENCE);

    await forget(page).click();
    await really(page).click();
    await expect(forgotten(page)).toHaveText('Session forgotten: the passwords, sentences and password under test are cleared.');
    await expect(forgotten(page)).toHaveAttribute('role', 'status');
    await expect(forget(page)).toBeVisible(); // ready for another time
    await expect(underTest(page)).toHaveCount(0);
    await expect(source(page)).toHaveText('Generated'); // the custom sentence went with the rest
    const fresh = await settledPasswords(page);
    const sentence = await sentenceBox(page).inputValue();
    expect(sentence).not.toBe(SENTENCE);
    expect(fresh.filter((p) => mine.includes(p))).toEqual([]);

    // The tab's storage holds the new session and nothing of the old one.
    const raw = (await page.evaluate((key) => sessionStorage.getItem(key), SESSION_KEY))!;
    expect(raw).not.toContain('Sally');
    for (const password of mine) expect(raw).not.toContain(JSON.stringify(password));
    const stored = await storedSession(page);
    expect(Object.keys(stored).sort()).toEqual(['generated', 'key', 'outcome', 'round']);
    expect(stored.round).toBe(old.round + 1); // the next round
    expect(old.key).toContain(SENTENCE); // the record is keyed by what made it, the sentence included
    expect(stored.key).not.toContain(SENTENCE);
    expect(stored.generated!.words.join(' ')).toBe(sentence);
    expect(stored.outcome!.suggestions.map((s) => s.password).sort()).toEqual([...fresh].sort());
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([SESSION_KEY]);

    // What stays: the list, as shown and as stored, the settings and the order.
    await expect(entries(page).locator('.password')).toHaveText([mine[0]!]);
    await expect(entries(page).first().locator('p.entry-hint').first()).toHaveText(/^Hint: \d+ Sally eats sweets on Sundays$/);
    expect(await storedList(page)).toEqual(list);
    expect(await savedConfig(page)).toEqual(config);
    await expect(page.getByRole('button', { name: 'Strict', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(orderBy(page, 'Strength')).toHaveAttribute('aria-pressed', 'true');
    await expect(applyBar(page)).toHaveCount(0);
  });

  test('a stored session that does not parse, or lacks what a card reads, is dropped on load and the page draws afresh', { tag: '@feature:passwords' }, async ({ page }) => {
    let before = await settledPasswords(page);
    const records: ((raw: string) => string)[] = [
      () => '{ this is not JSON',
      () => '{"key":7}',
      (raw) => JSON.stringify({ ...JSON.parse(raw), round: 'first' }),
      (raw) => {
        const record = JSON.parse(raw);
        delete record.outcome.suggestions[2].checks; // one card short of a field
        return JSON.stringify(record);
      },
      (raw) => {
        const record = JSON.parse(raw);
        record.outcome.suggestions[0].words[0].slot = 'gerund'; // a part of speech the tool does not have
        return JSON.stringify(record);
      },
      (raw) => {
        const record = JSON.parse(raw);
        record.outcome.plan.lengthPenaltyBits = '9'; // text where the bits panel formats a number
        return JSON.stringify(record);
      },
      (raw) => {
        const record = JSON.parse(raw);
        // Scored for another typing mode, so "Why?" would score each card again, from measurements that are not there.
        for (const s of record.outcome.suggestions) s.difficulty = { ...s.difficulty, mode: 'two-finger', measurements: {} };
        return JSON.stringify(record);
      },
      (raw) => {
        const record = JSON.parse(raw);
        record.outcome.suggestions = []; // a batch that made passwords, with none in it
        return JSON.stringify(record);
      },
      (raw) => {
        const record = JSON.parse(raw);
        record.outcome.suggestions[1].hint = 'sassiest '.repeat(400); // a hint no sentence the app takes could leave
        return JSON.stringify(record);
      },
      (raw) => JSON.stringify({ ...JSON.parse(raw), round: 1e308 }), // a count Refresh could not add one to
    ];
    for (const [i, change] of records.entries()) {
      const raw = (await page.evaluate((key) => sessionStorage.getItem(key), SESSION_KEY))!;
      await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [SESSION_KEY, change(raw)] as const);
      await page.reload();
      const after = await settledPasswords(page);
      expect(after, `record ${i}`).toHaveLength(5);
      expect(after.filter((p) => before.includes(p)), `record ${i}`).toEqual([]); // nothing of the bad record is shown
      await expect(source(page)).toHaveText('Generated');
      await expect(failure(page)).toHaveCount(0);
      // The record now stored is the new session, whole.
      const stored = await storedSession(page);
      expect(stored.outcome!.ok).toBe(true);
      expect(stored.outcome!.suggestions.map((s) => s.password).sort()).toEqual([...after].sort());
      expect(stored.generated!.words.join(' ')).toBe(await sentenceBox(page).inputValue());
      before = after;
    }
  });

  test('a stored sentence the tool could not have drawn is dropped and a new one drawn in its place', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    const before = await settledPasswords(page);
    const drawn = await sentenceBox(page).inputValue();
    const tampers: ((generated: { slots: string[]; words: string[] }) => void)[] = [
      (g) => void (g.words[g.words.length - 1] = 'zzyzxq'), // a word on none of its lists
      (g) => void g.words.reverse(), // its own words, in an order no pattern makes
      (g) => void (g.words[0] = ''), // an empty word
    ];
    for (const [i, tamper] of tampers.entries()) {
      const record = await storedSession(page);
      tamper(record.generated!);
      const planted = record.generated!.words.join(' ');
      await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [SESSION_KEY, JSON.stringify(record)] as const);
      await page.reload();
      const after = await settledPasswords(page);
      const sentence = await sentenceBox(page).inputValue();
      expect(sentence, `tamper ${i}`).not.toBe(planted);
      expect(sentence, `tamper ${i}`).not.toContain('zzyzxq');
      expect(sentence, `tamper ${i}`).toMatch(/^[a-z0-9]+( [a-z0-9]+){2,}$/);
      await expect(source(page)).toHaveText('Generated');
      await expect(failure(page)).toHaveCount(0);
      expect((await storedSession(page)).generated!.words.join(' ')).toBe(sentence);
      await openWhy(page);
      await expect(cards(page).first().locator('.hint-line')).toHaveText(`Hint: ${sentence}`); // the passwords are the new sentence's
      expect(after.length).toBe(5);
    }
    expect(await sentenceBox(page).inputValue()).not.toBe(drawn);
    expect((await passwords(page)).filter((p) => before.includes(p))).toEqual([]);
  });

  test('a stored custom sentence past the 512-character cap is refused with the reason, and a shorter one typed over it works', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const long = `${SENTENCE} `.repeat(30).trim();
    expect(long).toHaveLength(869);
    await page.evaluate(
      ([key, edited]) => {
        const record = JSON.parse(sessionStorage.getItem(key)!);
        sessionStorage.setItem(key, JSON.stringify({ ...record, edited }));
      },
      [SESSION_KEY, long] as const,
    );
    await page.reload();
    await expect(failure(page)).toHaveText('The sentence is 869 characters; 512 is the most this tool takes. Use a shorter sentence.');
    await expect(failure(page).locator('ul.fixes')).toHaveCount(0);
    await expect(cards(page)).toHaveCount(0);
    await expect(source(page)).toHaveText('Custom');
    await expect(results(page)).toHaveAttribute('aria-busy', 'false');
    const made = await useSentence(page, SENTENCE);
    await expect(failure(page)).toHaveCount(0);
    expect(made).toHaveLength(5);
  });

  test('passwords the tab stopped in the middle of making are not made again on reload: the page says so, the sentence stays in the box, and Refresh makes them', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    const RUNNING_KEY = 'elegant-passwords:running:v1';
    const first = await settledPasswords(page);
    // What a tab that stops while it makes a batch leaves in its storage is copied as the engine starts on the batch
    // (its first draw of random numbers, with the mark on the batch in place), to be put back once the batch is made.
    await page.evaluate((running) => {
      const draw = crypto.getRandomValues.bind(crypto);
      const state = window as unknown as { left?: Record<string, string> };
      Object.defineProperty(crypto, 'getRandomValues', {
        configurable: true,
        value: (array: never) => {
          if (!state.left && sessionStorage.getItem(running) !== null) state.left = Object.fromEntries(Object.entries(sessionStorage));
          return draw(array);
        },
      });
    }, RUNNING_KEY);
    const made = await useSentence(page, SENTENCE);
    const left = await page.evaluate(() => (window as unknown as { left: Record<string, string> }).left);
    expect(Object.keys(left).sort()).toEqual([RUNNING_KEY, SESSION_KEY]);
    expect(JSON.parse(left[RUNNING_KEY]!)).toContain(SENTENCE); // the mark is the key of the batch under way
    const before = JSON.parse(left[SESSION_KEY]!) as StoredSession;
    expect(before.edited).toBe(SENTENCE); // the applied sentence is stored before the engine has it
    expect(before.outcome!.suggestions.map((s) => s.password).sort()).toEqual([...first].sort()); // beside the batch before
    expect(await page.evaluate(() => Object.keys(sessionStorage)), 'the mark goes when the batch is made').toEqual([SESSION_KEY]);

    const stopped = 'This tab stopped while these passwords were being made, so they have not been made again: making them may be what stopped it. Change the sentence or the options, or press Refresh to try again.';
    await page.evaluate((entries) => {
      sessionStorage.clear();
      for (const [key, value] of Object.entries(entries)) sessionStorage.setItem(key, value);
    }, left);
    for (const reload of ['the reload after it stopped', 'and the one after that']) {
      await page.reload();
      await expect(failure(page), reload).toHaveText(stopped);
      await expect(failure(page).locator('ul.fixes')).toHaveCount(0);
      await expect(cards(page)).toHaveCount(0);
      await expect(results(page)).toHaveAttribute('aria-busy', 'false');
      await expect(sentenceBox(page)).toHaveValue(SENTENCE);
      await expect(source(page)).toHaveText('Custom');
      await page.waitForTimeout(400); // well past the debounce: nothing is being made
      await expect(cards(page)).toHaveCount(0);
    }

    await refresh(page).click();
    const again = await settledPasswords(page);
    await expect(failure(page)).toHaveCount(0);
    expect(again).toHaveLength(made.length);
    await openWhy(page);
    await expect(cards(page).first().locator('.hint-line')).toHaveText(new RegExp(`^Hint: .*${SENTENCE}`));
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([SESSION_KEY]);
    await page.reload();
    expect(await settledPasswords(page), 'and these are kept through a reload, as usual').toEqual(again);
  });

  test('a stored session that crashes a render shows the error page, whose button forgets the session and reloads; My list and the settings stay', { tag: '@feature:passwords' }, async ({ page, consoleErrors }) => {
    await settledPasswords(page);
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    const before = await submit(page);
    await add(cards(page).first()).click();
    await expect.poll(async () => (await storedList(page))?.[0]?.zxcvbn?.label).toBeDefined();
    // A record the load check turns away never reaches a render, so the failure is planted in the page: while this
    // tab's stored session is the marked one, the figures of a card's difficulty table throw as "Why?" draws them.
    await expect.poll(async () => (await storedSession(page)).outcome?.ok).toBe(true);
    await markSessionToCrash(page);
    await crashOnRender(page, 'why');
    await page.reload();
    expect([...(await settledPasswords(page))].sort()).toEqual([...before].sort()); // restored: the same cards show
    await openWhy(page);

    const crashed = page.getByRole('alert');
    await expect(crashed.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
    await expect(crashed.locator('p.error')).toHaveText(CRASH_MESSAGE); // the error's own message
    await expect(crashed.locator('p.hint')).toHaveText('This is a bug in the app, not a problem with your settings. Nothing has been sent anywhere. Starting again forgets the passwords on screen and the sentences in this tab; My list and your settings stay.');
    await expect(page.locator('header, main, article.card')).toHaveCount(0); // the message is the whole page, never a blank one
    // A reload alone would only meet the same record again.
    expect((await storedSession(page)).round).toBe(CRASH_ROUND);

    await crashed.getByRole('button', { name: 'Forget this session and reload', exact: true }).click();
    const fresh = await settledPasswords(page);
    expect(fresh.filter((p) => before.includes(p))).toEqual([]);
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);
    await openWhy(page);
    await expect(cards(page).first().locator('table.rubric tbody tr')).toHaveCount(10); // "Why?" draws again
    await expect(entries(page).locator('.password')).toHaveText([before[0]!]);
    await expect(page.getByRole('button', { name: 'Strict', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // The crash is the point of this test: React and the error page each log it. Those lines, and only those, are taken
    // out of what the fixture checks; any other console error still fails the test.
    const expected = consoleErrors.filter((e) => e.includes(CRASH_MESSAGE) || /Elegant Passwords hit an unexpected error|error occurred in the <\w+> component/.test(e));
    expect(expected.length).toBeGreaterThan(0);
    const others = consoleErrors.filter((e) => !expected.includes(e));
    consoleErrors.splice(0, consoleErrors.length, ...others);
  });
});

test.describe('when a write to storage fails', () => {
  test('settings that cannot be saved say so with "Try again", still apply, and are saved once storage works', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const was = await savedConfig(page);
    await blockStorage(page, [CONFIG_KEY]);
    const before = await settledPasswords(page);
    const failed = page.locator('main > .sidebar').getByRole('alert');
    await expect(failed.locator('p')).toHaveText('Your settings could not be saved: this browser’s storage is full or blocked. They apply until this tab closes.');
    const retry = failed.getByRole('button', { name: 'Try again', exact: true });
    await retry.click(); // still blocked: still said
    await expect(failed).toBeVisible();

    // The change applies on screen all the same; storage keeps what it had.
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    const strict = await submit(page);
    expect(strict).not.toEqual(before);
    await expect(page.getByRole('button', { name: 'Strict', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(failed).toBeVisible();
    expect(await savedConfig(page)).toEqual(was);

    await unblockStorage(page);
    await retry.click();
    await expect(failed).toHaveCount(0);
    expect((await savedConfig(page)).options.comfort).toBe('strict');
    expect(await passwords(page)).toEqual(strict); // trying again saves; it makes nothing again
    await page.reload();
    expect(await settledPasswords(page)).toEqual(strict);
    await expect(page.getByRole('button', { name: 'Strict', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('a list that cannot be saved says so with "Try again", keeps the entry on screen, and saves it once storage works', { tag: '@feature:my-list' }, async ({ page }) => {
    await settledPasswords(page);
    await blockStorage(page, [SELECTED_KEY]);
    const shown = await settledPasswords(page);
    const list = page.getByRole('region', { name: 'My list' });
    const failed = list.getByRole('alert');
    await expect(list.locator('p.hint').first()).toContainText('each with its hint, kept in this browser’s storage only and never sent anywhere, until you remove them.');
    await expect(failed).toHaveCount(0); // nothing has been written yet

    await add(cards(page).first()).click();
    await expect(failed.locator('p')).toHaveText('My list could not be saved: this browser’s storage is full or blocked. The passwords below last only until this tab closes; copy any you need into your password manager now.');
    await expect(list.locator('p.hint').first()).toContainText('each with its hint, meant to be kept in this browser’s storage, but the last save did not work.');
    await expect(entries(page).locator('.password')).toHaveText([shown[0]!]); // nothing on screen is lost
    await expect(cards(page).first().getByRole('button', { name: 'Added', exact: true })).toBeDisabled();
    await expect(underTest(page).locator('.password')).toHaveText(shown[0]!);
    expect(await storedList(page)).toBeNull();
    const retry = failed.getByRole('button', { name: 'Try again', exact: true });
    await retry.click();
    await expect(failed).toBeVisible();
    expect(await storedList(page)).toBeNull();

    await unblockStorage(page);
    await retry.click();
    await expect(failed).toHaveCount(0);
    await expect(list.locator('p.hint').first()).toContainText('kept in this browser’s storage only and never sent anywhere');
    await expect.poll(async () => (await storedList(page))?.map((e) => [e.password, typeof e.zxcvbn?.label])).toEqual([[shown[0], 'string']]); // the entry, and the reading that waited with it
    await page.reload();
    await settledPasswords(page);
    await expect(entries(page).locator('.password')).toHaveText([shown[0]!]);
  });

  test('a session that cannot be saved says a reload loses it, and "Try saving again" puts that right once storage works', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await blockStorage(page, [SESSION_KEY]);
    await settledPasswords(page);
    const session = page.getByRole('region', { name: 'This session' });
    await expect(session.locator('p.hint')).toHaveText(
      'The passwords on screen and the sentence, drawn or your own, could not be saved for a reload (this browser’s storage is full or blocked): a reload loses them. Forgetting the session clears them and the password under test, and draws a new sentence; My list and your settings stay.',
    );
    await expect(page.getByRole('alert')).toHaveCount(0); // settings and the list are fine
    // A new batch is on screen but not in storage: the record there is still the one from before.
    const kept = (await storedSession(page)).outcome!.suggestions.map((s) => s.password).sort();
    await refresh(page).click();
    await expect.poll(async () => [...(await passwords(page))].sort()).not.toEqual(kept);
    const rolled = await settledPasswords(page);
    expect((await storedSession(page)).outcome!.suggestions.map((s) => s.password).sort()).toEqual(kept);

    const retry = session.getByRole('button', { name: 'Try saving again', exact: true });
    await unblockStorage(page);
    await retry.click();
    await expect(session.locator('p.hint')).toContainText('are kept through a reload of this tab, and gone when it closes.');
    await expect(retry).toHaveCount(0);
    expect((await storedSession(page)).outcome!.suggestions.map((s) => s.password).sort()).toEqual([...rolled].sort());
    await page.reload();
    expect(await settledPasswords(page)).toEqual(rolled);
  });
});

test.describe('slow work', () => {
  test('work that takes over two seconds is reported in a notice that names it and stays until dismissed, by its button or by Escape inside it', { tag: '@feature:passwords' }, async ({ page }) => {
    // A slow device, from the outside: the engine draws its randomness from the browser, and the next draw after
    // `stall` is set keeps the page's thread for that long. Nothing else about the engine changes.
    await page.addInitScript(() => {
      const state = window as unknown as { stall: number };
      state.stall = 0;
      const getRandomValues = Crypto.prototype.getRandomValues;
      const patched = function (this: Crypto, array: ArrayBufferView<ArrayBuffer>) {
        if (state.stall > 0) {
          const until = performance.now() + state.stall;
          state.stall = 0;
          while (performance.now() < until); // busy: the thread is held, as slow work holds it
        }
        return getRandomValues.call(this, array);
      };
      Crypto.prototype.getRandomValues = patched as Crypto['getRandomValues'];
    });
    await page.reload();
    const before = await settledPasswords(page);
    const notice = page.getByRole('region', { name: 'Slow work' });
    const stall = () => page.evaluate(() => void ((window as unknown as { stall: number }).stall = 2100));
    await expect(notice).toHaveCount(0);

    await stall();
    await refresh(page).click();
    await expect(notice.getByRole('alert')).toHaveText(/^Making passwords took \d\.\d s, over the 2\.0 s this app allows\. Looser settings, shorter text or a faster device make it quicker\.$/);
    expect(figure((await notice.getByRole('alert').textContent())!)).toBeGreaterThanOrEqual(2.1);
    const rolled = await settledPasswords(page);
    expect(rolled).not.toEqual(before); // slow, but made
    await page.waitForTimeout(400);
    await expect(notice).toBeVisible(); // it does not go by itself
    await notice.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await expect(notice).toHaveCount(0);

    // Escape inside the notice dismisses it and nothing else: a draft stays.
    await stall();
    await refresh(page).click();
    await expect(notice).toBeVisible();
    await settledPasswords(page);
    await page.getByRole('button', { name: 'Strict', exact: true }).click();
    await notice.getByRole('button', { name: 'Dismiss', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(notice).toHaveCount(0);
    await expect(applyBar(page)).toBeVisible();
  });
});
