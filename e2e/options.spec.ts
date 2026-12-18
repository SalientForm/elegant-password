// The Options column of the Passwords page, in detail: the typing modes, the site presets and pasted rules, every field
// of the requirement options, how the sentence is fitted, the swaps, the draft those edits make, and what is saved
// and read back. smoke.spec.ts covers the basics of each; these pin what each control sets, says and saves, and what it
// does to the passwords. Passwords are random, so a test either checks a property every password must have, or uses a
// sentence of its own with the random options off, which is typed one way only.

import type { Locator, Page } from '@playwright/test';
import { applyBar, cards, CONFIG_KEY, everyCheckMet, expect, openApp, openWhy, passwords, savedConfig, settledPasswords, submit, test } from './support';

const SENTENCE = 'Sally eats sweets on Sundays';
/** SENTENCE with nothing required, no number, no swaps and a space between words: the one way it is typed. */
const PLAIN = 'sally eats swts O sndys';
const COUNT_KEY = 'elegant-passwords:count:v1';
/** The four keys the settings were saved under before they became one configuration. */
const EARLIER = {
  requirements: 'elegant-passwords:requirements:v1',
  fitting: 'elegant-passwords:sentence-options:v1',
  mode: 'elegant-passwords:typing-mode:v1',
  swaps: 'elegant-passwords:mappings:v1',
};

interface Rules {
  'min-length': number;
  'max-length': number;
  'min-uppercase': number;
  'min-lowercase': number;
  'min-digits': number;
  'min-symbols': number;
  symbols: string;
  spaces: boolean;
}
interface Options {
  strength: string | number;
  shortest: boolean;
  comfort: string;
  'avoid-pinky': boolean;
  'shift-reach': boolean;
  'ease-swaps': boolean;
  separator: string;
  number: boolean;
  swaps: number;
  initials: number;
  'two-letter': number;
  'made-up': number;
  glue: boolean;
}
interface Fitting {
  shrink: string;
  'shrink-from': number;
  'target-length': number | 'none';
  drop: boolean;
  'small-initials': boolean;
  padding: boolean;
  'length-tag': string;
}
/** The applied settings as stored under CONFIG_KEY. */
interface Config {
  version: number;
  'app-mode': string;
  'typing-mode': string;
  rules: Rules;
  options: Options;
  sentence: Fitting;
  swaps?: { off?: string[]; custom?: { from: string; to: string }[] };
}

