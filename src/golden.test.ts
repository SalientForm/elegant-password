// @vitest-environment jsdom
//
// The golden master of EP-M2.1 (docs/specs/2026-12-17-configuration-library-design.md §7): while the configuration
// moves into the catalogue, nothing a user sees may change. This test records one large, deterministic picture of
// what the app, tep and the package say and make: seeded passwords for every typing mode, site preset and strength
// preset, the readings of a corpus of passwords, the rules-text reader, the config fields and their errors, tep's
// output, the two prompt documents and the pages as rendered. Run with GOLDEN=1 it writes .golden/master.json when
// there is none, and otherwise compares each section with it and fails on the first difference, naming its path and
// both values. Without GOLDEN=1 it is skipped, so `pnpm test` stays quick. It is deleted in the plan's last phase.
//
//   GOLDEN=1 pnpm vitest run src/golden.test.ts
//
// Every random draw comes from a seeded source: the engine's own `rng` where a call takes one, and otherwise
// crypto.getRandomValues, which cryptoRandom reads, replaced by a seeded stream for the length of the test. No
// clock or date reaches the record: tep's fake terminal has a fixed date, and the slow-work notice is dismissed
// before a page is read.
//
// Two generated files are not configuration and change for reasons of their own: the test titles (which the
// prompt documents list) and the development statistics (which the Fun page shows). Each is frozen beside the
// master, in .golden/, when the master is written, and the frozen copy is read in its place after, so adding a test
// in a later phase is not a difference.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const ON = process.env.GOLDEN === '1';
const MASTER = join(import.meta.dirname, '..', '.golden', 'master.json');

/** A generated file as it was when the master was written: frozen in .golden/ with a new master, read from there after. */
async function frozenFile(name: string, original: () => Promise<{ default: unknown }>): Promise<{ default: unknown }> {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const dir = path.join(import.meta.dirname, '..', '.golden');
  const copy = path.join(dir, name);
  if (fs.existsSync(path.join(dir, 'master.json')) && fs.existsSync(copy)) return { default: JSON.parse(fs.readFileSync(copy, 'utf8')) };
  const module = await original();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(copy, JSON.stringify(module.default));
  return module;
}

vi.mock('./lib/testTitles.json', (original) => frozenFile('testTitles.json', original as () => Promise<{ default: unknown }>));
vi.mock('./lib/devStats.json', (original) => frozenFile('devStats.json', original as () => Promise<{ default: unknown }>));

/** A long section's budget: the whole run takes a few minutes. */
const LONG = { timeout: 600_000 };

// ---------------------------------------------------------------- seeded randomness

/** xorshift32, as src/lib/testRandom.ts's `seeded`: written out here so the stub needs no import before the mocks. */
function stream(seed: number) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x;
  };
}

let next = stream(1);
/** Start crypto.getRandomValues over from this seed: every draw after it is the same on every run. */
const reseed = (seed: number) => void (next = stream(seed));

// ---------------------------------------------------------------- the record and its comparison

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** A value as plain JSON: undefined keys dropped, sets and maps as arrays, non-finite numbers as strings. */
function plain(value: unknown): Json {
  if (value === undefined || typeof value === 'function') return null;
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (value instanceof Set) return [...value].map(plain);
  if (value instanceof Map) return [...value].map(([k, v]) => [plain(k), plain(v)]);
  if (value instanceof RegExp) return String(value);
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object') {
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries(value)) if (v !== undefined && typeof v !== 'function') out[k] = plain(v);
    return out;
  }
  return String(value);
}

/** The first place two values differ, as a path and both values; undefined when they are the same. */
function firstDifference(a: Json | undefined, b: Json | undefined, path: string): { path: string; master: Json | undefined; now: Json | undefined } | undefined {
  if (a === b) return undefined;
  if (typeof a === 'string' && typeof b === 'string') {
    // A long text is shown around its first differing character, not whole.
    let at = 0;
    while (a[at] === b[at]) at++;
    const around = (s: string) => `${at > 300 ? '…' : ''}${s.slice(Math.max(0, at - 300), at + 300)}${s.length > at + 300 ? '…' : ''}`;
    return { path: `${path} (character ${at})`, master: around(a), now: around(b) };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = firstDifference(a[i], b[i], `${path}[${i}]`);
      if (d) return d;
    }
    return undefined;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = firstDifference(a[k], b[k], `${path}.${k}`);
      if (d) return d;
    }
    return undefined;
  }
  return { path, master: a, now: b };
}

const shown = (v: Json | undefined) => {
  const s = v === undefined ? '(missing)' : JSON.stringify(v, null, 1);
  return s.length > 4000 ? `${s.slice(0, 4000)}… (${s.length} characters)` : s;
};

const master: Record<string, Json> | undefined = ON && existsSync(MASTER) ? JSON.parse(readFileSync(MASTER, 'utf8')) : undefined;
const written: Record<string, Json> = {};

/**
 * Keep a section for the master, or compare it with the master's and fail on the first difference. `expected` turns
 * the master's section into what it must be now, for a reviewed change (PROMPT_EDITS); without it, the two are equal.
 */
function section(name: string, value: unknown, expected: (was: Json) => Json = (was) => was) {
  const now = plain(value);
  written[name] = now;
  if (!master) return;
  const d = firstDifference(expected(master[name]!), now, name);
  if (d) expect.fail(`The golden master differs at ${d.path}\n--- master:\n${shown(d.master)}\n--- now:\n${shown(d.now)}`);
}

/** What a call returns, or the message it throws. */
function attempt<T>(f: () => T): { returned: T } | { threw: string } {
  try {
    return { returned: f() };
  } catch (e) {
    return { threw: e instanceof Error ? e.message : String(e) };
  }
}

// ---------------------------------------------------------------- the prompt documents

/**
 * The prompt documents' reviewed differences from the master (EP-M2.1 phase 8). The prompts describe the code's
 * structure, which phases 1-8 moved into the catalogue; their second part makes them true again: every module, file
 * and name they cite exists, and they describe the catalogue. Each pair is an exact text of the master's prompt
 * (found exactly once) and what it reads now, applied in order before the comparison, which stays exact. Nothing
 * else in the master may differ. The rebuild prompt's section 15 includes docs/algorithm-flow.md word for word: that
 * block is compared with the document as it is now (`withCurrentFlow`), so the document's own diff is its review.
 */