const DEFAULT_RULES: Rules = { 'min-length': 12, 'max-length': 32, 'min-uppercase': 1, 'min-lowercase': 0, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#$%^&*-_.,?;', spaces: true };
const DEFAULT_OPTIONS: Options = {
  strength: 'everyday',
  shortest: false,
  comfort: 'balanced',
  'avoid-pinky': true,
  'shift-reach': false,
  'ease-swaps': true,
  separator: 'auto',
  number: true,
  swaps: 2,
  initials: 0,
  'two-letter': 0,
  'made-up': 0,
  glue: false,
};
const DEFAULT_FITTING: Fitting = { shrink: 'vowels', 'shrink-from': 6, 'target-length': 'none', drop: true, 'small-initials': true, padding: true, 'length-tag': 'total' };
/** What a first visit saves: the Ten-finger mode, the Typical site rules. */
const DEFAULT_CONFIG: Config = { version: 2, 'app-mode': 'sentences', 'typing-mode': 'ten-finger', rules: DEFAULT_RULES, options: DEFAULT_OPTIONS, sentence: DEFAULT_FITTING };

/** A configuration with every setting away from its default, and from its mode's own. */
const EVERYTHING: Config = {
  version: 2,
  'app-mode': 'sentences',
  'typing-mode': 'one-handed',
  rules: { 'min-length': 10, 'max-length': 24, 'min-uppercase': 2, 'min-lowercase': 1, 'min-digits': 2, 'min-symbols': 0, symbols: '#.;', spaces: false },
  options: {
    strength: 'strong',
    shortest: true,
    comfort: 'relaxed',
    'avoid-pinky': false,
    'shift-reach': true,
    'ease-swaps': false,
    separator: '.',
    number: false,
    swaps: 1,
    initials: 1,
    'two-letter': 2,
    'made-up': 1,
    glue: true,
  },
  sentence: { shrink: 'ends', 'shrink-from': 8, 'target-length': 18, drop: false, 'small-initials': false, padding: false, 'length-tag': 'factor' },
  swaps: { off: ['a>@'], custom: [{ from: 'cat', to: 'k@' }] },
};

const MODE_LABELS: Record<string, string> = { 'two-finger': 'Two-finger', 'ten-finger': 'Ten-finger', 'one-handed': 'One-handed', quick: 'Minimal-quick' };
const MODE_HINT_TAIL = 'Difficulty scores are for this mode. Picking a mode fills in its options under Requirement options; Submit applies them and generates a new sentence (a custom one stays).';
/** The strength presets: the name each is saved under, its label and its target in bits. */
const STRENGTHS: readonly [name: string, label: string, bits: number][] = [
  ['minimal', 'Minimal', 4],
  ['everyday', 'Everyday', 40],
  ['strong', 'Strong', 50],
  ['very-strong', 'Very strong', 60],
  ['master-password', 'Master password', 72],
];
const MUST_CONTAIN: readonly [key: 'min-uppercase' | 'min-lowercase' | 'min-digits' | 'min-symbols', label: string][] = [
  ['min-uppercase', 'Uppercase letters'],
  ['min-lowercase', 'Lowercase letters'],
  ['min-digits', 'Digits'],
  ['min-symbols', 'Symbols'],
];
const SEPARATOR_KINDS: Record<string, string> = { auto: 'Auto', space: 'Space', none: 'None' };
const SHRINK_LABELS: Record<string, string> = { none: 'Keep', vowels: 'Drop vowels', ends: 'First + last' };
/** How the separator hint describes Auto's draw; `from` is the symbols it draws from, as the hint lists them. */
const autoDraw = (from: string) =>
  `It is a symbol drawn at random, once for each password, from those the site allows that are comfortable to type and that do not read as a vowel (${from}), else a space, else none.`;
const NO_SPACE = 'Space is not available: the site does not allow spaces.';
const TEN_COMFORTABLE = '"#" "$" "%" "^" "&" "*" "." "," "?" ";"';
const NO_SEPARATOR_WARNING = 'No separator is available, so the words run together. Spaces or a symbol make it easier to read.';
const ONE_VERSION_WARNING = 'Only 1 different version fits; add twists or initials for more variety.';
const noticeOf = (fields: string) => `Some saved settings could not be used, so they are back to their defaults: ${fields}.`;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sentenceBox = (page: Page) => page.getByLabel('Sentence', { exact: true });
const source = (page: Page) => page.getByTestId('sentence-source');
const modes = (page: Page) => page.getByRole('region', { name: 'Typing mode' });
/** A typing mode's button, whether or not it is marked "(changed)". */
const mode = (page: Page, label: string) => modes(page).getByRole('button', { name: new RegExp(`^${label}( \\(changed\\))?$`) });
const modeHint = (page: Page) => modes(page).getByRole('paragraph');
/** The "X sets this to Y." notes beside the options that differ from the mode's own, in the order of the page. */
const modeNotes = (page: Page) => page.locator('.mode-changed span');
const putBack = (page: Page, option: string, modeLabel = 'Ten-finger') => page.getByRole('button', { name: `Put back ${option} to ${modeLabel}'s`, exact: true });
const siteRules = (page: Page) => page.getByRole('region', { name: 'Site rules' });
const preset = (page: Page, label: string) => siteRules(page).getByRole('button', { name: new RegExp(`^${escaped(label)}`) });
const presetNote = (page: Page) => siteRules(page).locator('.preset-note');
const rulesBox = (page: Page) => page.getByRole('textbox', { name: "The site's password rules" });
const rulesStatus = (page: Page) => page.locator('#paste-rules').getByRole('status');
const notKept = (page: Page) => page.getByTestId('rules-not-kept');
const fillIn = (page: Page) => page.getByRole('button', { name: 'Fill in', exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const tick = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name, exact: true });
const group = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const pick = (scope: Locator, name: string) => scope.getByRole('button', { name, exact: true });
const strength = (page: Page, label: string) => group(page, 'Strength').getByRole('button', { name: new RegExp(`^${label}`) });
const comfort = (page: Page) => group(page, 'Typing comfort');
const allowedSymbols = (page: Page) => page.getByRole('textbox', { name: 'Symbols', exact: true });
const separator = (page: Page) => group(page, 'Separator between words');
const separatorSymbol = (page: Page) => field(page, 'Separator symbol');
/** What the form says about the chosen separator; not shown while the separator is a problem. */
const separatorHint = (page: Page) => page.locator('.separator-row + p.hint');
/** The None / 1 / 2 / 3 buttons under a label of the Style group, which have no group name of their own. */
const stepper = (page: Page, label: string) => page.locator('.field-label', { hasText: label }).locator('xpath=following-sibling::div[1]');
const minimumSwaps = (page: Page) => group(page, 'Minimum swaps');
const mappings = (page: Page) => page.getByRole('group', { name: /^Mappings/ });
const mappingsOn = (page: Page) => mappings(page).locator('legend .count');
const mapping = (page: Page, name: string) => mappings(page).getByRole('button', { name, exact: true });
/** The built-in swaps that are switched off. (`pressed: false` would also match the buttons that are no switch at all.) */
const switchedOff = (page: Page) => mappings(page).locator('button[aria-pressed="false"]');
const ownMappings = (page: Page) => page.locator('span.mapping.custom');
const addMapping = (page: Page) => mappings(page).getByRole('button', { name: 'Add', exact: true });
const mappingError = (page: Page) => page.locator('.add-mapping + .field-error');
const resetMappings = (page: Page) => page.getByRole('button', { name: 'Reset mappings to defaults', exact: true });
const fitting = (page: Page) => page.getByRole('region', { name: 'Fitting the sentence' });
const lengthTag = (page: Page) => fitting(page).getByLabel('Length tag at the end of the padding');
const compress = (page: Page) => field(page, 'Compress toward (characters)');
const problems = (page: Page, anchor: string) => page.locator(`#problems-${anchor} .field-error`);
const warnings = (page: Page) => page.locator('.batch > p.warning');
/** The alert that takes the cards' place when the rules leave nothing to make. */
const failure = (page: Page) => page.locator('.error[role="alert"]');
const notice = (page: Page) => page.getByRole('status').filter({ hasText: 'saved settings' });
const submitButton = (page: Page) => applyBar(page).getByRole('button', { name: 'Submit changes', exact: true });
const discard = (page: Page) => applyBar(page).getByRole('button', { name: 'Discard', exact: true }).click();
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const pressed = (button: Locator, on = true) => expect(button).toHaveAttribute('aria-pressed', String(on));
/** The pressed button, or buttons, of a group. */
const chosen = (scope: Locator) => scope.getByRole('button', { pressed: true });

/**
 * Types into a number field and leaves it, which commits what it holds, brought into range. A field that a tick, a
 * preset or a mode has just changed shows its new number a moment later: await that first (`toHaveValue`), as text
 * typed before then runs together with it ("1" and "2" as "12").
 */
async function setNumber(input: Locator, value: number | string) {
  await input.fill(String(value));
  await input.blur();
}

/** Types a count beside a "Must contain" box that has just been ticked: the "1" the tick puts there is awaited first. */
async function setCount(page: Page, label: string, value: number) {
  const input = field(page, `Minimum ${label.toLowerCase()}`);
  await expect(input).toHaveValue('1');
  await setNumber(input, value);
}

/** A sentence of the user's own with every random choice off, as a draft: nothing required, no number, no swaps, a space between words. */
async function plain(page: Page, sentence = SENTENCE) {
  await settledPasswords(page);
  await sentenceBox(page).fill(sentence);
  for (const name of ['Uppercase letters', 'Digits', 'Symbols']) await tick(page, name).uncheck();
  await tick(page, /^Include a number/).uncheck();
  await pick(minimumSwaps(page), 'None').click();
  await pick(separator(page), 'Space').click();
}

/** Every control of the Options column shows this configuration: the mode, the rules, the options and the fitting. */
async function expectForm(page: Page, config: Config) {
  const { rules, options, sentence } = config;
  for (const [id, label] of Object.entries(MODE_LABELS)) await pressed(mode(page, label), id === config['typing-mode']);
  await expect(field(page, 'Minimum')).toHaveValue(String(rules['min-length']));
  await expect(field(page, 'Maximum')).toHaveValue(String(rules['max-length']));
  for (const [key, label] of MUST_CONTAIN) {
    const count = field(page, `Minimum ${label.toLowerCase()}`);
    await expect(tick(page, label)).toBeChecked({ checked: rules[key] > 0 });
    await expect(count).toHaveValue(rules[key] > 0 ? String(rules[key]) : '');
    await expect(count).toBeEnabled({ enabled: rules[key] > 0 });
  }
  await expect(allowedSymbols(page)).toHaveValue(rules.symbols);
  await expect(tick(page, 'Spaces')).toBeChecked({ checked: rules.spaces });

  const bits = STRENGTHS.find(([name]) => name === options.strength)?.[2] ?? options.strength;
  await expect(field(page, 'Strength target in bits')).toHaveValue(String(bits));
  for (const [name, label] of STRENGTHS) await pressed(strength(page, label), name === options.strength);
  await expect(tick(page, 'Shortest that meets the target')).toBeChecked({ checked: options.shortest });
  for (const label of ['Strict', 'Balanced', 'Relaxed']) await pressed(pick(comfort(page), label), label.toLowerCase() === options.comfort);
  await expect(tick(page, 'Avoid pinky stretches')).toBeChecked({ checked: options['avoid-pinky'] });
  await expect(tick(page, 'Keep Shift within reach')).toBeChecked({ checked: options['shift-reach'] });
  await expect(tick(page, 'Ease awkward words with deliberate swaps')).toBeChecked({ checked: options['ease-swaps'] });
  const kind = SEPARATOR_KINDS[options.separator];
  for (const label of Object.values(SEPARATOR_KINDS)) await pressed(pick(separator(page), label), label === kind);
  await expect(separatorSymbol(page)).toHaveValue(kind ? '' : options.separator);
  // The box reads ticked, and cannot be changed, while digits are required: a number is then always put in.
  await expect(tick(page, /^Include a number/)).toBeChecked({ checked: options.number || rules['min-digits'] > 0 });
  await expect(tick(page, /^Include a number/)).toBeEnabled({ enabled: rules['min-digits'] === 0 });
  const steps: [string, number][] = [
    ['Capital initials', options.initials],
    ['Two-letter words', options['two-letter']],
    ['Made-up nouns', options['made-up']],
  ];
  for (const [label, n] of steps) await expect(chosen(stepper(page, label))).toHaveText(n ? String(n) : 'None');
  await expect(tick(page, /^Glue numbers/)).toBeChecked({ checked: options.glue });
  await expect(chosen(minimumSwaps(page))).toHaveText(options.swaps ? String(options.swaps) : 'None');

  await expect(field(page, 'Shrink words of')).toHaveValue(String(sentence['shrink-from']));
  await expect(chosen(fitting(page))).toHaveText(SHRINK_LABELS[sentence.shrink]!);
  await expect(tick(page, /^Small words become a capital letter/)).toBeChecked({ checked: sentence['small-initials'] });
  await expect(tick(page, /^Short targets may drop words/)).toBeChecked({ checked: sentence.drop });
  await expect(tick(page, /^Pad a sentence/)).toBeChecked({ checked: sentence.padding });
  await expect(lengthTag(page)).toHaveValue(sentence['length-tag']);
  await expect(lengthTag(page)).toBeEnabled({ enabled: sentence.padding });
  await expect(compress(page)).toHaveValue(sentence['target-length'] === 'none' ? '' : String(sentence['target-length']));
}

/** Every password keeps the site's rules: its length, the characters it must contain, and nothing the site does not allow. */
function expectObeys(made: string[], rules: Rules) {
  expect(made.length).toBeGreaterThan(0);
  for (const password of made) {
    const count = (re: RegExp) => (password.match(re) ?? []).length;
    const symbols = [...password].filter((c) => !/[A-Za-z0-9 ]/.test(c));
    expect(password.length, password).toBeGreaterThanOrEqual(rules['min-length']);
    expect(password.length, password).toBeLessThanOrEqual(rules['max-length']);
    expect(count(/[A-Z]/g), password).toBeGreaterThanOrEqual(rules['min-uppercase']);
    expect(count(/[a-z]/g), password).toBeGreaterThanOrEqual(rules['min-lowercase']);
    expect(count(/[0-9]/g), password).toBeGreaterThanOrEqual(rules['min-digits']);
    expect(symbols.length, password).toBeGreaterThanOrEqual(rules['min-symbols']);
    expect(symbols.filter((c) => !rules.symbols.includes(c)), password).toEqual([]);
    if (!rules.spaces) expect(password).not.toContain(' ');
  }
}

/** Loads the page as a visit that finds exactly these entries in localStorage, and no session. */
async function loadWith(page: Page, entries: Record<string, string>) {
  await page.evaluate((items) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
  }, entries);
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test.describe('typing modes', () => {
  interface ModeCase {
    label: string;
    id: string;
    /** The mode as a difficulty badge names it. */
    scored: string;
    hint: string;
    options: Options;
  }
  const MODE_CASES: ModeCase[] = [
    {
      label: 'Two-finger',
      id: 'two-finger',
      scored: 'two-finger',
      hint: 'One finger of each hand looks for every key: length, travel and symbols count most; rolls and same-finger moves no longer matter.',
      options: { ...DEFAULT_OPTIONS, 'avoid-pinky': false, 'ease-swaps': false, separator: 'space', swaps: 1, 'two-letter': 1, glue: true },
    },
    {
      label: 'One-handed',
      id: 'one-handed',
      scored: 'one-handed',
      hint: 'One hand on the keyboard. That hand holds Shift too, so each capital or symbol counts, and one more than 4 keys from either Shift key counts most.',
      options: { ...DEFAULT_OPTIONS, comfort: 'strict', 'shift-reach': true, separator: 'space', swaps: 1, 'two-letter': 1, glue: true },
    },
    {
      label: 'Minimal-quick',
      id: 'quick',
      scored: 'minimal-quick',
      hint: 'As fast as possible: rolls along a row and staying on it (“dadsad”, “you;poop”) count most, and every row jump costs.',
      options: { ...DEFAULT_OPTIONS, strength: 'minimal', shortest: true, comfort: 'strict', separator: 'space', number: false, swaps: 1 },
    },
  ];

  test('four typing modes are offered, with Ten-finger picked and described on a first visit', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(modes(page).getByRole('button')).toHaveText(['Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick']);
    await expect(chosen(modes(page))).toHaveText(['Ten-finger']);
    await expect(modeHint(page)).toHaveText(`Touch typing, both hands on the home row: the standard rubric. ${MODE_HINT_TAIL}`);
    await expectForm(page, DEFAULT_CONFIG);
    await expect(modeNotes(page)).toHaveCount(0);
    for (const badge of await cards(page).locator('.badge.difficulty').all()) await expect(badge).toHaveAttribute('aria-label', /^Difficulty \d+, [a-z ]+ \(ten-finger\)$/);
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
  });

  /** A mode picked and submitted: its options in the form as a draft, then saved, with a new sentence and passwords that keep the rules. */
  async function picksMode(page: Page, c: ModeCase) {
    const before = await settledPasswords(page);
    const drawn = await sentenceBox(page).inputValue();
    const config: Config = { ...DEFAULT_CONFIG, 'typing-mode': c.id, options: c.options };
    const scoredFor = new RegExp(`\\(${c.scored}\\)$`);

    await mode(page, c.label).click();
    await expectForm(page, config);
    await expect(mode(page, c.label)).toHaveText(c.label); // its own options: not marked "(changed)"
    await expect(modeNotes(page)).toHaveCount(0);
    await expect(modeHint(page)).toHaveText(`${c.hint} ${MODE_HINT_TAIL}`);
    if (c.id === 'two-finger') {
      // The two options that mean nothing to two index fingers are off and cannot be switched on, with the reason.
      await expect(tick(page, 'Avoid pinky stretches')).toBeDisabled();
      await expect(comfort(page).getByText('Two index fingers have no pinky to stretch.', { exact: true })).toBeVisible();
      await expect(tick(page, 'Ease awkward words with deliberate swaps')).toBeDisabled();
      await expect(
        comfort(page).getByText('The awkward moves these swaps remove, same-finger jumps and long reaches, are for ten fingers on the home row.', { exact: true }),
      ).toBeVisible();
    } else {
      for (const name of ['Avoid pinky stretches', 'Keep Shift within reach', 'Ease awkward words with deliberate swaps']) await expect(tick(page, name)).toBeEnabled();
    }

    // A draft: nothing is saved, the sentence and the passwords stay, and only the difficulty is read for the new mode.
    await expect(applyBar(page)).toBeVisible();
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
    await expect(sentenceBox(page)).toHaveValue(drawn);
    expect([...(await passwords(page))].sort()).toEqual([...before].sort());
    for (const badge of await cards(page).locator('.badge.difficulty').all()) await expect(badge).toHaveAttribute('aria-label', scoredFor);

    const made = await submit(page);
    expect(await savedConfig(page)).toEqual(config);
    await expect(source(page)).toHaveText('Generated');
    await expect(sentenceBox(page)).not.toHaveValue(drawn);
    if (c.id === 'quick') {
      // Five are asked for, and that is the most a batch holds: so short a sentence can have fewer versions that
      // differ, and then the batch holds those and says how many there were.
      expect(made.length).toBeGreaterThan(0);
      expect(made.length).toBeLessThanOrEqual(5);
      const fewer = made.length === 1 ? ONE_VERSION_WARNING : `Only ${made.length} different versions fit; add twists or initials for more variety.`;
      await expect(warnings(page).filter({ hasText: 'different version' })).toHaveText(made.length < 5 ? [fewer] : []);
    } else expect(made).toHaveLength(5);
    for (const password of made) expect(password, password).toMatch(/^\S+( \S+)+$/);
    expectObeys(made, DEFAULT_RULES);
    // At the Minimal target with "Shortest", a password is about as short as the site allows.
    if (c.id === 'quick') for (const password of made) expect(password.length, password).toBeLessThanOrEqual(16);
    for (const badge of await cards(page).locator('.badge.difficulty').all()) await expect(badge).toHaveAttribute('aria-label', scoredFor);
    await everyCheckMet(page);
    await expectForm(page, config);
  }

  test('Two-finger fills in its own options as a draft, with the two it has no use for switched off; submitted, it is saved with them, draws a new sentence and types with spaces', { tag: '@feature:typing-modes' }, ({ page }) => picksMode(page, MODE_CASES[0]!));
  test('One-handed fills in its own options as a draft; submitted, it is saved with them, draws a new sentence and types with spaces', { tag: '@feature:typing-modes' }, ({ page }) => picksMode(page, MODE_CASES[1]!));
  test('Minimal-quick fills in its own options as a draft; submitted, it is saved with them, draws a new sentence and types passwords about as short as the site allows', { tag: '@feature:typing-modes' }, ({ page }) => picksMode(page, MODE_CASES[2]!));

  test('picking Ten-finger again puts its options back, which leaves nothing to submit until another mode has been applied', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await mode(page, 'One-handed').click();
    await expect(applyBar(page)).toBeVisible();
    await mode(page, 'Ten-finger').click();
    await expectForm(page, DEFAULT_CONFIG);
    await expect(applyBar(page)).toHaveCount(0);

    // Applied, a mode is what Discard goes back to; Ten-finger is then a change like any other.
    await mode(page, 'Minimal-quick').click();
    await submit(page);
    await mode(page, 'Ten-finger').click();
    await expectForm(page, DEFAULT_CONFIG);
    await expect(applyBar(page)).toBeVisible();
    await discard(page);
    await pressed(mode(page, 'Minimal-quick'));
    await pressed(strength(page, 'Minimal'));
    await mode(page, 'Ten-finger').click();
    await submit(page);
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
  });

  test('a sentence of your own stays when a new mode is submitted, and a generated one is drawn again for each new mode', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await sentenceBox(page).fill(SENTENCE);
    await mode(page, 'One-handed').click();
    await submit(page);
    await expect(source(page)).toHaveText('Custom');
    await expect(sentenceBox(page)).toHaveValue(SENTENCE);
    expect((await savedConfig(page))['typing-mode']).toBe('one-handed');
    await openWhy(page);
    await expect(cards(page).first().locator('.hint-line')).toHaveText(new RegExp(`^Hint: \\d+ ${SENTENCE}$`)); // the mode's number, in front

    await mode(page, 'Two-finger').click();
    await submit(page);
    await expect(source(page)).toHaveText('Custom');
    await expect(sentenceBox(page)).toHaveValue(SENTENCE);

    // Generated: every new mode draws another, shaped by the mode's options.
    await page.getByRole('button', { name: 'Generate sentence', exact: true }).click();
    await expect(source(page)).toHaveText('Generated');
    let last = await sentenceBox(page).inputValue();
    for (const label of ['Minimal-quick', 'Ten-finger', 'One-handed']) {
      await mode(page, label).click();
      await submit(page);
      await expect(source(page)).toHaveText('Generated');
      await expect(sentenceBox(page)).not.toHaveValue(last);
      last = await sentenceBox(page).inputValue();
    }
    // Options changed inside a mode keep the sentence: only the mode itself draws a new one.
    await pick(comfort(page), 'Relaxed').click();
    await submit(page);
    await expect(sentenceBox(page)).toHaveValue(last);
  });

  const TEN_FINGER_NOTES: [option: string, value: string][] = [
    ['Strength target', '40 bits (Everyday)'],
    ['Shortest that meets the target', 'Off'],
    ['Typing comfort', 'Balanced'],
    ['Avoid pinky stretches', 'On'],
    ['Keep Shift within reach', 'Off'],
    ['Ease awkward words with deliberate swaps', 'On'],
    ['Separator', 'Auto'],
    ['Include a number', 'On'],
    ['Capital initials', 'None'],
    ['Two-letter words', 'None'],
    ['Made-up nouns', 'None'],
    ['Glue', 'Off'],
    ['Minimum swaps', '2'],
  ];

  /** Changes every option a typing mode sets away from Ten-finger's value. */
  async function changeEveryModeOption(page: Page) {
    await strength(page, 'Strong').click();
    await tick(page, 'Shortest that meets the target').check();
    await pick(comfort(page), 'Strict').click();
    await tick(page, 'Avoid pinky stretches').uncheck();
    await tick(page, 'Keep Shift within reach').check();
    await tick(page, 'Ease awkward words with deliberate swaps').uncheck();
    await pick(separator(page), 'Space').click();
    await tick(page, 'Digits').uncheck(); // "Include a number" can only be switched off while digits are not required
    await tick(page, /^Include a number/).uncheck();
    await pick(stepper(page, 'Capital initials'), '1').click();
    await pick(stepper(page, 'Two-letter words'), '2').click();
    await pick(stepper(page, 'Made-up nouns'), '3').click();
    await tick(page, /^Glue numbers/).check();
    await pick(minimumSwaps(page), 'None').click();
  }

  test('every option changed away from the mode says what the mode sets it to, and the mode is marked as changed', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await changeEveryModeOption(page);
    await expect(modeNotes(page)).toHaveText(TEN_FINGER_NOTES.map(([, value]) => `Ten-finger sets this to ${value}.`));
    await expect(page.getByRole('button', { name: /^Put back /, includeHidden: false })).toHaveCount(TEN_FINGER_NOTES.length);
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger (changed)');
    await pressed(mode(page, 'Ten-finger'));
    await expect(modeHint(page)).toHaveText(`Touch typing, both hands on the home row: the standard rubric. ${MODE_HINT_TAIL} Some options differ from this mode's: each says so beside it.`);

    // The site's rules are not the mode's: a preset or a rule edited by hand marks nothing.
    await discard(page);
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger');
    await preset(page, 'NIST passphrase').click();
    await expect(field(page, 'Maximum')).toHaveValue('64');
    await setNumber(field(page, 'Maximum'), 40);
    await setNumber(field(page, 'Suggestions'), 9);
    await pick(fitting(page), 'Keep').click();
    await expect(applyBar(page)).toBeVisible();
    await expect(modeNotes(page)).toHaveCount(0);
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger');
  });

  test('each "Put back" restores one option to the mode\'s own value, and the last one clears the mark', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await changeEveryModeOption(page);
    await expect(modeNotes(page)).toHaveCount(TEN_FINGER_NOTES.length);
    for (const [i, [option, value]] of TEN_FINGER_NOTES.entries()) {
      await expect(modeNotes(page).first()).toHaveText(`Ten-finger sets this to ${value}.`);
      await putBack(page, option).click();
      await expect(putBack(page, option)).toHaveCount(0);
      await expect(modeNotes(page)).toHaveCount(TEN_FINGER_NOTES.length - i - 1);
      await expect(mode(page, 'Ten-finger')).toHaveText(i < TEN_FINGER_NOTES.length - 1 ? 'Ten-finger (changed)' : 'Ten-finger');
    }
    // Only the rule changed on the way is left in the draft; with it back, the form is the mode's own again.
    await expect(applyBar(page)).toBeVisible();
    await tick(page, 'Digits').check();
    await expectForm(page, DEFAULT_CONFIG);
    await expect(applyBar(page)).toHaveCount(0);
  });

  test('the notes name the picked mode and its own values, and picking the mode again puts all of them back', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await mode(page, 'One-handed').click();
    await pick(comfort(page), 'Balanced').click();
    await tick(page, 'Keep Shift within reach').uncheck();
    await expect(modeNotes(page)).toHaveText(['One-handed sets this to Strict.', 'One-handed sets this to On.']);
    await expect(mode(page, 'One-handed')).toHaveText('One-handed (changed)');
    await putBack(page, 'Typing comfort', 'One-handed').click();
    await pressed(pick(comfort(page), 'Strict'));
    await putBack(page, 'Keep Shift within reach', 'One-handed').click();
    await expect(tick(page, 'Keep Shift within reach')).toBeChecked();
    await expect(mode(page, 'One-handed')).toHaveText('One-handed');

    await mode(page, 'Minimal-quick').click();
    await strength(page, 'Everyday').click();
    await tick(page, 'Shortest that meets the target').uncheck();
    await expect(modeNotes(page)).toHaveText(['Minimal-quick sets this to 4 bits (Minimal).', 'Minimal-quick sets this to On.']);
    await expect(mode(page, 'Minimal-quick')).toHaveText('Minimal-quick (changed)');
    await mode(page, 'Minimal-quick').click(); // the mode again: its options over whatever the draft held
    await expect(modeNotes(page)).toHaveCount(0);
    await expect(mode(page, 'Minimal-quick')).toHaveText('Minimal-quick');
    await pressed(strength(page, 'Minimal'));
    await expect(tick(page, 'Shortest that meets the target')).toBeChecked();

    await mode(page, 'Two-finger').click();
    await pick(separator(page), 'Auto').click();
    await pick(stepper(page, 'Two-letter words'), 'None').click();
    await tick(page, /^Glue numbers/).uncheck();
    await pick(minimumSwaps(page), '2').click();
    await expect(modeNotes(page)).toHaveText(['Two-finger sets this to Space.', 'Two-finger sets this to 1.', 'Two-finger sets this to On.', 'Two-finger sets this to 1.']);
    await expect(mode(page, 'Two-finger')).toHaveText('Two-finger (changed)');

    // A changed mode is saved as the mode with the options as they are, and comes back marked.
    await submit(page);
    const saved: Config = await savedConfig(page);
    expect(saved['typing-mode']).toBe('two-finger');
    expect(saved.options).toEqual({ ...DEFAULT_OPTIONS, 'avoid-pinky': false, 'ease-swaps': false });
    await page.reload();
    await settledPasswords(page);
    await expect(mode(page, 'Two-finger')).toHaveText('Two-finger (changed)');
    await expect(modeNotes(page)).toHaveCount(4);
  });

  test("a mode's space between words gives way to Auto where the site allows no spaces, and the mode is not marked for it", { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    await mode(page, 'Two-finger').click();
    await pressed(pick(separator(page), 'Space'));
    await preset(page, 'No spaces').click();
    // Two-finger does not avoid pinky stretches, so Auto draws from two more symbols than the ten-finger ten.
    await expect(presetNote(page)).toHaveText('No spaces: separator set to Auto (a symbol drawn at random from "#" "$" "%" "^" "&" "*" "-" "_" "." "," "?" ";"), as spaces are not allowed.');
    await pressed(pick(separator(page), 'Auto'));
    await expect(mode(page, 'Two-finger')).toHaveText('Two-finger');
    await expect(modeNotes(page)).toHaveCount(0);

    // With spaces allowed again, Auto is no longer the mode's own separator.
    await preset(page, 'Typical site').click();
    await expect(mode(page, 'Two-finger')).toHaveText('Two-finger (changed)');
    await expect(modeNotes(page)).toHaveText(['Two-finger sets this to Space.']);
    await putBack(page, 'Separator', 'Two-finger').click();
    await pressed(pick(separator(page), 'Space'));

    // Picked while spaces are not allowed, a mode takes Auto from the start.
    await discard(page);
    await preset(page, 'No spaces').click();
    await mode(page, 'One-handed').click();
    await pressed(pick(separator(page), 'Auto'));
    await expect(pick(separator(page), 'Space')).toBeDisabled();
    await expect(mode(page, 'One-handed')).toHaveText('One-handed');
    const made = await submit(page);
    const saved: Config = await savedConfig(page);
    expect(saved.options.separator).toBe('auto');
    expectObeys(made, { ...DEFAULT_RULES, spaces: false });
  });

  test("the Scoring page lists each mode's options side by side, with a footnote for the two that Two-finger has no use for", { tag: '@feature:typing-modes' }, async ({ page }) => {
    await page.getByRole('link', { name: 'Scoring' }).click();
    const table = page.getByRole('table', { name: 'Options by mode' });
    await expect(table.getByRole('columnheader')).toHaveText(['Option', 'Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick']);
    const rows = [
      ['Strength target', '40 bits (Everyday)', '40 bits (Everyday)', '40 bits (Everyday)', '4 bits (Minimal)'],
      ['Shortest that meets the target', 'Off', 'Off', 'Off', 'On'],
      ['Typing comfort', 'Balanced', 'Balanced', 'Strict', 'Strict'],
      ['Avoid pinky stretches', '— 1', 'On', 'On', 'On'],
      ['Keep Shift within reach', 'Off', 'Off', 'On', 'Off'],
      ['Ease awkward words with deliberate swaps', '— 2', 'On', 'On', 'On'],
      ['Separator', 'Space if allowed, else Auto', 'Auto', 'Space if allowed, else Auto', 'Space if allowed, else Auto'],
      ['Include a number', 'On', 'On', 'On', 'Off'],
      ['Minimum swaps', '1', '2', '1', '1'],
      ['Capital initials', 'None', 'None', 'None', 'None'],
      ['Two-letter words', '1', 'None', '1', 'None'],
      ['Made-up nouns', 'None', 'None', 'None', 'None'],
      ['Glue', 'On', 'Off', 'On', 'Off'],
    ];
    await expect(table.getByRole('row')).toHaveCount(rows.length + 1);
    for (const [i, row] of rows.entries()) await expect(table.getByRole('row').nth(i + 1).getByRole('cell')).toHaveText(row);
    await expect(page.locator('ol.footnotes li')).toHaveText([
      'Two index fingers have no pinky to stretch.',
      'The awkward moves these swaps remove, same-finger jumps and long reaches, are for ten fingers on the home row.',
    ]);

    // What the options measure: one row of figures for each mode.
    const measured = page.getByRole('table', { name: 'Measured by mode' });
    await expect(measured.getByRole('columnheader')).toHaveText(['Mode', 'Difficulty', 'Defaults, in this mode', 'Bits', 'Memorability', 'Length']);
    await expect(measured.getByRole('row')).toHaveCount(5);
    for (const [i, label] of ['Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick'].entries()) {
      await expect(measured.getByRole('row').nth(i + 1).getByRole('cell')).toHaveText([label, ...Array.from({ length: 5 }, () => /^\d+\.\d$/)]);
    }
  });
});

test.describe('site presets', () => {
  interface Preset {
    label: string;
    note: string;
    hint: string;
    rules: Rules;
    /** What the separator hint says Auto does under these rules. */
    auto: string;
  }
  const PRESETS: Preset[] = [
    {
      label: 'Typical site',
      note: '12-32, A + 1 + #',
      hint: 'The defaults: 12-32 characters, an uppercase letter, a digit and a symbol, spaces allowed.',
      rules: DEFAULT_RULES,
      auto: `Auto: one of 10 symbols under these rules, which adds 3.3 bits. ${autoDraw(TEN_COMFORTABLE)}`,
    },
    {
      label: 'No spaces',
      note: 'as typical, no spaces',
      hint: 'The defaults, but the site rejects spaces, as many do.',
      rules: { ...DEFAULT_RULES, spaces: false },
      auto: `Auto: one of 10 symbols under these rules, which adds 3.3 bits. ${autoDraw(TEN_COMFORTABLE)} ${NO_SPACE}`,
    },
    {
      label: 'No symbols',
      note: 'letters and digits',
      hint: 'Letters and digits only ("alphanumeric"): no symbols, no spaces.',
      rules: { ...DEFAULT_RULES, 'min-symbols': 0, symbols: '', spaces: false },
      auto: `Auto: none, so the words run together under these rules. ${autoDraw('none here')} ${NO_SPACE}`,
    },
    {
      label: 'Short max (16)',
      note: '8-16, !@#$%&*',
      hint: 'Common on banking and older sites: 8-16 characters, an uppercase letter, a digit and one of a narrow set of symbols, no spaces.',
      rules: { 'min-length': 8, 'max-length': 16, 'min-uppercase': 1, 'min-lowercase': 0, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#$%&*', spaces: false },
      auto: `Auto: one of 5 symbols under these rules, which adds 2.3 bits. ${autoDraw('"#" "$" "%" "&" "*"')} ${NO_SPACE}`,
    },
    {
      label: '8-20, few symbols',
      note: 'one of !@#$%^&*',
      hint: 'A very common sign-up rule: 8-20 characters, an uppercase letter, a digit and one of the shifted number-row symbols, no spaces.',
      rules: { 'min-length': 8, 'max-length': 20, 'min-uppercase': 1, 'min-lowercase': 0, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#$%^&*', spaces: false },
      auto: `Auto: one of 6 symbols under these rules, which adds 2.6 bits. ${autoDraw('"#" "$" "%" "^" "&" "*"')} ${NO_SPACE}`,
    },
    {
      label: 'NIST passphrase',
      note: '15-64, no must-haves',
      hint: 'NIST SP 800-63B guidance: at least 15 characters when the password is the only factor, up to at least 64, every printable symbol and the space accepted, no "must contain" rules.',
      rules: { 'min-length': 15, 'max-length': 64, 'min-uppercase': 0, 'min-lowercase': 0, 'min-digits': 0, 'min-symbols': 0, symbols: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', spaces: true },
      auto: 'Auto: one of 19 symbols under these rules, which adds 4.2 bits.',
    },
  ];

  test('six site presets are offered, each with what it sets and where the pattern comes from, and Typical site is the one in use', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const buttons = siteRules(page).getByRole('button');
    await expect(buttons).toHaveCount(PRESETS.length + 1); // and "Fill in", under the box for pasted rules
    for (const [i, p] of PRESETS.entries()) {
      await expect(buttons.nth(i).locator('strong')).toHaveText(p.label);
      await expect(buttons.nth(i).locator('small')).toHaveText(p.note);
      await expect(buttons.nth(i)).toHaveAttribute('title', p.hint);
      await pressed(buttons.nth(i), i === 0);
    }
    await expect(presetNote(page)).toHaveCount(0);
    await expect(separatorHint(page)).toHaveText(PRESETS[0]!.auto);
  });

  /** A preset tapped and submitted: its rules in the form as a draft, then saved, kept by every password, and back after a reload. */
  async function tapsPreset(page: Page, p: Preset) {
    await settledPasswords(page);
    const config: Config = { ...DEFAULT_CONFIG, rules: p.rules };
    await preset(page, p.label).click();
    await expectForm(page, config); // the rules, and nothing else: strength, comfort, style and fitting stay
    await expect(chosen(siteRules(page)).locator('strong')).toHaveText([p.label]);
    await expect(presetNote(page)).toHaveCount(0); // Auto suits every preset, so there is nothing to fix
    await expect(separatorHint(page)).toContainText(p.auto);
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger');
    await expect(applyBar(page)).toBeVisible();
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);

    const made = await submit(page);
    expect(await savedConfig(page)).toEqual(config);
    expect(made).toHaveLength(5);
    expectObeys(made, p.rules);
    await everyCheckMet(page);
    const length = new RegExp(`^${p.rules['min-length']}-${p.rules['max-length']} characters: \\d+ characters$`);
    await expect(cards(page).first().locator('.checks li').first()).toHaveText(length);
    if (p.label === 'No symbols') {
      // No symbol and no space: nothing can go between the words, and padding has no symbol for its tag.
      await expect(warnings(page).filter({ hasText: 'No separator' })).toHaveText(NO_SEPARATOR_WARNING);
      await expect(fitting(page).getByText('The site allows none of “%” “$” “#” (without a pinky stretch), so padding goes without a tag here.', { exact: true })).toBeVisible();
      for (const password of made) expect(password, password).toMatch(/^[A-Za-z0-9]{12,32}$/);
    }
    if (p.label === 'NIST passphrase') {
      // Nothing is required, so even the number is the user's choice.
      await expect(tick(page, /^Include a number/)).toBeEnabled();
      await expect(page.getByText('Always on while digits are required under Must contain.')).toHaveCount(0);
    } else {
      await expect(page.getByText('Always on while digits are required under Must contain.')).toBeVisible();
    }

    await page.reload();
    await settledPasswords(page);
    await expectForm(page, config);
    await pressed(preset(page, p.label));
  }

  test('the "No spaces" preset fills in its rules, is saved as them, and every password keeps them', { tag: '@feature:site-rules' }, ({ page }) => tapsPreset(page, PRESETS[1]!));
  test('the "No symbols" preset fills in its rules, is saved as them, and every password is letters and digits run together', { tag: '@feature:site-rules' }, ({ page }) => tapsPreset(page, PRESETS[2]!));
  test('the "Short max (16)" preset fills in its rules, is saved as them, and every password keeps them', { tag: '@feature:site-rules' }, ({ page }) => tapsPreset(page, PRESETS[3]!));
  test('the "8-20, few symbols" preset fills in its rules, is saved as them, and every password keeps them', { tag: '@feature:site-rules' }, ({ page }) => tapsPreset(page, PRESETS[4]!));
  test('the "NIST passphrase" preset fills in its rules, is saved as them, and leaves even the number to choice', { tag: '@feature:site-rules' }, ({ page }) => tapsPreset(page, PRESETS[5]!));

  test('Typical site puts the default rules back, and a preset leaves strength, comfort, style, fitting and swaps as they were', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const options: Options = { ...DEFAULT_OPTIONS, strength: 'strong', comfort: 'strict', glue: true, swaps: 3, initials: 1 };
    const fittingOptions: Fitting = { ...DEFAULT_FITTING, shrink: 'none', 'shrink-from': 9 };
    await strength(page, 'Strong').click();
    await pick(comfort(page), 'Strict').click();
    await tick(page, /^Glue numbers/).check();
    await pick(minimumSwaps(page), '3').click();
    await pick(stepper(page, 'Capital initials'), '1').click();
    await pick(fitting(page), 'Keep').click();
    await setNumber(field(page, 'Shrink words of'), 9);
    await setNumber(field(page, 'Suggestions'), 4);

    const nist = { ...PRESETS[5]!.rules };
    await preset(page, 'NIST passphrase').click();
    await expectForm(page, { ...DEFAULT_CONFIG, rules: nist, options, sentence: fittingOptions });
    await expect(field(page, 'Suggestions')).toHaveValue('4');
    await preset(page, 'Typical site').click();
    await expectForm(page, { ...DEFAULT_CONFIG, options, sentence: fittingOptions });
    await pressed(preset(page, 'Typical site'));
    await expect(field(page, 'Suggestions')).toHaveValue('4');

    const made = await submit(page);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, options, sentence: fittingOptions });
    expect(made.length).toBeLessThanOrEqual(4);
    expectObeys(made, DEFAULT_RULES);
  });

  test('a preset is marked only while the rules are exactly its own, whatever order the symbols are in', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const marked = chosen(siteRules(page)).locator('strong');
    await expect(marked).toHaveText(['Typical site']);
    await tick(page, 'Spaces').uncheck(); // by hand, the rules of another preset
    await expect(marked).toHaveText(['No spaces']);
    await tick(page, 'Symbols').uncheck();
    await expect(marked).toHaveCount(0); // symbols allowed but not required: no preset
    await allowedSymbols(page).fill('');
    await expect(marked).toHaveText(['No symbols']);

    await preset(page, '8-20, few symbols').click();
    await expect(marked).toHaveText(['8-20, few symbols']);
    await expect(field(page, 'Maximum')).toHaveValue('20');
    await setNumber(field(page, 'Maximum'), 21);
    await expect(marked).toHaveCount(0);
    await setNumber(field(page, 'Maximum'), 20);
    await expect(marked).toHaveText(['8-20, few symbols']);
    await allowedSymbols(page).fill('*&^%$#@!');
    await expect(marked).toHaveText(['8-20, few symbols']);
    await allowedSymbols(page).fill('*&^%$#@!?');
    await expect(marked).toHaveCount(0);
    await allowedSymbols(page).fill('&*!@#$%');
    await setNumber(field(page, 'Maximum'), 16);
    await expect(marked).toHaveText(['Short max (16)']);
    // Options that are not rules never unmark a preset.
    await pick(comfort(page), 'Relaxed').click();
    await pick(separator(page), 'None').click();
    await expect(marked).toHaveText(['Short max (16)']);
  });

  test('a separator the preset rules out becomes Auto, and a note beside the presets says which, what Auto draws from and why', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await pick(separator(page), 'Space').click();
    await preset(page, 'No spaces').click();
    await expect(presetNote(page)).toHaveText(`No spaces: separator set to Auto (a symbol drawn at random from ${TEN_COMFORTABLE}), as spaces are not allowed.`);
    await pressed(pick(separator(page), 'Auto'));
    await expect(page.locator('.field-error')).toHaveCount(0);

    await preset(page, 'Typical site').click(); // nothing to fix: the note goes
    await expect(presetNote(page)).toHaveCount(0);
    await separatorSymbol(page).fill(';');
    await preset(page, 'Short max (16)').click();
    await expect(presetNote(page)).toHaveText('Short max (16): separator set to Auto (a symbol drawn at random from "#" "$" "%" "&" "*"), as ";" is not allowed.');
    await expect(separatorSymbol(page)).toHaveValue('');
    await pressed(pick(separator(page), 'Auto'));

    await preset(page, 'Typical site').click();
    await separatorSymbol(page).fill('.');
    await preset(page, '8-20, few symbols').click();
    await expect(presetNote(page)).toHaveText('8-20, few symbols: separator set to Auto (a symbol drawn at random from "#" "$" "%" "^" "&" "*"), as "." is not allowed.');

    await preset(page, 'Typical site').click();
    await pick(separator(page), 'Space').click();
    await preset(page, 'No symbols').click();
    await expect(presetNote(page)).toHaveText('No symbols: separator set to Auto (none), as spaces are not allowed.');
    // The note is about the form as the preset left it: one more edit and it is gone.
    await setNumber(field(page, 'Minimum'), 10);
    await expect(presetNote(page)).toHaveCount(0);

    // A separator the preset allows stays, with no note; so does None, which every site allows.
    await preset(page, 'Typical site').click();
    await separatorSymbol(page).fill('-');
    await preset(page, 'NIST passphrase').click();
    await expect(presetNote(page)).toHaveCount(0);
    await expect(separatorSymbol(page)).toHaveValue('-');
    await pick(separator(page), 'None').click();
    await preset(page, 'No symbols').click();
    await expect(presetNote(page)).toHaveCount(0);
    await pressed(pick(separator(page), 'None'));
    await expect(page.locator('.field-error')).toHaveCount(0);
  });
});