const PROMPT_EDITS: readonly (readonly ['spec' | 'cli', string, string])[] = [
  // §2 Stack: the core holds the algorithms; the data is the catalogue's.
  ['spec', '**One shared core**: every algorithm, rule, preset, choice list, label and reading lives once in `src/lib/`, plain TypeScript with no browser, Node or React, so a second front end (the command line of the next prompt) uses it unchanged',
    '**One shared core**: every algorithm lives once in `src/lib/`, plain TypeScript with no browser, Node or React, and takes every rule, preset, choice list, label and reading from the catalogue (below), so a second front end (the command line of the next prompt) uses both unchanged'],
  // §2: the core's modules as they are (words.ts went into the catalogue, mappingSettings.ts into the swap manager; fitFixes, strength, common and zxcvbnReading were never listed).
  ['spec', '`keyboard`, `words`, `ease`',
    '`keyboard`, `language`, `ease`'],
  ['spec', '`twists`, `mappingSettings`, `generate`',
    '`twists`, `swaps`, `generate`'],
  ['spec', '`score`, `difficulty`',
    '`score`, `strength`, `common`, `difficulty`'],
  ['spec', '`consistency`, `pipeline`',
    '`consistency`, `fitFixes`, `pipeline`'],
  ['spec', '`modeProfiles`, `devStats`.',
    '`modeProfiles`, `zxcvbnReading`, `devStats`, `catalog`, `messages`.'],
  // §2: the web app's state as it is (settingsStore and mappingStore became configStore before EP-M2.1; slow and zxcvbnCheck were never listed).
  ['spec', '`storage`, `settingsStore`, `sessionStore`, `selectedStore`, `mappingStore`)',
    '`storage`, `configStore`, `sessionStore`, `selectedStore`, `slow`, `zxcvbnCheck`)'],
  // §2: the boundaries, and an added paragraph describing the catalogue.
  ['spec', 'the core imports only the core and names no browser or Node global, and the UI goes through the shared calls.',
    "the core imports only the core and the catalogue, the catalogue only itself and `zod`, neither names a browser or Node global, and the UI goes through the shared calls.\n\n**The catalogue**: the data the core reads lives apart from its code, in `src/catalog/`, as JSON checked by a zod schema (`src/catalog/schema.ts`) and against itself (`src/catalog/load.ts`: every message the data names exists, every swap's characters are on the keyboard, every word is spelled in the language's alphabet). It has three parts: `shared/` (the limits and work budgets, the presets and choices, the scoring tables, the measured figures of section 11), `layouts/us-qwerty/` (the keyboard of section 5 and its typing costs) and `languages/en/` (the word lists, the grammar, the swap sets, the common passwords, the rules-text reader's vocabulary and the messages: every label, hint, warning and block of prose the app shows, these prompts' words included, written in a small subset of ICU MessageFormat). Each front end loads it at startup, before anything else, and installs it with `useCatalog` (`src/lib/catalog.ts`): the web app's `src/main.tsx`, which shows the error page naming the file and the path of the problem when a file fails its check, `tep`'s `main` (exit 4) and the tests' `src/test.setup.ts`. The core reads it only through `catalog()`, `limits()` and `derived()`, which builds a table from it once for each catalogue (never a module-level constant, which would be computed before startup), and words its messages with `msg` and `plain` (`src/lib/messages.ts`). To rebuild it, put every list, table and figure this prompt gives into those files, in the order given (seeded draws index into the lists), and every sentence the app shows into a message, so that a second language or keyboard layout is a second folder of the same files, not a code change."],
  // Constants that became the catalogue's limits, and the common passwords' file.
  ['spec', '(UTF-16 units; `MAX_RULES_TEXT_LENGTH`,',
    '(UTF-16 units; `maxRulesTextLength` in `src/catalog/shared/limits.json`,'],
  ['spec', '(`SPELLING_BUDGET`)',
    '(`spellingBudget` in `src/catalog/shared/limits.json`)'],
  ['spec', '(`FIT_BUDGET`;',
    '(`fitBudget` in `src/catalog/shared/limits.json`;'],
  ['spec', '(`src/lib/commonPasswords.ts`)',
    '(`src/catalog/languages/en/common-passwords.json`)'],
  // §1: the shared core reads the catalogue.
  ['cli', 'no browser, Node or React. tep reaches',
    "no browser, Node or React, reading its data from the app's catalogue (`src/catalog/`, prompt 1, section 2). tep reaches"],
  // §1: the shared core's names as they are now: constants that became functions over the catalogue, slugOf gone, mappingSettings.ts folded into swaps.ts.
  ['cli', '`checkRequirements`, `DEFAULT_REQUIREMENTS`, `STRENGTH_PRESETS`:',
    '`strengthPresets`:'],
  ['cli', '`FIELD_LABELS`, `MIN_LENGTH`, `MAX_LENGTH`, `MIN_COUNT`, `MAX_COUNT`: rule contradictions with codes, labels and limits.',
    "`defaultRequirements`, `fieldLabels`, `checkRequirements`: rule contradictions with codes, the default requirements and the fields' labels, and every rule checked on a password."],
  ['cli', '`SITE_PRESETS`, `DEFAULT_SITE_PRESET`, `RULE_KEYS`, `ALL_SYMBOLS`: the site presets, named by slugs of their labels, and the one that is the defaults.',
    '`sitePresets`, `defaultSitePreset`, `RULE_KEYS`: the site presets, named by their ids in the catalogue, the one that is the defaults, and the rule fields a preset sets.'],
  ['cli', '`PROFILE_LABELS`, `MINIMAL_BITS`,',
    '`profileLabels`, `minimalBits`,'],
  ['cli', '`APP_MODE_NAMES`, `MODE_NAMES`, `SITE_NAMES`, `lookup`, `closest`, `slugOf`, `FIELDS`,',
    '`appModeNames`, `modeNames`, `siteNames`, `lookup`, `closest`, `configFields`,'],
  ['cli', "`keyPath`, `OUTPUT_KINDS`: app mode, typing mode, site preset and strength names derived from the core's labels;",
    "`keyPath`, `outputKinds`: app mode, typing mode, site preset and strength names: the catalogue's ids and aliases;"],
  ['cli', "`MAX_CONFIG_BYTES`, `configToText`, `sectionLines`: a configuration's contents in the engine's terms, the format's version and the size past which text is not read;",
    "`configToText`, `sectionLines`: a configuration's contents in the engine's terms and the format's version;"],
  ['cli', '`src/lib/mappingSettings.ts`:',
    '`src/lib/swaps.ts`:'],
  ['cli', '`COMFORT_CHOICES`, `SORT_CHOICES`, `SHRINK_CHOICES`, `LENGTH_TAG_CHOICES`, `SEPARATOR_KINDS`,',
    '`comfortChoices`, `sortChoices`, `shrinkChoices`, `lengthTagChoices`, `separatorKinds`,'],
  ['cli', "`DEFAULT_SENTENCE_OPTIONS`, `SHRINK_FROM_RANGE`, `TARGET_LENGTH_RANGE`: the fitting options' defaults and ranges.",
    "`defaultSentenceOptions`: the fitting options' defaults."],
  ['cli', '`TYPING_MODES`, `DEFAULT_TYPING_MODE`:',
    '`typingModes`, `defaultTypingMode`:'],
  // §1: two added rows, the catalogue's accessor and the messages.
  ['cli', '`normalizeSentence`: whether a sentence has any words.',
    "`normalizeSentence`: whether a sentence has any words.\n  - `src/lib/catalog.ts`: `bundled`, `useCatalog`, `limits`, `catalog`: the catalogue: the bundled one, which `main` installs before anything reads it (one that fails its check is exit 4), and its data where tep reads it: `limits` (the lengths and counts, the fitting options' ranges, the rules text's and a config file's sizes) and `catalog` (every symbol on the keyboard, the loosest allowed symbols).\n  - `src/lib/messages.ts`: `plain`, `joinList`, `commas`: every word tep prints: a message of the catalogue (`src/catalog/languages/en/messages/cli.json`) filled in as plain text, and lists joined with the language's words."],
  // §1 Stack: zod also checks the catalogue, in the browser too.
  ['cli', "`yaml` and `zod` (for reading a configuration, kept inside `src/lib/config/` and out of the web app's bundle)",
    "`yaml` (for reading a configuration, kept inside `src/lib/config/` and out of the web app's bundle), `zod` (the configuration's and the catalogue's schemas, in `src/lib/config/` and `src/catalog/schema.ts`)"],
  // §2: the CLI's files: the catalogue installed first, the words in messages.
  ['cli', 'clipboard, handed to main.',
    'clipboard, handed to main with the bundled catalogue.'],
  ['cli', 'the command table: picks the command,',
    "the command table: installs the catalogue first (one that fails its check is exit 4, worded in the code's English, since there are no messages to read), picks the command,"],
  ['cli', 'worded for the CLI, with fixes',
    "worded for the CLI from the catalogue's messages, with fixes"],
  ['cli', 'help text, generated from the field table and the flag list.',
    "help: its layout (the usage columns, the examples, the example config) and its settings from the field table and the flag list, its words the catalogue's messages."],
  // §2: the boundaries, with the catalogue.
  ['cli', '`src/lib` imports only `src/lib` (and `yaml` and `zod` in `src/lib/config/`) and names no browser or Node global; `src/cli` imports only `src/lib`,',
    '`src/lib` imports only `src/lib` and `src/catalog` (and `yaml` and `zod` in `src/lib/config/`), `src/catalog` only itself and `zod`, and neither names a browser or Node global; `src/cli` imports only `src/lib` (the catalogue only through `src/lib/catalog.ts`),'],
  // §4.1, §4.2 and §8: constants that became functions or the catalogue's limits; presets named by ids.
  ['cli', '(`DEFAULT_REQUIREMENTS`, `DEFAULT_SENTENCE_OPTIONS`, all built-in swaps)',
    '(`defaultRequirements`, `defaultSentenceOptions`, all built-in swaps)'],
  ['cli', '(`MAX_RULES_TEXT_LENGTH`) is exit',
    '(`maxRulesTextLength` in `src/catalog/shared/limits.json`) is exit'],
  ['cli', "(slugs of the core's labels)",
    "(the catalogue's ids)"],
  ['cli', 'every rule of `DEFAULT_REQUIREMENTS`',
    'every rule of `defaultRequirements`'],
];

/** Where the rebuild prompt's copy of docs/algorithm-flow.md starts and ends. */
const FLOW_STARTS = 'the flowcharts give the order of operations.\n\n';
const FLOW_ENDS = '\n\n## 16. Security and accessibility';