test.describe('pasted rules', () => {
  const EXAMPLE = 'Must be 8-20 characters and include at least one number and one of !@#$%';

  test('rules typed into the box are only read back until "Fill in", which fills the form as a draft', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(rulesBox(page)).toHaveAttribute('placeholder', EXAMPLE);
    await expect(rulesStatus(page)).toHaveText('Paste the rules from the sign-up page; whatever they do not mention stays as it is.');
    await expect(fillIn(page)).toBeDisabled();
    await rulesBox(page).fill('   ');
    await expect(fillIn(page)).toBeDisabled();

    await rulesBox(page).pressSequentially(EXAMPLE);
    await expect(rulesStatus(page)).toHaveText('Understood: 8-20 characters, a digit, a symbol from !@#$%.');
    await expect(notKept(page)).toHaveCount(0);
    await expect(applyBar(page)).toHaveCount(0); // typed text waits for the button
    await expectForm(page, DEFAULT_CONFIG);

    const rules: Rules = { ...DEFAULT_RULES, 'min-length': 8, 'max-length': 20, symbols: '!@#$%' }; // what the text does not mention stays
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('Filled in: 8-20 characters, a digit, a symbol from !@#$%.');
    await expect(rulesStatus(page)).toHaveClass('hint');
    await expectForm(page, { ...DEFAULT_CONFIG, rules });
    await expect(applyBar(page)).toBeVisible();
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);

    // The message is about the text it was filled from: edited, the box reads the new text back again.
    await rulesBox(page).fill(`${EXAMPLE}\nNo spaces allowed.`);
    await expect(rulesStatus(page)).toHaveText('Understood: 8-20 characters, a digit, a symbol from !@#$%, no spaces.');
    await expect(tick(page, 'Spaces')).toBeChecked();

    const made = await submit(page);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expectObeys(made, rules);
    await everyCheckMet(page);
  });

  test('pasted rules fill the form at once, and a discarded fill leaves its message in the box', { tag: '@feature:site-rules' }, async ({ page, context }) => {
    await settledPasswords(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(() => navigator.clipboard.writeText('Password must be at least 8 characters long.'));
    await rulesBox(page).click();
    await page.keyboard.press('Control+V');
    await expect(rulesBox(page)).toHaveValue('Password must be at least 8 characters long.');
    await expect(rulesStatus(page)).toHaveText('Filled in: at least 8 characters.');
    await expect(field(page, 'Minimum')).toHaveValue('8');
    await expect(field(page, 'Maximum')).toHaveValue('32');
    await expect(applyBar(page)).toBeVisible();

    // As it is: Discard puts the form back, and the box still says "Filled in" for the text it holds.
    await discard(page);
    await expect(field(page, 'Minimum')).toHaveValue('12');
    await expect(rulesStatus(page)).toHaveText('Filled in: at least 8 characters.');

    // A second paste goes where the cursor is; the whole text is read and filled in again.
    await rulesBox(page).press('Control+End');
    await page.evaluate(() => navigator.clipboard.writeText(' No more than 24 characters.'));
    await page.keyboard.press('Control+V');
    await expect(rulesStatus(page)).toHaveText('Filled in: 8-24 characters.');
    await expect(field(page, 'Minimum')).toHaveValue('8');
    await expect(field(page, 'Maximum')).toHaveValue('24');
    const made = await submit(page);
    expectObeys(made, { ...DEFAULT_RULES, 'min-length': 8, 'max-length': 24 });
  });

  interface Wording {
    text: string;
    /** What the box reads back. */
    understood: string;
    /** A fix to the rest of the form that the message names after it. */
    fixed?: string;
    /** The rules the text changes; the rest stay the defaults. */
    rules: Partial<Rules>;
  }
  const WORDINGS: Wording[] = [
    {
      text: 'Your password must contain:\n• 8-64 characters\n• At least one uppercase letter\n• At least one lowercase letter\n• At least one number\n• At least one special character (!@#$%^&*)',
      understood: '8-64 characters, an uppercase letter, a lowercase letter, a digit, a symbol from !@#$%^&*',
      rules: { 'min-length': 8, 'max-length': 64, 'min-lowercase': 1, symbols: '!@#$%^&*' },
    },
    {
      text: '1. Must be 10–64 characters long\n2. Must include a lowercase letter, an uppercase letter and a number\n3. Must not include spaces\n4. Must not be the same as your username',
      understood: '10-64 characters, an uppercase letter, a lowercase letter, a digit, no spaces',
      rules: { 'min-length': 10, 'max-length': 64, 'min-lowercase': 1, spaces: false },
    },
    {
      text: 'Password requires 2 uppercase letters, at least 3 digits and a minimum of 2 special characters.',
      understood: '2 uppercase letters, 3 digits, 2 symbols',
      rules: { 'min-uppercase': 2, 'min-digits': 3, 'min-symbols': 2 },
    },
    {
      text: 'At least 40 characters.',
      understood: 'at least 40 characters',
      fixed: 'maximum raised to 40 to fit',
      rules: { 'min-length': 40, 'max-length': 40 },
    },
    {
      text: 'Must contain at least 6 numbers.',
      understood: '6 digits',
      fixed: 'digits capped at 4',
      rules: { 'min-digits': 4 },
    },
    {
      text: 'Passwords can be 8-300 characters.',
      understood: '8-300 characters (this tool makes at most 128)',
      rules: { 'min-length': 8, 'max-length': 128 },
    },
    {
      text: 'Use at least 12 characters. Maximum 8 characters.',
      understood: 'exactly 12 characters (a maximum of 8 is below the minimum of 12, so the minimum stands)',
      rules: { 'min-length': 12, 'max-length': 12 },
    },
  ];
  /** Rules typed in one wording: read back, filled in with any fix named, saved as the rules expected, and kept by every password. */
  async function fillsIn(page: Page, w: Wording) {
    await settledPasswords(page);
    const rules: Rules = { ...DEFAULT_RULES, ...w.rules };
    await rulesBox(page).fill(w.text);
    await expect(rulesStatus(page)).toHaveText(`Understood: ${w.understood}.`);
    await fillIn(page).click();
    // A fix the tool had to make to the rest of the form is named after what was understood.
    await expect(rulesStatus(page)).toHaveText(`Filled in: ${w.understood}${w.fixed ? `, ${w.fixed}` : ''}.`);
    await expect(notKept(page)).toHaveCount(0);
    await expect(page.locator('.field-error')).toHaveCount(0);
    await expectForm(page, { ...DEFAULT_CONFIG, rules });

    const made = await submit(page);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expectObeys(made, rules);
    await everyCheckMet(page);
  }

  test('rules worded as a bulleted checklist are read back, filled in, and kept by every password', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[0]!));
  test('rules worded as a numbered list, one of them about the username, are read back, filled in, and kept by every password', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[1]!));
  test('rules that give a count for each kind of character are read back, filled in, and kept by every password', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[2]!));
  test('a minimum above the maximum in the form raises the maximum to fit, and says so', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[3]!));
  test('more required digits than the tool can ask for are capped at four, and the message says so', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[4]!));
  test('a maximum longer than the tool makes is filled in as 128, and the message says so', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[5]!));
  test('a maximum below the minimum stated with it gives way to the minimum, and the message says so', { tag: '@feature:site-rules' }, ({ page }) => fillsIn(page, WORDINGS[6]!));

  test('"Letters and numbers only" takes the symbols and the spaces away, as the No symbols preset does', { tag: '@feature:site-rules' }, async ({ page }) => {
    // A space is neither a letter nor a number: once spaces were left allowed, and the passwords held them (item 11).
    await settledPasswords(page);
    const rules: Rules = { ...DEFAULT_RULES, 'min-length': 6, 'max-length': 12, 'min-symbols': 0, symbols: '', spaces: false };
    await rulesBox(page).fill('Letters and numbers only, 6 to 12 characters.');
    await expect(rulesStatus(page)).toHaveText('Understood: 6-12 characters, no symbols, no spaces.');
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('Filled in: 6-12 characters, no symbols, no spaces.');
    await expectForm(page, { ...DEFAULT_CONFIG, rules });
    await expect(tick(page, 'Spaces')).not.toBeChecked();
    await expect(chosen(siteRules(page))).toHaveCount(0);
    await expect(separatorHint(page)).toHaveText(`Auto: none, so the words run together under these rules. ${autoDraw('none here')} ${NO_SPACE}`);
    const made = await submit(page);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expectObeys(made, rules);
    for (const password of made) expect(password, password).toMatch(/^[A-Za-z0-9]{6,12}$/);

    // "No special characters" says nothing about spaces: they stay allowed.
    await rulesBox(page).fill('No special characters.');
    await expect(rulesStatus(page)).toHaveText('Understood: no symbols.');
  });

  test('pasted "No spaces" is the No spaces preset, and a space between words it rules out becomes Auto, named in the message', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await pick(separator(page), 'Space').click();
    await rulesBox(page).fill('No spaces.');
    await expect(rulesStatus(page)).toHaveText('Understood: no spaces.');
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText(`Filled in: no spaces, separator set to Auto (a symbol drawn at random from ${TEN_COMFORTABLE}), as spaces are not allowed.`);
    await pressed(preset(page, 'No spaces'));
    await pressed(pick(separator(page), 'Auto'));
    await expect(page.locator('.field-error')).toHaveCount(0);
    const made = await submit(page);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules: { ...DEFAULT_RULES, spaces: false } });
    expectObeys(made, { ...DEFAULT_RULES, spaces: false });
  });

  test('a rule the tool cannot keep is listed under "Not kept" with the reason, never applied, and the rest is filled in', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const reasons = 'Not kept: no digits: this tool cannot leave digits out; at most 2 symbols: this tool cannot set a maximum count.';
    await rulesBox(page).fill('8-20 characters, no digits and at most 2 symbols.');
    await expect(rulesStatus(page)).toHaveText('Understood: 8-20 characters.');
    await expect(notKept(page)).toHaveText(reasons);
    await expect(notKept(page)).toHaveAttribute('role', 'alert');
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('Filled in: 8-20 characters.');
    await expect(notKept(page)).toHaveText(reasons);
    await expectForm(page, { ...DEFAULT_CONFIG, rules: { ...DEFAULT_RULES, 'min-length': 8, 'max-length': 20 } }); // digits still required

    // A rule that is already how the form stands is "filled in" with nothing to submit.
    await discard(page);
    await rulesBox(page).fill('Must have at least 1 uppercase letter and at most 2 symbols.');
    await expect(rulesStatus(page)).toHaveText('Understood: an uppercase letter.');
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('Filled in: an uppercase letter.');
    await expect(notKept(page)).toHaveText('Not kept: at most 2 symbols: this tool cannot set a maximum count.');
    await expect(applyBar(page)).toHaveCount(0);
    await expectForm(page, DEFAULT_CONFIG);
  });

  test('text with nothing the tool can keep, or with no rules in it, says so and changes nothing', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await rulesBox(page).fill('Your password must be exactly 300 characters.');
    await expect(rulesStatus(page)).toHaveText('Nothing this tool can keep yet.');
    await expect(rulesStatus(page)).toHaveClass('hint');
    await expect(notKept(page)).toHaveText('Not kept: exactly 300 characters: this tool makes at most 128.');
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('Nothing this tool can keep; nothing changed.');
    await expect(rulesStatus(page)).toHaveClass('field-error');
    await expect(notKept(page)).toHaveText('Not kept: exactly 300 characters: this tool makes at most 128.');
    await expect(applyBar(page)).toHaveCount(0);

    await rulesBox(page).fill('Hello world, I like cats.');
    await expect(rulesStatus(page)).toHaveText('No password rules recognised yet.');
    await expect(rulesStatus(page)).toHaveClass('hint');
    await expect(notKept(page)).toHaveCount(0);
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('No password rules found in that text; nothing changed.');
    await expect(rulesStatus(page)).toHaveClass('field-error');
    await expect(applyBar(page)).toHaveCount(0);
    await expectForm(page, DEFAULT_CONFIG);

    await rulesBox(page).fill('');
    await expect(rulesStatus(page)).toHaveText('Paste the rules from the sign-up page; whatever they do not mention stays as it is.');
    await expect(fillIn(page)).toBeDisabled();
  });

  test('the rules box is full at 2000 characters: it says so, takes no more typing, and still reads what it holds', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const full = 'Must be 9-30 characters. '.padEnd(2000, 'Choose something only you would know. ');
    expect(full).toHaveLength(2000);
    await expect(rulesBox(page)).toHaveAttribute('maxlength', '2000');
    await rulesBox(page).fill(full.slice(0, 1999));
    await expect(page.getByText('The box is full: it holds at most 2000 characters.')).toHaveCount(0);
    await rulesBox(page).press('Control+End');
    await rulesBox(page).pressSequentially('.xyz');
    await expect(rulesBox(page)).toHaveValue(`${full.slice(0, 1999)}.`);
    await expect(page.getByText('The box is full: it holds at most 2000 characters.')).toBeVisible();
    await expect(rulesStatus(page)).toHaveText('Understood: 9-30 characters.');
    await fillIn(page).click();
    await expect(rulesStatus(page)).toHaveText('Filled in: 9-30 characters.');
    await expect(field(page, 'Minimum')).toHaveValue('9');
    await expect(field(page, 'Maximum')).toHaveValue('30');
  });
});

test.describe('requirement fields', () => {
  test('the minimum and maximum length bound every password, down to one exact length', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await setNumber(field(page, 'Minimum'), 20);
    await setNumber(field(page, 'Maximum'), 22);
    let made = await submit(page);
    let rules: Rules = { ...DEFAULT_RULES, 'min-length': 20, 'max-length': 22 };
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expect(made).toHaveLength(5);
    expectObeys(made, rules);
    await openWhy(page);
    await expect(cards(page).first().locator('.checks li').first()).toHaveText(`20-22 characters: ${made[0]!.length} characters`);

    await setNumber(field(page, 'Minimum'), 16);
    await setNumber(field(page, 'Maximum'), 16);
    made = await submit(page);
    rules = { ...DEFAULT_RULES, 'min-length': 16, 'max-length': 16 };
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expect(made.map((password) => password.length)).toEqual([16, 16, 16, 16, 16]);
    expectObeys(made, rules);
    await everyCheckMet(page);
  });

  test('ticking a "Must contain" box asks for one, its count for more, and unticking drops the requirement and empties the count', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const lower = field(page, 'Minimum lowercase letters');
    await expect(lower).toBeDisabled();
    await expect(lower).toHaveValue('');
    await tick(page, 'Lowercase letters').check();
    await expect(lower).toBeEnabled();
    await setCount(page, 'Lowercase letters', 4);
    await setNumber(field(page, 'Minimum uppercase letters'), 3);
    await setNumber(field(page, 'Minimum digits'), 2);
    await setNumber(field(page, 'Minimum symbols'), 2);
    const rules: Rules = { ...DEFAULT_RULES, 'min-uppercase': 3, 'min-lowercase': 4, 'min-digits': 2, 'min-symbols': 2 };
    await expectForm(page, { ...DEFAULT_CONFIG, rules });
    const made = await submit(page);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expectObeys(made, rules);
    await everyCheckMet(page);

    // Unticked and ticked again, a count starts from one.
    await tick(page, 'Uppercase letters').uncheck();
    await expect(field(page, 'Minimum uppercase letters')).toBeDisabled();
    await expect(field(page, 'Minimum uppercase letters')).toHaveValue('');
    await tick(page, 'Uppercase letters').check();
    await expect(field(page, 'Minimum uppercase letters')).toHaveValue('1');
    await tick(page, 'Uppercase letters').uncheck();
    await submit(page);
    const saved: Config = await savedConfig(page);
    expect(saved.rules).toEqual({ ...rules, 'min-uppercase': 0 });
  });

  test('with nothing required, no number, no swaps and a space between words, a sentence of your own is typed one way only', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    await expect(tick(page, /^Include a number/)).not.toBeChecked();
    expect(await submit(page)).toEqual([PLAIN]);
    await expect(warnings(page)).toHaveText([ONE_VERSION_WARNING]);
    await expect(cards(page).first().locator('.bits')).toHaveText('43.8 bits if the tool is known');
    const rules: Rules = { ...DEFAULT_RULES, 'min-uppercase': 0, 'min-digits': 0, 'min-symbols': 0 };
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules, options: { ...DEFAULT_OPTIONS, separator: 'space', number: false, swaps: 0 } });
    await everyCheckMet(page);

    // An uppercase letter required again is already there: the small word typed as a capital.
    await tick(page, 'Uppercase letters').check();
    expect(await submit(page)).toEqual([PLAIN]);
    // With a digit required the box reads ticked and "always on", and so it is: the number goes in front of the sentence,
    // as for a drawn one (item 10), while the box's own setting stays off for when digits are no longer required.
    const number = tick(page, /^Include a number/);
    await tick(page, 'Digits').check();
    await expect(number).toBeChecked();
    await expect(number).toBeDisabled();
    await expect(page.getByText('Always on while digits are required under Must contain.')).toBeVisible();
    let made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^\d+ sally eats swts O sndys$/);
    expect(((await savedConfig(page)) as Config).options.number).toBe(false);
    await everyCheckMet(page);
    // With the box left on, the number goes in front of the sentence.
    await tick(page, 'Digits').uncheck();
    await number.check();
    await tick(page, 'Digits').check();
    made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^\d+ sally eats swts O sndys$/);
    expect(((await savedConfig(page)) as Config).options.number).toBe(true);
  });

  test('only the symbols listed under "Site allows" are used, and what is not a keyboard symbol there is named as not used', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await allowedSymbols(page).fill('#');
    await expect(separatorHint(page)).toHaveText(`Auto: "#" under these rules. ${autoDraw('"#"')}`);
    const made = await submit(page);
    const rules: Rules = { ...DEFAULT_RULES, symbols: '#' };
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expectObeys(made, rules);
    for (const password of made) expect(password, password).toMatch(/#/);
    await everyCheckMet(page);

    await allowedSymbols(page).fill('ab 1é#');
    await expect(group(page, 'Site allows').getByRole('paragraph')).toHaveText(
      'Not used: "a" "b" space "1" "é". Only keyboard symbols count here; letters and digits are always allowed, and spaces go by the Spaces box.',
    );
    await expect(page.locator('.field-error')).toHaveCount(0); // "#" is still allowed
    await allowedSymbols(page).fill('#x');
    await expect(group(page, 'Site allows').getByRole('paragraph')).toHaveText('Not used: "x". Only keyboard symbols count here; letters and digits are always allowed.');
    await allowedSymbols(page).fill('#$');
    await expect(group(page, 'Site allows').getByRole('paragraph')).toHaveCount(0);

    // The deterministic sentence: one allowed symbol is the separator Auto uses.
    await plain(page);
    await allowedSymbols(page).fill('#');
    await pick(separator(page), 'Auto').click();
    expect(await submit(page)).toEqual(['sally#eats#swts#O#sndys']);
  });

  test('with Spaces unticked no password holds a space, and Space can no longer be picked as the separator', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(pick(separator(page), 'Space')).toBeEnabled();
    await expect(pick(separator(page), 'Space')).toHaveAttribute('title', 'A space, typed with the thumb');
    await tick(page, 'Spaces').uncheck();
    await expect(pick(separator(page), 'Space')).toBeDisabled();
    await expect(pick(separator(page), 'Space')).toHaveAttribute('title', 'The site does not allow spaces');
    await expect(separatorHint(page)).toHaveText(`Auto: one of 10 symbols under these rules, which adds 3.3 bits. ${autoDraw(TEN_COMFORTABLE)} ${NO_SPACE}`);
    const made = await submit(page);
    expectObeys(made, { ...DEFAULT_RULES, spaces: false });
    const saved: Config = await savedConfig(page);
    expect(saved.rules.spaces).toBe(false);

    // The deterministic sentence, with no symbol to draw either: the words run together, and a warning says so.
    await tick(page, 'Spaces').check();
    await plain(page);
    await pick(separator(page), 'Auto').click();
    await tick(page, 'Spaces').uncheck();
    await allowedSymbols(page).fill('@!'); // both read as letters, so Auto never draws them
    await expect(separatorHint(page)).toHaveText(`Auto: none, so the words run together under these rules. ${autoDraw('none here')} ${NO_SPACE}`);
    expect(await submit(page)).toEqual(['sallyeatsswtsOsndys']);
    await expect(warnings(page).filter({ hasText: 'No separator' })).toHaveText(NO_SEPARATOR_WARNING);
  });

  test('Auto draws one comfortable symbol for each password and uses it between all of its words', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    await pick(separator(page), 'Auto').click();
    await expect(separatorHint(page)).toHaveText(`Auto: one of 10 symbols under these rules, which adds 3.3 bits. ${autoDraw(TEN_COMFORTABLE)}`);
    const made = await submit(page);
    expect(made.length).toBeGreaterThan(1); // the draw is the only thing that differs
    expect(new Set(made).size).toBe(made.length);
    for (const password of made) expect(password, password).toMatch(/^sally([#$%^&*.,?;])eats\1swts\1O\1sndys$/);
    const saved: Config = await savedConfig(page);
    expect(saved.options.separator).toBe('auto');
    await openWhy(page);
    const drawn = made[0]![5];
    await expect(cards(page).first().getByText(`Words are joined with "${drawn}", the same key every time, so it becomes a rhythm.`, { exact: false })).toContainText(
      'Auto drew it at random, once for the whole password, from the 10 symbols the site allows that are comfortable to type, which adds 3.3 bits.',
    );
  });

  test('Space, None and a symbol of your own each join the words their own way, and clearing the symbol goes back to Auto', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page); // Space
    await expect(separatorHint(page)).toHaveText('A space: typed with the thumb.');
    expect(await submit(page)).toEqual([PLAIN]);
    expect(((await savedConfig(page)) as Config).options.separator).toBe('space');

    await pick(separator(page), 'None').click();
    await expect(separatorHint(page)).toHaveText('None: the words run together.');
    expect(await submit(page)).toEqual(['sallyeatsswtsOsndys']);
    expect(((await savedConfig(page)) as Config).options.separator).toBe('none');

    await expect(separatorSymbol(page)).toHaveAttribute('placeholder', 'or ;');
    await separatorSymbol(page).fill('.');
    await expect(separatorHint(page)).toHaveText('Words are joined with ".". Clear the box for Auto.');
    for (const label of ['Auto', 'Space', 'None']) await pressed(pick(separator(page), label), false);
    expect(await submit(page)).toEqual(['sally.eats.swts.O.sndys']);
    expect(((await savedConfig(page)) as Config).options.separator).toBe('.');

    // A space typed into the symbol box is the Space button; the box itself stays empty.
    await separatorSymbol(page).fill(' ');
    await pressed(pick(separator(page), 'Space'));
    await expect(separatorSymbol(page)).toHaveValue('');
    await separatorSymbol(page).fill('?');
    await expect(separatorSymbol(page)).toHaveValue('?');
    await separatorSymbol(page).fill('');
    await pressed(pick(separator(page), 'Auto'));
    await expect(separatorHint(page)).toContainText('Auto: one of 10 symbols under these rules');
  });

  test('a separator of your own that is awkward to type is kept, and the form says what is awkward about it', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await plain(page);
    await separatorSymbol(page).fill('-');
    await expect(separatorHint(page)).toHaveText('"-" is a pinky stretch; kept because you chose it.');
    expect(await submit(page)).toEqual(['sally-eats-swts-O-sndys']);
    await openWhy(page);
    await expect(cards(page).first().getByText('Words are joined with "-", the same key every time, so it becomes a rhythm. It is a pinky stretch, kept because you chose it.')).toBeVisible();

    await tick(page, 'Keep Shift within reach').check();
    await separatorSymbol(page).fill('%');
    await expect(separatorHint(page)).toHaveText('"%" needs a Shift key out of one hand\'s reach; kept because you chose it.');
    expect(await submit(page)).toEqual(['sally%eats%swts%O%sndys']);
    await tick(page, 'Keep Shift within reach').uncheck();
    await expect(separatorHint(page)).toHaveText('Words are joined with "%". Clear the box for Auto.');
  });

  test("Auto never draws a separator that is a pinky stretch, or out of Shift's reach, while those options are on", { tag: '@feature:typing-modes' }, async ({ page }) => {
    await plain(page);
    await pick(separator(page), 'Auto').click();
    await allowedSymbols(page).fill('-_');
    await expect(separatorHint(page)).toHaveText(`Auto: a space under these rules. ${autoDraw('none here')}`);
    expect(await submit(page)).toEqual([PLAIN]);

    await tick(page, 'Avoid pinky stretches').uncheck();
    await expect(separatorHint(page)).toHaveText(`Auto: one of 2 symbols under these rules, which adds 1.0 bits. ${autoDraw('"-" "_"')}`);
    const made = await submit(page);
    expect(new Set(made).size).toBe(made.length);
    for (const password of made) expect(password, password).toMatch(/^sally([-_])eats\1swts\1O\1sndys$/);

    await allowedSymbols(page).fill('$%^&*');
    await expect(separatorHint(page)).toHaveText(`Auto: one of 5 symbols under these rules, which adds 2.3 bits. ${autoDraw('"$" "%" "^" "&" "*"')}`);
    await tick(page, 'Keep Shift within reach').check();
    await expect(separatorHint(page)).toHaveText(`Auto: a space under these rules. ${autoDraw('none here')}`);
    expect(await submit(page)).toEqual([PLAIN]);
  });

  test('"Include a number" puts a number in front of your own sentence, and Glue joins it and the small words to the next word', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    await tick(page, /^Include a number/).check();
    let made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^\d+ sally eats swts O sndys$/);
    expect(((await savedConfig(page)) as Config).options).toMatchObject({ number: true, glue: false });

    await tick(page, /^Glue numbers/).check();
    made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^\d+sally eats swts Osndys$/);
    expect(((await savedConfig(page)) as Config).options).toMatchObject({ number: true, glue: true });

    await tick(page, /^Include a number/).uncheck();
    expect(await submit(page)).toEqual(['sally eats swts Osndys']);
  });

  test('Capital initials, Two-letter words and Made-up nouns each change that many words of the sentence', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    const typed = ['sally', 'eats', 'swts', 'O', 'sndys'];
    /** How many of the four long words each password types differently, and that every such word is typed as `changed` allows. */
    const changedWords = (made: string[], changed: (word: string, index: number) => boolean) =>
      made.map((password) => {
        const words = password.split(' ');
        expect(words, password).toHaveLength(5);
        expect(words[3], password).toBe('O');
        const different = [0, 1, 2, 4].filter((i) => words[i] !== typed[i]);
        for (const i of different) expect(changed(words[i]!, i), `${password}: "${words[i]}"`).toBe(true);
        return different.length;
      });

    await plain(page);
    await pick(stepper(page, 'Capital initials'), '2').click();
    let made = await submit(page);
    expect(made.length).toBeGreaterThan(1); // which words become initials is random
    expect(changedWords(made, (word, i) => word === SENTENCE.split(' ')[i]![0]!.toUpperCase())).toEqual(made.map(() => 2));
    expect(((await savedConfig(page)) as Config).options.initials).toBe(2);

    await pick(stepper(page, 'Capital initials'), 'None').click();
    await pick(stepper(page, 'Two-letter words'), '2').click();
    made = await submit(page);
    const twoLetter = ['sy', 'es', 'ss', '', 'ss']; // first letter and last consonant
    expect(changedWords(made, (word, i) => word === twoLetter[i])).toEqual(made.map(() => 2));
    expect(((await savedConfig(page)) as Config).options['two-letter']).toBe(2);

    // One noun of this sentence is on the tool's list: it becomes key rolls, all lowercase or ALL CAPS, and the second asked for cannot be had.
    await pick(stepper(page, 'Two-letter words'), 'None').click();
    await pick(stepper(page, 'Made-up nouns'), '2').click();
    made = await submit(page);
    for (const password of made) {
      expect(password, password).toMatch(/^sally eats ([a-z;,./]+|[A-Z]+) O sndys$/);
      expect(password).not.toBe(PLAIN);
    }
    await expect(warnings(page).filter({ hasText: 'made-up' })).toHaveText(
      "This sentence has no more nouns on the tool's noun list to replace, so only 1 of the 2 made-up nouns asked for was used.",
    );
    expect(((await savedConfig(page)) as Config).options['made-up']).toBe(2);
  });

  test('each strength preset sets the target in bits and is saved by name, and every card says when it falls short of the target', { tag: '@feature:scoring' }, async ({ page }) => {
    await plain(page);
    await submit(page);
    const bits = cards(page).first().locator('.bits');
    for (const [name, label, target] of STRENGTHS) {
      const button = strength(page, label);
      await expect(button.locator('small')).toHaveText(`${target} bits`);
      await button.click();
      await expect(field(page, 'Strength target in bits')).toHaveValue(String(target));
      await expect(chosen(group(page, 'Strength')).locator('strong')).toHaveText([label]);
      expect(await submit(page)).toEqual([PLAIN]); // the target does not change how this sentence is typed
      expect(((await savedConfig(page)) as Config).options.strength).toBe(name);
      // The sentence is worth 43.8 bits however high the target.
      await expect(bits).toHaveText(target > 43.8 ? `43.8 bits if the tool is known, below the ${target}-bit target` : '43.8 bits if the tool is known');
      const short = warnings(page).filter({ hasText: 'these passwords reach at most' });
      if (target > 43.8) {
        await expect(short).toHaveText(
          `Fitted to the rules and the fitting options, these passwords reach at most 43.8 bits, below the ${target}-bit target. Use a longer sentence, shrink fewer words, or use fewer initials and two-letter words.`,
        );
      } else {
        await expect(short).toHaveCount(0);
      }
    }
  });

  test('a target typed in bits presses no preset, is saved as the number, and matches a preset again when it is one', { tag: '@feature:scoring' }, async ({ page }) => {
    await plain(page);
    const target = field(page, 'Strength target in bits');
    await expect(target).toHaveValue('40');
    await setNumber(target, 45);
    await expect(chosen(group(page, 'Strength'))).toHaveCount(0);
    await expect(modeNotes(page).first()).toHaveText('Ten-finger sets this to 40 bits (Everyday).');
    expect(await submit(page)).toEqual([PLAIN]);
    expect(((await savedConfig(page)) as Config).options.strength).toBe(45);
    await expect(cards(page).first().locator('.bits')).toHaveText('43.8 bits if the tool is known, below the 45-bit target');

    await page.reload();
    await settledPasswords(page);
    await expect(target).toHaveValue('45');
    await expect(chosen(group(page, 'Strength'))).toHaveCount(0);
    await setNumber(target, 60);
    await pressed(strength(page, 'Very strong'));
    await submit(page);
    expect(((await savedConfig(page)) as Config).options.strength).toBe('very-strong');
  });

  test('"Shortest that meets the target" types the sentence as short as the target allows', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    expect(await submit(page)).toEqual([PLAIN]);
    await tick(page, 'Shortest that meets the target').check();
    await expect(modeNotes(page).first()).toHaveText('Ten-finger sets this to Off.');
    for (const password of await submit(page)) expect(password.length, password).toBeLessThanOrEqual(PLAIN.length);

    // At Minimal the target asks for nothing, so every word is as short as it gets.
    await strength(page, 'Minimal').click();
    expect(await submit(page)).toEqual(['sy es ss O ss']);
    expect(((await savedConfig(page)) as Config).options).toMatchObject({ strength: 'minimal', shortest: true });
    await tick(page, 'Shortest that meets the target').uncheck();
    expect(await submit(page)).toEqual([PLAIN]);
  });

  test('each typing comfort says which words it keeps, and what the number is worth among them', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    const hint = comfort(page).getByRole('paragraph').first();
    const number = page.locator('label').filter({ hasText: 'Include a number' });
    const levels: [label: string, hint: string, bits: number][] = [
      ['Strict', 'Only the easiest 40% of words. Smoothest to type, a little longer.', 5],
      ['Relaxed', 'Every word. Shortest for a given strength.', 7],
      ['Balanced', 'Drops the 30% of words with the most awkward reaches.', 6],
    ];
    await expect(hint).toHaveText('Drops the 30% of words with the most awkward reaches.');
    for (const [label, text, bits] of levels) {
      await pick(comfort(page), label).click();
      await expect(chosen(comfort(page))).toHaveText([label]);
      await expect(hint).toHaveText(text);
      await expect(number).toContainText(`Include a number: placed at random in a drawn sentence (about ${bits} bits for two keystrokes, plus its place), put in front of your own`);
      const made = await submit(page);
      expect(((await savedConfig(page)) as Config).options.comfort).toBe(label.toLowerCase());
      expectObeys(made, DEFAULT_RULES);
    }
  });

  test('"Avoid pinky stretches" keeps the symbols it names out of every password', { tag: '@feature:typing-modes' }, async ({ page }) => {
    let made = await settledPasswords(page);
    const hint = comfort(page).getByRole('paragraph').filter({ hasText: 'where your pinkies rest' });
    await expect(hint).toHaveText('Skips symbols more than one key from where your pinkies rest (` ~ ! ) - _ + = ] } \\ |) in twists and closing marks.');
    const stretches = (await hint.locator('code').innerText()).split(' ');
    expect(stretches).toHaveLength(12);
    for (let round = 0; round < 3; round++) {
      // "!", "-" and "_" are allowed by the Typical site rules, and still never used.
      for (const password of made) expect([...password].filter((c) => stretches.includes(c)), password).toEqual([]);
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await expect.poll(() => passwords(page)).not.toEqual(made);
      made = await settledPasswords(page);
    }
    // Off: a swap that needs a stretch is no longer skipped (the swaps panel says why each skipped one is).
    await sentenceBox(page).fill('local chills');
    await expect(mapping(page, 'l→!')).toHaveAttribute('title', 'Skipped: "!" needs a pinky stretch');
    await tick(page, 'Avoid pinky stretches').uncheck();
    await expect(mapping(page, 'l→!')).toHaveAttribute('title', 'On: click to skip');
    await submit(page);
    expect(((await savedConfig(page)) as Config).options['avoid-pinky']).toBe(false);
  });

  test('"Keep Shift within reach" keeps far symbols out of every password and puts the capital on a word Shift can reach', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await settledPasswords(page);
    const hint = comfort(page).getByRole('paragraph').filter({ hasText: 'For one hand holding Shift' });
    await expect(hint).toHaveText(
      'For one hand holding Shift: skips symbols more than 4 keys from both Shift keys ($ % ^ & * () in twists and closing marks, and puts the capital on a word that does not start with T G B Y H N U J I when the sentence has one.',
    );
    await tick(page, 'Keep Shift within reach').check();
    let made = await submit(page);
    for (let round = 0; round < 3; round++) {
      for (const password of made) expect([...password].filter((c) => '$%^&*('.includes(c)), password).toEqual([]);
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await expect.poll(() => passwords(page)).not.toEqual(made);
      made = await settledPasswords(page);
    }
    expect(((await savedConfig(page)) as Config).options['shift-reach']).toBe(true);
  });

  test('the required capitals go on the first word, or with Shift kept within reach on the first word that does not start far from it', { tag: '@feature:typing-modes' }, async ({ page }) => {
    await plain(page, 'tiny bugs hug nine jars madly');
    await tick(page, 'Uppercase letters').check();
    expect(await submit(page)).toEqual(['Tiny bugs hug nine jars madly']);
    await tick(page, 'Keep Shift within reach').check();
    expect(await submit(page)).toEqual(['tiny bugs hug nine jars Madly']); // T, B, H, N and J are far from Shift
    // More than one: a whole word in capitals, Shift held once.
    await setNumber(field(page, 'Minimum uppercase letters'), 3);
    expect(await submit(page)).toEqual(['tiny bugs hug nine jars MADLY']);
    await tick(page, 'Keep Shift within reach').uncheck();
    expect(await submit(page)).toEqual(['TINY bugs hug nine jars madly']);
    await setNumber(field(page, 'Minimum uppercase letters'), 8);
    expect(await submit(page)).toEqual(['TINY BUGS hug nine jars madly']);
    await everyCheckMet(page);
  });

  test('"Ease awkward words" types an awkward word with its one fixed misspelling, and off it types the word as written', { tag: '@feature:swaps' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(
      comfort(page).getByText(
        'A word with a same-finger jump or a long reach gets one fixed misspelling that removes it: “wise” → wyse, “cool” → cul. Comfort then ranks words as typed. A fixed rule that comes with the word, so it adds no strength and nothing to remember, and the hint keeps the word as written.',
        { exact: true },
      ),
    ).toBeVisible();
    await plain(page, 'wise cool mud drum');
    expect(await submit(page)).toEqual(['wyse cul mud drum']);
    await openWhy(page);
    await expect(cards(page).first().locator('.eased-list li')).toHaveText([
      'i → y in “wise” (wyse) removes the long reach w-i (deliberate swap)',
      'oo → u in “cool” (cul) removes the same-finger jump o-l (deliberate swap)',
    ]);
    await expect(cards(page).first().locator('.hint-line')).toHaveText('Hint: wise cool mud drum');

    // The random swaps go by the words as they will be typed: "wyse" has a "y" to swap, "wise" has none.
    await expect(mapping(page, 'y→ie')).toBeEnabled();
    await tick(page, 'Ease awkward words with deliberate swaps').uncheck();
    await expect(mapping(page, 'y→ie')).toBeDisabled();
    await expect(mapping(page, 'y→ie')).toHaveAttribute('title', '“y” is not in the sentence');
    expect(await submit(page)).toEqual(['wise cool mud drum']);
    await openWhy(page);
    await expect(cards(page).first().locator('.eased-list')).toHaveCount(0);
    expect(((await savedConfig(page)) as Config).options['ease-swaps']).toBe(false);
  });
});