/** The rebuild prompt with its copy of docs/algorithm-flow.md replaced by the document as it is now, embedded as specPrompt.ts embeds it. */
function withCurrentFlow(spec: string): string {
  const flow = readFileSync(join(import.meta.dirname, '..', 'docs', 'algorithm-flow.md'), 'utf8').replace(/^# .*\n/, '').replace(/^## /gm, '### ');
  const start = spec.indexOf(FLOW_STARTS) + FLOW_STARTS.length;
  const end = spec.indexOf(FLOW_ENDS);
  expect(start, 'the start of the algorithm flow').toBeGreaterThan(FLOW_STARTS.length);
  expect(end, 'the end of the algorithm flow').toBeGreaterThan(start);
  return spec.slice(0, start) + flow + spec.slice(end);
}

/**
 * The master's pages with the Fun page's prompt as PROMPT_EDITS make it: the page opens on the rebuild prompt, drawn
 * from its Markdown, with its word count (the CLI prompt's tab is closed). Each is replaced in the page's markup and
 * text, where it is once.
 */
async function withEditedFunPage(): Promise<(was: Json) => Json> {
  if (!master) return (was) => was;
  const { renderSpec } = await import('./components/FunPage');
  const { plain: say } = await import('./lib/messages');
  const was = master.prompts as { spec: string; cli: string };
  const now = editedPrompts(was);
  const drawn = (markdown: string) => Object.assign(document.createElement('div'), { innerHTML: renderSpec(markdown) });
  const words = (markdown: string) => say('web.fun.words', { n: markdown.split(/\s+/).length });
  const counts: [string, string][] = [[words(was.spec), words(now.spec)]];
  const html: [string, string][] = [...counts, [drawn(was.spec).innerHTML, drawn(now.spec).innerHTML]];
  const text: [string, string][] = [...counts, [drawn(was.spec).textContent!, drawn(now.spec).textContent!]];
  const swap = (page: string, from: string, pairs: [string, string][]) =>
    pairs.reduce((at, [old, next]) => {
      expect(at.split(old).length - 1, `the ${page} page shows ${JSON.stringify(old.slice(0, 60))} once`).toBe(1);
      return at.replace(old, () => next);
    }, from);
  return (pages) => {
    const out = structuredClone(pages) as Record<string, { text: string; html: string }>;
    for (const page of ['fun', 'appFun']) out[page] = { text: swap(page, out[page]!.text, text), html: swap(page, out[page]!.html, html) };
    return out as unknown as Json;
  };
}

/** The master's two prompt documents with PROMPT_EDITS applied: what they must read now. */
function editedPrompts(prompts: { spec: string; cli: string }): { spec: string; cli: string } {
  const out = { spec: withCurrentFlow(prompts.spec), cli: prompts.cli };
  for (const [which, old, now] of PROMPT_EDITS) {
    expect(out[which].split(old).length - 1, `PROMPT_EDITS: ${which} has ${JSON.stringify(old.slice(0, 80))} once`).toBe(1);
    out[which] = out[which].replace(old, () => now);
  }
  return out;
}

// ---------------------------------------------------------------- the corpora

/** Every string in src/lib/ruleText.test.ts on 2026-12-17 (texts, names and readings alike: each is read as rules text). */
const RULE_TEXTS_FROM_TESTS: readonly string[] = [
  "at least 3 of uppercase, lowercase, digits and symbols",
  "the example: a range, a digit and one of a symbol list",
  "Must be 8-20 characters and include at least one number and one of !@#$%",
  "8-20 characters",
  "a digit",
  "a symbol from !@#$%",
  "\"at least N characters long\"",
  "Password must be at least 8 characters long.",
  "at least 8 characters",
  "\"between N and M characters\"",
  "Your password must be between 10 and 64 characters.",
  "\"N to M characters\" with a number word",
  "Choose a password of eight to sixteen characters",
  "\"N or more characters\" with a mix of classes",
  "Use 8 or more characters with a mix of letters, numbers & symbols",
  "\"no more than N\" and \"at least N\" in one sentence",
  "Your password must be at least 6 characters, and no more than 12.",
  "\"up to N characters\" alone",
  "Passwords can be up to 64 characters.",
  "at most 64 characters",
  "\"no longer than\" and \"no shorter than\"",
  "Password must be no longer than 20 characters and no shorter than 10.",
  "\"fewer than N\" as a maximum, and characters ruled out",
  "The password must be fewer than 17 characters and must not contain the characters < > \" ' &",
  "\"Minimum length: N\" and \"Maximum length: M\" labels",
  "Minimum length: 12\nMaximum length: 128",
  "abbreviations: \"min. 10 chars, 2+ digits\"",
  "min. 10 chars, 2+ digits",
  "\"exactly N characters\"",
  "Your passcode must be exactly 8 characters.",
  "exactly 8 characters",
  "a bare \"must be N characters\" as a minimum, with a separate maximum",
  "Your password must be 8 characters, max 20",
  "a bulleted checklist under a heading",
  "Your password must contain:\n• 8-64 characters\n• At least one uppercase letter\n• At least one lowercase letter\n• At least one number\n• At least one special character (!@#$%^&*)",
  "8-64 characters",
  "an uppercase letter",
  "a lowercase letter",
  "a symbol from !@#$%^&*",
  "a copied form with ticks, crosses and labels around the rules",
  "Create a password\nPassword*\n\nPassword requirements:\n✓ Between 8 and 32 characters\n✓ One uppercase letter\n✓ One number\n✗ One special character\nShow password",
  "a numbered list with en dashes and a rule about the username",
  "1. Must be 10–64 characters long\n2. Must include a lowercase letter, an uppercase letter and a number\n3. Must not include spaces\n4. Must not be the same as your username",
  "a heading ending in a colon carries \"must\" to bare items below it",
  "Your password must have:\n8 or more characters\nupper & lowercase letters\nat least one number",
  "\"needs to\" with \"upper and lower case\", and \"a number or symbol\" kept as a digit",
  "Your password needs to:\n- include both lower and upper case characters\n- include at least one number or symbol\n- be at least 8 characters long",
  "a digit or a symbol (kept as a digit)",
  "\"at least N\" counts per class",
  "Password requires 2 uppercase letters, at least 3 digits and a minimum of 2 special characters.",
  "2 uppercase letters",
  "3 digits",
  "2 symbols",
  "\"capital letter\" and \"must not exceed\"",
  "Must not exceed 16 characters, at least 1 capital letter",
  "classes listed first and \"are required\" after them; \"optional\" for symbols",
  "Uppercase, lowercase and numbers are required. Symbols are optional.",
  "symbols optional",
  "\"Mix uppercase and lowercase letters, numbers and symbols\"",
  "Use at least 12 characters. Mix uppercase and lowercase letters, numbers and symbols. Don't use a password from another site.",
  "\"3 of the following 4 categories\" kept as three named kinds, never all four",
  "Must contain characters from at least 3 of the following 4 categories: English uppercase characters (A through Z), English lowercase characters (a through z), Base 10 digits (0 through 9), Non-alphabetic characters (for example, !, $, #, %)",
  "\"at least 3 of the following 4:\" and the kinds after it",
  "At least 3 of the following 4: uppercase, lowercase, numbers, symbols",
  "\"3 of 4 character types\" with no list means the usual four",
  "3 of 4 character types",
  "\"characters from 3 character classes\" with no list",
  "Include characters from 3 character classes.",
  "\"three of these categories:\" over a bulleted list",
  "Include characters from at least three of these categories:\n• Uppercase letters\n• Lowercase letters\n• Numbers\n• Symbols",
  "\"3 of the following:\" over \"A ...\" bullets, the list ending at the next rule",
  "Your password must contain at least 3 of the following:\n- An uppercase letter\n- A lowercase letter\n- A number\n- A special character\nMust be 8-64 characters.",
  "a copied checklist with blank lines, ranges and a symbol list under \"3 of the following:\"",
  "Your password must contain at least 3 of the following:\n\n• Uppercase letters (A-Z)\n\n• Lowercase letters (a-z)\n\n• Numbers (0-9)\n\n• Symbols (!@#$%^&*)\n\nNo spaces",
  "symbols !@#$%^&*",
  "no spaces",
  "a numbered list under \"3 of the following 4 categories:\" ends at the fourth kind",
  "Must contain characters from 3 of the following 4 categories:\n1. Uppercase\n2. Lowercase\n3. Digits\n4. Special characters\n5. At least 10 characters",
  "\"three of the following\" in a sentence with a length",
  "Must be 8-64 characters and contain three of the following: uppercase letters, lowercase letters, numbers, and symbols.",
  "\"any 3 of\" A-Z, a-z, 0-9 and a symbol list",
  "Must contain any 3 of: A-Z, a-z, 0-9, !@#$%",
  "symbols !@#$%",
  "\"two of: letters, numbers, symbols\" counts the letters every password has",
  "Use at least two of: letters, numbers, symbols",
  "at least 2 of letters, digits and symbols (kept as letters and a digit)",
  "a kind the text requires anyway is kept first, the symbol here",
  "Must include at least one special character. Use at least 3 of: uppercase, lowercase, numbers, symbols.",
  "a symbol",
  "a choice's own counts are kept with it",
  "At least 3 of the following: 2 uppercase letters, lowercase letters, 2 digits, symbols",
  "a kind the text rules out is never kept: \"2 of\" uppercase, lowercase and digits, letters and numbers only",
  "Password must be 8-20 characters, letters and numbers only, and include 2 of: uppercase, lowercase, digits",
  "at least 2 of uppercase, lowercase and digits (kept as an uppercase letter and a lowercase letter)",
  "no symbols",
  "\"1 uppercase letter or number\" is a choice of one",
  "At least 12 characters. Contain at least 1 uppercase letter or number",
  "at least 12 characters",
  "an uppercase letter or a digit (kept as an uppercase letter)",
  "\"one number or symbol\" after required kinds: those stay required, the pair is a choice",
  "At least one uppercase, one lowercase, and one number or symbol",
  "\"numbers and/or symbols\" is a choice of one",
  "Must contain numbers and/or symbols",
  "\"a letter or a number\" is met by every password and changes nothing",
  "Must start with a letter or a number",
  "\"no spaces or symbols\" rules both out, never a choice",
  "Must not contain spaces or symbols.",
  "\"one of each\" is all of them",
  "Include at least one of each: uppercase, lowercase, number",
  "\"2 of the following\" over two kinds is both",
  "Password must include 2 of the following: a number, a symbol",
  "\"2 of the following special characters\" is two symbols from the list",
  "Must include 2 of the following special characters: ! @ # $",
  "2 symbols from !@#$",
  "\"1 of your last 5 passwords\" is not a choice of kinds",
  "Must include a number. It cannot be 1 of your last 5 passwords.",
  "a choice the text's own exclusions leave short is named, not kept",
  "Use 2 of: uppercase, symbols. No special characters.",
  "at least 2 of uppercase and symbols: the text rules out symbols",
  "a choice with fewer kinds recognised than it asks for is named, not kept",
  "Use at least 3 of the following: uppercase letters, emoji, numbers",
  "at least 3 of the kinds listed: this tool recognised only uppercase and digits",
  "a count of kinds other than the usual four, unnamed, is named, not kept",
  "Use 3 of 5 character types",
  "at least 3 of 5 kinds: the text does not name them",
  "\"3 of the following:\" over kinds it does not know is named, not kept",
  "Must contain 3 of the following:\n• Emoji\n• Pictographs\n\nMust be 8 characters or more.",
  "at least 3 of the kinds listed: this tool recognised none of them",
  "\"3 of the following:\" over one kind it knows is named, not kept as that kind",
  "Must contain 3 of the following:\n• Uppercase letters\n• Emoji\n• Pictographs",
  "at least 3 of the kinds listed: this tool recognised only uppercase",
  "a symbol list given as examples (\"such as\") is not the full allowed set",
  "Must contain at least two special characters such as @, # or $.",
  "2 symbols, such as @#$",
  "an allowed-symbols label with a spaced list",
  "Special characters allowed: ~ ! @ # $ % ^ & * ( ) _ - + =",
  "symbols ~!@#$%^&*()_-+=",
  "a full keyboard symbol list, quotes and backslash included",
  "Password must contain a minimum of 1 lower case letter [a-z] and a minimum of 1 upper case letter [A-Z] and a minimum of 1 numeric character [0-9] and a minimum of 1 special character: ~`!@#$%^&*()-_+={}[]|\\;:\"<>,./?",
  "a length label without a unit, and a symbol list after a label",
  "Password length: 8 - 30. Allowed symbols: !#$%&*+-=?@^_",
  "a small symbol list whose full stop ends the sentence, then \"cannot contain spaces\"",
  "Password must be 6-16 characters. It can contain letters, numbers and these symbols: _ - . @. It cannot contain spaces.",
  "\"letters and numbers only\"",
  "Letters and numbers only, 6 to 12 characters.",
  "6-12 characters",
  "\"must be alphanumeric\"",
  "Password must be alphanumeric and 8 to 15 characters in length.",
  "\"can only contain letters and numbers\"",
  "Passwords can only contain letters and numbers.",
  "\"alphanumeric only\"",
  "Alphanumeric only.",
  "\"only letters and digits\"",
  "Use only letters and digits.",
  "\"letters and numbers only\" with spaces allowed",
  "Letters and numbers only. Spaces are allowed.",
  "spaces allowed",
  "\"No special characters\" and a bare maximum",
  "No special characters. Maximum length: 20.",
  "at most 20 characters",
  "\"special characters are not permitted\"",
  "Special characters are not permitted.",
  "\"no spaces or symbols other than\" a list allows that list",
  "No spaces or symbols other than !@#",
  "\"any special character except\" a list rules the list out",
  "Any special character except < and > is fine. Must be at least eight characters.",
  "not < >",
  "\"cannot contain spaces\" with counts and a range",
  "Passwords must be between 8 and 16 characters, contain at least 2 numbers, and cannot contain spaces.",
  "\"Passwords with spaces are not accepted\"",
  "Passwords with spaces are not accepted",
  "\"Spaces are permitted\" among advice",
  "For your security, choose a password that is at least 12 characters long. Avoid using your name or birthday. Spaces are permitted.",
  "\"any characters, including spaces, are allowed\"",
  "Password should be 15+ characters; any characters, including spaces, are allowed.",
  "\"no leading or trailing spaces\" says nothing about spaces inside",
  "No leading or trailing spaces. Minimum 8 characters.",
  "\"cannot be blank\" is not about spaces",
  "Password cannot be blank. Must be 12 characters or more.",
  "a limit on repeated characters is not a length",
  "Passwords are case sensitive and must be at least 8 characters with no more than 3 repeated characters in a row.",
  "\"0-9\" beside \"number\" is not a length",
  "Must be 8–64 characters long and contain a number (0-9).",
  "\"not required\" for symbols, a PIN rule ignored",
  "Password: 4-digit PIN not allowed. Minimum 8 characters, including a number. Special characters are not required.",
  "a guidance paragraph with an em dash and examples",
  "At least 8 characters—the more characters, the better. A mixture of both uppercase and lowercase letters. A mixture of letters and numbers. Inclusion of at least one special character, e.g., ! @ # ? ]",
  "full-width characters and non-breaking spaces",
  "Ｐａｓｓｗｏｒｄ：８ - 20 characters， at least one ｎｕｍｂｅｒ",
  "\"may include these special characters\" sets the list without requiring one",
  "Your password must be 8-20 characters long, must include at least one letter and one number, and may include these special characters: !@#$%^&*()",
  "\"must not contain:\" before spaces and a short list",
  "Password must not contain: spaces, < or >",
  "\"should contain\" counts as a rule",
  "Your password should contain at least one symbol and one capital.",
  "a statement of what is allowed changes nothing",
  "Passwords may contain letters, numbers and symbols.",
  "a sign-up page sentence about a code",
  "Thanks for signing up! We will send you a 6 character code.",
  "a maximum below the minimum: the minimum stands, never swapped",
  "Use at least 12 characters. Maximum 8 characters.",
  "exactly 12 characters (a maximum of 8 is below the minimum of 12, so the minimum stands)",
  "a lowercase count",
  "Must contain at least 5 lowercase letters.",
  "5 lowercase letters",
  "a length past what the tool makes, kept out entirely rather than cut to 128",
  "Your password must be exactly 300 characters.",
  "exactly 300 characters: this tool makes at most 128",
  "a minimum past what the tool makes",
  "At least 400 characters long.",
  "at least 400 characters: this tool makes at most 128",
  "a length the tool once made, past the 128 it makes now",
  "Exactly 200 characters.",
  "exactly 200 characters: this tool makes at most 128",
  "a maximum past what the tool makes is kept: every password is shorter",
  "Passwords can be 8-300 characters.",
  "8-300 characters (this tool makes at most 128)",
  "partly understood text says both what it keeps and what it cannot",
  "8-20 characters, no digits",
  "no digits: this tool cannot leave digits out",
  "a maximum count of a class is named, not kept",
  "Must have at least 1 uppercase letter and at most 2 symbols.",
  "at most 2 symbols: this tool cannot set a maximum count",
  "\"no uppercase\" is named, not kept",
  "No uppercase letters.",
  "no uppercase letters: this tool cannot leave uppercase letters out",
  "text with no rules at all",
  "Hello world, I like cats.",
  "empty text",
  "reads $name",
  "Contain at least 3 of the 4 character types: uppercase, lowercase, numbers, symbols",
  "Include characters from 3 character classes",
  "Use at least 2 character sets",
  "Passwords must use 3 of the 4 character categories",
  "Use 8 characters or more",
  "Use any 2 of: uppercase, lowercase, numbers, symbols.",
  "Must contain characters from 3 out of 4 categories: upper case, lower case, digits, special characters.",
  "Password must contain at least 1 of the following: an uppercase letter, a number, a symbol",
  "Include a capital or a digit or a symbol",
  "Use characters from at least 2 different character sets",
  "Contain 3 or more of the following: uppercase, lowercase, numbers, symbols",
  "Must be 8-20 characters and include at least one number. ",
  "strict",
  "Must be 8-20 characters and include at least one number and one of !@#$%.",
  "Welcome back! Sign in below.",
  "At least 40 characters.",
  "maximum raised to 40 to fit",
  "Up to 10 characters.",
  "minimum lowered to 10 to fit",
  "Must contain at least 6 numbers.",
  "digits capped at 4",
  "Must not contain the characters & * ^",
  "Must include a special character.",
  "Letters and numbers only, no spaces.",
  "auto",
  "separator set to Auto (none), as \";\" is not allowed",
  "No spaces.",
  "separator set to Auto (a symbol drawn at random from \"#\" \"$\" \"%\" \"^\" \"&\" \"*\" \".\" \",\" \"?\" \";\"), as spaces are not allowed",
  "Must not contain ; or :",
  "separator set to Auto (a symbol drawn at random from \"#\" \"$\" \"%\" \"^\" \"&\" \"*\" \".\" \",\" \"?\"), as \";\" is not allowed",
  "Allowed symbols: ! -",
  "separator set to Auto (a space), as \";\" is not allowed",
  "Letters and numbers only.",
  "Must be at most 8 characters.",
  "minimum lowered to 8 to fit",
  "symbols lowered to 1 to fit",
  "8 characters maximum, with at least 6 symbols.",
  "digits no longer required, to fit",
  "uppercase letters lowered to 2 to fit",
  "At most 6 characters.",
  "Exactly 4 characters.",
  "Must include 8 symbols, 4 digits and 8 capitals, up to 12 characters.",
  "At least 40 characters. Must not contain & or *.",
];

/** Rules texts of our own, beyond the tests'. */
const RULE_TEXTS_OWN: readonly string[] = [
  '',
  'Password',
  '8-20 characters',
  'between eight and twenty characters, at least two digits and one symbol from ~!@#$%^&*()_+',
  'Must not contain spaces. Must contain 2 uppercase letters, 2 lowercase letters, 2 digits and 2 special characters.',
  'At least 300 characters.',
  'exactly 12 characters, no digits',
  'Letters and numbers only.',
  'No special characters, 6 to 10 characters',
  'At least 3 of the following 4: uppercase, lowercase, numbers, symbols',
  'any 3 of: A-Z, a-z, 0-9, !@#$%',
  'one number or symbol',
  'Must be 8–64 characters long and must not contain < > & or "',
  'min 12 max 16 chars; 1 upper; 1 lower; 1 digit; 1 of @#$',
  'Your PIN must be 4 digits',
  'Passwords are case sensitive and must be at least 10 characters including a number',
  'Use 12 or more characters with a mix of letters, numbers & symbols. No spaces. Except _ and -.',
  'Choose a password of sixteen to thirty-two characters',
  '• 10+ characters\n• 1 uppercase\n• 1 number\n• no spaces',
  'x'.repeat(2001),
];

/** Hand-picked passwords, and hints where one fits: the edges of the scorers. */
const PASSWORD_EDGES: readonly [string, string][] = [
  ['', ''],
  ['a', ''],
  ['password', ''],
  ['Password1', ''],
  ['P@ssw0rd!', 'password'],
  ['correct horse battery staple', 'correct horse battery staple'],
  ['correcthorsebatterystaple', 'correct horse battery staple'],
  ['CorrectHorseBatteryStaple', 'correct horse battery staple'],
  ['qwertyuiop', ''],
  ['asdfghjkl;', ''],
  ['zxcvbnm,./', ''],
  ['1qaz2wsx3edc', ''],
  ['12345678', ''],
  ['19841984', ''],
  ['20262026', ''],
  ['00000000', ''],
  ['aaaaaaaa', ''],
  ['abcabcabcabc', ''],
  ['!@#$%^&*()', ''],
  ['~`!@#$%^&*()_+-={}[]|\\:;"\'<>,.?/', ''],
  ['       ', ''],
  ['pässwörd', ''],
  ['密码密码密码', ''],
  ['p🙂ssw🙂rd', ''],
  ['Tr0ub4dor&3', 'troubador'],
  ['iloveyou', 'i love you'],
  ['ILoveYou!', 'I love you'],
  ['monkey123', 'monkey'],
  ['dragon', ''],
  ['letmein', 'let me in'],
  ['Th3Qu1ckBr0wnF0x', 'the quick brown fox'],
  ['the.quick.brown.fox', 'the quick brown fox'],
  ['the quick brown fox jumps over the lazy dog', 'the quick brown fox jumps over the lazy dog'],
  ['tqbfjotld', 'the quick brown fox jumps over the lazy dog'],
  ['Tqbfj0tld!', 'the quick brown fox jumps over the lazy dog'],
  ['MyC@tP1x3l', 'my cat pixel'],
  ['Jupiter;brings;5;leds', 'jupiter brings 5 leds for piece'],
  ['wyse owls', 'wise owls'],
  ['kool kats', 'cool cats'],
  ['c00l c@ts', 'cool cats'],
  ['xX_n0sc0p3_Xx', ''],
  ['hunter2', ''],
  ['a'.repeat(128), ''],
  ['Ab1!'.repeat(32), ''],
  ['abcdefghijklmnopqrstuvwxyz', 'the alphabet'],
  ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', ''],
  ['0123456789', ''],
  ['9876543210', ''],
  ['qazwsxedc', ''],
  ['poiuytrewq', ''],
  ['mnbvcxz', ''],
  ['Summer2026!', 'summer'],
  ['Winter#1984', 'winter'],
  ['bcdfghjklm', ''],
  ['rhythm', ''],
  ['strengths', 'strengths'],
  ['Sp4c3 B4r', 'space bar'],
  ['the cat sat on the mat', 'the cat sat on the mat'],
  ['tcsotm', 'the cat sat on the mat'],
  ['TcSoTm', 'the cat sat on the mat'],
  ['T.c.s.o.t.m', 'the cat sat on the mat'],
];

// ---------------------------------------------------------------- the run

describe.skipIf(!ON)('the golden master', () => {
  let restore: (() => void) | undefined;

  beforeAll(() => {
    // cryptoRandom reads crypto.getRandomValues: a seeded stream in its place makes every draw repeatable.
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
      if (array instanceof Uint32Array) for (let i = 0; i < array.length; i++) array[i] = next();
      else if (array) {
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
        for (let i = 0; i < bytes.length; i++) bytes[i] = next() & 0xff;
      }
      return array;
    });
    restore = () => spy.mockRestore();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: async (_key: string, work: () => void) => work() } });
  });

  afterAll(() => {
    restore?.();
    if (!master && Object.keys(written).length) {
      mkdirSync(dirname(MASTER), { recursive: true });
      writeFileSync(MASTER, `${JSON.stringify(written, null, 1)}\n`);
    }
  });

  /** Password and hint pairs the generation section made, for the corpus. */
  const pairs: [string, string][] = [];

  it('generation: every typing mode × site preset × strength preset, drawn, kept and given sentences', LONG, async () => {
    const api = await import('./lib/index');
    const { inputsFor, presentSuggestions, defaultSort } = await import('./lib/pipeline');
    const { runInputs } = await import('./lib/engine');
    const { scoreReadings } = await import('./lib/readings');
    const { typingLines, twistLine, twistOptionsLine, easedIn, easedLine } = await import('./lib/explain');
    const { seeded } = await import('./lib/testRandom');
    type Settings = { req: import('./lib/generate').Requirements; sentenceOptions: import('./lib/fromSentence').SentenceOptions; mappingSettings: import('./lib/swaps').MappingSettings; typingMode: import('./lib/difficulty').TypingMode };
    type Drawn = import('./lib/generate').GeneratedSentence;

    const run = (settings: Settings, sentence: string, kept: Drawn | null, seed: number, count = 3) => {
      const outcome = runInputs(inputsFor({ req: { ...settings.req, count }, sentence, sentenceOptions: settings.sentenceOptions, mappingSettings: settings.mappingSettings }, kept), seeded(seed));
      if (!outcome.ok) return { outcome };
      const suggestions = presentSuggestions(outcome.suggestions, settings.typingMode, defaultSort());
      for (const s of suggestions) pairs.push([s.password, s.hint]);
      return {
        outcome: { ...outcome, suggestions: undefined },
        suggestions: suggestions.map((s) => ({
          ...s,
          readings: scoreReadings(s),
          explained: {
            typing: typingLines(s),
            twists: s.twists.map(twistLine),
            twistOptions: twistOptionsLine(s),
            eased: easedIn(s.password, s.hint).map(easedLine),
          },
        })),
      };
    };

    const settingsOf = (config: unknown) => {
      const r = api.resolveConfig(config);
      return r.ok ? { resolved: { ...r, settings: undefined }, settings: r.settings as unknown as Settings } : { resolved: r, settings: undefined };
    };

    const drawn: unknown[] = [];
    let seed = 1;
    const keptBySite = new Map<string, Drawn>();
    for (const mode of api.TYPING_MODES) {
      for (const site of api.SITE_PRESETS) {
        for (const strength of api.STRENGTH_PRESETS) {
          const config = { version: 2, 'typing-mode': mode.name, site: site.name, options: { strength: strength.name } };
          const { resolved, settings } = settingsOf(config);
          const entry: Record<string, unknown> = { config, resolved };
          if (settings) {
            const made = run(settings, '', null, seed++);
            entry.made = made;
            const generated = made.outcome.ok ? made.outcome.generated : undefined;
            if (generated && !keptBySite.has(site.name)) keptBySite.set(site.name, generated);
          }
          drawn.push(entry);
        }
      }
    }

    // A drawn sentence kept and fitted again under every other site preset and typing mode.
    const kept: unknown[] = [];
    for (const [from, sentence] of keptBySite) {
      for (const mode of api.TYPING_MODES) {
        for (const site of api.SITE_PRESETS) {
          const { settings } = settingsOf({ version: 2, 'typing-mode': mode.name, site: site.name });
          kept.push({ from, mode: mode.name, site: site.name, made: settings ? run(settings, '', sentence, seed++, 2) : null });
        }
      }
    }

    const SENTENCES = [
      'the quick brown fox jumps over the lazy dog',
      'jupiter brings 5 leds for piece',
      'the otters eat their salad at noon',
      'My cat Pixel sleeps on 3 warm laptops!',
      'I love long walks on the beach in December',
      'Seven sleepy giraffes quietly compose symphonies about forgotten umbrellas while the moon hums an old tune over the harbour',
      'a b c',
      'Über café naïve résumé',
    ];
    const given: unknown[] = [];
    for (const sentence of SENTENCES) {
      for (const mode of api.TYPING_MODES) {
        for (const site of api.SITE_PRESETS) {
          const { settings } = settingsOf({ version: 2, 'typing-mode': mode.name, site: site.name });
          given.push({ sentence, mode: mode.name, site: site.name, made: settings ? run(settings, sentence, null, seed++) : null });
        }
      }
    }

    // The sentence options, each value of each, on one drawn and one given sentence.
    const options: unknown[] = [];
    for (const f of api.FIELDS.filter((x) => x.section === 'sentence' || x.section === 'options')) {
      const values = f.choices ? f.choices.map((c) => c.value) : f.kind === 'bool' ? [true, false] : f.kind === 'int' ? [f.min!, Math.min(f.max!, f.min! + 2), f.max!] : f.kind === 'symbols' ? ['!@#'] : [];
      for (const value of values) {
        const config = { version: 2, [f.section]: { [f.name]: value } };
        const { resolved, settings } = settingsOf(config);
        options.push({ config, resolved, drawn: settings ? run(settings, '', null, seed++, 2) : null, given: settings ? run(settings, SENTENCES[3]!, null, seed++, 2) : null });
      }
    }

    // The package's own generate, with the stubbed crypto source: drawn, kept and given.
    const pkg: unknown[] = [];
    for (const site of api.SITE_PRESETS) {
      reseed(1000 + pkg.length);
      const r = api.resolveConfig({ version: 2, site: site.name });
      if (!r.ok) continue;
      const first = api.generate(r.settings, { count: 3 });
      const again = first.ok && first.sentence ? api.generate(r.settings, { sentence: first.sentence, count: 2 }) : null;
      const own = api.generate(r.settings, { sentence: SENTENCES[0], count: 2 });
      pkg.push({ site: site.name, first, again, own, bad: api.generate(r.settings, { count: 0 }), badSentence: api.generate(r.settings, { sentence: '' }) });
    }

    section('generation', { drawn, kept, given, options, pkg });
  });

  it('readings: scorePassword and zxcvbn over a corpus of about 2,000 passwords and hints', LONG, async () => {
    const api = await import('./lib/index');
    const { zxcvbnReading } = await import('./lib/zxcvbnEntry');
    const { seeded } = await import('./lib/testRandom');

    const corpus: [string, string][] = [...PASSWORD_EDGES];
    const seen = new Set(corpus.map(([p, h]) => `${p}\u0000${h}`));
    const add = (p: string, h: string) => {
      if (p.length > 128 || h.length > 768 || seen.has(`${p}\u0000${h}`)) return;
      seen.add(`${p}\u0000${h}`);
      corpus.push([p, h]);
    };
    for (const [p, h] of pairs) add(p, h);
    for (const [p] of pairs.slice(0, 300)) add(p, '');
    // Each generated password read against another password's hint.
    for (let i = 0; i < Math.min(200, pairs.length); i++) add(pairs[i]![0], pairs[(i * 7 + 3) % pairs.length]![1]);
    // Random strings over a few alphabets, of every length to 40.
    const rng = seeded(424242);
    const ALPHABETS = ['abcdefghijklmnopqrstuvwxyz', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', '!@#$%^&*()-_=+[]{};:,.<>/?', 'abcdefghijklmnopqrstuvwxyz0123456789!@#$% '];
    while (corpus.length < 2000) {
      const alphabet = ALPHABETS[rng.uint32() % ALPHABETS.length]!;
      const length = 1 + (rng.uint32() % 40);
      let p = '';
      for (let i = 0; i < length; i++) p += alphabet[rng.uint32() % alphabet.length];
      add(p, '');
    }

    const modes = api.TYPING_MODES.map((m) => m.name);
    const readings: unknown[] = [];
    for (const [i, [password, hint]] of corpus.entries()) {
      const entry: Record<string, unknown> = { password, hint, readings: attempt(() => api.scorePassword(password, hint)) };
      if (i < 300) entry.modes = Object.fromEntries(modes.map((m) => [m, attempt(() => api.scorePassword(password, hint, m).difficulty)]));
      // When it was read is a clock's, not the reading's.
      entry.zxcvbn = await zxcvbnReading(password).then(({ checkedAt: _, ...reading }) => reading, (e: Error) => ({ threw: e.message }));
      readings.push(entry);
    }
    const refused = [() => api.scorePassword('a'.repeat(129), ''), () => api.scorePassword('a', 'a'.repeat(769)), () => api.scorePassword('a', '', 'nonsense'), () => api.scorePassword('a', '', 'ten-fingr')].map(attempt);
    section('readings', { readings, refused, zxcvbnRefused: await zxcvbnReading('a'.repeat(129)).catch((e: Error) => e.message) });
  });

  it('rules text: every example in the tests and some of our own, read and applied', LONG, async () => {
    const api = await import('./lib/index');
    const { parseRuleText, applyParsedRules, rulesTextLengthProblem } = await import('./lib/ruleText');
    const { defaultRequirements } = await import('./lib/generate');
    const read = [...RULE_TEXTS_FROM_TESTS, ...RULE_TEXTS_OWN].map((text) => ({
      text: text.length > 200 ? `${text.slice(0, 200)}… (${text.length})` : text,
      parsed: parseRuleText(text),
      applied: applyParsedRules(defaultRequirements(), parseRuleText(text)),
      package: api.readRulesText(text),
      tooLong: rulesTextLengthProblem(text),
    }));
    section('rulesText', read);
  });

  it('configuration: the fields, their descriptions, every value error, YAML both ways, and the exported tables', LONG, async () => {
    const api = await import('./lib/index');
    const { checkConfig } = await import('./lib/config/check');
    const fields = api.FIELDS;
    const BAD: unknown[] = [-1, 0, 1.5, 999999, 'nonsense', '', 'abc', true, false, null, [], {}, '!!', 'é', 'space', 'none', 'strong', 'keep', 'max'];
    const errors = fields.map((f) => ({
      key: f.key,
      values: BAD.map((value) => ({ value, problems: (() => {
        const r = api.resolveConfig({ version: 2, [f.section]: { [f.name]: value } });
        return r.ok ? { ok: true, warnings: r.warnings, changed: r.changed } : r.problems;
      })() })),
    }));
    const shapes = [
      undefined, null, 1, 'text', [], {}, { version: 3 }, { version: 0 }, { version: 1 }, { version: 1, mode: 'two-finger' }, { version: 2, extra: 1 },
      { version: 2, 'typing-mode': 'nope' }, { version: 2, site: 'nope' }, { version: 2, 'app-mode': 'nope' }, { version: 2, options: 'nope' },
      { version: 2, rules: { 'min-length': 30, 'max-length': 10 } }, { version: 2, rules: { 'max-length': 8, 'min-digits': 4, 'min-symbols': 4, 'min-uppercase': 4 } },
      { version: 2, rules: { symbols: '' , 'min-symbols': 1 } }, { version: 2, options: { strength: 120 } }, { version: 2, options: { strength: 70 }, rules: { 'max-length': 12 } },
      { version: 2, swaps: { off: ['a>@', 'nope'] } }, { version: 2, swaps: { custom: [{ from: 'e', to: '3' }, { from: '', to: 'x' }, { from: 'a', to: 'a' }] } },
      { version: 2, 'typing-mode': 'one-handed', options: { 'avoid-pinky': true, 'shift-reach': true } },
    ];
    const resolved = shapes.map((config) => ({ config: config === undefined ? '(undefined)' : config, resolved: api.resolveConfig(config), checked: checkConfig(config) }));
    const YAML = [
      '',
      'version: 2\n',
      'version: 2\ntyping-mode: two-finger\nsite: short-max-16\nrules:\n  min-length: 10\noptions:\n  strength: strong\nsentence:\n  shrink: vowels\n',
      'version: 2\nrules: [1, 2]\n',
      'version: 2\nrules:\n  max-length: lots\n',
      'a: &x 1\nb: *x\n',
      'version: 2\noutput:\n  count: 3\n  sort: strength\n',
      'version: 2\noutput:\n  count: 99\n',
      'version: 1\nmode: ten-finger\n',
      ': : :\n',
      `# ${'x'.repeat(70000)}\n`,
    ];
    const yaml = YAML.map((text) => {
      const read = api.configFromYaml(text);
      let written: string | { threw: string } | undefined;
      if (read.ok) {
        try {
          written = api.configToYaml(read.config);
        } catch (e) {
          written = { threw: (e as Error).message };
        }
      }
      return { text: text.length > 200 ? `${text.slice(0, 200)}… (${text.length})` : text, read, written };
    });
    const toYaml = [api.DEFAULT_CONFIG, { version: 2, 'typing-mode': 'quick', site: 'no-symbols', options: { strength: 'master-password', separator: 'space' } }, { version: 2, bogus: true }].map((c) => {
      try {
        return api.configToYaml(c as never);
      } catch (e) {
        return { threw: (e as Error).message };
      }
    });
    const tables = Object.fromEntries(Object.entries(api).filter(([, v]) => typeof v !== 'function'));
    section('config', { fields: fields.map((f) => ({ key: f.key, label: f.label, description: f.description })), errors, resolved, yaml, toYaml, tables });
  });

  it('tep: help, every flag, generate under every preset, config and uninstall, wizard transcripts', LONG, async () => {
    const { main } = await import('./cli/main');
    const { bundledWeb } = await import('./lib/catalog');
    const { fakeIo } = await import('./cli/testing');
    const { cliFields, META_FLAGS } = await import('./cli/fields');
    const { modeNames, siteNames } = await import('./lib/config/fields');
    type Step = import('./cli/testing').Step;

    const root = mkdtempSync(join(tmpdir(), 'ep-golden-'));
    /** Output with the scratch directory as <dir>, and a bug's stack trace (never expected) cut to its message. */
    const tidy = (s: string) => s.split(root).join('<dir>').replace(/\n\s+at [^\n]*/g, '');
    let n = 0;
    const runs: unknown[] = [];
    const tep = async (args: string[], over: Parameters<typeof fakeIo>[0] & { file?: string } = {}) => {
      reseed(5000 + n++);
      const io = fakeIo(over);
      const code = await main(args, io, bundledWeb); // the web app's catalogue stays installed for the pages
      const entry: Record<string, unknown> = { args: args.map(tidy), code, out: tidy(io.out()), err: tidy(io.err()) };
      if (over.steps) {
        entry.asked = JSON.parse(tidy(JSON.stringify(io.prompts.asked)));
        entry.said = JSON.parse(tidy(JSON.stringify(io.prompts.said)));
      }
      if (io.copied.length) entry.copied = io.copied;
      if (over.file) entry.file = existsSync(over.file) ? tidy(readFileSync(over.file, 'utf8')) : null;
      runs.push(entry);
      return entry;
    };

    try {
      // Help: every topic, every way of asking.
      for (const args of [[], ['-h'], ['--help'], ['help'], ['help', 'g'], ['help', 'generate'], ['help', 'config'], ['help', 'uninstall'], ['help', 'help'], ['help', 'nope'], ['g', '--help'], ['g', '-h'], ['config', '--help'], ['uninstall', '--help'], ['--version'], ['-V'], ['-v'], ['--nope'], ['--max-length'], ['gen'], ['nope']]) await tep(args);

      // Every setting's flag, with a valid value and invalid ones.
      for (const f of cliFields()) {
        const k = f.kind;
        const valid: string[][] =
          k.type === 'bool' ? [[`--${f.name}`], [`--no-${f.name}`]]
          : k.type === 'int' ? [[`--${f.name}`, String(k.min)], [`--${f.name}`, String(Math.min(k.max, Math.max(k.min, 12)))], [`--${f.name}`, String(k.max)]]
          : k.type === 'choice' ? k.choices.map((c) => [`--${f.name}`, String(c.value)])
          : k.type === 'symbols' ? [[`--${f.name}`, '!@#'], [`--${f.name}`, '']]
          : k.type === 'separator' ? [[`--${f.name}`, 'space'], [`--${f.name}`, 'none'], [`--${f.name}`, 'auto'], [`--${f.name}`, '-']]
          : k.type === 'strength' ? [[`--${f.name}`, 'strong'], [`--${f.name}`, '45'], [`--${f.name}`, 'master']]
          : [[`--${f.name}`, '16'], [`--${f.name}`, 'none']];
        const invalid: string[][] =
          k.type === 'bool' ? [[`--${f.name}=yes`], [`--no-${f.name}=no`]]
          : [[`--${f.name}`, 'nonsense'], [`--${f.name}`, '-5'], [`--${f.name}`, '99999'], [`--${f.name}`, '1.5'], [`--${f.name}`]];
        for (const args of [...valid, ...invalid]) await tep(['g', '--no-config', ...args]);
      }
      // The flags that are not settings.
      for (const m of META_FLAGS) await tep(['g', '--no-config', `--${m.name}`, ...(m.value && m.value !== '-' ? ['nonsense'] : [])]);
      for (const mode of modeNames()) for (const args of [['--typing-mode', mode.name], ['-m', mode.name]]) await tep(['g', '--no-config', ...args]);
      for (const site of siteNames()) await tep(['g', '--no-config', '--site', site.name, '-n', '2', '--format', 'json']);
      for (const format of ['table', 'plain', 'json']) await tep(['g', '--no-config', '--format', format, '-n', '3'], { stdoutTTY: true });
      for (const args of [['--mode', 'quick'], ['--typing-mode', 'ten-fingr'], ['--site', 'shortmax'], ['--max-lenght', '20'], ['-x'], ['g'], ['--count', '0'], ['--count', '21'], ['-n', '2', 'extra']]) await tep(['g', '--no-config', ...args]);
      await tep(['g', '--no-config', '--rules', 'Must be 8-20 characters and include at least one number and one of !@#$%', '-n', '2', '--explain'], { stdoutTTY: true });
      await tep(['g', '--no-config', '--rules', 'exactly 300 characters']);
      await tep(['g', '--no-config', '--rules', 'Welcome back! Sign in below.']);
      await tep(['g', '--no-config', '--rules', 'x'.repeat(2001)]);
      await tep(['g', '--no-config', '--max-length', '8', '--min-digits', '4', '--min-symbols', '4', '--min-uppercase', '4']);
      await tep(['g', '--no-config', '--max-length', '10', '--strength', 'master-password', '--explain'], { stdoutTTY: true });
      await tep(['g', '--no-config', '--symbols', '', '--min-symbols', '1']);
      await tep(['g', '--no-config', '--copy']);
      await tep(['g', '--no-config', '--copy'], { tools: ['xclip', 'wl-copy', 'xsel'] });
      await tep(['g', '--no-config', '--copy'], { tools: ['xclip'], clipboardFails: true });
      await tep(['g', '--no-config', '--copy'], { platform: 'darwin', tools: ['pbcopy'] });

      // Generate under every typing mode and site preset: drawn and given sentences, at a terminal with --explain, piped, as JSON.
      for (const mode of modeNames()) {
        for (const site of siteNames()) {
          await tep(['g', '--no-config', '-m', mode.name, '-s', site.name, '-n', '2', '--explain', '--no-color'], { stdoutTTY: true });
          await tep(['g', '--no-config', '-m', mode.name, '-s', site.name, '--sentence', '-'], { stdin: 'My cat Pixel sleeps on 3 warm laptops!\n' });
          await tep(['g', '--no-config', '-m', mode.name, '-s', site.name, '--sentence', '-', '-f', 'json', '-n', '2'], { stdin: 'the otters eat their salad at noon' });
        }
      }
      await tep(['g', '--no-config', '--sentence', '-'], { stdin: '' });
      await tep(['g', '--no-config', '--sentence', '-'], { stdin: 'x'.repeat(513) });
      await tep(['g', '--no-config', '--sentence', '-', '--explain'], { stdin: 'Seven sleepy giraffes quietly compose symphonies', stdoutTTY: true });
      await tep(['g', '--no-config', '--sentence', '-'], { stdinTTY: true, steps: [{ secret: 'the quick brown fox' }] });
      await tep(['g'], { stdoutTTY: true, env: { NO_COLOR: '1' } });
      await tep(['g', '-n', '2'], { stdoutTTY: true }); // in colour

      // Config files: read, broken, missing, named.
      const files = join(root, 'files');
      mkdirSync(files);
      const good = join(files, 'tep.yml');
      writeFileSync(good, 'version: 2\ntyping-mode: two-finger\nsite: short-max-16\nrules:\n  min-digits: 2\noptions:\n  strength: strong\nsentence:\n  shrink: vowels\noutput:\n  count: 3\n  sort: strength\n');
      writeFileSync(join(files, 'broken.yml'), 'version: 2\nrules:\n  max-length: lots\n  bogus: 1\n');
      writeFileSync(join(files, 'v1.yml'), 'version: 1\nmode: one-handed\n');
      writeFileSync(join(files, 'bad.yml'), ': : :\n  - [\n');
      writeFileSync(join(files, 'contradiction.yml'), 'version: 2\nrules:\n  max-length: 8\n  min-digits: 4\n  min-symbols: 4\n  min-uppercase: 4\n');
      for (const args of [['g'], ['g', '-n', '2', '--explain'], ['g', '-c', 'broken.yml'], ['g', '-c', 'v1.yml'], ['g', '-c', 'bad.yml'], ['g', '-c', 'missing.yml'], ['g', '-c', 'contradiction.yml'], ['g', '--max-length', '30'], ['g', '-c', 'v1.yml', '--no-config']]) {
        await tep(args, { cwd: files, stdoutTTY: true });
      }

      // tep config: refused without a terminal, then scripted wizard sessions.
      await tep(['config'], { cwd: files });
      await tep(['config', 'a', 'b'], { cwd: files, stdinTTY: true });
      const quick = (mode: string, site: string): Step[] => [{ select: mode }, { select: site }, { select: 'Use the' }, { select: 'Keep these' }];
      const SCRIPTS: Step[][] = [
        [...quick('Two-finger', 'Typical site'), { text: 's' }],
        [...quick('Ten-finger', 'Short max (16)'), { text: 'q' }],
        [...quick('One-handed', 'No symbols'), { text: 's' }],
        [...quick('Minimal-quick', 'NIST passphrase'), { text: 's' }],
        [{ first: true }],
        [{ select: 'Ten-finger' }, { select: 'Short max (16)' }, { select: 'Set each option' }, { select: 'Strong' }, { first: true }],
        [{ select: 'Ten-finger' }, { select: 'Typical site' }, { select: 'Set each option' }, { select: 'Another number' }, { text: '300' }, { text: '45' }, { first: true }],
        [{ select: 'Ten-finger' }, { select: 'Set each rule' }, { text: '8' }, { text: '10' }, { text: '!@#$%^&*' }, { select: 'Not allowed' }, { select: '4' }, { select: '4' }, { select: '0' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }, { text: 'q' }],
        [{ select: 'Ten-finger' }, { select: 'No spaces' }, { select: 'Set each option' }, { select: 'Everyday' }, { select: 'Off' }, { select: 'Balanced' }, { select: 'On' }, { select: 'Off' }, { select: 'On' }, { first: true }],
        [{ select: 'Ten-finger' }, { select: 'Set each rule' }, { text: '12' }, { text: '32' }, { text: '' }, { select: 'Allowed' }, { select: '1' }, { select: '1' }, { select: 'Use the' }, { select: 'Keep' }, { first: true }],
        [{ select: 'Ten-finger' }, { select: 'Typical site' }, { select: 'Set each option' }, ...['Everyday', 'Off', 'Balanced', 'On', 'Off', 'On', 'Auto', 'On', '2', '0', '0', '0', 'Off'].map((s) => ({ select: s })), { select: 'Keep' }, { first: true }],
        [{ escape: true }],
        [{ cancel: true }],
      ];
      for (const [i, steps] of SCRIPTS.entries()) {
        const cwd = join(root, `wizard-${i}`);
        mkdirSync(cwd);
        await tep(['config'], { cwd, stdinTTY: true, steps, file: join(cwd, 'tep.yml') });
      }
      // An existing file, opened again and saved as it is; and one named on the command line.
      await tep(['config'], { cwd: files, stdinTTY: true, steps: [{ first: true }], file: good });
      await tep(['config', 'bank.yml'], { cwd: files, stdinTTY: true, steps: [...quick('Two-finger', 'Typical site'), { text: 's' }], file: join(files, 'bank.yml') });
      await tep(['config', 'broken.yml'], { cwd: files, stdinTTY: true, steps: [{ first: true }] });

      // tep uninstall: nothing linked, then a link kept and a link removed.
      const home = join(root, 'home');
      const bin = join(home, '.local', 'bin');
      mkdirSync(bin, { recursive: true });
      await tep(['uninstall'], { env: { HOME: home, PATH: '' } });
      await tep(['uninstall', '--bogus'], { env: { HOME: home, PATH: '' } });
      const checkout = join(root, 'checkout', 'dist-cli');
      mkdirSync(checkout, { recursive: true });
      writeFileSync(join(checkout, 'tep.mjs'), '#!/usr/bin/env node\n');
      symlinkSync(join(checkout, 'tep.mjs'), join(bin, 'tep'));
      await tep(['uninstall'], { env: { HOME: home, PATH: '' } });
      await tep(['uninstall'], { env: { HOME: home, PATH: '' }, stdinTTY: true, steps: [{ confirm: false }] });
      await tep(['uninstall'], { env: { HOME: home, PATH: '' }, stdinTTY: true, steps: [{ confirm: true }] });
      symlinkSync(join(checkout, 'tep.mjs'), join(bin, 'tep'));
      await tep(['uninstall', '--yes'], { env: { HOME: home, PATH: '' } });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    section('tep', runs);
  });

  it('the two prompt documents', LONG, async () => {
    const { buildSpecPrompt } = await import('./prompts/specPrompt');
    const { buildCliPrompt } = await import('./prompts/cliPrompt');
    section('prompts', { spec: buildSpecPrompt(), cli: buildCliPrompt() }, (was) => editedPrompts(was as { spec: string; cli: string }));
  });

  it('the pages, rendered: Passwords after a seeded generate, Scoring and Fun', LONG, async () => {
    const { act, cleanup, render, screen, waitFor } = await import('@testing-library/react');
    const { createElement } = await import('react');
    const { dismissSlow } = await import('./state/slow');
    const web: Record<string, unknown> = {};

    /** The page as text and markup, with the slow-work notice (a clock's) dismissed first. */
    const read = async () => {
      await act(async () => dismissSlow());
      return { text: document.body.textContent, html: document.body.innerHTML };
    };

    const { ScoringPage } = await import('./components/ScoringPage');
    render(createElement(ScoringPage));
    web.scoring = await read();
    cleanup();

    const { FunPage } = await import('./components/FunPage');
    render(createElement(FunPage));
    web.fun = await read();
    cleanup();

    const { App } = await import('./App');
    for (const [name, hash, ready] of [
      ['passwords', '', async () => {
        await waitFor(() => expect(screen.queryAllByRole('article').length).toBeGreaterThan(0), { timeout: 20_000 });
        await waitFor(() => expect(screen.queryByText('Working…')).toBeNull(), { timeout: 20_000 });
        await waitFor(() => expect(screen.queryAllByRole('img', { name: 'zxcvbn: checking…' })).toHaveLength(0), { timeout: 20_000 });
      }],
      ['appScoring', '#/scoring', async () => void (await screen.findAllByRole('table', {}, { timeout: 20_000 }))],
      ['appFun', '#/fun', async () => void (await waitFor(() => expect(document.querySelector('main pre, main textarea, main code')).not.toBeNull(), { timeout: 20_000 }))],
    ] as const) {
      window.localStorage.clear();
      window.sessionStorage.clear();
      window.location.hash = hash;
      reseed(9000);
      render(createElement(App));
      await ready();
      web[name] = await read();
      cleanup();
    }
    window.location.hash = '';
    section('web', web, await withEditedFunPage());
  });
});