test.describe('number fields and contradictions', () => {
  /** Types into a number field, leaves it, and expects what the field then shows. */
  async function leaves(input: Locator, typed: string, shown: string) {
    await input.fill(typed);
    await input.blur();
    await expect(input).toHaveValue(shown);
  }

  test('a number out of range is brought into range when its field is left, and what is not a whole number puts the last value back', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const count = field(page, 'Suggestions');
    await count.fill('99');
    await expect(applyBar(page)).toHaveCount(0); // out of range: nothing is taken while it is typed
    await count.blur();
    await expect(count).toHaveValue('20');
    await expect(applyBar(page)).toBeVisible();
    await leaves(count, '', '20');
    await leaves(count, '3.5', '20');
    await leaves(count, '0', '1');
    await leaves(count, '-4', '1');
    await leaves(count, '5', '5');
    await expect(applyBar(page)).toHaveCount(0);

    await leaves(field(page, 'Strength target in bits'), '300', '256');
    await leaves(field(page, 'Strength target in bits'), '-1', '0');
    await leaves(field(page, 'Maximum'), '500', '128');
    await leaves(field(page, 'Minimum'), '500', '128');
    await leaves(field(page, 'Minimum'), '0', '1');
    await leaves(field(page, 'Minimum uppercase letters'), '20', '8');
    await leaves(field(page, 'Minimum uppercase letters'), '0', '1');
    await tick(page, 'Lowercase letters').check();
    await expect(field(page, 'Minimum lowercase letters')).toHaveValue('1');
    await leaves(field(page, 'Minimum lowercase letters'), '20', '8');
    await leaves(field(page, 'Minimum digits'), '9', '4');
    await leaves(field(page, 'Minimum symbols'), '20', '8');
    await leaves(field(page, 'Shrink words of'), '1', '2');
    await leaves(field(page, 'Shrink words of'), '50', '20');
    await leaves(compress(page), '500', '128');
    await leaves(compress(page), '0', '1');
    await leaves(compress(page), '', ''); // empty is a value here: no length to compress toward
    await expect(compress(page)).toHaveAttribute('placeholder', 'max');
    await expect(page.locator('.field-error')).toHaveCount(0);

    await discard(page);
    await expectForm(page, DEFAULT_CONFIG);
  });

  test('Enter in a number field brings what was typed into range and submits that', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const count = field(page, 'Suggestions');
    await count.fill('99');
    await count.press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(count).toHaveValue('20');
    await expect(cards(page)).toHaveCount(20);
    expect(await stored(page, COUNT_KEY)).toBe('20');
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG); // the count has a key of its own

    const minimum = field(page, 'Minimum');
    await minimum.fill('14');
    await minimum.press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    const made = await settledPasswords(page);
    expect(((await savedConfig(page)) as Config).rules['min-length']).toBe(14);
    expectObeys(made, { ...DEFAULT_RULES, 'min-length': 14 });

    await count.fill('3');
    await count.press('Enter');
    await expect(cards(page)).toHaveCount(3);
    await page.reload();
    await expect(cards(page)).toHaveCount(3);
    await expect(count).toHaveValue('3');
  });

  test('a contradiction a number passes through while it is typed is never flashed; one that stays shows after a pause, or at once when the field is left', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    interface Marks {
      typed: number;
      left: number;
      shown: number;
    }
    // Times, in the page, of the last key typed, the last field left, and the first problem shown in the form.
    await page.evaluate(() => {
      const marks = { typed: 0, left: 0, shown: 0 };
      (window as unknown as { marks: typeof marks }).marks = marks;
      document.addEventListener('input', () => void (marks.typed = performance.now()), true);
      document.addEventListener('focusout', () => void (marks.left = performance.now()), true);
      new MutationObserver(() => {
        if (!marks.shown && document.querySelector('.field-errors .field-error')) marks.shown = performance.now();
      }).observe(document.body, { childList: true, subtree: true });
    });
    const marks = (): Promise<Marks> => page.evaluate(() => (window as unknown as { marks: Marks }).marks);
    const clear = () => page.evaluate(() => void ((window as unknown as { marks: Marks }).marks.shown = 0));

    // "16" over "32" passes through "1", which is under the minimum of 12.
    const maximum = field(page, 'Maximum');
    await maximum.press('Control+A');
    await maximum.pressSequentially('16', { delay: 80 });
    await expect(maximum).toHaveValue('16');
    await page.waitForTimeout(400); // long enough for a problem shown at "1" to have been seen
    expect((await marks()).shown).toBe(0);
    await expect(applyBar(page).getByText('Unapplied changes')).toBeVisible();

    // "5" stays under the minimum: said once typing has paused, not while a second digit may still come.
    await maximum.press('Control+A');
    await maximum.pressSequentially('5');
    await expect(problems(page, 'length')).toHaveText(['The minimum length (12) is above the maximum (5).']);
    let m = await marks();
    expect(m.shown - m.typed).toBeGreaterThanOrEqual(600);
    for (const label of ['Minimum', 'Maximum']) {
      await expect(field(page, label)).toHaveAttribute('aria-invalid', 'true');
      await expect(field(page, label)).toHaveAttribute('aria-describedby', 'problems-length');
    }
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(2);
    await expect(applyBar(page).getByRole('alert')).toHaveText('Fix this to submit: The minimum length (12) is above the maximum (5).');
    await expect(submitButton(page)).toBeDisabled();

    // Fixed, it goes at once, although "2" on the way to "20" is a problem of its own.
    await maximum.press('Control+A');
    await maximum.pressSequentially('20', { delay: 80 });
    await expect(page.locator('.field-errors')).toHaveCount(0);
    await expect(submitButton(page)).toBeEnabled();

    // Leaving the field says it without the wait.
    await clear();
    await maximum.press('Control+A');
    await maximum.pressSequentially('4');
    await maximum.blur();
    await expect(problems(page, 'length')).toHaveText(['The minimum length (12) is above the maximum (4).']);
    m = await marks();
    expect(m.shown - m.left).toBeLessThan(300);
    expect(m.shown - m.typed).toBeLessThan(600);
  });

  test('required characters that add up to more than the maximum are refused, with every field involved marked, until one of them gives way', { tag: '@feature:site-rules' }, async ({ page }) => {
    const before = await settledPasswords(page);
    await setNumber(field(page, 'Minimum'), 4);
    await setNumber(field(page, 'Maximum'), 4);
    await setNumber(field(page, 'Minimum uppercase letters'), 3);
    await setNumber(field(page, 'Minimum digits'), 2);
    const message = '3 uppercase letters + 2 digits + 1 symbol need at least 6 characters, more than the maximum of 4.';
    await expect(problems(page, 'length')).toHaveText([message]);
    for (const label of ['Maximum', 'Minimum uppercase letters', 'Minimum digits', 'Minimum symbols']) {
      await expect(field(page, label)).toHaveAttribute('aria-invalid', 'true');
      await expect(field(page, label)).toHaveAttribute('aria-describedby', 'problems-length');
    }
    await expect(field(page, 'Minimum')).not.toHaveAttribute('aria-invalid');
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(4);

    // Nothing can be submitted, by button or by key, and nothing new is made.
    await expect(applyBar(page).getByRole('alert')).toHaveText(`Fix this to submit: ${message}`);
    await expect(submitButton(page)).toBeDisabled();
    await expect(submitButton(page)).toHaveAttribute('title', 'Fix the problems in the options first');
    await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Generate sentence', exact: true })).toBeDisabled();
    await page.getByRole('heading', { name: 'Requirement options' }).click();
    await page.keyboard.press('Enter');
    await expect(applyBar(page)).toBeVisible();
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
    expect(await passwords(page)).toEqual(before);

    // "Show" goes to the first field the problem names.
    await applyBar(page).getByRole('button', { name: 'Show', exact: true }).click();
    await expect(field(page, 'Maximum')).toBeFocused();

    // One count lowered is enough, and the problem goes at once.
    await setNumber(field(page, 'Minimum uppercase letters'), 1);
    await expect(page.locator('.field-errors')).toHaveCount(0);
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    await expect(applyBar(page).getByText('Unapplied changes')).toBeVisible();
    await expect(submitButton(page)).toBeEnabled();
    await expect(submitButton(page)).toHaveAttribute('title', 'Enter');
    await setNumber(field(page, 'Maximum'), 32);
    const made = await submit(page);
    expectObeys(made, { ...DEFAULT_RULES, 'min-length': 4, 'min-digits': 2 });
  });

  test('symbols required while what is listed as allowed holds no keyboard symbol is refused, naming what was listed', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    await setNumber(field(page, 'Minimum symbols'), 3);
    await allowedSymbols(page).fill('abc');
    const message = '3 symbols are required, but no symbols are allowed (none of abc is a keyboard symbol). List the symbols the site accepts, or untick Symbols under Must contain.';
    await expect(problems(page, 'allows')).toHaveText([message]);
    for (const input of [allowedSymbols(page), field(page, 'Minimum symbols')]) {
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'problems-allows');
    }
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(2);
    await expect(applyBar(page).getByRole('alert')).toHaveText(`Fix this to submit: ${message}`);
    await expect(submitButton(page)).toBeDisabled();
    await applyBar(page).getByRole('button', { name: 'Show', exact: true }).click();
    await expect(allowedSymbols(page)).toBeFocused();

    // Either way out works: a symbol listed, or symbols no longer required.
    await allowedSymbols(page).fill('abc#');
    await expect(page.locator('.field-errors')).toHaveCount(0);
    await allowedSymbols(page).fill('abc');
    await expect(problems(page, 'allows')).toHaveText([message]);
    await tick(page, 'Symbols').uncheck();
    await expect(page.locator('.field-errors')).toHaveCount(0);
    const made = await submit(page);
    // What is saved is what is used: the letters were never symbols, and are not kept as any.
    const rules: Rules = { ...DEFAULT_RULES, 'min-symbols': 0, symbols: '' };
    expect(((await savedConfig(page)) as Config).rules).toEqual(rules);
    await expect(allowedSymbols(page)).toHaveValue('');
    expectObeys(made, rules);
  });

  test('after Show, what is typed lands in the field at fault and focus stays there, on three columns, two and one', { tag: '@feature:site-rules' }, async ({ page }) => {
    const show = applyBar(page).getByRole('button', { name: 'Show', exact: true });
    for (const width of [1400, 1000, 760]) {
      await page.setViewportSize({ width, height: 800 });
      await page.reload();
      await settledPasswords(page);
      // One column fits at 760, and it is Suggestions: the options open from their strip.
      if (width === 760) await page.getByRole('button', { name: 'Options', exact: true }).click();
      await allowedSymbols(page).fill(''); // a symbol is required and none is allowed
      await expect(show).toBeVisible();
      // Show again finds the options open already, and all three columns are always open at 1400.
      for (const [typed, held] of [['ab', 'ab'], ['cd', 'abcd']] as const) {
        await show.click();
        await expect(allowedSymbols(page), `${width}: Show puts focus in the field`).toBeFocused();
        await page.keyboard.type(typed);
        await expect(allowedSymbols(page), `${width}: every key typed lands in the field`).toHaveValue(held);
        await expect(allowedSymbols(page), `${width}: and focus stays in it`).toBeFocused();
      }
    }
  });

  test('Space kept as the separator when spaces are ruled out is a problem on the Space button, which Auto solves', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const space = pick(separator(page), 'Space');
    await space.click();
    await tick(page, 'Spaces').uncheck();
    const message = 'Space is chosen as the separator, but spaces are not allowed. Choose Auto to use one the site allows.';
    await expect(problems(page, 'separator')).toHaveText([message]);
    await expect(space).toBeEnabled(); // still the chosen one, so it is not taken away
    await pressed(space);
    await expect(space).toHaveAttribute('aria-invalid', 'true');
    await expect(space).toHaveAttribute('aria-describedby', 'problems-separator');
    await expect(space).toHaveAttribute('title', 'The site does not allow spaces');
    await expect(separatorHint(page)).toHaveCount(0); // the problem stands where the hint was
    await expect(applyBar(page).getByRole('alert')).toHaveText(`Fix this to submit: ${message}`);
    await expect(submitButton(page)).toBeDisabled();

    await pick(separator(page), 'Auto').click();
    await expect(page.locator('.field-errors')).toHaveCount(0);
    await expect(space).toBeDisabled();
    await expect(space).not.toHaveAttribute('aria-invalid');
    await expect(separatorHint(page)).toContainText(NO_SPACE);
    const made = await submit(page);
    expectObeys(made, { ...DEFAULT_RULES, spaces: false });
  });

  test('a separator typed in that is not an allowed symbol, not a symbol at all, or not on the keyboard is refused with the reason', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    const symbol = separatorSymbol(page);
    const refused: [typed: string, message: string][] = [
      ['+', '"+" is chosen as the separator, but it is not an allowed symbol. Choose Auto to use one the site allows.'],
      ['a', 'The separator must be a symbol or a space, not a letter or digit.'],
      ['7', 'The separator must be a symbol or a space, not a letter or digit.'],
      ['é', '"é" is not on a standard keyboard.'],
    ];
    await expect(symbol).toHaveAttribute('maxlength', '1');
    for (const [typed, message] of refused) {
      await symbol.fill(typed);
      await expect(problems(page, 'separator')).toHaveText([message]);
      await expect(symbol).toHaveAttribute('aria-invalid', 'true');
      await expect(symbol).toHaveAttribute('aria-describedby', 'problems-separator');
      await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1);
      await expect(separatorHint(page)).toHaveCount(0);
      await expect(applyBar(page).getByRole('alert')).toHaveText(`Fix this to submit: ${message}`);
      await expect(submitButton(page)).toBeDisabled();
    }
    // An allowed symbol is fine, until the site's list no longer holds it.
    await symbol.fill(';');
    await expect(page.locator('.field-errors')).toHaveCount(0);
    await expect(submitButton(page)).toBeEnabled();
    await allowedSymbols(page).fill('!@#');
    await expect(problems(page, 'separator')).toHaveText(['";" is chosen as the separator, but it is not an allowed symbol. Choose Auto to use one the site allows.']);
    await allowedSymbols(page).fill('!@#;');
    await expect(page.locator('.field-errors')).toHaveCount(0);
    const made = await submit(page);
    expectObeys(made, { ...DEFAULT_RULES, symbols: '!@#;' });
    for (const password of made) expect(password, password).toContain(';');
  });
});

test.describe('fitting the sentence', () => {
  test('long words are kept whole, lose their vowels or keep two letters, with an example of each', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    const hint = (text: string) => fitting(page).getByRole('paragraph').filter({ hasText: text });
    await pressed(pick(fitting(page), 'Drop vowels'));
    await expect(hint('sweets → swts, jupiter → jptr')).toHaveText('sweets → swts, jupiter → jptr');
    expect(await submit(page)).toEqual([PLAIN]);

    await pick(fitting(page), 'Keep').click();
    await expect(hint('Words stay whole')).toHaveText('Words stay whole unless the target length needs them shorter.');
    await expect(hint('sweets → swts, jupiter → jptr')).toHaveCount(0);
    expect(await submit(page)).toEqual(['sally eats sweets O sundays']);
    expect(((await savedConfig(page)) as Config).sentence.shrink).toBe('none');

    await pick(fitting(page), 'First + last').click();
    await expect(hint('Two letters, first and last consonant')).toHaveText('Two letters, first and last consonant: jupiter → jr, piece → pc');
    expect(await submit(page)).toEqual(['sally eats ss O ss']);
    expect(((await savedConfig(page)) as Config).sentence.shrink).toBe('ends');
    await expect(chosen(fitting(page))).toHaveText(['First + last']);
  });

  test('only words of the given number of letters or more are shrunk', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    const from = field(page, 'Shrink words of');
    await expect(from).toHaveValue('6');
    await setNumber(from, 7);
    expect(await submit(page)).toEqual(['sally eats sweets O sndys']); // "sweets" has six letters, "sundays" seven
    expect(((await savedConfig(page)) as Config).sentence['shrink-from']).toBe(7);
    await setNumber(from, 4);
    expect(await submit(page)).toEqual(['slly ets swts O sndys']);
    await setNumber(from, 20);
    expect(await submit(page)).toEqual(['sally eats sweets O sundays']);
  });

  test('a small word is typed as its capital letter, or in full with that option off', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    expect(await submit(page)).toEqual([PLAIN]);
    await tick(page, /^Small words become a capital letter/).uncheck();
    expect(await submit(page)).toEqual(['sally eats swts on sndys']);
    expect(((await savedConfig(page)) as Config).sentence['small-initials']).toBe(false);
  });

  test('"Compress toward" shortens the words to the length asked for, and empty it leaves them as the other options make them', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    await setNumber(compress(page), 18);
    expect(await submit(page)).toEqual(['sly ets sws O snds']);
    expect(((await savedConfig(page)) as Config).sentence['target-length']).toBe(18);
    await setNumber(compress(page), 14);
    expect(await submit(page)).toEqual(['sy es ss O sns']);
    await setNumber(compress(page), '');
    expect(await submit(page)).toEqual([PLAIN]);
    expect(((await savedConfig(page)) as Config).sentence['target-length']).toBe('none');
  });

  test('a very short target drops words, small ones first, unless dropping is off, when every word stays as an initial and a warning says the target was missed', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page);
    await setNumber(field(page, 'Minimum'), 4);
    await setNumber(compress(page), 9);
    expect(await submit(page)).toEqual(['S E ss ss']); // "on" is dropped
    await setNumber(compress(page), 5);
    expect(await submit(page)).toEqual(['E S S']);
    await expect(warnings(page).filter({ hasText: 'could not get down' })).toHaveCount(0);

    await tick(page, /^Short targets may drop words/).uncheck();
    expect(await submit(page)).toEqual(['S E S O S']);
    await expect(warnings(page).filter({ hasText: 'could not get down' })).toHaveText('Some versions could not get down to 5 characters while keeping the required digits and symbols.');
    expect(((await savedConfig(page)) as Config).sentence).toMatchObject({ drop: false, 'target-length': 5 });
    await setNumber(compress(page), 9);
    expect(await submit(page)).toEqual(['S E S O S']);
    await expect(warnings(page).filter({ hasText: 'could not get down' })).toHaveCount(0);
  });

  test('a sentence under the minimum is padded up to it, ending in the tag chosen: the whole length, a factor of it, or none', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page, 'Hi there');
    await expect(lengthTag(page).getByRole('option')).toHaveText([
      '%total: the whole length (%50 = 50 characters in all)',
      '@factor: a number that divides the length before it (@3)',
      'None',
    ]);
    let made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^hi there[^\w\s]%12$/); // 12 characters in all

    await lengthTag(page).selectOption('factor');
    made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^hi there(.)\1@2$/); // the 10 before the tag divide by 2
    expect(((await savedConfig(page)) as Config).sentence['length-tag']).toBe('factor');

    await lengthTag(page).selectOption('none');
    made = await submit(page);
    for (const password of made) expect(password, password).toMatch(/^hi there [a-z]{3}$/); // more than a few short: a word
    expect(((await savedConfig(page)) as Config).sentence['length-tag']).toBe('none');
    expectObeys(made, { ...DEFAULT_RULES, 'min-uppercase': 0, 'min-digits': 0, 'min-symbols': 0 });
  });

  test('with padding off a sentence under the minimum makes nothing, and the page says which changes would', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page, 'Hi there');
    await submit(page);
    await tick(page, /^Pad a sentence/).uncheck();
    await expect(lengthTag(page)).toBeDisabled();
    await submitButton(page).click();
    await expect(applyBar(page)).toHaveCount(0);
    await expect(failure(page).locator('p').first()).toHaveText('Your sentence makes 8 characters, under the 12 minimum. Add a few words or lower the minimum.');
    await expect(failure(page).locator('ul.fixes li')).toHaveText(['Turn padding on.', 'Lower the minimum length to 8.']);
    await expect(cards(page)).toHaveCount(0);
    expect(((await savedConfig(page)) as Config).sentence.padding).toBe(false);

    // The second of the two: the sentence as typed is then long enough.
    await setNumber(field(page, 'Minimum'), 8);
    expect(await submit(page)).toEqual(['hi there']);
    await expect(failure(page)).toHaveCount(0);
  });

  test('padding goes without its tag when the site allows none of the symbols the tag needs, and the card says which', { tag: '@feature:sentence-passwords' }, async ({ page }) => {
    await plain(page, 'Hi there');
    const noTag = fitting(page).getByRole('paragraph').filter({ hasText: 'padding goes without a tag here' });
    await expect(noTag).toHaveCount(0);
    await allowedSymbols(page).fill('!@*');
    await expect(noTag).toHaveText('The site allows none of “%” “$” “#” (without a pinky stretch), so padding goes without a tag here.');
    await tick(page, 'Keep Shift within reach').check();
    await expect(noTag).toHaveText('The site allows none of “%” “$” “#” (without a pinky stretch and with Shift within reach), so padding goes without a tag here.');
    const made = await submit(page);
    for (const password of made) {
      expect(password, password).toMatch(/^hi there/);
      expect(password, password).not.toMatch(/[%$#]/);
      expect(password.length, password).toBeGreaterThanOrEqual(12);
    }

    // The factor tag needs "@", which is allowed here.
    await lengthTag(page).selectOption('factor');
    await expect(noTag).toHaveCount(0);
    await allowedSymbols(page).fill('!*');
    await expect(noTag).toHaveText('The site allows none of “@” (without a pinky stretch and with Shift within reach), so padding goes without a tag here.');
    await tick(page, 'Keep Shift within reach').uncheck();
    await tick(page, 'Avoid pinky stretches').uncheck();
    await expect(noTag).toHaveText('The site allows none of “@”, so padding goes without a tag here.');
    // With no tag asked for, or no padding, there is nothing to say.
    await lengthTag(page).selectOption('none');
    await expect(noTag).toHaveCount(0);
    await lengthTag(page).selectOption('total');
    await expect(noTag).toHaveCount(1);
    await tick(page, /^Pad a sentence/).uncheck();
    await expect(noTag).toHaveCount(0);
  });
});

test.describe('swaps', () => {
  const WORM = 'drunk mud drum worm'; // only "o" has a built-in swap that suits these letters

  test('the swaps come in three built-in groups, all switched on, and nothing is saved about them until one changes', { tag: '@feature:swaps' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(page.locator('section.twists .mapping-group h3')).toHaveText(['Symbol swaps', 'Number swaps', 'Misspellings', 'Your mappings']);
    const groups = page.locator('section.twists .mapping-group');
    for (const [i, size] of [12, 18, 34].entries()) await expect(groups.nth(i).locator('button.mapping')).toHaveCount(size);
    await expect(chosen(mappings(page))).toHaveCount(64);
    await expect(ownMappings(page)).toHaveCount(0);
    await expect(resetMappings(page)).toBeDisabled();
    await expect(mappingsOn(page)).toHaveText(/^\d+ on$/);
    await pressed(pick(minimumSwaps(page), '2'));
    expect(await savedConfig(page)).not.toHaveProperty('swaps');
  });

  test('Minimum swaps asks for that many random swaps in every password, and a warning says when the sentence cannot take them', { tag: '@feature:swaps' }, async ({ page }) => {
    await plain(page, WORM); // None
    expect(await submit(page)).toEqual([WORM]);
    await openWhy(page);
    await expect(cards(page).first().locator('.twist-list')).toHaveCount(0);

    await pick(minimumSwaps(page), '1').click();
    await expect(modeNotes(page).last()).toHaveText('Ten-finger sets this to 2.');
    expect(await submit(page)).toEqual(['drunk mud drum w0rm']);
    await openWhy(page);
    await expect(cards(page).first().locator('.twist-list li')).toHaveText(['o → 0 in “worm” (number swap)']);
    expect(((await savedConfig(page)) as Config).options.swaps).toBe(1);
    await expect(warnings(page).filter({ hasText: 'swaps' })).toHaveCount(0);

    await pick(minimumSwaps(page), '3').click();
    expect(await submit(page)).toEqual(['drunk mud drum w0rm']);
    await expect(warnings(page).filter({ hasText: 'swaps' })).toHaveText(
      'One password has fewer than 3 swaps: not enough swappable letters left. Raise the maximum length, use fewer initials or two-letter words, or enable more mappings.',
    );
    expect(((await savedConfig(page)) as Config).options.swaps).toBe(3);
  });

  test('a swap whose letters are not in the sentence is greyed and cannot be pressed, following the sentence as it is typed', { tag: '@feature:swaps' }, async ({ page }) => {
    await settledPasswords(page);
    await expect(mappings(page).getByText("A greyed swap's letters are not in the sentence, so it cannot apply.")).toBeVisible();
    const usable = mappings(page).getByRole('button', { pressed: true, disabled: false });
    await sentenceBox(page).fill(WORM);
    await expect(mappingsOn(page)).toHaveText('1 on');
    await expect(usable).toHaveText(['o→0']);
    await expect(mapping(page, 'o→0')).toHaveAttribute('title', 'On: click to skip');
    await expect(mapping(page, 'a→@')).toBeDisabled();
    await expect(mapping(page, 'a→@')).toHaveAttribute('title', '“a” is not in the sentence');
    await pressed(mapping(page, 'a→@')); // greyed, not switched off

    await sentenceBox(page).fill('drunk mud drum warm');
    await expect(mappingsOn(page)).toHaveText('2 on');
    await expect(usable).toHaveText(['a→@', 'a→4']);
    await expect(mapping(page, 'o→0')).toBeDisabled();
    await expect(mapping(page, 'o→0')).toHaveAttribute('title', '“o” is not in the sentence');
    // A greyed swap is still part of the settings: nothing here changed them.
    expect(await savedConfig(page)).not.toHaveProperty('swaps');

    // A swap of the user's own is greyed by the same rule, and does not count as on.
    await field(page, 'Replace').fill('zz');
    await field(page, 'With').fill('s');
    await addMapping(page).click();
    await expect(ownMappings(page)).toHaveClass('mapping on custom irrelevant');
    await expect(ownMappings(page)).toHaveAttribute('title', '“zz” is not in the sentence');
    await expect(mappingsOn(page)).toHaveText('2 on');

    // While a made-up noun is asked for and the sentence has a noun it could replace, the letters to come are not known: nothing is greyed.
    await sentenceBox(page).fill(SENTENCE);
    await expect(mapping(page, 'i→1')).toBeDisabled();
    await pick(stepper(page, 'Made-up nouns'), '1').click();
    await expect(mappings(page).getByRole('button', { disabled: true })).toHaveCount(0);
    await expect(ownMappings(page)).toHaveClass('mapping on custom');
    await pick(stepper(page, 'Made-up nouns'), 'None').click();
    await expect(mapping(page, 'i→1')).toBeDisabled();
    // With no sentence in the box there is nothing to go by either, and nothing to explain.
    await sentenceBox(page).fill('');
    await expect(mappings(page).getByRole('button', { disabled: true })).toHaveCount(0);
    await expect(mappings(page).getByText("A greyed swap's letters are not in the sentence, so it cannot apply.")).toHaveCount(0);
  });

  test('a built-in swap switched off is no longer used, is saved as off through a reload, and is used again once switched on', { tag: '@feature:swaps' }, async ({ page }) => {
    await plain(page, WORM);
    await pick(minimumSwaps(page), '1').click();
    expect(await submit(page)).toEqual(['drunk mud drum w0rm']);
    const swap = mapping(page, 'o→0');
    await swap.click();
    await pressed(swap, false);
    await expect(swap).toHaveAttribute('title', 'Off: click to use');
    await expect(swap).not.toHaveClass(/\bon\b/);
    await expect(mappingsOn(page)).toHaveText('0 on');
    await expect(resetMappings(page)).toBeEnabled();
    await expect(applyBar(page)).toBeVisible(); // a draft like any other edit
    expect(await savedConfig(page)).not.toHaveProperty('swaps');
    expect(await passwords(page)).toEqual(['drunk mud drum w0rm']);

    expect(await submit(page)).toEqual([WORM]);
    expect(((await savedConfig(page)) as Config).swaps).toEqual({ off: ['o>0'] });
    await page.reload();
    expect(await settledPasswords(page)).toEqual([WORM]);
    await pressed(swap, false);
    await expect(mappingsOn(page)).toHaveText('0 on');
    await expect(switchedOff(page)).toHaveText(['o→0']);

    await swap.click();
    await pressed(swap);
    await expect(resetMappings(page)).toBeDisabled();
    expect(await submit(page)).toEqual(['drunk mud drum w0rm']);
    expect(await savedConfig(page)).not.toHaveProperty('swaps');
  });

  test('a swap of your own is added in lowercase, used in the passwords, saved through a reload, and removed with its button', { tag: '@feature:swaps' }, async ({ page }) => {
    await plain(page, WORM);
    await pick(minimumSwaps(page), '1').click();
    await mapping(page, 'o→0').click(); // off, so the only swap left is the one added here
    await field(page, 'Replace').fill(' W ');
    await field(page, 'With').fill('vv');
    await addMapping(page).click();
    await expect(ownMappings(page)).toHaveText(['w→vv×']);
    await expect(field(page, 'Replace')).toHaveValue('');
    await expect(field(page, 'With')).toHaveValue('');
    await expect(mappingsOn(page)).toHaveText('1 on');
    expect(await submit(page)).toEqual(['drunk mud drum vvorm']);
    await openWhy(page);
    await expect(cards(page).first().locator('.twist-list li')).toHaveText(['w → vv in “worm” (your mapping)']);
    expect(((await savedConfig(page)) as Config).swaps).toEqual({ off: ['o>0'], custom: [{ from: 'w', to: 'vv' }] });

    // "With" left empty drops the letters.
    await field(page, 'Replace').fill('m');
    await addMapping(page).click();
    await expect(ownMappings(page)).toHaveText(['w→vv×', 'm→–×']);
    await expect(mappingsOn(page)).toHaveText('2 on');
    const made = await submit(page);
    for (const password of made) {
      expect(password.replace('vv', 'w'), password).toMatch(/^drunk m?ud drum? worm?$/);
      expect(password).not.toBe(WORM);
    }
    const both = { off: ['o>0'], custom: [{ from: 'w', to: 'vv' }, { from: 'm', to: '' }] };
    expect(((await savedConfig(page)) as Config).swaps).toEqual(both);

    await page.reload();
    await settledPasswords(page);
    await expect(ownMappings(page)).toHaveText(['w→vv×', 'm→–×']);
    await page.getByRole('button', { name: 'Remove m to –', exact: true }).click();
    await expect(ownMappings(page)).toHaveText(['w→vv×']);
    expect(((await savedConfig(page)) as Config).swaps).toEqual(both); // removed in the draft only
    expect(await submit(page)).toEqual(['drunk mud drum vvorm']);
    await page.getByRole('button', { name: 'Remove w to vv', exact: true }).click();
    await expect(ownMappings(page)).toHaveCount(0);
    expect(await submit(page)).toEqual([WORM]);
    expect(((await savedConfig(page)) as Config).swaps).toEqual({ off: ['o>0'] });
  });

  test('a swap of your own that cannot be used is refused with the reason and left in the boxes; Enter adds one without submitting the draft', { tag: '@feature:swaps' }, async ({ page }) => {
    await settledPasswords(page);
    const refused: [from: string, to: string, message: string][] = [
      ['', 'x', 'Replace: 1-8 lowercase letters.'],
      ['abcdefghi', 'x', 'Replace: 1-8 lowercase letters.'],
      ['w1', 'x', 'Replace: 1-8 lowercase letters.'],
      ['w', '123456789', 'With: at most 8 characters.'],
      ['w', 'w', 'Replace and With are the same.'],
      ['w', 'v v', 'With: spaces are not allowed.'],
      ['w', 'V', 'With: lowercase letters only, so the case never alternates inside a word.'],
      ['w', 'é', 'With: "é" is not on a standard keyboard.'],
      ['a', '@', 'a>@ is a built-in swap already, so it needs no custom entry.'],
    ];
    await expect(mappingError(page)).toHaveCount(0);
    for (const [from, to, message] of refused) {
      await field(page, 'Replace').fill(from);
      await field(page, 'With').fill(to);
      await addMapping(page).click();
      await expect(mappingError(page)).toHaveText(message);
      await expect(field(page, 'Replace')).toHaveValue(from);
      await expect(field(page, 'With')).toHaveValue(to);
    }
    await expect(ownMappings(page)).toHaveCount(0);
    await expect(applyBar(page)).toHaveCount(0); // a refused swap is not an edit

    // Enter in either box adds the swap; the key never reaches the draft's own Enter.
    await field(page, 'Replace').fill('w');
    await field(page, 'With').fill('vv');
    await field(page, 'With').press('Enter');
    await expect(ownMappings(page)).toHaveText(['w→vv×']);
    await expect(mappingError(page)).toHaveCount(0);
    await expect(applyBar(page)).toBeVisible();
    expect(await savedConfig(page)).not.toHaveProperty('swaps');

    await field(page, 'Replace').fill('W');
    await field(page, 'With').fill('vv');
    await field(page, 'Replace').press('Enter');
    await expect(mappingError(page)).toHaveText('w>vv is listed twice.');
    await expect(ownMappings(page)).toHaveCount(1);
    await expect(applyBar(page)).toBeVisible();
    // The same letters to something else is another swap.
    await field(page, 'With').fill('uu');
    await addMapping(page).click();
    await expect(ownMappings(page)).toHaveText(['w→vv×', 'w→uu×']);
    await submit(page);
    expect(((await savedConfig(page)) as Config).swaps).toEqual({ custom: [{ from: 'w', to: 'vv' }, { from: 'w', to: 'uu' }] });
  });

  test('a swap the rules or the comfort options rule out stays switched on, is marked as skipped, and says why', { tag: '@feature:swaps' }, async ({ page }) => {
    await settledPasswords(page);
    await sentenceBox(page).fill('local chills');
    await expect(mappingsOn(page)).toHaveText('12 on');
    await expect(mapping(page, 'l→!')).toHaveAttribute('title', 'Skipped: "!" needs a pinky stretch');
    await expect(mapping(page, 'l→!')).toHaveClass('mapping on blocked');
    await pressed(mapping(page, 'l→!'));
    await expect(mapping(page, 'l→!')).toBeEnabled();
    await expect(mapping(page, 'c→(')).toHaveAttribute('title', 'Skipped: "(" is not an allowed symbol');
    await expect(mapping(page, 's→$')).toHaveAttribute('title', 'On: click to skip');
    await expect(mapping(page, 's→$')).toHaveClass('mapping on');
    await expect(mapping(page, 'e→3')).toHaveClass('mapping on irrelevant');

    await tick(page, 'Avoid pinky stretches').uncheck();
    await expect(mapping(page, 'l→!')).toHaveAttribute('title', 'On: click to skip');
    await expect(mappingsOn(page)).toHaveText('15 on');

    // The separator never comes from a swap.
    await separatorSymbol(page).fill('$');
    await expect(mapping(page, 's→$')).toHaveAttribute('title', 'Skipped: "$" is the separator, which never comes from a swap');
    await expect(mappingsOn(page)).toHaveText('14 on');
    await pick(separator(page), 'Auto').click();
    await expect(mapping(page, 's→$')).toHaveAttribute('title', 'On: click to skip');

    await tick(page, 'Keep Shift within reach').check();
    await expect(mapping(page, 's→$')).toHaveAttribute('title', 'Skipped: "$" needs a Shift key out of one hand\'s reach');
    await expect(mappingsOn(page)).toHaveText('14 on');

    // A skipped swap can still be switched off, and a swap of your own is skipped by the same rules.
    await mapping(page, 's→$').click();
    await pressed(mapping(page, 's→$'), false);
    await expect(mapping(page, 's→$')).toHaveClass('mapping blocked');
    await field(page, 'Replace').fill('ch');
    await field(page, 'With').fill('(');
    await addMapping(page).click();
    await expect(ownMappings(page)).toHaveClass('mapping on custom blocked');
    await expect(ownMappings(page)).toHaveAttribute('title', 'Skipped: "(" is not an allowed symbol');
    await expect(mappingsOn(page)).toHaveText('14 on');
    const made = await submit(page);
    for (const password of made) expect(password, password).not.toMatch(/[$(]/);
  });

  test('"Reset mappings to defaults" switches every built-in swap back on and removes your own, as a draft', { tag: '@feature:swaps' }, async ({ page }) => {
    await plain(page, WORM);
    await pick(minimumSwaps(page), '1').click();
    await mapping(page, 'o→0').click();
    await field(page, 'Replace').fill('w');
    await field(page, 'With').fill('vv');
    await addMapping(page).click();
    expect(await submit(page)).toEqual(['drunk mud drum vvorm']);

    await resetMappings(page).click();
    await pressed(mapping(page, 'o→0'));
    await expect(ownMappings(page)).toHaveCount(0);
    await expect(chosen(mappings(page))).toHaveCount(64);
    await expect(resetMappings(page)).toBeDisabled();
    await pressed(pick(minimumSwaps(page), '1')); // the count is an option, not a mapping
    await expect(applyBar(page)).toBeVisible();
    expect(((await savedConfig(page)) as Config).swaps).toEqual({ off: ['o>0'], custom: [{ from: 'w', to: 'vv' }] });

    // Discarded, the reset never happened.
    await discard(page);
    await pressed(mapping(page, 'o→0'), false);
    await expect(ownMappings(page)).toHaveText(['w→vv×']);
    await resetMappings(page).click();
    expect(await submit(page)).toEqual(['drunk mud drum w0rm']);
    expect(await savedConfig(page)).not.toHaveProperty('swaps');
  });
});

test.describe('the draft', () => {
  test('Discard puts back every kind of edit at once: the mode, the rules, the options, the fitting, the swaps and the sentence', { tag: '@feature:passwords' }, async ({ page }) => {
    const before = await settledPasswords(page);
    const drawn = await sentenceBox(page).inputValue();
    await sentenceBox(page).fill(SENTENCE);
    await mode(page, 'One-handed').click();
    await preset(page, '8-20, few symbols').click();
    await rulesBox(page).fill('At least 2 digits.');
    await fillIn(page).click();
    await strength(page, 'Strong').click();
    await separatorSymbol(page).fill('#');
    await pick(stepper(page, 'Made-up nouns'), '1').click();
    await setNumber(field(page, 'Suggestions'), 9);
    await pick(fitting(page), 'Keep').click();
    await setNumber(compress(page), 30);
    await lengthTag(page).selectOption('none');
    await pick(minimumSwaps(page), '3').click();
    await mapping(page, 'a→@').click();
    await field(page, 'Replace').fill('ts');
    await field(page, 'With').fill('tz');
    await addMapping(page).click();
    await expect(ownMappings(page)).toHaveCount(1);
    await expect(applyBar(page).getByText('Unapplied changes')).toBeVisible();
    expect([...(await passwords(page))].sort()).toEqual([...before].sort()); // only their order follows the draft's mode

    await discard(page);
    await expect(applyBar(page)).toHaveCount(0);
    await expectForm(page, DEFAULT_CONFIG);
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger');
    await pressed(preset(page, 'Typical site'));
    await expect(field(page, 'Suggestions')).toHaveValue('5');
    await expect(chosen(mappings(page))).toHaveCount(64);
    await expect(ownMappings(page)).toHaveCount(0);
    await expect(sentenceBox(page)).toHaveValue(drawn);
    await expect(source(page)).toHaveText('Generated');
    await page.waitForTimeout(400); // past the debounce: a batch wrongly started by the discard would have landed
    expect(await passwords(page)).toEqual(before);
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
    expect(await stored(page, COUNT_KEY)).toBe('5');
  });

  test('an edit put back by hand leaves nothing to submit', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await sentenceBox(page).fill(SENTENCE); // so that "a→@" can be pressed
    await submit(page);
    const edits: [make: () => Promise<void>, undo: () => Promise<void>][] = [
      [() => pick(comfort(page), 'Strict').click(), () => pick(comfort(page), 'Balanced').click()],
      [() => setNumber(field(page, 'Maximum'), 20), () => setNumber(field(page, 'Maximum'), 32)],
      [() => tick(page, 'Spaces').uncheck(), () => tick(page, 'Spaces').check()],
      [() => allowedSymbols(page).fill('#'), () => allowedSymbols(page).fill(DEFAULT_RULES.symbols)],
      [() => separatorSymbol(page).fill(';'), () => separatorSymbol(page).fill('')],
      [() => setNumber(field(page, 'Suggestions'), 6), () => setNumber(field(page, 'Suggestions'), 5)],
      [() => mode(page, 'Two-finger').click(), () => mode(page, 'Ten-finger').click()],
      [() => preset(page, 'NIST passphrase').click(), () => preset(page, 'Typical site').click()],
      [() => setNumber(compress(page), 20), () => setNumber(compress(page), '')],
      [async () => void (await lengthTag(page).selectOption('factor')), async () => void (await lengthTag(page).selectOption('total'))],
      [() => mapping(page, 'a→@').click(), () => mapping(page, 'a→@').click()],
      [
        async () => {
          await field(page, 'Replace').fill('ts');
          await field(page, 'With').fill('tz');
          await addMapping(page).click();
        },
        () => page.getByRole('button', { name: 'Remove ts to tz', exact: true }).click(),
      ],
    ];
    for (const [make, undo] of edits) {
      await make();
      await expect(applyBar(page)).toBeVisible();
      await undo();
      await expect(applyBar(page)).toHaveCount(0);
    }
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
  });

  test('Enter in a field of the options submits the draft, Enter on a button only presses it, and Escape leaves a field before it discards', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    const symbols = allowedSymbols(page);
    await symbols.fill('#$%');
    await symbols.press('Escape'); // in a text field Escape means back
    await expect(symbols).not.toBeFocused();
    await expect(symbols).toHaveValue('#$%');
    await expect(applyBar(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(symbols).toHaveValue(DEFAULT_RULES.symbols);

    // A number field is a text field too, and leaving it this way keeps what was typed.
    const maximum = field(page, 'Maximum');
    await maximum.fill('20');
    await maximum.press('Escape');
    await expect(maximum).not.toBeFocused();
    await expect(maximum).toHaveValue('20');
    await expect(applyBar(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(applyBar(page)).toHaveCount(0);
    await expect(maximum).toHaveValue('32');

    // Enter on a button is that button's own.
    const relaxed = pick(comfort(page), 'Relaxed');
    await relaxed.focus();
    await page.keyboard.press('Enter');
    await pressed(relaxed);
    await expect(applyBar(page)).toBeVisible();
    expect(((await savedConfig(page)) as Config).options.comfort).toBe('balanced');

    // In a text box of the options, Enter submits the whole draft.
    await symbols.fill('#$%');
    await symbols.press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    let saved: Config = await savedConfig(page);
    expect(saved.options.comfort).toBe('relaxed');
    expect(saved.rules.symbols).toBe('#$%');
    await settledPasswords(page);

    // So does Enter on a tick box, and with Ctrl even on a button.
    const shortest = tick(page, 'Shortest that meets the target');
    await shortest.check();
    await shortest.press('Enter');
    await expect(applyBar(page)).toHaveCount(0);
    saved = await savedConfig(page);
    expect(saved.options.shortest).toBe(true);
    await pick(comfort(page), 'Strict').click();
    await page.keyboard.press('Control+Enter');
    await expect(applyBar(page)).toHaveCount(0);
    saved = await savedConfig(page);
    expect(saved.options.comfort).toBe('strict');
    expectObeys(await settledPasswords(page), { ...DEFAULT_RULES, symbols: '#$%' });
  });
});

test.describe('saved settings', () => {
  const earlierRequirements = {
    version: 2,
    minLength: 10,
    maxLength: 24,
    minUppercase: 2,
    minLowercase: 1,
    minDigits: 2,
    minSymbols: 0,
    allowedSymbols: '#.;',
    allowSpaces: false,
    separator: '.',
    includeNumber: false,
    targetBits: 50,
    shortest: true,
    comfort: 'relaxed',
    twists: 1,
    initials: 1,
    shorthand: 2,
    madeUp: 1,
    glue: true,
    avoidPinkyStretch: false,
    shiftReach: true,
    easeSwaps: false,
    count: 7,
  };
  const earlierFitting = { shrink: 'ends', shrinkFrom: 8, allowDropping: false, smallWordInitials: false, targetLength: 18, padding: false, lengthTag: 'factor' };

  /** The swaps panel shows EVERYTHING's swaps: "a→@" off and one swap of the user's own. */
  async function expectEverythingSwaps(page: Page) {
    await expect(switchedOff(page)).toHaveText(['a→@']);
    await expect(ownMappings(page)).toHaveText(['cat→k@×']);
    await expect(resetMappings(page)).toBeEnabled();
  }

  test('every option is saved in one record on Submit, with the count beside it, and the whole column comes back from them after a reload', { tag: '@feature:passwords' }, async ({ page }) => {
    await settledPasswords(page);
    await sentenceBox(page).fill(SENTENCE);
    await mode(page, 'One-handed').click();
    // The site's rules.
    await separatorSymbol(page).fill('.');
    await tick(page, 'Spaces').uncheck();
    await setNumber(field(page, 'Minimum'), 10);
    await setNumber(field(page, 'Maximum'), 24);
    await setNumber(field(page, 'Minimum uppercase letters'), 2);
    await tick(page, 'Lowercase letters').check();
    await expect(field(page, 'Minimum lowercase letters')).toHaveValue('1');
    await tick(page, 'Digits').uncheck();
    await tick(page, /^Include a number/).uncheck();
    await tick(page, 'Digits').check();
    await setCount(page, 'Digits', 2);
    await tick(page, 'Symbols').uncheck();
    await allowedSymbols(page).fill('#.;');
    // Strength, comfort and style.
    await strength(page, 'Strong').click();
    await tick(page, 'Shortest that meets the target').check();
    await pick(comfort(page), 'Relaxed').click();
    await tick(page, 'Avoid pinky stretches').uncheck();
    await tick(page, 'Ease awkward words with deliberate swaps').uncheck();
    await pick(stepper(page, 'Capital initials'), '1').click();
    await pick(stepper(page, 'Two-letter words'), '2').click();
    await pick(stepper(page, 'Made-up nouns'), '1').click();
    await setNumber(field(page, 'Suggestions'), 7);
    // Fitting.
    await setNumber(field(page, 'Shrink words of'), 8);
    await pick(fitting(page), 'First + last').click();
    await tick(page, /^Small words become a capital letter/).uncheck();
    await tick(page, /^Short targets may drop words/).uncheck();
    await lengthTag(page).selectOption('factor');
    await tick(page, /^Pad a sentence/).uncheck();
    await setNumber(compress(page), 18);
    // Swaps.
    await mapping(page, 'a→@').click();
    await field(page, 'Replace').fill('cat');
    await field(page, 'With').fill('k@');
    await addMapping(page).click();
    await expectForm(page, EVERYTHING);
    expect(await savedConfig(page)).toEqual(DEFAULT_CONFIG);
    expect(await stored(page, COUNT_KEY)).toBe('5');

    const made = await submit(page);
    expect(await savedConfig(page)).toEqual(EVERYTHING);
    expect(await stored(page, COUNT_KEY)).toBe('7');
    expect(made.length).toBeLessThanOrEqual(7);
    expectObeys(made, EVERYTHING.rules);
    await everyCheckMet(page);

    await page.reload();
    expect(await settledPasswords(page)).toEqual(made); // the same passwords: nothing is rolled again
    await expectForm(page, EVERYTHING);
    await expectEverythingSwaps(page);
    await expect(field(page, 'Suggestions')).toHaveValue('7');
    await expect(mode(page, 'One-handed')).toHaveText('One-handed (changed)');
    await expect(sentenceBox(page)).toHaveValue(SENTENCE);
    await expect(applyBar(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    expect(await savedConfig(page)).toEqual(EVERYTHING);
  });

  test('settings saved under the four earlier keys are read once, shown in the form, saved as one configuration and removed', { tag: '@feature:passwords' }, async ({ page }) => {
    await loadWith(page, {
      [EARLIER.requirements]: JSON.stringify(earlierRequirements),
      [EARLIER.fitting]: JSON.stringify(earlierFitting),
      [EARLIER.mode]: JSON.stringify('one-handed'),
      // What cannot be a swap is left out: unknown keys, capitals, a built-in swap, a repeat.
      [EARLIER.swaps]: JSON.stringify({ disabled: ['a>@', 'nope>x', 5], custom: [{ from: 'cat', to: 'k@' }, { from: 'CAT', to: 'x' }, { from: 'a', to: '@' }, { from: 'cat', to: 'k@' }, 7] }),
    });
    const made = await settledPasswords(page);
    await expect(notice(page)).toHaveCount(0);
    await expectForm(page, EVERYTHING);
    await expectEverythingSwaps(page);
    await expect(field(page, 'Suggestions')).toHaveValue('7');
    await expect(mode(page, 'One-handed')).toHaveText('One-handed (changed)');
    await expect(modeNotes(page)).toHaveCount(10);
    await expect(applyBar(page)).toHaveCount(0);
    expect(made.length).toBeLessThanOrEqual(7);
    expectObeys(made, EVERYTHING.rules);

    for (const key of Object.values(EARLIER)) expect(await stored(page, key), key).toBeNull();
    expect(await savedConfig(page)).toEqual(EVERYTHING);
    expect(await stored(page, COUNT_KEY)).toBe('7');

    // From then on the configuration is what is read.
    await page.reload();
    expect(await settledPasswords(page)).toEqual(made);
    await expectForm(page, EVERYTHING);
    await expectEverythingSwaps(page);
  });

  test('earlier settings from before the Auto separator load with ";" as Auto, the old "auto" as a space where spaces are allowed, and "ease" switched on', { tag: '@feature:passwords' }, async ({ page }) => {
    // ";" and "ease off" were the defaults then, not choices.
    await loadWith(page, { [EARLIER.requirements]: JSON.stringify({ ...earlierRequirements, version: undefined, separator: ';', allowedSymbols: '#.;', easeSwaps: false }) });
    await settledPasswords(page);
    await expect(notice(page)).toHaveCount(0);
    await pressed(pick(separator(page), 'Auto'));
    await expect(tick(page, 'Ease awkward words with deliberate swaps')).toBeChecked();
    let saved: Config = await savedConfig(page);
    expect(saved.options).toEqual({ ...EVERYTHING.options, separator: 'auto', 'ease-swaps': true });
    expect(saved.rules).toEqual(EVERYTHING.rules);
    expect(saved['typing-mode']).toBe('ten-finger'); // no mode was saved with it

    // The old "auto" meant a space where the site allowed one.
    await loadWith(page, { [EARLIER.requirements]: JSON.stringify({ separator: 'auto', allowSpaces: true, minLength: 9 }) });
    await settledPasswords(page);
    await expect(notice(page)).toHaveCount(0);
    await pressed(pick(separator(page), 'Space'));
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger (changed)');
    saved = await savedConfig(page);
    expect(saved.options).toEqual({ ...DEFAULT_OPTIONS, separator: 'space' });
    expect(saved.rules).toEqual({ ...DEFAULT_RULES, 'min-length': 9 }); // what the record does not hold is the default

    await loadWith(page, { [EARLIER.requirements]: JSON.stringify({ separator: 'auto', allowSpaces: false }) });
    await settledPasswords(page);
    await pressed(pick(separator(page), 'Auto'));
    await pressed(preset(page, 'No spaces'));
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger');
    saved = await savedConfig(page);
    expect(saved.options).toEqual(DEFAULT_OPTIONS);
  });

  test('earlier settings that cannot be used go back to their defaults, are named in a notice, and the notice goes with the next Submit', { tag: '@feature:passwords' }, async ({ page }) => {
    await loadWith(page, { [EARLIER.requirements]: JSON.stringify({ separator: ';', minLength: 'ten', maxLength: 40, comfort: 'cosy', glue: 'yes', count: 99 }) });
    const made = await settledPasswords(page);
    await expect(notice(page)).toHaveText(noticeOf('minimum length, typing comfort, glue, number of suggestions'));
    await expectForm(page, { ...DEFAULT_CONFIG, rules: { ...DEFAULT_RULES, 'max-length': 40 } }); // what could be used was
    await expect(field(page, 'Suggestions')).toHaveValue('5');
    expect(made).toHaveLength(5);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules: { ...DEFAULT_RULES, 'max-length': 40 } });
    expect(await stored(page, COUNT_KEY)).toBe('5');
    await expect(applyBar(page)).toHaveCount(0);

    // It stays through an edit and a Discard, and goes with a Submit.
    await pick(comfort(page), 'Strict').click();
    await discard(page);
    await expect(notice(page)).toBeVisible();
    await pick(comfort(page), 'Strict').click();
    await submit(page);
    await expect(notice(page)).toHaveCount(0);

    // Values that contradict each other are repaired the same way: the field that cannot stand goes back.
    const contradictions: [record: Record<string, unknown>, fields: string][] = [
      [{ minSymbols: 2, allowedSymbols: '' }, 'allowed symbols'],
      [{ minLength: 40 }, 'minimum length'],
      [{ minUppercase: 20 }, 'uppercase letters'],
    ];
    for (const [record, fields] of contradictions) {
      await loadWith(page, { [EARLIER.requirements]: JSON.stringify(record) });
      await settledPasswords(page);
      await expect(notice(page)).toHaveText(noticeOf(fields));
      await expect(page.locator('.field-error')).toHaveCount(0);
      await everyCheckMet(page);
      // As it is: a record with no separator of its own is read as the old "auto", which was a space.
      await pressed(pick(separator(page), 'Space'));
    }
    const saved: Config = await savedConfig(page);
    expect(saved.rules).toEqual(DEFAULT_RULES);
  });

  test('a saved configuration with a value that cannot be used keeps the rest, and names what went back to its default', { tag: '@feature:passwords' }, async ({ page }) => {
    await loadWith(page, {
      [CONFIG_KEY]: JSON.stringify({ version: 2, rules: { 'min-length': 'long', 'max-length': 20 }, options: { swaps: 3, bogus: 1 }, extra: true }),
      [COUNT_KEY]: '99',
    });
    const made = await settledPasswords(page);
    await expect(notice(page)).toHaveText(noticeOf('minimum length'));
    const repaired: Config = { ...DEFAULT_CONFIG, rules: { ...DEFAULT_RULES, 'max-length': 20 }, options: { ...DEFAULT_OPTIONS, swaps: 3 } };
    await expectForm(page, repaired);
    await expect(mode(page, 'Ten-finger')).toHaveText('Ten-finger (changed)');
    await expect(field(page, 'Suggestions')).toHaveValue('5'); // a count out of range is the default, with no notice of its own
    expect(made).toHaveLength(5);
    expectObeys(made, repaired.rules);
    expect(await savedConfig(page)).toEqual(repaired); // saved again as read: what the app does not know is gone
    expect(await stored(page, COUNT_KEY)).toBe('5');

    await loadWith(page, {
      [CONFIG_KEY]: JSON.stringify({
        version: 2,
        'typing-mode': 'three-toed',
        options: { comfort: 'cosy', strength: 'mighty', separator: 'ab' },
        sentence: { 'shrink-from': 99, shrink: 'tiny' },
        swaps: { off: ['a>@', 'zz>q'], custom: [{ from: 'cat', to: 'k@' }, { from: 'DOG', to: 'x' }] },
      }),
    });
    await settledPasswords(page);
    await expect(notice(page)).toHaveText(noticeOf('separator, strength target, typing comfort'));
    await expectForm(page, DEFAULT_CONFIG); // the mode and the fitting go back without a word
    await expect(switchedOff(page)).toHaveText(['a→@']);
    await expect(ownMappings(page)).toHaveText(['cat→k@×']);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, swaps: { off: ['a>@'], custom: [{ from: 'cat', to: 'k@' }] } });
  });

  test('what the Symbols field holds beside keyboard symbols is left out on Submit, so a reload brings back the same symbols and the same passwords', { tag: '@feature:site-rules' }, async ({ page }) => {
    await settledPasswords(page);
    // As pasted from a site's own list: spaces between the symbols, one of them twice, a letter and a character off the keyboard.
    await allowedSymbols(page).fill('# $ #aé');
    await expect(group(page, 'Site allows').getByRole('paragraph')).toHaveText(
      'Not used: space "a" "é". Only keyboard symbols count here; letters and digits are always allowed, and spaces go by the Spaces box.',
    );
    await expect(page.locator('.field-error')).toHaveCount(0);
    const made = await submit(page);
    const rules: Rules = { ...DEFAULT_RULES, symbols: '#$' };
    await expect(allowedSymbols(page)).toHaveValue('#$');
    await expect(group(page, 'Site allows').getByRole('paragraph')).toHaveCount(0);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
    expectObeys(made, rules);

    await page.reload();
    expect(await settledPasswords(page), 'the same batch, not a new one').toEqual(made);
    await expect(notice(page)).toHaveCount(0);
    await expectForm(page, { ...DEFAULT_CONFIG, rules });
    await expect(applyBar(page)).toHaveCount(0);
    expect(await savedConfig(page)).toEqual({ ...DEFAULT_CONFIG, rules });
  });

  test('a configuration saved with the Symbols field as it was typed is read as the symbols in it, with no notice', { tag: '@feature:site-rules' }, async ({ page }) => {
    // An earlier release saved the field's own text, which the next load then refused whole.
    for (const typed of ['# $ #aé', '#$#', '#$a']) {
      await loadWith(page, { [CONFIG_KEY]: JSON.stringify({ ...DEFAULT_CONFIG, rules: { ...DEFAULT_RULES, symbols: typed } }) });
      const made = await settledPasswords(page);
      await expect(notice(page), typed).toHaveCount(0);
      const rules: Rules = { ...DEFAULT_RULES, symbols: '#$' };
      await expectForm(page, { ...DEFAULT_CONFIG, rules });
      await expect(applyBar(page)).toHaveCount(0);
      expectObeys(made, rules);
      expect(await savedConfig(page), typed).toEqual({ ...DEFAULT_CONFIG, rules }); // saved again as read
    }
  });

  test('a configuration from a newer version, or one that is not a configuration at all, is left unread: the defaults, with no notice', { tag: '@feature:passwords' }, async ({ page }) => {
    for (const record of [JSON.stringify({ version: 9, rules: { 'max-length': 20 } }), 'garbage', '[1, 2]', 'null']) {
      await loadWith(page, { [CONFIG_KEY]: record });
      const made = await settledPasswords(page);
      await expect(notice(page)).toHaveCount(0);
      await expectForm(page, DEFAULT_CONFIG);
      await expect(applyBar(page)).toHaveCount(0);
      expect(made).toHaveLength(5);
      expect(await savedConfig(page), record).toEqual(DEFAULT_CONFIG);
    }
  });

  test("a configuration that names only a mode and a rule gets the mode's own options and the default for every other rule", { tag: '@feature:typing-modes' }, async ({ page }) => {
    await loadWith(page, { [CONFIG_KEY]: JSON.stringify({ version: 1, mode: 'two-finger', rules: { 'max-length': 20 } }) });
    const made = await settledPasswords(page);
    await expect(notice(page)).toHaveCount(0);
    const config: Config = {
      ...DEFAULT_CONFIG,
      'typing-mode': 'two-finger',
      rules: { ...DEFAULT_RULES, 'max-length': 20 },
      options: { ...DEFAULT_OPTIONS, 'avoid-pinky': false, 'ease-swaps': false, separator: 'space', swaps: 1, 'two-letter': 1, glue: true },
    };
    await expectForm(page, config);
    await expect(mode(page, 'Two-finger')).toHaveText('Two-finger');
    expectObeys(made, config.rules);
    for (const badge of await cards(page).locator('.badge.difficulty').all()) await expect(badge).toHaveAttribute('aria-label', /\(two-finger\)$/);
    expect(await savedConfig(page)).toEqual(config); // written back in full, as values
  });
});
