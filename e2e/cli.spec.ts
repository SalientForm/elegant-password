// The command line, tep, and the library, @salientform/elegant-passwords, as they ship.
//
// Both are built here into a temporary directory (never dist-cli/ or packages/core/dist) and used
// from outside, the way a user does: tep as a child process of `node tep.mjs`, the library through
// its package entry. Nothing is imported from src/, so these tests say what the built things do,
// however the source is arranged.
//
// Passwords are random, so a test holds what is fixed (messages, exit codes, files, shapes) to the
// letter, and what is random by its properties (lengths, character classes, counts, order). A
// sentence of the user's own with every twist turned off has exactly one version, which pins the
// figures too.
//
// Every run of tep has an environment of its own (HOME and PATH inside the temporary directory) and
// an empty working directory, so nothing on this machine is read or touched: no stray tep.yml, no
// clipboard, no link on the real PATH. Questions are answered through a pseudo-terminal, which
// util-linux's `script` gives; those tests are skipped where there is none.

import { type ChildProcess, execFileSync, spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';

// ------------------------------------------------------------ what tep and the library give

/** One run of tep. */
interface Result {
  code: number | null;
  stdout: string;
  stderr: string;
}

interface RunOptions {
  /** The working directory; a new, empty one when left out. */
  cwd?: string;
  /** Added to the run's own environment (HOME and PATH in the temporary directory). */
  env?: Record<string, string>;
  /** What stdin holds; nothing when left out. */
  input?: string;
}

/** One password of `tep g --format json`. */
interface Entry {
  password: string;
  hint: string;
  separator: string;
  strength: number;
  raw: number;
  bits: number;
  belowTarget: boolean;
  difficulty: number;
  difficultyLabel: string;
  memorability: number;
  readings: { strength: string; raw: string; difficulty: string; memorability: string };
  explain?: string[];
}

/** What `tep g --format json` prints. */
interface Report {
  mode: string;
  typingMode: string;
  separators: string[];
  sort: string;
  config: { file: string | null; path: string | null; why: string | null };
  warnings: string[];
  plan?: { bits: number; meetsTarget: boolean; breakdown: { slot: string; label: string; poolSize: number; bits: number }[] };
  suggestions: Entry[];
}

interface Message {
  keys: string[];
  message: string;
}

interface Reading {
  label: string;
  value: string;
  band: string | null;
  text: string;
  level?: number;
}

interface Readings {
  strength: Reading;
  raw: Reading;
  difficulty: Reading;
  memorability: Reading;
}

interface Suggestion {
  password: string;
  hint: string;
  checks: { rule: string; met: boolean; how: string }[];
  readings: Readings;
  bits: number;
}

interface Resolved {
  ok: boolean;
  settings?: unknown;
  warnings?: Message[];
  notes?: string[];
  changed?: string[];
  problems?: Message[];
}

interface Outcome {
  ok: boolean;
  sentence?: { text: string };
  drawnBits?: number;
  suggestions?: Suggestion[];
  warnings?: string[];
  problem?: Message;
}

interface Field {
  key: string;
  section: string;
  name: string;
  label: string;
  description: string;
  kind: string;
  min?: number;
  max?: number;
  choices?: { value: string; label: string; hint: string }[];
  default: string | number | boolean;
}

/** The library's entry, as its type declarations describe it. */
interface Library {
  APP_MODES: readonly { name: string; label: string; description: string }[];
  TYPING_MODES: readonly { name: string; label: string; description: string }[];
  SITE_PRESETS: readonly { name: string; label: string; note: string; rules: Record<string, string | number | boolean> }[];
  STRENGTH_PRESETS: readonly { name: string; label: string; bits: number; hint: string }[];
  FIELDS: readonly Field[];
  DEFAULT_CONFIG: unknown;
  CONFIG_VERSION: number;
  resolveConfig(config: unknown): Resolved;
  readRulesText(text: string): { rules: Record<string, unknown>; understood: string[]; unsupported: string[] };
  configToYaml(config: unknown): string;
  configFromYaml(text: string): { ok: boolean; config?: unknown; problems?: { path?: string; line: number; message: string }[] };
  generate(settings: unknown, request?: { sentence?: unknown; count?: unknown }): Outcome;
  scorePassword(password: string, hint: string, typingMode?: string): Readings;
}

interface ZxcvbnEntry {
  zxcvbnReading(password: string): Promise<{ label: string; crackTime: string; fill: number; guessesLog10: number; score: number; estimator: string; checkedAt: string }>;
}

// ------------------------------------------------------------ the builds

/** The checkout this spec is in. */
let REPO = '';
/** The run's temporary directory: both builds, and a directory for every test that needs one. */
let ROOT = '';
/** A stand-in for a checkout: tep is built into its dist-cli, so a link to it is a link to a built tep. */
let CHECKOUT = '';
/** The built executable. */
let TEP = '';
/** A project that has the package installed: node_modules/@salientform/elegant-passwords holds the build. */
let APP = '';
let PACKAGE = '';
/** An empty home, and a PATH with nothing on it. */
let HOME = '';
let NO_TOOLS = '';
let lib: Library;
let zxcvbnEntry: ZxcvbnEntry;

/** The directory above `file` that holds the build's config. */
function checkoutOf(file: string): string {
  let at = path.dirname(file);
  while (!fs.existsSync(path.join(at, 'tsdown.config.ts'))) {
    const up = path.dirname(at);
    if (up === at) throw new Error(`no tsdown.config.ts above ${file}`);
    at = up;
  }
  return at;
}

const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;

test.beforeAll(async ({}, testInfo) => {
  REPO = checkoutOf(testInfo.file);
  ROOT = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'tep-e2e-'));
  CHECKOUT = path.join(ROOT, 'checkout');
  TEP = path.join(CHECKOUT, 'dist-cli', 'tep.mjs');
  APP = path.join(ROOT, 'app');
  PACKAGE = path.join(APP, 'node_modules', '@salientform', 'elegant-passwords');
  HOME = path.join(ROOT, 'home');
  NO_TOOLS = path.join(ROOT, 'no-tools');
  for (const made of [HOME, NO_TOOLS, PACKAGE]) fs.mkdirSync(made, { recursive: true });

  const tsdown = (args: string[], env: Record<string, string>) => execFileSync('pnpm', ['exec', 'tsdown', ...args], { cwd: REPO, env: { ...process.env, ...env }, stdio: 'pipe' });
  tsdown([], { TEP_OUT_DIR: path.dirname(TEP) });
  tsdown(['-c', 'packages/core/tsdown.config.ts'], { PACKAGE_OUT_DIR: path.join(PACKAGE, 'dist') });

  // The package as an install leaves it: its package.json beside the build, its dependencies beside it.
  fs.copyFileSync(path.join(REPO, 'packages', 'core', 'package.json'), path.join(PACKAGE, 'package.json'));
  for (const dependency of Object.keys(readJson(path.join(PACKAGE, 'package.json')).dependencies as object)) {
    fs.symlinkSync(path.join(REPO, 'node_modules', dependency), path.join(APP, 'node_modules', dependency), 'dir');
  }
  fs.writeFileSync(path.join(APP, 'package.json'), '{ "private": true, "type": "module" }\n');
  lib = (await import(`file://${packageEntry('.')}`)) as Library;
  zxcvbnEntry = (await import(`file://${packageEntry('./zxcvbn')}`)) as ZxcvbnEntry;
});

test.afterAll(() => {
  if (ROOT) fs.rmSync(ROOT, { recursive: true, force: true });
});

/** The file an entry of the package's `exports` loads. */
function packageEntry(entry: string): string {
  const exported = (readJson(path.join(PACKAGE, 'package.json')).exports as Record<string, { default: string; types: string }>)[entry];
  if (!exported) throw new Error(`the package exports no ${entry}`);
  return path.join(PACKAGE, exported.default);
}

// ------------------------------------------------------------ running tep

/** A new, empty directory in the run's temporary directory. */
const tmp = (name = 'cwd') => fs.mkdtempSync(path.join(ROOT, `${name}-`));

/** Writes files into a directory, and gives the directory back. */
function withFiles(directory: string, files: Record<string, string>): string {
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(directory, name), content);
  return directory;
}

/** Runs the built tep, piped: stdin, stdout and stderr are not a terminal. */
function run(args: string[], options: RunOptions = {}): Result {
  const r = spawnSync(process.execPath, [TEP, ...args], {
    cwd: options.cwd ?? tmp(),
    env: { HOME, PATH: NO_TOOLS, ...options.env },
    input: options.input ?? '',
    encoding: 'utf8',
    // Room for every problem of a file that has tens of thousands.
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** What `tep g ... --format json` prints, read. */
function json(args: string[], options: RunOptions = {}): Report {
  const r = run([...args, '--format', 'json'], options);
  expect(r.code, r.stderr).toBe(0);
  return JSON.parse(r.stdout) as Report;
}

/** The lines of a text that ends with a newline. */
const linesOf = (text: string) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));

/** Lines as a text that ends with a newline. */
const text = (...lines: string[]) => `${lines.join('\n')}\n`;

/** A message as tep writes it on stderr: who says it, the title, then every further line indented. */
const said = (who: string, title: string, ...details: string[]) => text(`${who}: ${title}`, ...details.map((d) => `  ${d}`));
const gError = (title: string, ...details: string[]) => said('tep g: error', title, ...details);

/** Each command line is refused: nothing on stdout, the message on stderr, and the exit code. */
function expectRefused(code: number, cases: [args: string[], stderr: string][], options: RunOptions = {}) {
  for (const [args, stderr] of cases) expect({ args, ...run(args, options) }).toEqual({ args, code, stdout: '', stderr });
}

/** The exit codes, as tep help lists them. */
const EXIT = { ok: 0, failed: 1, usage: 2, contradiction: 3, config: 4, interrupted: 130 } as const;

// ------------------------------------------------------------ rules, and the sentence that pins them

/** A site's rules, as far as a password shows whether it obeys them. */
interface Rules {
  min: number;
  max: number;
  upper: number;
  lower: number;
  digits: number;
  symbols: number;
  /** The symbols the site accepts. */
  allowed: string;
  spaces: boolean;
}

const TYPICAL_SYMBOLS = '!@#$%^&*-_.,?;';
const TYPICAL: Rules = { min: 12, max: 32, upper: 1, lower: 0, digits: 1, symbols: 1, allowed: TYPICAL_SYMBOLS, spaces: true };

/** The six site presets' rules. */
const SITES: Record<string, Rules> = {
  'typical-site': TYPICAL,
  'no-spaces': { ...TYPICAL, spaces: false },
  'no-symbols': { ...TYPICAL, symbols: 0, allowed: '', spaces: false },
  'short-max-16': { ...TYPICAL, min: 8, max: 16, allowed: '!@#$%&*', spaces: false },
  '8-20-few-symbols': { ...TYPICAL, min: 8, max: 20, allowed: '!@#$%^&*', spaces: false },
  'nist-passphrase': { min: 15, max: 64, upper: 0, lower: 0, digits: 0, symbols: 0, allowed: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', spaces: true },
};

/** What a password breaks of a site's rules; nothing when it obeys them all. */
function broken(password: string, rules: Rules): string[] {
  const count = (kind: RegExp) => [...password].filter((c) => kind.test(c)).length;
  const symbols = [...password].filter((c) => !/[A-Za-z0-9 ]/.test(c));
  const found: string[] = [];
  if (password.length < rules.min || password.length > rules.max) found.push(`${password.length} characters, not ${rules.min}-${rules.max}`);
  if (count(/[A-Z]/) < rules.upper) found.push(`fewer than ${rules.upper} uppercase`);
  if (count(/[a-z]/) < rules.lower) found.push(`fewer than ${rules.lower} lowercase`);
  if (count(/[0-9]/) < rules.digits) found.push(`fewer than ${rules.digits} digits`);
  if (symbols.length < rules.symbols) found.push(`fewer than ${rules.symbols} symbols`);
  if (!rules.spaces && password.includes(' ')) found.push('a space');
  for (const symbol of new Set(symbols)) if (!rules.allowed.includes(symbol)) found.push(`the symbol ${symbol}`);
  return found;
}

/** Every password that breaks the rules, with what it breaks: empty when all obey. */
const breakers = (passwords: string[], rules: Rules) => passwords.map((p) => ({ password: p, breaks: broken(p, rules) })).filter((x) => x.breaks.length);

const SENTENCE = 'Sally eats sweets on Sundays';

type FlagValue = string | number | boolean;

/** Flags from names and values: --name=value, and --name or --no-name for on and off. */
const flags = (values: Record<string, FlagValue>) => Object.entries(values).map(([name, value]) => (typeof value === 'boolean' ? `--${value ? '' : 'no-'}${name}` : `--${name}=${value}`));

/** Settings that leave a sentence as it is: no must-haves, no number, no swaps, no shrinking, a space between the words. */
const AS_WRITTEN: Record<string, FlagValue> = {
  'min-uppercase': 0,
  'min-digits': 0,
  'min-symbols': 0,
  number: false,
  'ease-swaps': false,
  swaps: 0,
  initials: 0,
  'two-letter': 0,
  'made-up': 0,
  shrink: 'none',
  separator: 'space',
  'small-initials': false,
};

/** tep g on the sentence, left as written but for `changes`: up to 20 of its versions. */
const ofSentence = (changes: Record<string, FlagValue> = {}, more: string[] = []) => ['g', '--sentence', '-', '-n', '20', ...flags({ ...AS_WRITTEN, ...changes }), ...more];

/**
 * Every version of the sentence that tep g makes with these changes, in alphabetical order. A run
 * draws versions at random, a few tries for each password asked for, and keeps each one once: it
 * finds a single version every time, but may miss one of several, so those are gathered over `runs`.
 */
function versions(changes: Record<string, FlagValue> = {}, runs = 1): string[] {
  const found = new Set<string>();
  for (let i = 0; i < runs; i++) {
    for (const s of json([...ofSentence(changes), '-q'], { input: `${SENTENCE}\n` }).suggestions) found.add(s.password);
  }
  return [...found].sort();
}
/** The runs that gather every one of a handful of versions. */
const SEVERAL = 4;

// ------------------------------------------------------------ a terminal

const ENTER = '\r';
const UP = '\u001b[A';
const DOWN = '\u001b[B';
const ESCAPE = '\u001b';
const CTRL_C = '\u0003';
/** The mark before a question that is waiting for an answer. */
const ASKING = '◆  ';
const COLOUR = /\u001b\[[0-9;?]*[A-Za-z]/g;

/** Whether a pseudo-terminal can be had: util-linux's `script` runs a command in one. */
const PTY = process.platform === 'linux' && String(spawnSync('script', ['--version'], { encoding: 'utf8' }).stdout).includes('util-linux');
const NEEDS_PTY = 'needs a pseudo-terminal, from util-linux script';

interface Terminal {
  /** Everything shown so far, without colour codes and carriage returns. */
  text(): string;
  /** Everything shown so far, as it was sent. */
  raw(): string;
  /** Waits until this is shown, after what the last wait found. */
  shows(expected: string): Promise<void>;
  /** Waits for the next question and gives its title, or null when tep exits first. */
  question(): Promise<string | null>;
  /** Types these keys. */
  send(keys: string): void;
  /** Waits for tep to exit, and gives its exit code. */
  exit(): Promise<number | null>;
}

const terminals = new Set<ChildProcess>();
test.afterEach(() => {
  for (const child of terminals) child.kill('SIGKILL');
  terminals.clear();
});

const quoted = (word: string) => `'${word.replaceAll("'", `'\\''`)}'`;

/**
 * Runs the built tep at a terminal: stdin, stdout and stderr are one pseudo-terminal, 120 columns
 * wide unless `cols` says otherwise. tep sees only the run's own environment.
 */
function terminal(args: string[], options: RunOptions & { cols?: number } = {}): Terminal {
  const env = { HOME, PATH: NO_TOOLS, TERM: 'xterm', ...options.env };
  const command = ['env', '-i', ...Object.entries(env).map(([name, value]) => `${name}=${value}`), process.execPath, TEP, ...args].map(quoted).join(' ');
  const child = spawn('script', ['-qec', `stty cols ${options.cols ?? 120} rows 60; exec ${command}`, '/dev/null'], {
    cwd: options.cwd ?? tmp(),
    env: { PATH: '/usr/bin:/bin', TERM: 'xterm' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  terminals.add(child);

  let raw = '';
  let cursor = 0;
  let code: number | null | undefined;
  let wake = () => {};
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => {
      raw += chunk;
      wake();
    });
  }
  const closed = new Promise<number | null>((resolve) => {
    child.on('close', (status) => {
      code = status;
      terminals.delete(child);
      wake();
      resolve(status);
    });
  });
  const shown = () => raw.replace(COLOUR, '').replaceAll('\r', '');

  /** What `find` gives once it gives something; null when tep exits first. */
  async function wait<T>(what: string, find: () => T | undefined): Promise<T | null> {
    const deadline = Date.now() + 20_000;
    for (;;) {
      const found = find();
      if (found !== undefined) return found;
      if (code !== undefined) return null;
      if (Date.now() > deadline) {
        child.kill('SIGKILL');
        throw new Error(`waited 20 seconds for ${what}; the terminal shows:\n${shown()}`);
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
        setTimeout(resolve, 100);
      });
    }
  }

  return {
    text: shown,
    raw: () => raw,
    async shows(expected) {
      const at = await wait(`"${expected}"`, () => {
        const i = shown().indexOf(expected, cursor);
        return i < 0 ? undefined : i;
      });
      if (at === null) throw new Error(`tep exited with ${code} before showing "${expected}"; the terminal shows:\n${shown()}`);
      cursor = at + expected.length;
    },
    // A question is drawn once its keys are listened for, so its title on screen means it can be answered.
    question() {
      return wait('a question', () => {
        const all = shown();
        const at = all.indexOf(ASKING, cursor);
        const end = at < 0 ? -1 : all.indexOf('\n', at);
        if (end < 0) return undefined;
        cursor = end;
        return all.slice(at + ASKING.length, end);
      });
    },
    send(keys) {
      child.stdin.write(keys);
    },
    async exit() {
      const timer = setTimeout(() => child.kill('SIGKILL'), 20_000);
      const status = await closed;
      clearTimeout(timer);
      return status;
    },
  };
}

/**
 * Answers tep's questions until it exits. A question whose title starts with a key of `answers`
 * gets that key's keys (from a list, the next each time it is asked); any other gets Enter, which
 * takes the answer it opens on. Gives the titles asked, in order.
 */
async function walk(t: Terminal, answers: Record<string, string | string[]> = {}): Promise<string[]> {
  const planned = Object.entries(answers).map(([start, keys]) => ({ start, keys: typeof keys === 'string' ? keys : [...keys] }));
  const asked: string[] = [];
  for (;;) {
    const title = await t.question();
    if (title === null) return asked;
    asked.push(title);
    if (asked.length > 80) throw new Error(`tep keeps asking; the terminal shows:\n${t.text()}`);
    const answer = planned.find((p) => title.startsWith(p.start))?.keys;
    t.send(typeof answer === 'string' ? answer : (answer?.shift() ?? ENTER));
  }
}

/** The wizard's last question: the review of every answer. */
const REVIEW = 'Change a line';
const SAVE = `s${ENTER}`;
const QUIT = `q${ENTER}`;

// ------------------------------------------------------------ the commands, and help

const OVERVIEW = `tep: the elegant passwords generator, on the command line

Usage:
  tep g [flags]            Generate passwords (also: tep generate)
  tep config [file]        Answer a few questions and write a config file (default ./tep.yml)
  tep uninstall            Take tep off your PATH (asks first)
  tep help [command]       Help for a command
  tep --version            The version

Examples:
  tep g                                   with ./tep.yml if there is one, else the defaults
  tep g --site short-max-16 --typing-mode two-finger
  tep g -c bank.yml -n 3
  tep g --rules "8-20 characters, at least one number" --format json
  tep g --sentence - < sentence.txt
  tep config bank.yml

Exit codes: 0 done, 1 a bug, a failed clipboard tool or a link that could not be removed, 2 the command line, 3 settings that contradict each other, 4 a config file, 130 interrupted.
`;

const HELP_G = `Usage: tep g [flags]

Settings come from the defaults, then the config file (./tep.yml, or -c), then these flags.

Flags
  -c, --config <file>                            Read settings from this config file instead of ./tep.yml
      --no-config                                Read no config file, not even ./tep.yml
  -m, --typing-mode <mode>                       Typing mode: two-finger, ten-finger, one-handed, quick; fills in the options that suit it
  -s, --site <preset>                            Site rules preset: typical-site, no-spaces, no-symbols, short-max-16, 8-20-few-symbols, nist-passphrase
      --rules <text>                             The site's rules as written on its sign-up form ("8-20 characters, one number"), at most 2000 characters
      --sentence -                               Use your own sentence, read from stdin (or typed, hidden, at a terminal)
  -f, --format <format>                          table (at a terminal), plain (piped: passwords only) or json
      --copy                                     Also copy the first password to the clipboard
      --explain                                  Say why each password is what it is: words, swaps, rules met
      --no-color                                 No colour (also when NO_COLOR is set or output is not a terminal)
  -q, --quiet                                    No warnings or notes on stderr
  -h, --help                                     This help

The site's rules (config: rules.<name>)
      --min-length <1-128>                       Shortest password the site accepts
      --max-length <1-128>                       Longest password the site accepts
      --min-uppercase <0-8>                      Uppercase letters the site requires
      --min-lowercase <0-8>                      Lowercase letters the site requires
      --min-digits <0-4>                         Digits the site requires
      --min-symbols <0-8>                        Symbols the site requires
      --symbols <symbols>                        Symbols the site accepts, as one string; empty for none
      --spaces, --no-spaces                      Whether the site accepts spaces

How passwords are made; --typing-mode fills these in (config: options.<name>)
      --strength <preset|bits>                   Target strength: minimal, everyday, strong, very-strong, master-password, or bits (0-256)
      --shortest, --no-shortest                  Shortest that meets the target
      --comfort <strict|balanced|relaxed>        Typing comfort: which share of words to use
      --avoid-pinky, --no-avoid-pinky            Avoid pinky stretches
      --shift-reach, --no-shift-reach            Keep Shift within reach
      --ease-swaps, --no-ease-swaps              Ease awkward words with deliberate swaps
      --separator <auto|space|none|symbol>       Between words: auto, space, none, or one allowed symbol
      --number, --no-number                      Include a number even when digits are not required
      --swaps <0-3>                              Minimum swaps per password
      --initials <0-3>                           Words typed as one capital letter
      --two-letter <0-3>                         Words typed as two letters
      --made-up <0-3>                            Nouns replaced by made-up key rolls
      --glue, --no-glue                          Attach numbers and small-word initials to the next word

Fitting the sentence, drawn or your own (config: sentence.<name>)
      --shrink <none|vowels|ends>                How long words are shrunk: none (or keep: words stay whole unless the target length needs them shorter), vowels, ends
      --shrink-from <2-20>                       Shrink words of this many letters or more
      --target-length <n|none>                   Compress toward this many characters, or none (or max): toward the maximum length
      --drop, --no-drop                          Words may be dropped to fit
      --small-initials, --no-small-initials      Small words ("for", "the") become one capital letter
      --padding, --no-padding                    Pad a sentence under the minimum length
      --length-tag <total|factor|none>           The tag that ends padding

Output (config: output.<name>)
  -n, --count <1-20>                             How many passwords (1-20); 5 at a terminal, 1 when piped
      --sort <memorability|difficulty|strength>  Order: difficulty (easiest to type first), memorability (most memorable first) or strength (strongest first)

A value that starts with a dash is joined with "=": --symbols=-_.
`;

const HELP_CONFIG = `Usage: tep config [file]

Asks the questions that make a config file, then shows every answer with a
line number: pick a line to change it, s to save, q to quit without saving.
Esc goes back to the review from a line; Ctrl+C stops, writing nothing.
Writes ./tep.yml, or the file named. An existing file is loaded first.

Choices that would contradict an earlier answer are shown but cannot be
picked, with the reason. Needs a terminal.

The file, which can also be written by hand (YAML; every key is optional
except version; the keys are tep g's flags without their dashes):
  version: 2
  app-mode: sentences       # sentences
  typing-mode: two-finger   # two-finger, ten-finger, one-handed or quick
  site: typical-site        # a site preset, or rules: with min-length, max-length, ...
  rules:
    symbols: "!@#$%"        # symbols are quoted, as YAML gives many a meaning
  options: preset           # the typing mode's own options, or a map: strength, comfort, ...
  output:
    count: 3
A version 1 file, which names the typing mode "mode", still reads; tep
config writes version 2.
`;

const HELP_UNINSTALL = `Usage: tep uninstall [--yes | -y]

Removes the links that put tep on your PATH: each tep in $TEP_BIN_DIR,
~/.local/bin or a directory on the PATH that links to a built tep (as
pnpm link:cli makes). Lists them and asks first; --yes skips the question.
The checkout and its build stay: pnpm link:cli there puts tep back.
`;

const THE_COMMANDS = 'The commands are g (generate), config, uninstall and help.';

test.describe('tep: the commands and their help', () => {
  test('tep on its own prints the overview, and so do tep help, --help and -h', { tag: '@feature:tep-cli' }, () => {
    for (const args of [[], ['help'], ['--help'], ['-h'], ['help', 'help']]) {
      expect({ args, ...run(args) }).toEqual({ args, code: EXIT.ok, stdout: OVERVIEW, stderr: '' });
    }
  });

  test('tep --version prints the name and the version of the checkout', { tag: '@feature:tep-cli' }, () => {
    const version = readJson(path.join(REPO, 'package.json')).version as string;
    expect(version).toMatch(/^\d+\.\d+\.\d+/);
    for (const flag of ['--version', '-V']) expect(run([flag])).toEqual({ code: EXIT.ok, stdout: `tep ${version}\n`, stderr: '' });
  });

  test('tep help g lists every flag of tep g, by either name of the command', { tag: '@feature:tep-cli' }, () => {
    for (const args of [['help', 'g'], ['help', 'generate'], ['g', '--help'], ['g', '-h'], ['generate', '--help']]) {
      expect({ args, ...run(args) }).toEqual({ args, code: EXIT.ok, stdout: HELP_G, stderr: '' });
    }
  });

  test('tep help config explains the questions and the format of the file', { tag: '@feature:tep-cli' }, () => {
    for (const args of [['help', 'config'], ['config', '--help'], ['config', '-h']]) {
      expect({ args, ...run(args) }).toEqual({ args, code: EXIT.ok, stdout: HELP_CONFIG, stderr: '' });
    }
  });

  test('tep help uninstall says what is removed and what stays', { tag: '@feature:tep-cli' }, () => {
    for (const args of [['help', 'uninstall'], ['uninstall', '--help'], ['uninstall', '-h']]) {
      expect({ args, ...run(args) }).toEqual({ args, code: EXIT.ok, stdout: HELP_UNINSTALL, stderr: '' });
    }
  });

  test('a command that tep does not have is refused with exit code 2 and the commands it has', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['nope'], said('tep: error', '"nope" is not a tep command.', THE_COMMANDS)],
      [['gen'], said('tep: error', '"gen" is not a tep command. Did you mean generate?', THE_COMMANDS)],
      [['help', 'nope'], said('tep help: error', 'there is no command "nope".', THE_COMMANDS)],
    ]);
  });

  test('a flag before the command is refused with exit code 2 and where it goes', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['--bogus'], said('tep: error', '"--bogus" is not a flag of tep.', 'Run "tep help" for the commands, or "tep help g" for the flags of tep g.')],
      [['-v'], said('tep: error', '"-v" is not a flag of tep. Did you mean -V?', 'tep --version prints the version.')],
      [['--count', '3'], said('tep: error', 'a command comes before the flags, as in: tep g --count 3', 'Run "tep help" for the commands.')],
      [['--no-color', 'g', '-q'], said('tep: error', 'a command comes before the flags, as in: tep g --no-color g -q', 'Run "tep help" for the commands.')],
    ]);
  });
});

// ------------------------------------------------------------ tep g: the command line

const EVERY_FLAG = 'Run "tep help g" for every flag.';

test.describe('tep g: what the command line takes', () => {
  test('an unknown flag is refused with exit code 2, and a near miss is named', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['g', '--bogus'], gError('unknown flag --bogus.', EVERY_FLAG)],
      [['g', '-x'], gError('unknown flag -x.', EVERY_FLAG)],
      [['g', '--coutn', '3'], gError('unknown flag --coutn. Did you mean --count?', EVERY_FLAG)],
      [['g', '--no-count'], gError('unknown flag --no-count. Did you mean --count?', EVERY_FLAG)],
      // The app mode is a key of the config file only.
      [['g', '--app-mode', 'sentences'], gError('unknown flag --app-mode.', EVERY_FLAG)],
      // One wrong flag stops the run, whatever else is given.
      [['g', '--copy', '--format', 'json', '--bogus'], gError('unknown flag --bogus.', EVERY_FLAG)],
    ]);
  });

  test('a flag that was renamed, or that has no off form, says what to write instead', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['g', '--mode', 'quick'], gError('--mode is now --typing-mode.', 'For example: --typing-mode two-finger')],
      [['g', '--no-copy'], gError('unknown flag --no-copy.', 'copy is off unless --copy is given; there is no --no-copy.')],
      [['g', '--no-quiet'], gError('unknown flag --no-quiet.', 'quiet is off unless --quiet is given; there is no --no-quiet.')],
      [['g', '--no-explain'], gError('unknown flag --no-explain.', 'explain is off unless --explain is given; there is no --no-explain.')],
    ]);
  });

  test('a flag without its value is refused with an example of one', { tag: '@feature:tep-cli' }, () => {
    const examples: [flag: string, name: string, example: string][] = [
      ['--count', '--count', '--count 12'],
      ['-n', '--count', '--count 12'],
      ['--config', '--config', '--config bank.yml'],
      ['-c', '--config', '--config bank.yml'],
      ['--typing-mode', '--typing-mode', '--typing-mode two-finger'],
      ['-m', '--typing-mode', '--typing-mode two-finger'],
      ['--site', '--site', '--site typical-site'],
      ['-s', '--site', '--site typical-site'],
      ['--rules', '--rules', '--rules "8-20 characters"'],
      ['--format', '--format', '--format json'],
      ['-f', '--format', '--format json'],
      ['--sentence', '--sentence', '--sentence -'],
      ['--symbols', '--symbols', "--symbols '!@#$%'"],
      ['--separator', '--separator', '--separator space'],
      ['--strength', '--strength', '--strength strong'],
      ['--target-length', '--target-length', '--target-length 16'],
      ['--comfort', '--comfort', '--comfort strict'],
    ];
    expectRefused(
      EXIT.usage,
      examples.map(([flag, name, example]) => [['g', flag], gError(`${name} needs a value, as in ${example}.`)]),
    );
  });

  test('an on-off flag refuses a value, and a value that starts with a dash is joined with an equals sign', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['g', '--spaces=yes'], gError('--spaces takes no value.', 'It is on or off: write --spaces for on, --no-spaces for off.')],
      [['g', '--copy=1'], gError('--copy takes no value.', 'Write --copy on its own.')],
      [['g', '--no-color=1'], gError('--no-color takes no value.', 'Write --no-color on its own.')],
      [['g', '--help=1'], gError('--help takes no value.', 'Write --help on its own.')],
      [['g', '--count', '-5'], gError('the value after --count, "-5", starts with a dash, so it reads as another flag.', 'If it is the value, join them with "=": --count=-5')],
      [['g', '-n', '-5'], gError('the value after -n (--count), "-5", starts with a dash, so it reads as another flag.', 'If it is the value, join them with "=": --count=-5')],
      [['g', '--strength', '-1'], gError('the value after --strength, "-1", starts with a dash, so it reads as another flag.', 'If it is the value, join them with "=": --strength=-1')],
    ]);
  });

  test('anything that is not a flag is refused, with the flag it may have meant', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['g', 'extra'], gError('"extra" is not a flag: tep g takes only flags.', EVERY_FLAG)],
      [['g', 'count=3'], gError('"count=3" is not a flag: tep g takes only flags.', 'Flags start with two dashes: --count 3')],
      [['g', 'mode=quick'], gError('"mode=quick" is not a flag: tep g takes only flags.', 'Flags start with two dashes: --typing-mode quick')],
    ]);
  });

  test('a flag given twice, or both on and off, is refused', { tag: '@feature:tep-cli' }, () => {
    const once = 'Give it once, with the value you mean.';
    expectRefused(EXIT.usage, [
      [['g', '--count', '3', '--count', '4'], gError('--count is given 2 times (--count 3, --count 4).', once)],
      [['g', '-n', '3', '--count', '4'], gError('--count is given 2 times (-n 3, --count 4).', once)],
      [['g', '--spaces', '--spaces'], gError('--spaces is given 2 times (--spaces, --spaces).', once)],
      [['g', '-q', '-q'], gError('--quiet is given 2 times (-q, -q).', once)],
      [['g', '--spaces', '--no-spaces'], gError('--spaces and --no-spaces are both given; they contradict each other.', 'Keep one: --spaces for on, --no-spaces for off.')],
      [['g', '-c', 'a.yml', '--no-config'], gError('-c and --no-config contradict each other: one names a config file, the other says to read none.', 'Keep one.')],
    ]);
  });

  test('a number outside its range is refused with the range and an example', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [['g', '--count', '0'], gError('--count must be from 1 to 20; found 0.', 'For example: --count 12')],
      [['g', '--count', '21'], gError('--count must be from 1 to 20; found 21.', 'For example: --count 12')],
      [['g', '--count', 'abc'], gError('--count must be a whole number from 1 to 20; found "abc".', 'For example: --count 12')],
      [['g', '--count', '2.5'], gError('--count must be a whole number from 1 to 20; found "2.5".', 'For example: --count 12')],
      [['g', '--min-length', '0'], gError('--min-length must be from 1 to 128; found 0.', 'For example: --min-length 12')],
      [['g', '--max-length', '129'], gError('--max-length must be from 1 to 128; found 129.', 'For example: --max-length 12')],
      [['g', '--min-uppercase', '9'], gError('--min-uppercase must be from 0 to 8; found 9.', 'For example: --min-uppercase 8')],
      [['g', '--min-digits', '9'], gError('--min-digits must be from 0 to 4; found 9.', 'For example: --min-digits 4')],
      [['g', '--swaps', '4'], gError('--swaps must be from 0 to 3; found 4.', 'For example: --swaps 3')],
      [['g', '--initials', '4'], gError('--initials must be from 0 to 3; found 4.', 'For example: --initials 3')],
      [['g', '--shrink-from', '1'], gError('--shrink-from must be from 2 to 20; found 1.', 'For example: --shrink-from 12')],
      [['g', '--target-length', '0'], gError('--target-length must be none or a whole number from 1 to 128; found "0".', 'For example: --target-length 16')],
      [['g', '--target-length', '1000'], gError('--target-length must be none or a whole number from 1 to 128; found "1000".', 'For example: --target-length 16')],
      [['g', '--strength', '300'], gError('--strength must be from 0 to 256 bits; found 300.', 'For example: --strength strong')],
    ]);
  });

  test('a name that is not one of the choices is refused with the choices, and the nearest one', { tag: '@feature:tep-cli' }, () => {
    const modes = 'The typing modes are: two-finger, ten-finger, one-handed, quick (or minimal-quick).';
    const sites = 'The site presets are: typical-site, no-spaces, no-symbols, short-max-16, 8-20-few-symbols, nist-passphrase.';
    const strengths = '--strength must be minimal, everyday, strong, very-strong, master-password, or a number of bits from 0 to 256';
    expectRefused(EXIT.usage, [
      [['g', '--typing-mode', 'three'], gError(`--typing-mode "three" is not a typing mode. ${modes}`, 'For example: --typing-mode two-finger')],
      [['g', '--typing-mode', 'ten'], gError(`--typing-mode "ten" is not a typing mode. ${modes} Did you mean ten-finger?`, 'For example: --typing-mode two-finger')],
      [['g', '--site', 'nope'], gError(`--site "nope" is not a site preset. ${sites}`, 'For example: --site typical-site')],
      [['g', '--site', 'short'], gError(`--site "short" is not a site preset. ${sites} Did you mean short-max-16?`, 'For example: --site typical-site')],
      [['g', '--format', 'xml'], gError('--format must be one of table, plain, json; found "xml".', 'For example: --format json')],
      [['g', '--format', 'jsn'], gError('--format must be one of table, plain, json; found "jsn". Did you mean json?', 'For example: --format json')],
      [['g', '--comfort', 'easy'], gError('--comfort must be one of strict, balanced, relaxed; found "easy".', 'For example: --comfort strict')],
      [['g', '--comfort', 'strct'], gError('--comfort must be one of strict, balanced, relaxed; found "strct". Did you mean strict?', 'For example: --comfort strict')],
      [['g', '--shrink', 'nope'], gError('--shrink must be one of none, vowels, ends; found "nope". Did you mean none?', 'For example: --shrink none')],
      [['g', '--length-tag', 'x'], gError('--length-tag must be one of total, factor, none; found "x".', 'For example: --length-tag total')],
      [['g', '--sort', 'x'], gError('--sort must be one of memorability, difficulty, strength; found "x".', 'For example: --sort memorability')],
      [['g', '--strength', 'huge'], gError(`${strengths}; found "huge".`, 'For example: --strength strong')],
      [['g', '--strength', 'strng'], gError(`${strengths}; found "strng". Did you mean strong?`, 'For example: --strength strong')],
    ]);
  });

  test('a separator or a symbol list that is not made of symbols is refused with the reason', { tag: '@feature:tep-cli' }, () => {
    const notASymbol = 'the letter "a" is not a symbol; letters and digits are always allowed, so list only symbols.';
    const symbols = "For example: --symbols '!@#$%'";
    expectRefused(EXIT.usage, [
      [['g', '--separator', 'ab'], gError('--separator must be auto, space, none, or one symbol such as ";"; found "ab".', 'For example: --separator space')],
      [['g', '--separator', 'spcae'], gError('--separator must be auto, space, none, or one symbol such as ";"; found "spcae". Did you mean space?', 'For example: --separator space')],
      [['g', '--separator', 'a'], gError(`--separator must be auto, space, none, or one symbol; ${notASymbol}`, 'For example: --separator space')],
      [['g', '--symbols', 'ab'], gError(`--symbols cannot include the letter "a": ${notASymbol}`, symbols)],
      [['g', '--symbols', '!!'], gError('--symbols lists "!" twice.', symbols)],
      [['g', '--symbols', '! '], gError('--symbols cannot include a space: a space is not a symbol; spaces are allowed with --spaces (spaces: true).', symbols)],
    ]);
  });

  test('flags that cannot go together, and a sentence typed as an argument, are refused', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.usage, [
      [
        ['g', '--explain', '--format', 'plain'],
        gError('--explain and --format plain contradict each other: plain output is the passwords alone.', 'Use --format table or --format json with --explain.'),
      ],
      [
        ['g', '--sentence', 'hello world'],
        gError(
          '--sentence takes "-", not the sentence itself.',
          'A sentence typed as an argument is saved in your shell history and can be seen by other users in ps, and it is the secret your password is made from.',
          'Write --sentence - and type the sentence when asked (it is not shown), or pipe it in: tep g --sentence - < sentence.txt',
        ),
      ],
    ]);
  });

  test('rules text that cannot be read or kept is refused, never cut down to fit', { tag: '@feature:tep-cli' }, () => {
    const instead = 'set the rules with --site or --min-length, --max-length, --symbols and the like instead.';
    const form = 'The text should read like a sign-up form\'s rules, such as "8-20 characters, at least one number and one of !@#$%".';
    expectRefused(EXIT.usage, [
      [['g', '--rules', 'hello there'], gError('--rules: no password rules found in "hello there".', form, `Leave the rules text out and ${instead}`)],
      [['g', '--rules', ''], gError('--rules: no password rules found in "".', form, `Leave the rules text out and ${instead}`)],
      [
        ['g', '--rules', 'exactly 300 characters'],
        gError(
          '--rules: a rule in "exactly 300 characters" cannot be kept.',
          'Not kept: exactly 300 characters: this tool makes at most 128.',
          'Change the rules text to what the site allows that this tool can make, or set the rules with --min-length, --max-length, --symbols and the like instead.',
        ),
      ],
      [
        ['g', '--rules', '8-20 characters '.repeat(125) + 'x'],
        gError(
          '--rules: the rules text is too long to read.',
          'The rules text is 2001 characters; 2000 is the most this tool reads. Copy just the password rules.',
          `Or leave the rules text out and ${instead}`,
        ),
      ],
    ]);
  });

  test('short flags, joined values, either case and the other names of a value are all taken', { tag: '@feature:tep-cli' }, () => {
    const made = (args: string[]) => {
      const r = run([...args, '-q']);
      expect({ args, code: r.code, stderr: r.stderr }).toEqual({ args, code: EXIT.ok, stderr: '' });
      return linesOf(r.stdout);
    };
    expect(made(['generate'])).toHaveLength(1);
    expect(made(['g', '-n3'])).toHaveLength(3);
    expect(made(['g', '-n', '3'])).toHaveLength(3);
    expect(made(['g', '--count=2'])).toHaveLength(2);
    expect(breakers(made(['g', '-s', 'short-max-16', '-n', '5']), SITES['short-max-16']!)).toEqual([]);
    expect(breakers(made(['g', '--symbols=-_.', '-n', '5']), { ...TYPICAL, allowed: '-_.' })).toEqual([]);
    for (const args of [['--shrink', 'keep'], ['--shrink', 'KEEP'], ['--comfort', 'STRICT'], ['--strength', 'master'], ['--strength', '55.5'], ['--strength', '0'], ['--target-length', 'max'], ['--target-length', 'none']]) {
      expect(made(['g', ...args])).toHaveLength(1);
    }
    expect(json(['g', '--typing-mode=quick']).typingMode).toBe('quick');
    expect(json(['g', '-m', 'QUICK']).typingMode).toBe('quick');
    expect(json(['g', '-m', 'minimal-quick']).typingMode).toBe('quick');
    expect(JSON.parse(run(['g', '-f', 'JSON']).stdout)).toHaveProperty('suggestions');
  });
});

// ------------------------------------------------------------ tep g: what it prints

/** A row of the table: its number, the password, the four badges and the bits. */
const ROW = /^(\d+)  (.+?) +Strength (\d+)  Raw (\d+)  Difficulty (\d+)  Memorability (\d+)  (\d+\.\d) bits(, below the \d+-bit target)?$/;
const HINT_LINE = /^   hint: (.+)$/;
const DIFFICULTY_LABELS = ['Effortless', 'Easy', 'Moderate', 'Demanding', 'Hard'];
const DEFAULT_SEPARATORS = '#$%^&*.,?;';

/** The table's rows and the hint under each, from the lines after the config line. */
function tableOf(lines: string[]) {
  const rows = lines.filter((l) => ROW.test(l)).map((l) => ROW.exec(l)!);
  return {
    numbers: rows.map((m) => Number(m[1])),
    passwords: rows.map((m) => m[2]!),
    /** Where the badges start in each row: one column, as the passwords are padded to the longest. */
    badgeColumns: [...new Set(rows.map((m) => m[0].indexOf('   Strength ')))],
    hints: lines.filter((l) => HINT_LINE.test(l)).map((l) => HINT_LINE.exec(l)![1]!),
  };
}

/** How each order compares two passwords: its own figure first, then the two others. */
const ORDERS: Record<string, ((a: Entry, b: Entry) => number)[]> = {
  memorability: [(a, b) => b.memorability - a.memorability, (a, b) => a.difficulty - b.difficulty, (a, b) => b.strength - a.strength],
  difficulty: [(a, b) => a.difficulty - b.difficulty, (a, b) => b.strength - a.strength, (a, b) => b.memorability - a.memorability],
  strength: [(a, b) => b.strength - a.strength, (a, b) => a.difficulty - b.difficulty, (a, b) => b.memorability - a.memorability],
};

/** The pairs of neighbours that an order would have put the other way round: none when the list is in order. */
function outOfOrder(entries: Entry[], order: string): string[] {
  const compare = (a: Entry, b: Entry) => ORDERS[order]!.map((key) => key(a, b)).find((d) => d !== 0) ?? 0;
  return entries.slice(1).flatMap((b, i) => (compare(entries[i]!, b) > 0 ? [`${entries[i]!.password} before ${b.password}`] : []));
}

test.describe('tep g: what it prints', () => {
  test('piped, tep g prints one password on stdout and where its settings came from on stderr', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const r = run(['g'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    expect(r.stdout.endsWith('\n')).toBe(true);
    expect(linesOf(r.stdout)).toHaveLength(1);
    expect(breakers(linesOf(r.stdout), TYPICAL)).toEqual([]);
    expect(linesOf(r.stderr)[0]).toBe(`tep g: note: Config: none (no tep.yml in ${cwd})`);

    const unread = run(['g', '--no-config'], { cwd });
    expect(linesOf(unread.stderr)[0]).toBe('tep g: note: Config: none (--no-config)');
  });

  test('--quiet leaves stderr empty, warnings and notes alike', { tag: '@feature:tep-cli' }, () => {
    for (const args of [['g', '-q'], ['g', '--quiet'], ['g', '--site', 'short-max-16', '-q'], ['g', '--strength', '100', '-q', '-n', '3']]) {
      const r = run(args);
      expect({ args, code: r.code, stderr: r.stderr }).toEqual({ args, code: EXIT.ok, stderr: '' });
      expect(linesOf(r.stdout).length).toBeGreaterThan(0);
    }
  });

  test('--count makes that many different passwords, from 1 to 20', { tag: '@feature:tep-cli' }, () => {
    for (const count of [1, 2, 7, 20]) {
      const passwords = linesOf(run(['g', '-n', String(count), '-q']).stdout);
      expect(passwords).toHaveLength(count);
      expect(new Set(passwords).size).toBe(count);
      expect(breakers(passwords, TYPICAL)).toEqual([]);
    }
  });

  test('--format table prints numbered rows with four badges and the bits, and the hint under each', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const r = run(['g', '--format', 'table', '-n', '4', '-q'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    const lines = linesOf(r.stdout);
    expect(lines).toHaveLength(9);
    expect(lines[0]).toBe(`Config: none (no tep.yml in ${cwd})`);
    const table = tableOf(lines.slice(1));
    expect(table.numbers).toEqual([1, 2, 3, 4]);
    expect(table.hints).toHaveLength(4);
    expect(breakers(table.passwords, TYPICAL)).toEqual([]);
    expect(table.badgeColumns).toEqual([3 + Math.max(...table.passwords.map((p) => p.length))]);
    // A drawn sentence: every password of a run is a version of the one hint.
    expect(new Set(table.hints).size).toBe(1);
    expect(r.stdout).not.toContain('\u001b');
  });

  test('--format json prints one object: the settings in force, then every password with its figures and readings', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const r = run(['g', '--format', 'json', '-n', '6'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    const report = JSON.parse(r.stdout) as Report;
    expect(Object.keys(report)).toEqual(['mode', 'typingMode', 'separators', 'sort', 'config', 'warnings', 'suggestions']);
    expect({ ...report, warnings: [], suggestions: [] }).toEqual({
      mode: 'generated',
      typingMode: 'ten-finger',
      separators: [...DEFAULT_SEPARATORS],
      sort: 'difficulty',
      config: { file: null, path: null, why: `no tep.yml in ${cwd}` },
      warnings: [],
      suggestions: [],
    });
    // The config note is in the object; a warning is in it and on stderr too.
    expect(linesOf(r.stderr).filter((l) => l.startsWith('tep g: '))).toEqual(report.warnings.map((w) => `tep g: warning: ${w.split('\n')[0]}`));
    expect(report.suggestions).toHaveLength(6);
    for (const s of report.suggestions) {
      expect(Object.keys(s)).toEqual(['password', 'hint', 'separator', 'strength', 'raw', 'bits', 'belowTarget', 'difficulty', 'difficultyLabel', 'memorability', 'readings']);
      expect(broken(s.password, TYPICAL)).toEqual([]);
      expect(s.hint).toBe(report.suggestions[0]!.hint);
      expect(DEFAULT_SEPARATORS).toContain(s.separator);
      expect(s.password).toContain(s.separator);
      expect(s.belowTarget).toBe(s.bits < 40);
      expect(Number.isInteger(s.difficulty) && s.difficulty >= 0 && s.difficulty <= 100).toBe(true);
      expect(Number.isInteger(s.memorability) && s.memorability >= 0 && s.memorability <= 100).toBe(true);
      expect(DIFFICULTY_LABELS).toContain(s.difficultyLabel);
      const strength = Math.round(s.strength);
      expect(s.readings).toEqual({
        strength: `Strength ${strength} bits, ${strength >= 50 ? 'high' : strength >= 40 ? 'fair' : 'low'}: for an attacker who knows English and the usual habits but not this tool; from the password alone`,
        raw: `Raw ${Math.round(s.raw)} bits: brute force over the characters used, a repeated character counted once; what a naive meter reads`,
        difficulty: `Difficulty ${s.difficulty}, ${s.difficultyLabel.toLowerCase()} (ten-finger)`,
        memorability: `Memorability ${s.memorability} of 100: how closely it still looks like its hint`,
      });
    }
  });

  test('--sort orders the passwords by difficulty, memorability or strength, and difficulty is the default', { tag: '@feature:tep-cli' }, () => {
    for (const order of ['difficulty', 'memorability', 'strength']) {
      const report = json(['g', '-n', '20', '--sort', order, '-q']);
      expect(report.sort).toBe(order);
      expect(report.suggestions).toHaveLength(20);
      expect(outOfOrder(report.suggestions, order)).toEqual([]);
    }
    expect(outOfOrder(json(['g', '-n', '20', '-q']).suggestions, 'difficulty')).toEqual([]);
  });

  test('--explain adds the plan and, under each password, its words, its swaps and every rule it meets', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const r = run(['g', '--explain', '-n', '2', '-q'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    const lines = linesOf(r.stdout);
    // Piped, --explain still prints the table: the explanation has nowhere to go in plain output.
    expect(lines.slice(0, 4)).toEqual([
      `Config: none (no tep.yml in ${cwd})`,
      'Plan: 46.0 bits for anyone who knows exactly how tep works, meeting the target.',
      '  From: number 6.1 (69), adjective 8.9 (483), noun 9.1 (550), verb 8.6 (375), noun 9.1 (550), number position 1.0 (2), separator 3.3 (10); less 0.1 for the length limits.',
      '',
    ]);
    expect(tableOf(lines).numbers).toEqual([1, 2]);
    expect(lines.filter((l) => l.startsWith('   Words: '))).toHaveLength(2);
    expect(lines.filter((l) => l === '   Fast to type:')).toHaveLength(2);
    expect(lines.filter((l) => l === '   Rules:')).toHaveLength(2);
    const rules = lines.filter((l) => /^ {5}(met|not met|unmet|broken)\b/i.test(l));
    expect(rules).toHaveLength(12);
    expect(rules.filter((l) => !l.startsWith('     met: '))).toEqual([]);
    for (const rule of ['12-32 characters', 'Only allowed symbols', 'Uppercase letter', 'Digit', 'Symbol', 'Not a common password']) {
      expect(rules.filter((l) => l.startsWith(`     met: ${rule}: `))).toHaveLength(2);
    }
  });

  test('--explain --format json adds the plan, slot by slot, and each password its explanation', { tag: '@feature:tep-cli' }, () => {
    const report = json(['g', '--explain', '-n', '3', '-q']);
    expect(Object.keys(report)).toEqual(['mode', 'typingMode', 'separators', 'sort', 'config', 'warnings', 'plan', 'suggestions']);
    const plan = report.plan!;
    expect(Object.keys(plan)).toEqual(['bits', 'meetsTarget', 'breakdown']);
    expect(plan.meetsTarget).toBe(true);
    expect(plan.bits).toBeCloseTo(45.994944, 5);
    expect(plan.breakdown.map((b) => [b.slot, b.label, b.poolSize])).toEqual([
      ['num', 'number', 69],
      ['adj', 'adjective', 483],
      ['noun', 'noun', 550],
      ['verb', 'verb', 375],
      ['noun', 'noun', 550],
      ['position', 'number position', 2],
      ['separator', 'separator', 10],
    ]);
    for (const slot of plan.breakdown) expect(slot.bits).toBeCloseTo(Math.log2(slot.poolSize), 9);
    for (const s of report.suggestions) {
      expect(Object.keys(s).at(-1)).toBe('explain');
      const explain = s.explain!;
      expect(explain[0]).toMatch(/^Words: /);
      expect(explain).toContain('Fast to type:');
      const rules = explain.slice(explain.indexOf('Rules:') + 1);
      expect(rules).toHaveLength(6);
      expect(rules.filter((l) => !l.startsWith('  met: '))).toEqual([]);
    }
  });

  test('at a terminal tep g prints the table with 5 passwords, in colour unless --no-color or NO_COLOR says otherwise', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    const colourful = terminal(['g'], { cwd });
    expect(await colourful.exit(), colourful.text()).toBe(EXIT.ok);
    const lines = linesOf(colourful.text());
    expect(lines[0]).toBe(`Config: none (no tep.yml in ${cwd})`);
    expect(tableOf(lines).numbers).toEqual([1, 2, 3, 4, 5]);
    expect(tableOf(lines).hints).toHaveLength(5);
    expect(colourful.raw()).toContain('\u001b[1m');
    expect(colourful.raw()).toContain('\u001b[2m');

    for (const plain of [terminal(['g', '--no-color']), terminal(['g'], { env: { NO_COLOR: '1' } })]) {
      expect(await plain.exit(), plain.text()).toBe(EXIT.ok);
      expect(tableOf(linesOf(plain.text())).numbers).toEqual([1, 2, 3, 4, 5]);
      expect(plain.raw()).not.toContain('\u001b');
    }
  });

  test('colour is for a terminal only: FORCE_COLOR does not colour piped output, and an error is red at a terminal', { tag: '@feature:tep-cli' }, async () => {
    const piped = run(['g', '--format', 'table', '-n', '2'], { env: { FORCE_COLOR: '1' } });
    expect(piped.code).toBe(EXIT.ok);
    expect(piped.stdout + piped.stderr).not.toContain('\u001b');
    expect(run(['g', '--bogus'], { env: { FORCE_COLOR: '1' } }).stderr).toBe(gError('unknown flag --bogus.', EVERY_FLAG));

    test.skip(!PTY, NEEDS_PTY);
    const red = terminal(['g', '--bogus']);
    expect(await red.exit()).toBe(EXIT.usage);
    expect(red.raw()).toContain('\u001b[31mtep g: error:\u001b[39m unknown flag --bogus.');
    const plain = terminal(['g', '--bogus', '--no-color']);
    expect(await plain.exit()).toBe(EXIT.usage);
    expect(plain.raw().replaceAll('\r', '')).toBe(gError('unknown flag --bogus.', EVERY_FLAG));
  });

  test('tep g ignores stdin unless asked for a sentence, and ends quietly when its reader stops reading', { tag: '@feature:tep-cli' }, async () => {
    const fed = run(['g', '-q'], { input: 'this is not read\n' });
    expect({ code: fed.code, stderr: fed.stderr }).toEqual({ code: EXIT.ok, stderr: '' });
    expect(breakers(linesOf(fed.stdout), TYPICAL)).toEqual([]);

    // As in `tep g -n 20 | head -0`: the pipe closes before tep writes to it.
    const child = spawn(process.execPath, [TEP, 'g', '-n', '20', '-q'], { cwd: tmp(), env: { HOME, PATH: NO_TOOLS }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.destroy();
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
    const code = await new Promise<number | null>((resolve) => child.on('close', resolve));
    expect({ code, stderr }).toEqual({ code: EXIT.ok, stderr: '' });
  });
});

// ------------------------------------------------------------ tep g: the site's rules

const CONTRADICTION = 'tep g: error: these settings contradict each other, so no passwords were made:';
const AUTO_SEPARATOR = 'Set the separator to auto, which always picks one the rules allow (--separator)';
const OUT_OF_REACH = (target: string, most: string) => `tep g: warning: The strength target, ${target}, is out of reach: these rules allow at most ${most} bits, so tep makes the strongest passwords they allow.`;

test.describe("tep g: the site's rules", () => {
  test('every site preset makes passwords that obey its rules, with separators from its own symbols', { tag: '@feature:tep-cli' }, () => {
    const separators: Record<string, string[]> = {
      'typical-site': [...DEFAULT_SEPARATORS],
      'no-spaces': [...DEFAULT_SEPARATORS],
      'no-symbols': [''],
      'short-max-16': [...'#$%&*'],
      '8-20-few-symbols': [...'#$%^&*'],
      'nist-passphrase': [...'"#$%&\'(*,./:;<>?[^{'],
    };
    expect(Object.keys(separators)).toEqual(Object.keys(SITES));
    for (const [site, rules] of Object.entries(SITES)) {
      const report = json(['g', '--site', site, '-n', '20', '-q']);
      expect(report.suggestions, site).toHaveLength(20);
      expect(breakers(report.suggestions.map((s) => s.password), rules), site).toEqual([]);
      expect(report.separators, site).toEqual(separators[site]);
    }
  });

  test('--rules reads a sign-up form, says how it read it, and makes passwords that obey it', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const r = run(['g', '--rules', '8-20 characters, at least one number', '-n', '10'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    // What the text does not say stays as the Typical site has it.
    expect(breakers(linesOf(r.stdout), { ...TYPICAL, min: 8, max: 20 })).toEqual([]);
    expect(linesOf(r.stderr).slice(0, 6)).toEqual([
      `tep g: note: Config: none (no tep.yml in ${cwd})`,
      'tep g: note: Read the rules text (--rules) as: 8-20 characters; a digit.',
      OUT_OF_REACH('Everyday (40 bits)', '34.6'),
      "    strength target: Everyday (40 bits) (from the ten-finger typing mode's preset, the default typing mode)",
      '    maximum length: 20 (from the rules text given to --rules)',
      "    Fix: Lower the target (--strength); the maximum length of 20 is the site's own rule, so a longer password would be refused.",
    ]);

    const few = run(['g', '--rules', '8-20 characters, at least one number and one of !@#', '-n', '10', '--format', 'json']);
    const report = JSON.parse(few.stdout) as Report;
    expect(report.separators).toEqual(['#']);
    expect(breakers(report.suggestions.map((s) => s.password), { ...TYPICAL, min: 8, max: 20, allowed: '!@#' })).toEqual([]);
    expect(run(['g', '--rules', '8-20 characters, at least one number and one of !@#']).stderr).toContain('tep g: note: Read the rules text (--rules) as: 8-20 characters; a digit; a symbol from !@#.\n');
  });

  test('the rule flags are obeyed together: lengths, each must-have, the symbols and spaces', { tag: '@feature:tep-cli' }, () => {
    const strict = json(['g', '--min-length', '20', '--max-length', '24', '--min-uppercase', '2', '--min-lowercase', '3', '--min-digits', '2', '--min-symbols', '2', '--symbols', '@#', '--no-spaces', '-n', '20', '-q']);
    expect(strict.suggestions).toHaveLength(20);
    expect(breakers(strict.suggestions.map((s) => s.password), { min: 20, max: 24, upper: 2, lower: 3, digits: 2, symbols: 2, allowed: '@#', spaces: false })).toEqual([]);
    expect(strict.separators).toEqual(['#']);

    const bare = json(['g', '--min-uppercase', '0', '--min-digits', '0', '--min-symbols', '0', '--symbols', '', '--no-number', '--swaps', '0', '--no-ease-swaps', '-n', '20', '-q']);
    expect(breakers(bare.suggestions.map((s) => s.password), { ...TYPICAL, upper: 0, digits: 0, symbols: 0, allowed: '' })).toEqual([]);
    // With no symbol to use and spaces allowed, the words are set apart by spaces.
    expect(bare.separators).toEqual([' ']);
  });

  test('--separator sets what goes between the words: a space, nothing, one symbol, or one drawn for each password', { tag: '@feature:tep-cli' }, () => {
    const withSeparator = (separator: string) => json(['g', `--separator=${separator}`, '-n', '10', '-q']);
    const space = withSeparator('space');
    expect(space.separators).toEqual([' ']);
    for (const s of space.suggestions) expect(s.password.split(' ').length, s.password).toBeGreaterThanOrEqual(4);

    const none = withSeparator('none');
    expect(none.separators).toEqual(['']);
    for (const s of none.suggestions) expect({ separator: s.separator, spaces: s.password.includes(' ') }).toEqual({ separator: '', spaces: false });

    const semicolon = withSeparator(';');
    expect(semicolon.separators).toEqual([';']);
    for (const s of semicolon.suggestions) expect(s.password.split(';').length, s.password).toBeGreaterThanOrEqual(4);

    const auto = withSeparator('auto');
    expect(auto.separators).toEqual([...DEFAULT_SEPARATORS]);
    for (const s of auto.suggestions) expect(s.password.split(s.separator).length, s.password).toBeGreaterThanOrEqual(4);
    expect(breakers([...space.suggestions, ...none.suggestions, ...semicolon.suggestions, ...auto.suggestions].map((s) => s.password), TYPICAL)).toEqual([]);
  });

  test('rules that contradict each other stop with exit code 3, naming each value, where it came from and the fix', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.contradiction, [
      [
        ['g', '--min-length', '20', '--max-length', '16'],
        text(
          CONTRADICTION,
          '  The minimum length (20) is above the maximum length (16).',
          '       minimum length: 20 (from --min-length)',
          '       maximum length: 16 (from --max-length)',
          '       Fix: Lower the minimum length to 16 or less (--min-length), or raise the maximum length to 20 or more (--max-length).',
        ),
      ],
      [
        ['g', '--max-length', '3'],
        text(
          CONTRADICTION,
          '  The minimum length (12) is above the maximum length (3).',
          '       minimum length: 12 (from the default)',
          '       maximum length: 3 (from --max-length)',
          '       Fix: Lower the minimum length to 3 or less (--min-length), or raise the maximum length to 12 or more (--max-length).',
        ),
      ],
      [
        ['g', '--min-length', '1', '--max-length', '2'],
        text(
          CONTRADICTION,
          '  1 uppercase letter, 1 digit and 1 symbol need at least 3 characters, more than the maximum length of 2.',
          '       maximum length: 2 (from --max-length)',
          '       required uppercase letters: 1 (from the default)',
          '       required digits: 1 (from the default)',
          '       required symbols: 1 (from the default)',
          '       Fix: Raise the maximum length to 3 or more (--max-length), or require fewer: required uppercase letters (--min-uppercase), required digits (--min-digits) or required symbols (--min-symbols).',
        ),
      ],
      [
        ['g', '--symbols', ''],
        text(
          CONTRADICTION,
          '  A symbol is required, but no symbols are allowed.',
          '       required symbols: 1 (from the default)',
          '       allowed symbols: none (from --symbols)',
          '       Fix: List the symbols the site accepts (--symbols), such as "!@#$%", or require none (set --min-symbols to 0).',
        ),
      ],
      [
        ['g', '--symbols', '', '--min-symbols', '2'],
        text(
          CONTRADICTION,
          '  2 symbols are required, but no symbols are allowed.',
          '       required symbols: 2 (from --min-symbols)',
          '       allowed symbols: none (from --symbols)',
          '       Fix: List the symbols the site accepts (--symbols), such as "!@#$%", or require none (set --min-symbols to 0).',
        ),
      ],
      [
        ['g', '--site', 'no-symbols', '--min-symbols', '1'],
        text(
          CONTRADICTION,
          '  A symbol is required, but no symbols are allowed.',
          '       required symbols: 1 (from --min-symbols)',
          '       allowed symbols: none (from the no-symbols site preset, chosen by --site)',
          '       Fix: List the symbols the site accepts (--symbols), such as "!@#$%", or require none (set --min-symbols to 0).',
        ),
      ],
    ]);
  });

  test('a separator the rules do not allow stops with exit code 3, and several contradictions are numbered', { tag: '@feature:tep-cli' }, () => {
    expectRefused(EXIT.contradiction, [
      [
        ['g', '--separator', '+'],
        text(
          CONTRADICTION,
          `  The separator is "+", which is not one of the allowed symbols ("${TYPICAL_SYMBOLS}").`,
          '       separator: "+" (from --separator)',
          `       allowed symbols: "${TYPICAL_SYMBOLS}" (from the default)`,
          `       Fix: ${AUTO_SEPARATOR}, or allow "+" (--symbols).`,
        ),
      ],
      [
        ['g', '--site', 'no-symbols', '--separator', ';'],
        text(
          CONTRADICTION,
          '  The separator is ";", which is not one of the allowed symbols (none are allowed).',
          '       separator: ";" (from --separator)',
          '       allowed symbols: none (from the no-symbols site preset, chosen by --site)',
          `       Fix: ${AUTO_SEPARATOR}, or allow ";" (--symbols).`,
        ),
      ],
      [
        ['g', '--separator', 'space', '--no-spaces'],
        text(
          CONTRADICTION,
          '  The separator is a space, but spaces are not allowed.',
          '       separator: a space (from --separator)',
          '       spaces: not allowed (from --no-spaces)',
          `       Fix: ${AUTO_SEPARATOR}, or allow spaces (--spaces).`,
        ),
      ],
      [
        ['g', '--min-length', '20', '--max-length', '16', '--separator', '+'],
        text(
          'tep g: error: these settings contradict each other (2 problems), so no passwords were made:',
          '  1. The minimum length (20) is above the maximum length (16).',
          '       minimum length: 20 (from --min-length)',
          '       maximum length: 16 (from --max-length)',
          '       Fix: Widen the length range (--min-length, --max-length).',
          '',
          `  2. The separator is "+", which is not one of the allowed symbols ("${TYPICAL_SYMBOLS}").`,
          '       separator: "+" (from --separator)',
          `       allowed symbols: "${TYPICAL_SYMBOLS}" (from the default)`,
          `       Fix: ${AUTO_SEPARATOR}, or allow "+" (--symbols).`,
        ),
      ],
    ]);
  });

  test('rules that leave nothing to make stop with exit code 3 and the changes that would make passwords', { tag: '@feature:tep-cli' }, () => {
    const nothing = 'tep g: error: no passwords can be made from these settings:';
    const anyOne = '  Any one of these makes passwords:';
    expectRefused(EXIT.contradiction, [
      [
        ['g', '--min-length', '1', '--max-length', '1', '--min-uppercase', '0', '--min-digits', '0', '--min-symbols', '0'],
        text(nothing, '  Even compressed, the sentence makes 3 characters, over the 1 maximum. Raise the maximum, or require fewer characters.', anyOne, '    Raise the maximum length to 3 (--max-length).'),
      ],
      [
        ['g', '--min-length', '3', '--max-length', '4', '--separator', ';', '--no-drop'],
        text(
          nothing,
          '  Even compressed, the sentence makes 7 characters, over the 4 maximum. Raise the maximum, or require fewer characters.',
          anyOne,
          '    Turn dropping words on (--drop).',
          '    Raise the maximum length to 7 (--max-length).',
        ),
      ],
    ]);
  });

  test('rules that no drawn sentence fits exactly still make passwords, from the nearest sentence, with a warning', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const r = run(['g', '--min-length', '4', '--max-length', '6', '--min-uppercase', '0', '--min-digits', '0', '--min-symbols', '0', '-n', '3'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    expect(linesOf(r.stdout)).toHaveLength(3);
    expect(breakers(linesOf(r.stdout), { ...TYPICAL, min: 4, max: 6, upper: 0, digits: 0, symbols: 0 })).toEqual([]);
    expect(linesOf(r.stderr).slice(0, 6)).toEqual([
      `tep g: note: Config: none (no tep.yml in ${cwd})`,
      'tep g: warning: no sentence tep draws fits these settings, so the nearest was drawn and fitted to them:',
      '  No made-up sentence fits between 4 and 6 characters.',
      '       minimum length: 4 (from --min-length)',
      '       maximum length: 6 (from --max-length)',
      '       Fix: To draw a sentence that fits exactly, raise the maximum length to 15 or more (--max-length).',
    ]);
  });

  test('a strength target the rules cannot reach is a warning that names the target, the limit and the fix', { tag: '@feature:tep-cli' }, () => {
    const preset = "    strength target: Everyday (40 bits) (from the ten-finger typing mode's preset, the default typing mode)";
    const short = run(['g', '--site', 'short-max-16']);
    expect(short.code).toBe(EXIT.ok);
    expect(linesOf(short.stderr).slice(1, 5)).toEqual([
      OUT_OF_REACH('Everyday (40 bits)', '26.1'),
      preset,
      '    maximum length: 16 (from the short-max-16 site preset, chosen by --site)',
      "    Fix: Lower the target (--strength); the maximum length of 16 is the site's own rule, so a longer password would be refused.",
    ]);
    // In JSON the warning is one entry, its lines indented by two.
    expect(json(['g', '--site', 'short-max-16']).warnings[0]).toBe(
      [
        'The strength target, Everyday (40 bits), is out of reach: these rules allow at most 26.1 bits, so tep makes the strongest passwords they allow.',
        "  strength target: Everyday (40 bits) (from the ten-finger typing mode's preset, the default typing mode)",
        '  maximum length: 16 (from the short-max-16 site preset, chosen by --site)',
        "  Fix: Lower the target (--strength); the maximum length of 16 is the site's own rule, so a longer password would be refused.",
      ].join('\n'),
    );
    expect(linesOf(run(['g', '--site', '8-20-few-symbols']).stderr).slice(1, 4)).toEqual([OUT_OF_REACH('Everyday (40 bits)', '33.9'), preset, '    maximum length: 20 (from the 8-20-few-symbols site preset, chosen by --site)']);

    expect(linesOf(run(['g', '--strength', 'master-password']).stderr).slice(1, 5)).toEqual([
      OUT_OF_REACH('Master password (72 bits)', '51.8'),
      '    strength target: Master password (72 bits) (from --strength)',
      '    maximum length: 32 (from the default)',
      '    Fix: A maximum length of 50 would reach it (--max-length), or lower the target (--strength).',
    ]);
  });

  test('passwords short of a target given in bits say so on each row and in the JSON', { tag: '@feature:tep-cli' }, () => {
    const r = run(['g', '--strength', '100', '-n', '3', '--format', 'table']);
    expect(r.code).toBe(EXIT.ok);
    const rows = linesOf(r.stdout).filter((l) => ROW.test(l));
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row).toMatch(/ bits, below the 100-bit target$/);
    expect(linesOf(r.stderr).slice(0, 4)).toEqual([
      OUT_OF_REACH('100 bits', '51.8'),
      '    strength target: 100 bits (from --strength)',
      '    maximum length: 32 (from the default)',
      '    Fix: A maximum length of 72 would reach it (--max-length), or lower the target (--strength).',
    ]);
    for (const s of json(['g', '--strength', '100', '-n', '5']).suggestions) expect({ below: s.belowTarget, short: s.bits < 100 }).toEqual({ below: true, short: true });
    for (const s of json(['g', '--strength', 'minimal', '-n', '5']).suggestions) expect(s.belowTarget).toBe(false);
    // A target some passwords of a run reach and some do not: each says which it is.
    for (const s of json(['g', '--strength', '64', '-n', '20']).suggestions) expect({ password: s.password, below: s.belowTarget }).toEqual({ password: s.password, below: s.bits < 64 });
  });

  test('an option the typing mode has no use for, and a site with no separator to offer, are warnings', { tag: '@feature:tep-cli' }, () => {
    const pinky = run(['g', '--typing-mode', 'two-finger', '--avoid-pinky']);
    expect(pinky.code).toBe(EXIT.ok);
    expect(linesOf(pinky.stderr)[1]).toBe(
      'tep g: warning: --avoid-pinky sets avoid pinky stretches to on, which Two-finger typing has no use for (two index fingers have no pinky to stretch). It still shapes the passwords as set.',
    );
    const together = run(['g', '--site', 'no-symbols']);
    expect(together.code).toBe(EXIT.ok);
    // The engine's own warnings come in no fixed order (a run that falls short of the target says so first), so only its presence is pinned.
    expect(linesOf(together.stderr)).toContain('tep g: warning: No separator is available, so the words run together. Spaces or a symbol make it easier to read.');
  });
});

// ------------------------------------------------------------ tep g: typing modes and options

/** The plan tep g --explain gives for these flags: each slot with its pool, the bits, and the separators. */
function planOf(args: string[]) {
  const report = json(['g', '--explain', '-q', ...args]);
  return {
    args,
    slots: report.plan!.breakdown.map((b) => `${b.slot}:${b.poolSize}`).join(' '),
    bits: report.plan!.bits.toFixed(6),
    meetsTarget: report.plan!.meetsTarget,
    separators: report.separators.join(''),
  };
}

/** A plan as planOf gives it. */
const plan = (args: string[], slots: string, bits: string, separators = DEFAULT_SEPARATORS, meetsTarget = true) => ({ args, slots, bits, meetsTarget, separators });

const WORDS = 'num:69 adj:483 noun:550 verb:375 noun:550 position:2';
const SHORT_WORDS = 'num:69 noun:550 verb:375 noun:550 position:2';

test.describe('tep g: typing modes and options', () => {
  test('each typing mode draws from its own plan: its sentence shape, its pools of words and its separators', { tag: '@feature:tep-cli' }, () => {
    for (const expected of [
      plan([], `${WORDS} separator:10`, '45.994944'),
      plan(['-m', 'ten-finger'], `${WORDS} separator:10`, '45.994944'),
      plan(['-m', 'two-finger'], 'num:69 shorthand:182 noun:550 verb:375 noun:550 position:2', '41.373641', ' '),
      plan(['-m', 'one-handed'], 'num:39 shorthand:122 noun:314 verb:214 adj:276 noun:314 position:2', '44.918894', ' '),
      plan(['-m', 'quick'], 'num:39 noun:314 verb:214 noun:314 position:2', '17.378295', ' '),
    ]) {
      expect(planOf(expected.args)).toEqual(expected);
    }
  });

  test('each typing mode makes passwords that obey the rules and names itself in the difficulty reading', { tag: '@feature:tep-cli' }, () => {
    for (const [mode, named] of [['two-finger', 'two-finger'], ['ten-finger', 'ten-finger'], ['one-handed', 'one-handed'], ['quick', 'minimal-quick']] as const) {
      const report = json(['g', '--typing-mode', mode, '-n', '10', '-q']);
      expect(report.typingMode).toBe(mode);
      expect(report.suggestions.length, mode).toBeGreaterThan(0);
      expect(breakers(report.suggestions.map((s) => s.password), TYPICAL), mode).toEqual([]);
      for (const s of report.suggestions) expect(s.readings.difficulty).toBe(`Difficulty ${s.difficulty}, ${s.difficultyLabel.toLowerCase()} (${named})`);
    }
  });

  test('each option changes the plan the way it says: comfort, pinky, Shift, number, twists, strength and separator', { tag: '@feature:tep-cli' }, () => {
    for (const expected of [
      plan(['--comfort', 'strict'], 'num:39 adj:276 noun:314 verb:214 noun:314 position:2 separator:10', '41.953330'),
      plan(['--comfort', 'relaxed'], 'num:98 adj:690 noun:785 verb:536 noun:785 position:2 separator:10', '48.583272'),
      plan(['--no-avoid-pinky'], `${WORDS} separator:12`, '46.257979', '#$%^&*-_.,?;'),
      plan(['--shift-reach'], `${WORDS} separator:5`, '44.994944', '#.,?;'),
      plan(['--no-number', '--min-digits', '0'], 'adj:483 noun:550 verb:375 adj:483 noun:550 separator:10', '46.753715'),
      plan(['--made-up', '2'], 'num:69 madeUp:14666 verb:375 madeUp:14666 position:2 separator:10', '46.661575'),
      plan(['--initials', '2'], 'num:69 initial:25 noun:550 initial:23 adj:483 noun:550 position:2 separator:10', '46.718142'),
      plan(['--two-letter', '2'], 'num:69 shorthand:182 shorthand:29 verb:375 noun:550 position:2 separator:10', '40.450263'),
      plan(['--strength', 'minimal'], `${SHORT_WORDS} separator:10`, '37.187775'),
      plan(['--strength', 'very-strong', '--max-length', '64'], 'num:69 adj:483 noun:550 adv:99 verb:375 adj:483 noun:550 position:2 separator:10', '61.648890'),
      // A separator that is set is not drawn, so it is no slot of the plan.
      plan(['--separator', 'space'], WORDS, '42.538242', ' '),
      plan(['--separator', 'none'], WORDS, '42.778800', ''),
      plan(['--separator', ';'], WORDS, '42.673016', ';'),
      // The same pools, with fewer of their sentences inside the length limits.
      plan(['--shortest'], `${WORDS} separator:10`, '40.761938'),
      plan(['--glue'], `${WORDS} separator:10`, '46.062717'),
    ]) {
      expect(planOf(expected.args)).toEqual(expected);
    }
  });

  test('each site preset changes the plan with its lengths and its symbols', { tag: '@feature:tep-cli' }, () => {
    for (const expected of [
      plan(['--site', 'typical-site'], `${WORDS} separator:10`, '45.994944'),
      plan(['--site', 'no-spaces'], `${WORDS} separator:10`, '45.994944'),
      plan(['--site', 'no-symbols'], WORDS, '42.781251', ''),
      plan(['--site', 'short-max-16'], `${SHORT_WORDS} separator:5`, '26.148941', '#$%&*', false),
      plan(['--site', '8-20-few-symbols'], `${SHORT_WORDS} separator:6`, '33.855861', '#$%^&*', false),
      plan(['--site', 'nist-passphrase'], `${WORDS} separator:19`, '47.029654', '"#$%&\'(*,./:;<>?[^{'),
    ]) {
      expect(planOf(expected.args)).toEqual(expected);
    }
  });

  test('--swaps is a minimum: every password has that many swaps, or a warning says which fall short', { tag: '@feature:tep-cli' }, () => {
    for (const swaps of [1, 2, 3]) {
      const report = json(['g', '--swaps', String(swaps), '--explain', '-n', '10', '-q']);
      expect(report.suggestions).toHaveLength(10);
      const short = report.suggestions.filter((s) => s.explain!.filter((l) => l.startsWith('Swap: ')).length < swaps).map((s) => s.password);
      if (!report.warnings.some((w) => w.includes(`fewer than ${swaps} swap`))) expect(short).toEqual([]);
    }
  });

  test('--no-number leaves the number out of the sentence, and by default one is in it', { tag: '@feature:tep-cli' }, () => {
    const without = json(['g', '--no-number', '--min-digits', '0', '-n', '10', '-q']);
    for (const s of without.suggestions) expect(s.hint).not.toMatch(/\d/);
    const withNumber = json(['g', '-n', '10', '-q']);
    for (const s of withNumber.suggestions) expect(s.hint).toMatch(/(^\d+ )|( \d+ )|( \d+$)/);
  });
});

// ------------------------------------------------------------ tep g: your own sentence

const ONE_VERSION = 'Only 1 different version fits; add twists or initials for more variety.';
const LOWERCASE = 'sally eats sweets on sundays';
/** The sentence on stdin. */
const typed = { input: `${SENTENCE}\n` };

test.describe('tep g: your own sentence', () => {
  test('a sentence left as written has exactly one version, and its figures are the same on every run', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    expect(json(ofSentence(), { cwd, ...typed })).toEqual({
      mode: 'sentence',
      typingMode: 'ten-finger',
      separators: [' '],
      sort: 'difficulty',
      config: { file: null, path: null, why: `no tep.yml in ${cwd}` },
      warnings: [ONE_VERSION],
      suggestions: [
        {
          password: LOWERCASE,
          hint: SENTENCE,
          separator: ' ',
          strength: expect.closeTo(55.700439718141084, 9),
          raw: expect.closeTo(152.94871928340788, 9),
          bits: expect.closeTo(48.816988561920084, 9),
          belowTarget: false,
          difficulty: 25,
          difficultyLabel: 'Easy',
          memorability: 85,
          readings: {
            strength: 'Strength 56 bits, high: for an attacker who knows English and the usual habits but not this tool; from the password alone',
            raw: 'Raw 153 bits: brute force over the characters used, a repeated character counted once; what a naive meter reads',
            difficulty: 'Difficulty 25, easy (ten-finger)',
            memorability: 'Memorability 85 of 100: how closely it still looks like its hint',
          },
        },
      ],
    });
    expect(run(ofSentence(), { cwd, ...typed })).toEqual({
      code: EXIT.ok,
      stdout: `${LOWERCASE}\n`,
      stderr: text(`tep g: note: Config: none (no tep.yml in ${cwd})`, `tep g: warning: ${ONE_VERSION}`),
    });
    expect(run(ofSentence({}, ['--format', 'table']), { cwd, ...typed })).toEqual({
      code: EXIT.ok,
      stdout: text(`Config: none (no tep.yml in ${cwd})`, `1  ${LOWERCASE}   Strength 56  Raw 153  Difficulty 25  Memorability 85  48.8 bits`, `   hint: ${SENTENCE}`),
      stderr: `tep g: warning: ${ONE_VERSION}\n`,
    });
  });

  test('--explain says of a sentence left as written that every word is yours, how it types and which rules it meets', { tag: '@feature:tep-cli' }, () => {
    const explanation = [
      'Words: sally (your word), eats (your word), sweets (your word), on (your word), sundays (your word)',
      'Fast to type:',
      '  All lowercase: no Shift key at all.',
      '  37% of letter-to-letter moves stay on the same keyboard row.',
      '  Average reach is 2.8 key widths, with 2 same-finger pairs.',
      '  Letters come from the top row, home row, bottom row.',
      '  Spaces between words go to your thumb, so your fingers never leave the letters.',
      'Rules:',
      '  met: 12-32 characters: 28 characters',
      '  met: Only allowed symbols: no symbols used',
      '  met: Not a common password: not one of the 10,001 most common passwords',
    ];
    const cwd = tmp();
    expect(run(ofSentence({}, ['--explain', '-q']), { cwd, ...typed })).toEqual({
      code: EXIT.ok,
      stdout: text(
        `Config: none (no tep.yml in ${cwd})`,
        `1  ${LOWERCASE}   Strength 56  Raw 153  Difficulty 25  Memorability 85  48.8 bits`,
        `   hint: ${SENTENCE}`,
        ...explanation.map((l) => `   ${l}`),
      ),
      stderr: '',
    });
    const report = json(ofSentence({}, ['--explain', '-q']), typed);
    // A sentence of your own was not drawn, so there is no plan to show.
    expect(report.plan).toBeUndefined();
    expect(report.suggestions.map((s) => s.explain)).toEqual([explanation]);
  });

  test('each way of fitting a sentence gives the versions it should: shrinking, a target length, dropping words', { tag: '@feature:tep-cli' }, () => {
    expect(versions()).toEqual([LOWERCASE]);
    expect(versions({ shrink: 'vowels' })).toEqual(['sally eats swts on sndys']);
    expect(versions({ shrink: 'ends' })).toEqual(['sally eats ss on ss']);
    expect(versions({ shrink: 'keep' })).toEqual([LOWERCASE]);
    expect(versions({ shrink: 'vowels', 'shrink-from': 7 })).toEqual(['sally eats sweets on sndys']);
    expect(versions({ shrink: 'vowels', 'shrink-from': 4 })).toEqual(['slly ets swts on sndys']);
    expect(versions({ 'shrink-from': 4 })).toEqual([LOWERCASE]);
    expect(versions({ 'target-length': 16 })).toEqual(['sy es sws on sns']);
    expect(versions({ 'target-length': 'max' })).toEqual([LOWERCASE]);
    expect(versions({ 'target-length': 'none' })).toEqual([LOWERCASE]);
    expect(versions({ 'min-length': 4, 'max-length': 20 })).toEqual(['sly ets swts on snds']);
    expect(versions({ 'min-length': 4, 'max-length': 12, drop: true })).toEqual(['sy es ss ss']);
    expect(versions({ 'min-length': 4, 'max-length': 12, drop: false })).toEqual(['S E ss on ss']);
    expect(versions({ shortest: true })).toEqual(['slly eats swts on sndys']);
    expect(versions({ 'small-initials': true })).toEqual(['sally eats sweets O sundays']);
  });

  test('each twist gives every version it allows: separators, capitals, initials and two-letter words', { tag: '@feature:tep-cli' }, () => {
    const words = LOWERCASE.split(' ');
    expect(versions({ separator: ';' })).toEqual(['sally;eats;sweets;on;sundays']);
    expect(versions({ separator: 'none' })).toEqual(['sallyeatssweetsonsundays']);
    expect(versions({ separator: 'auto' }, SEVERAL)).toEqual([...DEFAULT_SEPARATORS].map((separator) => words.join(separator)).sort());
    expect(versions({ 'min-uppercase': 1 })).toEqual(['Sally eats sweets on sundays']);
    expect(versions({ 'min-uppercase': 3 })).toEqual(['SALLY eats sweets on sundays']);
    expect(versions({ initials: 1 }, SEVERAL)).toEqual(['S eats sweets on sundays', 'sally E sweets on sundays', 'sally eats S on sundays', 'sally eats sweets O sundays', 'sally eats sweets on S'].sort());
    // Three of five words as initials: every way of choosing them.
    const three = versions({ initials: 3 }, SEVERAL);
    expect(three).toHaveLength(10);
    for (const version of three) expect(version.split(' ').filter((word) => /^[A-Z]$/.test(word)), version).toHaveLength(3);
    expect(versions({ 'two-letter': 1 }, SEVERAL)).toEqual(['sally eats ss on sundays', 'sally eats sweets on ss', 'sally es sweets on sundays', 'sy eats sweets on sundays'].sort());
    expect(versions({ 'two-letter': 3 }, SEVERAL)).toEqual(['sally es ss on ss', 'sy eats ss on ss', 'sy es ss on sundays', 'sy es sweets on ss'].sort());
    // Options that choose among drawn words change nothing in a sentence of your own.
    const noChange: Record<string, FlagValue>[] = [{ 'ease-swaps': true }, { 'avoid-pinky': false }, { comfort: 'strict' }];
    for (const unchanged of noChange) expect(versions(unchanged)).toEqual([LOWERCASE]);
    // Fewer versions than the 20 asked for is said, with how many the run found (all ten, or one fewer on an unlucky run).
    const auto = json([...ofSentence({ separator: 'auto' }), '-q'], typed);
    expect(auto.suggestions.length).toBeLessThanOrEqual(10);
    expect(auto.warnings).toEqual([`Only ${auto.suggestions.length} different versions fit; add twists or initials for more variety.`]);
  });

  test('a number goes in front of the sentence and into its hint, and glue attaches it to the first word', { tag: '@feature:tep-cli' }, () => {
    const numbered = json([...ofSentence({ number: true }), '-q'], typed).suggestions;
    expect(numbered.length).toBeGreaterThan(0);
    for (const s of numbered) {
      expect(s.password).toMatch(/^\d+ sally eats sweets on sundays$/);
      expect(s.hint).toBe(`${s.password.split(' ')[0]} ${SENTENCE}`);
    }
    const glued = json([...ofSentence({ number: true, glue: true }), '-q'], typed).suggestions;
    expect(glued.length).toBeGreaterThan(0);
    for (const s of glued) {
      expect(s.password).toMatch(/^\d+sally eats sweets on sundays$/);
      expect(s.hint).toMatch(/^\d+ Sally eats sweets on Sundays$/);
    }
  });

  test('a sentence under the minimum length is padded with a word and a tag that tells its length', { tag: '@feature:tep-cli' }, () => {
    const padded = (lengthTag: string) => json([...ofSentence({ 'min-length': 40, 'max-length': 60, 'length-tag': lengthTag }), '-q'], typed).suggestions.map((s) => s.password);
    const total = padded('total');
    expect(total.length).toBeGreaterThan(1);
    for (const password of total) {
      expect(password).toMatch(/^sally eats sweets on sundays [a-z]+[^a-z0-9 ]40$/);
      expect(password).toHaveLength(40);
    }
    for (const password of padded('factor')) expect(password).toMatch(/^sally eats sweets on sundays [a-z]+[^a-z0-9 ]@2$/);
    for (const password of padded('none')) expect(password).toMatch(/^sally eats sweets on sundays [a-z]+ \d+$/);
    for (const password of [...padded('factor'), ...padded('none')]) expect(password.length, password).toBeGreaterThanOrEqual(40);
  });

  test('with the default settings a sentence of your own is fitted to the rules, and its hint keeps your words', { tag: '@feature:tep-cli' }, () => {
    // Blank lines and the spaces around the sentence are not part of it.
    const report = json(['g', '--sentence', '-', '-n', '20', '-q'], { input: `\n\n  ${SENTENCE}  \n\n` });
    expect(report.mode).toBe('sentence');
    expect(report.suggestions).toHaveLength(20);
    expect(breakers(report.suggestions.map((s) => s.password), TYPICAL)).toEqual([]);
    for (const s of report.suggestions) expect(s.hint).toMatch(/^\d+ Sally eats sweets on Sundays$/);
    // A last line without its newline is a line all the same.
    expect(run(ofSentence({}, ['-q']), { input: SENTENCE }).stdout).toBe(`${LOWERCASE}\n`);
  });

  test('a sentence that cannot be used is refused with exit code 2: none, two lines, no letters, too long', { tag: '@feature:tep-cli' }, () => {
    const refused = (input: string, stderr: string) => expect({ input, ...run(['g', '--sentence', '-'], { input }) }).toEqual({ input, code: EXIT.usage, stdout: '', stderr });
    const nothing = gError('--sentence - found nothing on stdin.', 'Pipe a sentence in (tep g --sentence - < sentence.txt), or run at a terminal to type it.');
    refused('', nothing);
    refused('  \n\n', nothing);
    refused('a b c\nd e f\n', gError('--sentence - found 2 lines on stdin; it takes one sentence, on one line.'));
    refused(
      '!!! ???\n',
      gError(
        '--sentence -: the sentence on stdin cannot be used. It has no words made of the letters a-z or digits, which are what the keyboard model types (accents are fine), such as "Sally eats sweets on Sundays".',
      ),
    );
    refused(`${'word '.repeat(103)}\n`, gError('--sentence -: the sentence on stdin exceeds 512 characters. Use a shorter sentence.'));
  });

  test('a sentence that cannot be made to fit the rules stops with exit code 3 and the changes that would fit it', { tag: '@feature:tep-cli' }, () => {
    expectRefused(
      EXIT.contradiction,
      [
        [
          ofSentence({ 'min-length': 40, 'max-length': 60, padding: false }),
          text(
            'tep g: error: your sentence cannot be made to fit these rules, so no passwords were made:',
            '  Your sentence makes 28 characters, under the 40 minimum. Add a few words or lower the minimum.',
            '  Any one of these makes passwords:',
            '    Turn padding on (--padding).',
            '    Lower the minimum length to 28 (--min-length).',
          ),
        ],
      ],
      typed,
    );
  });

  test('at a terminal the sentence is asked for and not shown as it is typed, and Ctrl+C stops with exit code 130', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    const t = terminal(ofSentence({}, ['--format', 'plain']), { cwd });
    expect(await t.question()).toBe('Your sentence (not shown as you type)');
    t.send(`${SENTENCE}${ENTER}`);
    expect(await t.exit(), t.text()).toBe(EXIT.ok);
    expect(t.text()).not.toContain(SENTENCE);
    expect(t.text()).not.toContain('Sally');
    expect(linesOf(t.text()).slice(-3)).toEqual([LOWERCASE, `tep g: note: Config: none (no tep.yml in ${cwd})`, `tep g: warning: ${ONE_VERSION}`]);

    const stopped = terminal(['g', '--sentence', '-']);
    expect(await stopped.question()).toBe('Your sentence (not shown as you type)');
    stopped.send(CTRL_C);
    expect(await stopped.exit(), stopped.text()).toBe(EXIT.interrupted);
    expect(linesOf(stopped.text()).at(-1)).toBe('tep g: cancelled; no passwords were made.');
  });

  test('the same sentence and settings give the same versions with the same figures, run after run', { tag: '@feature:tep-cli' }, () => {
    /** Every password of the runs with its figures, each checked against the same password of an earlier run. */
    const gathered = (reports: Report[]) => {
      const seen = new Map<string, Entry>();
      for (const s of reports.flatMap((report) => report.suggestions)) {
        expect(seen.get(s.password) ?? s).toEqual(s);
        seen.set(s.password, s);
      }
      return seen;
    };
    const runsOf = (changes: Record<string, FlagValue>) => Array.from({ length: SEVERAL }, () => json([...ofSentence(changes), '-q'], typed));

    // Three of the five words as initials: ten versions, the same ten whatever the run, each with the same figures.
    const ten = gathered(runsOf({ initials: 3 }));
    expect(ten.size).toBe(10);
    expect(new Set([...ten.values()].map((s) => s.hint))).toEqual(new Set([SENTENCE]));

    // More versions than a run shows: each run draws its own, every one obeys the rules, and one found twice reads the same twice.
    const reports = runsOf({ 'min-uppercase': 1, 'min-digits': 1, 'min-symbols': 1, number: true, swaps: 2, separator: 'auto', shrink: 'vowels' });
    for (const report of reports) {
      expect(report.suggestions).toHaveLength(20);
      expect(breakers(report.suggestions.map((s) => s.password), TYPICAL)).toEqual([]);
      for (const s of report.suggestions) expect(s.hint).toMatch(/^\d+ Sally eats sweets on Sundays$/);
    }
    expect(gathered(reports).size).toBeGreaterThan(20);
  });

  test('the readings tep g prints are the ones the library gives for the same password, hint and typing mode', { tag: ['@feature:tep-cli', '@feature:library'] }, () => {
    const reports = [
      json(['g', '-n', '20', '-q']),
      json(['g', '-n', '20', '-q', '--typing-mode', 'quick']),
      json(['g', '-n', '20', '-q', '--typing-mode', 'two-finger', '--site', 'short-max-16']),
      json(['g', '-n', '20', '-q', '--typing-mode', 'one-handed', '--sentence', '-'], typed),
    ];
    for (const report of reports) {
      expect(report.suggestions).toHaveLength(20);
      for (const s of report.suggestions) {
        const readings = lib.scorePassword(s.password, s.hint, report.typingMode);
        expect(s.readings, s.password).toEqual({ strength: readings.strength.text, raw: readings.raw.text, difficulty: readings.difficulty.text, memorability: readings.memorability.text });
        expect([Math.round(s.strength), Math.round(s.raw), s.difficulty, s.memorability].map(String)).toEqual([readings.strength.value, readings.raw.value, readings.difficulty.value, readings.memorability.value]);
        expect(DIFFICULTY_LABELS[readings.difficulty.level!]).toBe(s.difficultyLabel);
      }
    }
  });
});

// ------------------------------------------------------------ tep g: config files

const TOP_LEVEL_KEYS = 'The keys there are: version, app-mode, typing-mode, site, rules, options, sentence, swaps, output.';
const QUOTE_IT = 'Symbols such as ! & * # { } [ ] , : have a meaning in YAML; put a value that has them in double quotes, as in';
/** A config for a bank: two fingers, a short maximum, three passwords, strongest first. */
const BANK = text('version: 2', 'typing-mode: two-finger', 'site: short-max-16', 'output:', '  count: 3', '  sort: strength');

/** What tep g, or tep config, says of a config file that is not valid: each problem with its line number, and the line itself under it. */
function invalid(file: string, content: string, problems: [line: number, problem: string][], who = 'tep g'): string {
  const lines = content.split('\n');
  return text(
    `${who}: error: ${file} is not a valid tep config (${problems.length} problem${problems.length === 1 ? '' : 's'}):`,
    ...problems.flatMap(([line, problem]) => [`  ${file}:${line}: ${problem}`, `      ${String(line).padStart(3)} | ${lines[line - 1] ?? ''}`]),
  );
}

/** A tag YAML has for a value that is not plain (a set, an ordered map), as tep refuses it. */
const noTag = (tag: string, key: string) => `Unresolved tag: tag:yaml.org,2002:${tag}: a value starting with "!" is read as a YAML tag, not as text. ${QUOTE_IT} ${key}: "...".`;

/** Files with a pair that has no key or no value, a key that is no name, or a value that is not plain: the problems of each, by line. */
const HALF_WRITTEN: [content: string, problems: [line: number, problem: string][]][] = [
  ['version: 2\n- a\n', [[2, 'Implicit keys need to be on a single line'], [2, 'Unexpected block-seq-ind on same line with key'], [2, 'Implicit map keys need to be followed by map values']]],
  ['version: 2\noptions:\n  separator: ?\n', [[3, `Nested mappings are not allowed in compact mappings. ${QUOTE_IT} separator: ";".`]]],
  ['? a\n', [[1, `unknown key "a" in the top level. Did you mean app-mode? ${TOP_LEVEL_KEYS}`]]],
  ['version: 2\nrules: {max-length}\n', [[2, 'rules.max-length must be a whole number from 1 to 128; found null.']]],
  ['version: 2\nrules: !!set {a, b}\n', [[2, noTag('set', 'rules')]]],
  ['version: 2\nswaps:\n  off: [a>@, ? ]\n', [[3, 'swaps.off entry 2 must be a built-in swap written "from>to", such as "a>@"; found a map.']]],
  ['version: 2\nrules: !!omap [a: 1]\n', [[2, noTag('omap', 'rules')]]],
  ['version: 2\n[a]: 1\n', [[2, 'a key must be a name, not a list, a map or a tagged value']]],
];

/** tep g refuses each file with exit code 4, and says exactly these problems of it. */
function expectInvalid(files: [content: string, problems: [line: number, problem: string][]][]) {
  const cwd = tmp();
  files.forEach(([content, problems], i) => {
    const file = `config-${i + 1}.yml`;
    fs.writeFileSync(path.join(cwd, file), content);
    expect({ content, ...run(['g', '-c', file], { cwd }) }).toEqual({ content, code: EXIT.config, stdout: '', stderr: invalid(file, content, problems) });
  });
}

/** The fenced blocks of one language in a markdown file. */
function fenced(file: string, language: string): string[] {
  return [...fs.readFileSync(file, 'utf8').matchAll(new RegExp(`^\`\`\`${language}\\n([\\s\\S]*?)^\`\`\`$`, 'gm'))].map((m) => m[1]!);
}

test.describe('tep g: config files', () => {
  test('tep g reads ./tep.yml when there is one, and says so on stderr, in the table and in the JSON', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'tep.yml': BANK });
    const r = run(['g'], { cwd });
    expect(r.code).toBe(EXIT.ok);
    expect(linesOf(r.stdout)).toHaveLength(3);
    expect(breakers(linesOf(r.stdout), SITES['short-max-16']!)).toEqual([]);
    expect(linesOf(r.stderr).slice(0, 5)).toEqual([
      `tep g: note: Config: tep.yml (${cwd}/tep.yml)`,
      OUT_OF_REACH('Everyday (40 bits)', '30.4'),
      "    strength target: Everyday (40 bits) (from the two-finger typing mode's preset, chosen by tep.yml line 2 (typing-mode))",
      '    maximum length: 16 (from the short-max-16 site preset, chosen by tep.yml line 3 (site))',
      "    Fix: Lower the target (--strength, or options.strength in tep.yml); the maximum length of 16 is the site's own rule, so a longer password would be refused.",
    ]);

    const report = json(['g'], { cwd });
    expect({ ...report, warnings: [], suggestions: [] }).toEqual({
      mode: 'generated',
      typingMode: 'two-finger',
      separators: [...'#$%&*'],
      sort: 'strength',
      config: { file: 'tep.yml', path: path.join(cwd, 'tep.yml'), why: null },
      warnings: [],
      suggestions: [],
    });
    expect(report.suggestions).toHaveLength(3);
    expect(outOfOrder(report.suggestions, 'strength')).toEqual([]);
    expect(linesOf(run(['g', '--format', 'table'], { cwd }).stdout)[0]).toBe(`Config: tep.yml (${cwd}/tep.yml)`);
  });

  test('a flag wins over the config file, the file wins over the defaults, and --no-config reads no file', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'tep.yml': BANK });
    expect(linesOf(run(['g', '-n', '2', '-q'], { cwd }).stdout)).toHaveLength(2);
    expect(json(['g', '--sort', 'memorability', '-q'], { cwd }).sort).toBe('memorability');

    // The site from the flag, the typing mode and the count still from the file.
    const typical = json(['g', '--site', 'typical-site', '-q'], { cwd });
    expect({ typingMode: typical.typingMode, separators: typical.separators, count: typical.suggestions.length }).toEqual({ typingMode: 'two-finger', separators: [' '], count: 3 });
    expect(breakers(typical.suggestions.map((s) => s.password), TYPICAL)).toEqual([]);
    const longer = json(['g', '--max-length', '12', '--min-length', '10', '-n', '10', '-q'], { cwd });
    expect(breakers(longer.suggestions.map((s) => s.password), { ...SITES['short-max-16']!, min: 10, max: 12 })).toEqual([]);

    const unread = json(['g', '--no-config'], { cwd });
    expect({ ...unread, warnings: [], suggestions: [] }).toEqual({
      mode: 'generated',
      typingMode: 'ten-finger',
      separators: [...DEFAULT_SEPARATORS],
      sort: 'difficulty',
      config: { file: null, path: null, why: '--no-config' },
      warnings: [],
      suggestions: [],
    });
    expect(unread.suggestions).toHaveLength(1);
  });

  test('-c names the config file to read in place of ./tep.yml, by a relative or an absolute path', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'tep.yml': BANK, 'other.yml': text('version: 2', 'typing-mode: one-handed', 'output:', '  count: 2') });
    const other = path.join(cwd, 'other.yml');
    for (const args of [['g', '-c', 'other.yml'], ['g', '--config', 'other.yml'], ['g', '--config=other.yml']]) {
      const named = json(args, { cwd });
      expect({ args, config: named.config, typingMode: named.typingMode, sort: named.sort, count: named.suggestions.length }).toEqual({
        args,
        config: { file: 'other.yml', path: other, why: null },
        typingMode: 'one-handed',
        sort: 'difficulty',
        count: 2,
      });
    }
    expect(linesOf(run(['g', '-c', 'other.yml'], { cwd }).stderr)[0]).toBe(`tep g: note: Config: other.yml (${other})`);
    // From another directory, by its whole path.
    expect(json(['g', '-c', other]).config).toEqual({ file: other, path: other, why: null });
  });

  test('a typing mode given as a flag brings its own options in place of the options of the file', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'tep.yml': text('version: 2', 'typing-mode: two-finger', 'options:', '  separator: ";"') });
    expect(json(['g'], { cwd }).separators).toEqual([';']);
    expect(json(['g', '--typing-mode', 'two-finger'], { cwd }).separators).toEqual([' ']);
    expect(json(['g', '--typing-mode', 'quick'], { cwd }).separators).toEqual([' ']);
    // An option flag, though, is laid over the file's options.
    expect(json(['g', '--separator', 'none'], { cwd }).separators).toEqual(['']);
  });

  test('a version 1 file, which calls the typing mode "mode", still reads', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'old.yml': text('version: 1', 'mode: quick', 'rules:', '  max-length: 20') });
    const report = json(['g', '-c', 'old.yml', '-n', '10', '-q'], { cwd });
    expect(report.typingMode).toBe('quick');
    expect(report.suggestions.length).toBeGreaterThan(0);
    expect(breakers(report.suggestions.map((s) => s.password), { ...TYPICAL, max: 20 })).toEqual([]);
    expect(linesOf(run(['g', '-c', 'old.yml'], { cwd }).stderr)[0]).toBe(`tep g: note: Config: old.yml (${cwd}/old.yml)`);
  });

  test('the config files shown in the documentation and in tep help config are accepted as written', { tag: '@feature:tep-cli' }, () => {
    const [documented] = fenced(path.join(REPO, 'docs', 'cli', '30-config.md'), 'yaml');
    expect(documented).toContain('version: 2');
    const helped = /by hand[^\n]*\n[^\n]*:\n((?: {2}[^\n]*\n)+)/.exec(HELP_CONFIG)![1]!.replace(/^ {2}/gm, '');
    expect(helped.split('\n')[0]).toBe('version: 2');
    const cwd = withFiles(tmp(), { 'documented.yml': documented!, 'helped.yml': helped });

    const fromDocs = json(['g', '-c', 'documented.yml', '-q'], { cwd });
    expect({ typingMode: fromDocs.typingMode, sort: fromDocs.sort, count: fromDocs.suggestions.length }).toEqual({ typingMode: 'two-finger', sort: 'strength', count: 3 });
    expect(breakers(fromDocs.suggestions.map((s) => s.password), { ...TYPICAL, allowed: '!@#$%' })).toEqual([]);

    const fromHelp = json(['g', '-c', 'helped.yml', '-q'], { cwd });
    expect({ typingMode: fromHelp.typingMode, count: fromHelp.suggestions.length }).toEqual({ typingMode: 'two-finger', count: 3 });
    expect(breakers(fromHelp.suggestions.map((s) => s.password), { ...TYPICAL, allowed: '!@#$%' })).toEqual([]);
  });

  test('every section of the file is taken: the preset options, sentence fitting, swaps, empty sections, Windows line ends', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), {
      'preset.yml': text('version: 2', 'app-mode: sentences', 'typing-mode: one-handed', 'options: preset'),
      'swaps.yml': text('version: 2', 'swaps:', '  off: ["o>0"]', '  custom:', '    - { from: tion, to: shn }'),
      'empty.yml': text('# mine', 'version: 2   # the version', '', 'rules:', 'options:'),
      'crlf.yml': 'version: 2\r\ntyping-mode: quick\r\noutput:\r\n  count: 2\r\n',
    });
    for (const [file, typingMode, count] of [['preset.yml', 'one-handed', 1], ['swaps.yml', 'ten-finger', 1], ['empty.yml', 'ten-finger', 1], ['crlf.yml', 'quick', 2]] as const) {
      const report = json(['g', '-c', file, '-q'], { cwd });
      expect({ file, typingMode: report.typingMode, count: report.suggestions.length }).toEqual({ file, typingMode, count });
      expect(breakers(report.suggestions.map((s) => s.password), TYPICAL), file).toEqual([]);
    }
    // The sentence section fits a sentence the way its flags do.
    withFiles(cwd, { 'sentence.yml': text('version: 2', 'rules:', '  min-uppercase: 0', '  min-digits: 0', '  min-symbols: 0', 'options:', '  number: false', '  swaps: 0', '  ease-swaps: false', '  separator: space', 'sentence:', '  shrink: ends', '  small-initials: false') });
    expect(run(['g', '-c', 'sentence.yml', '--sentence', '-', '-q'], { cwd, ...typed }).stdout).toBe('sally eats ss on ss\n');
  });

  test('a config file that cannot be read stops with exit code 4: missing, a directory, empty, too big', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'empty.yml': '', 'comments.yml': '# nothing but a comment\n', 'big.yml': `version: 2\n${'#'.repeat(70_000 - 12)}\n` });
    fs.mkdirSync(path.join(cwd, 'sub'));
    const empty = (file: string) => gError(`${file} is empty.`, `A tep config starts with "version: 2". Run tep config to write one, or delete ${file}.`);
    expectRefused(
      EXIT.config,
      [
        [['g', '-c', 'missing.yml'], gError('missing.yml does not exist.', 'Check the path, or run "tep config missing.yml" to write it.')],
        [['g', '-c', 'sub'], gError('sub is a directory, not a config file.', 'Name the file itself, as in -c sub/tep.yml.')],
        [['g', '-c', 'empty.yml'], empty('empty.yml')],
        [['g', '-c', 'comments.yml'], empty('comments.yml')],
        [['g', '-c', 'big.yml'], gError('big.yml is 68 KB, too big to be a tep config (they are a few hundred bytes).', 'Check that this is the file you meant.')],
      ],
      { cwd },
    );
    // The same for the ./tep.yml that tep g reads unasked.
    expectRefused(EXIT.config, [[['g'], empty('tep.yml')]], { cwd: withFiles(tmp(), { 'tep.yml': '' }) });
  });

  test('a config file without read permission stops with exit code 4 and how to check it', { tag: '@feature:tep-cli' }, () => {
    test.skip(process.getuid?.() === 0, 'root reads any file');
    const cwd = withFiles(tmp(), { 'locked.yml': BANK });
    fs.chmodSync(path.join(cwd, 'locked.yml'), 0o000);
    expectRefused(EXIT.config, [[['g', '-c', 'locked.yml'], gError('locked.yml cannot be read: permission denied.', 'Check its permissions (ls -l locked.yml).')]], { cwd });
  });

  test('a file with no version, a newer version, or the other version\'s name for the typing mode is not valid', { tag: '@feature:tep-cli' }, () => {
    expectInvalid([
      ['typing-mode: quick\n', [[1, 'the file has no version. Add "version: 2" as its first line.']]],
      ['version: 3\n', [[1, 'version 3 was written by a newer tep; this one reads versions 1 and 2. Upgrade tep, or run tep config to write a version 2 file.']]],
      ['version: two\n', [[1, 'version must be 1 or 2; found the text "two".']]],
      ['version: 1\ntyping-mode: quick\n', [[2, '"typing-mode" is a version 2 key, and this configuration is version 1, where the typing mode is "mode". Write "version: 2" to use it.']]],
      ['version: 2\nmode: quick\n', [[2, '"mode" is version 1\'s name for the typing mode; version 2 calls it typing-mode.']]],
    ]);
  });

  test('a file that is not a map of the known keys is not valid: broken YAML, a list, unknown or repeated keys, wrong shapes', { tag: '@feature:tep-cli' }, () => {
    const aMap = 'the file must be a map of keys (version: 2, typing-mode: ..., rules: ...)';
    expectInvalid([
      ['version: 2\nrules: [\n', [[3, 'Flow sequence in block collection must be sufficiently indented and end with a ]']]],
      ['- a\n- b\n', [[1, `${aMap}, not a list`]]],
      ['hello\n', [[1, `${aMap}, not the text "hello"`]]],
      [
        'version: 2\ntyping-mod: quick\nrules:\n  max-lenght: 20\n',
        [
          [2, `unknown key "typing-mod" in the top level. Did you mean typing-mode? ${TOP_LEVEL_KEYS}`],
          [4, 'unknown key "max-lenght" in rules. Did you mean max-length? The keys there are: min-length, max-length, min-uppercase, min-lowercase, min-digits, min-symbols, symbols, spaces.'],
        ],
      ],
      ['version: 2\ncolour: blue\n', [[2, `unknown key "colour" in the top level. ${TOP_LEVEL_KEYS}`]]],
      ['version: 2\nswaps:\n  nope: 1\n', [[3, 'unknown key "nope" in swaps. The keys there are: off, custom.']]],
      ['version: 2\nrules: 5\n', [[2, 'rules must be a map of keys; found 5.']]],
      ['version: 2\nrules:\n  - a\n', [[3, 'rules must be a map of keys; found a list.']]],
      ['version: 2\noptions: fancy\n', [[2, 'options must be "preset" (the typing mode\'s own options) or a map of option values; found the text "fancy".']]],
      ['version: 2\noutput: 3\n', [[2, 'output must be a map of keys; found 3.']]],
      ['version: 2\nrules:\n  max-length: 20\n  max-length: 22\n', [[4, 'a key appears twice in the same section; keep one']]],
    ]);
  });

  test('a pair with no key or no value, a key that is no name, a set or an ordered map is not valid: each is named with its line', { tag: '@feature:tep-cli' }, () => {
    expectInvalid(HALF_WRITTEN);
  });

  test('a file with tens of thousands of problems is refused the same way: exit code 4, each problem listed, a long line quoted cut short', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), { 'lines.yml': `version: 2\nrules: "${'x\n'.repeat(30_000)}"\n`, 'keys.yml': `version: 2\nrules: {${'a,'.repeat(20_000)}}\n` });

    // A problem on each of 30,000 lines.
    const lines = run(['g', '-c', 'lines.yml'], { cwd });
    expect({ code: lines.code, stdout: lines.stdout }).toEqual({ code: EXIT.config, stdout: '' });
    const said = linesOf(lines.stderr);
    expect(said.slice(0, 5)).toEqual([
      'tep g: error: lines.yml is not a valid tep config (60001 problems):',
      `  lines.yml:2: Missing closing "quote. ${QUOTE_IT} rules: "...".`,
      '        2 | rules: "x',
      '  lines.yml:3: Implicit map keys need to be followed by map values',
      '        3 | x',
    ]);
    expect(said).toHaveLength(1 + 2 * 60_001);

    // 19,999 problems on one line of 40,000 characters: the line is quoted under each, cut to 200 characters.
    const keys = run(['g', '-c', 'keys.yml'], { cwd });
    expect({ code: keys.code, stdout: keys.stdout }).toEqual({ code: EXIT.config, stdout: '' });
    const [title, ...problems] = linesOf(keys.stderr);
    expect(title).toBe('tep g: error: keys.yml is not a valid tep config (19999 problems):');
    expect(problems).toHaveLength(2 * 19_999);
    expect([...new Set(problems)]).toEqual(['  keys.yml:2: a key appears twice in the same section; keep one', `        2 | rules: {${'a,'.repeat(94)}a...`]);
  });

  test('a symbol that YAML reads its own way is explained, with the quotes that fix it', { tag: '@feature:tep-cli' }, () => {
    const noAlias = 'is a YAML alias, and aliases are not supported in a tep config. Write the value itself.';
    expectInvalid([
      [
        'version: 2\nrules: &r\n  max-length: 20\nsentence: *r\n',
        [
          [2, '"&r" is a YAML anchor, and anchors are not supported in a tep config. Take it out.'],
          [4, `"*r" ${noAlias} ${QUOTE_IT} sentence: "...".`],
        ],
      ],
      ['version: 2\nrules:\n  symbols: !@#\n', [[3, `Unresolved tag: !@#: a value starting with "!" is read as a YAML tag, not as text. ${QUOTE_IT} symbols: "!@#$%".`]]],
      ['version: 2\nrules:\n  symbols: *&^\n', [[3, `"*&^" ${noAlias} ${QUOTE_IT} symbols: "!@#$%".`]]],
      [
        'version: 2\noptions:\n  separator: #\n',
        [[3, `options.separator must be auto, space, none, or one symbol such as ";"; found null. A "#" after a space starts a comment in YAML, so the value was read as nothing. ${QUOTE_IT} options.separator: ";".`]],
      ],
    ]);
  });

  test('every value that is not valid is reported at once, each with its line', { tag: '@feature:tep-cli' }, () => {
    const notASymbol = 'the letter "a" is not a symbol; letters and digits are always allowed, so list only symbols.';
    expectInvalid([
      [
        text(
          'version: 2',
          'typing-mode: three-finger',
          'site: nowhere',
          'app-mode: words',
          'rules:',
          '  min-digits: 9',
          '  max-length: lots',
          '  spaces: maybe',
          '  symbols: abc',
          'options:',
          '  strength: huge',
          '  comfort: easy',
          '  separator: ab',
          'sentence:',
          '  shrink: nope',
          '  target-length: 999',
          'output:',
          '  count: 99',
          '  sort: random',
        ),
        [
          [2, 'typing-mode: "three-finger" is not a typing mode. The typing modes are: two-finger, ten-finger, one-handed, quick (or minimal-quick). Did you mean ten-finger?'],
          [3, 'site: "nowhere" is not a site preset. The site presets are: typical-site, no-spaces, no-symbols, short-max-16, 8-20-few-symbols, nist-passphrase.'],
          [4, 'app-mode: "words" is not an app mode. The app modes are: sentences.'],
          [6, 'rules.min-digits must be from 0 to 4; found 9.'],
          [7, 'rules.max-length must be a whole number from 1 to 128; found "lots".'],
          [8, 'rules.spaces must be true or false; found "maybe".'],
          [9, `rules.symbols cannot include the letter "a": ${notASymbol}`],
          [11, 'options.strength must be minimal, everyday, strong, very-strong, master-password, or a number of bits from 0 to 256; found "huge".'],
          [12, 'options.comfort must be one of strict, balanced, relaxed; found "easy".'],
          [13, 'options.separator must be auto, space, none, or one symbol such as ";"; found "ab".'],
          [15, 'sentence.shrink must be one of none, vowels, ends; found "nope". Did you mean none?'],
          [16, 'sentence.target-length must be none or a whole number from 1 to 128; found 999.'],
          [18, 'output.count must be from 1 to 20; found 99.'],
          [19, 'output.sort must be one of memorability, difficulty, strength; found "random".'],
        ],
      ],
    ]);
  });

  test('a contradiction in a config file stops with exit code 3 and names the lines of the file', { tag: '@feature:tep-cli' }, () => {
    const cwd = withFiles(tmp(), {
      'lengths.yml': text('version: 2', 'rules:', '  min-length: 30', '  max-length: 20'),
      'bank.yml': text('version: 2', 'typing-mode: two-finger', 'site: short-max-16', 'rules:', '  max-length: 24'),
      'separator.yml': text('version: 2', 'site: no-symbols', 'options:', '  separator: ";"'),
    });
    expectRefused(
      EXIT.contradiction,
      [
        [
          ['g', '-c', 'lengths.yml'],
          text(
            CONTRADICTION,
            '  The minimum length (30) is above the maximum length (20).',
            '       minimum length: 30 (from lengths.yml line 3 (rules.min-length))',
            '       maximum length: 20 (from lengths.yml line 4 (rules.max-length))',
            '       Fix: Lower the minimum length to 20 or less (rules.min-length in lengths.yml (line 3)), or raise the maximum length to 30 or more (rules.max-length in lengths.yml (line 4)).',
          ),
        ],
        [
          // A flag against a line of the file: each is named as what it is.
          ['g', '-c', 'bank.yml', '--min-length', '30'],
          text(
            CONTRADICTION,
            '  The minimum length (30) is above the maximum length (24).',
            '       minimum length: 30 (from --min-length)',
            '       maximum length: 24 (from bank.yml line 5 (rules.max-length))',
            '       Fix: Lower the minimum length to 24 or less (--min-length), or raise the maximum length to 30 or more (rules.max-length in bank.yml (line 5)).',
          ),
        ],
        [
          ['g', '-c', 'separator.yml'],
          text(
            CONTRADICTION,
            '  The separator is ";", which is not one of the allowed symbols (none are allowed).',
            '       separator: ";" (from separator.yml line 4 (options.separator))',
            '       allowed symbols: none (from the no-symbols site preset, chosen by separator.yml line 2 (site))',
            '       Fix: Set the separator to auto, which always picks one the rules allow (options.separator in separator.yml (line 4)), or allow ";" (--symbols, or rules.symbols in separator.yml).',
          ),
        ],
      ],
      { cwd },
    );
  });
});

// ------------------------------------------------------------ tep g --copy

/** A stand-in for a clipboard tool: it keeps what it is given on stdin, and its arguments, beside itself. */
function clipboardTool(bin: string, name: string, then = 'exit 0') {
  const file = path.join(bin, name);
  fs.writeFileSync(file, text('#!/bin/sh', `for a in "$@"; do printf '%s\\n' "$a"; done > '${file}.args'`, `/bin/cat > '${file}.in'`, then), { mode: 0o755 });
  return {
    ran: () => fs.existsSync(`${file}.in`),
    received: () => fs.readFileSync(`${file}.in`, 'utf8'),
    args: () => linesOf(fs.readFileSync(`${file}.args`, 'utf8')),
  };
}

const NO_CLIPBOARD = '--copy found no clipboard tool, so nothing was copied.';
const GET_A_TOOL = 'Install wl-clipboard (Wayland) or xclip (X11), or leave out --copy and pipe instead: tep g | wl-copy';
const LINUX_TOOLS = 'the clipboard tools here are those of Linux';

test.describe('tep g --copy', () => {
  test('--copy puts the first password, and nothing else, on the clipboard and says which tool took it', { tag: '@feature:tep-cli' }, () => {
    test.skip(process.platform !== 'linux', LINUX_TOOLS);
    const bin = tmp('bin');
    const tool = clipboardTool(bin, 'wl-copy');
    const env = { PATH: bin, WAYLAND_DISPLAY: 'wayland-0' };
    const r = run(['g', '--copy', '-n', '3'], { env });
    expect(r.code).toBe(EXIT.ok);
    const passwords = linesOf(r.stdout);
    expect(passwords).toHaveLength(3);
    expect(tool.received()).toBe(passwords[0]);
    expect(tool.args()).toEqual([]);
    expect(linesOf(r.stderr).at(-1)).toBe('tep g: copied password 1 to the clipboard (wl-copy).');

    const quiet = run(['g', '--copy', '-q'], { env });
    expect({ code: quiet.code, stderr: quiet.stderr }).toEqual({ code: EXIT.ok, stderr: '' });
    expect(tool.received()).toBe(linesOf(quiet.stdout)[0]);
  });

  test('--copy uses the tool of the session: wl-copy on Wayland, xclip or xsel on X11, clip.exe on WSL', { tag: '@feature:tep-cli' }, () => {
    test.skip(process.platform !== 'linux', LINUX_TOOLS);
    const session = (env: Record<string, string>, installed: string[]) => {
      const bin = tmp('bin');
      const tools = Object.fromEntries(installed.map((name) => [name, clipboardTool(bin, name)]));
      const r = run(['g', '--copy'], { env: { PATH: bin, ...env } });
      const used = installed.filter((name) => tools[name]!.ran());
      return { code: r.code, said: linesOf(r.stderr).at(-1), used, args: used.map((name) => tools[name]!.args()), copied: used.map((name) => tools[name]!.received() === linesOf(r.stdout)[0]) };
    };
    const every = ['wl-copy', 'xclip', 'xsel', 'clip.exe'];
    const used = (tool: string, ...args: string[]) => ({ code: EXIT.ok, said: `tep g: copied password 1 to the clipboard (${tool}).`, used: [tool], args: [args], copied: [true] });
    expect(session({ WAYLAND_DISPLAY: 'wayland-0' }, every)).toEqual(used('wl-copy'));
    expect(session({ DISPLAY: ':0' }, every)).toEqual(used('xclip', '-selection', 'clipboard'));
    expect(session({ DISPLAY: ':0' }, ['wl-copy', 'xsel', 'clip.exe'])).toEqual(used('xsel', '--clipboard', '--input'));
    expect(session({ WSL_DISTRO_NAME: 'Ubuntu' }, every)).toEqual(used('clip.exe'));
    // Every session at once: Wayland first, and the next tool when one is not installed.
    const all = { WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0', WSL_DISTRO_NAME: 'Ubuntu' };
    expect(session(all, every)).toEqual(used('wl-copy'));
    expect(session(all, ['xsel', 'clip.exe'])).toEqual(used('xsel', '--clipboard', '--input'));
    expect(session(all, ['clip.exe'])).toEqual(used('clip.exe'));
  });

  test('--copy with no clipboard tool stops with exit code 2 and names the tools it tried', { tag: '@feature:tep-cli' }, () => {
    test.skip(process.platform !== 'linux', LINUX_TOOLS);
    const noDisplay = run(['g', '--copy', '-q']);
    expect({ code: noDisplay.code, stderr: noDisplay.stderr }).toEqual({
      code: EXIT.usage,
      stderr: gError(NO_CLIPBOARD, 'This session has no display (neither WAYLAND_DISPLAY nor DISPLAY is set), so there is no clipboard to copy to.', GET_A_TOOL),
    });
    // The passwords were made and printed before the copy was tried.
    expect(breakers(linesOf(noDisplay.stdout), TYPICAL)).toEqual([]);
    expect(linesOf(noDisplay.stdout)).toHaveLength(1);

    expect(run(['g', '--copy', '-q'], { env: { WAYLAND_DISPLAY: 'wayland-0' } }).stderr).toBe(gError(NO_CLIPBOARD, 'Tried wl-copy (Wayland, package wl-clipboard); none is installed.', GET_A_TOOL));
    const all = run(['g', '--copy', '-q'], { env: { WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0', WSL_DISTRO_NAME: 'Ubuntu' } });
    expect({ code: all.code, stderr: all.stderr }).toEqual({
      code: EXIT.usage,
      stderr: gError(NO_CLIPBOARD, 'Tried wl-copy (Wayland, package wl-clipboard), xclip (X11, package xclip), xsel (X11, package xsel), clip.exe (WSL); none is installed.', GET_A_TOOL),
    });
  });

  test('a clipboard tool that fails stops with exit code 1 and what the tool said', { tag: '@feature:tep-cli' }, () => {
    test.skip(process.platform !== 'linux', LINUX_TOOLS);
    const bin = tmp('bin');
    clipboardTool(bin, 'wl-copy', 'echo "cannot open display" >&2; exit 7');
    const r = run(['g', '--copy', '-q'], { env: { PATH: bin, WAYLAND_DISPLAY: 'wayland-0' } });
    expect({ code: r.code, stderr: r.stderr }).toEqual({ code: EXIT.failed, stderr: gError('--copy: wl-copy failed, so nothing was copied.', 'wl-copy exited with status 7: cannot open display.') });
    expect(linesOf(r.stdout)).toHaveLength(1);
  });
});

// ------------------------------------------------------------ tep config

const configError = (title: string, ...details: string[]) => said('tep config: error', title, ...details);
const ONLY_A_FILE = 'tep config takes a file name and nothing else: tep config bank.yml';
/** The first questions, in order; each opens on the answer of the defaults. */
const FIRST_QUESTIONS = ['How will you type it?', "The site's rules", 'Options', 'Output: 5 passwords at a terminal (1 when piped), easiest to type first'];
const reviewOf = (lines: number) => `Change a line (1-${lines}), s to save, q to quit without saving`;
const SAMPLE = /Sample: \S.* {3}Strength \d+ {2}Raw \d+ {2}Difficulty \d+ {2}Memorability \d+/;
/** The top of every file tep config writes, with the date taken out. */
const WRITTEN_BY = ['# tep config, written by `tep config` on <date>.', '# Run `tep g` in this directory, or `tep g -c <this file>`. Edit it by hand or run `tep config` again.', 'version: 2', 'app-mode: sentences         # sentences'];
const TYPING_MODE_LINE = (mode: string) => `typing-mode: ${mode}     # two-finger | ten-finger | one-handed | quick`;

/** A file tep config wrote, with its date taken out. */
function written(file: string): string {
  const content = fs.readFileSync(file, 'utf8');
  expect(content).toMatch(/^# tep config, written by `tep config` on \d{4}-\d{2}-\d{2}\.\n/);
  return content.replace(/ on \d{4}-\d{2}-\d{2}\.\n/, ' on <date>.\n');
}

test.describe('tep config', () => {
  test('tep config asks questions, so piped it is refused with exit code 2 and writes nothing', { tag: '@feature:tep-cli' }, () => {
    const cwd = tmp();
    const needsATerminal = (file: string) =>
      configError('it asks questions, so it needs a terminal, and stdin is not one.', `Run it in a terminal, or write ${file} by hand: "tep help config" shows the format, and tep g checks it.`);
    expectRefused(
      EXIT.usage,
      [
        [['config'], needsATerminal('tep.yml')],
        [['config', 'bank.yml'], needsATerminal('bank.yml')],
        [['config', 'a.yml', 'b.yml'], configError('it takes one file name; found 2: a.yml b.yml.', 'Write one file at a time: tep config bank.yml')],
        [['config', '--bogus'], configError('unknown flag --bogus.', ONLY_A_FILE)],
        [['config', '--hlep'], configError('unknown flag --hlep. Did you mean --help?', ONLY_A_FILE)],
        [['config', '--help=1'], configError('--help takes no value.', ONLY_A_FILE)],
      ],
      { cwd },
    );
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  test('tep config stops with exit code 4 at a file it could not write, or could not read back', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const bad = 'version: 3\n';
    const cwd = withFiles(tmp(), { 'bad.yml': bad });
    fs.mkdirSync(path.join(cwd, 'folder'));
    const refused = async (file: string) => {
      const t = terminal(['config', file], { cwd });
      const code = await t.exit();
      return { code, said: t.text() };
    };
    expect(await refused('nowhere/x.yml')).toEqual({
      code: EXIT.config,
      said: configError('nowhere/x.yml cannot be written: the directory nowhere does not exist.', 'Make the directory first, or name a file in one that exists.'),
    });
    expect(await refused('folder')).toEqual({ code: EXIT.config, said: configError('folder is a directory, not a config file.', 'Name a file, as in tep config folder/tep.yml') });
    expect(await refused('bad.yml')).toEqual({
      code: EXIT.config,
      said: text(
        'tep config: error: bad.yml is not a valid tep config (1 problem):',
        '  bad.yml:1: version 3 was written by a newer tep; this one reads versions 1 and 2. Upgrade tep, or run tep config to write a version 2 file.',
        '        1 | version: 3',
        '  tep config does not overwrite a file it cannot read: fix bad.yml, or move it aside and run tep config again.',
      ),
    });
    expect(fs.readFileSync(path.join(cwd, 'bad.yml'), 'utf8')).toBe(bad);
    expect(fs.readdirSync(cwd).sort()).toEqual(['bad.yml', 'folder']);
  });

  test('tep config names the same problems and lines in a file with a pair half written or a value that is not plain, and leaves it as it is', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    for (const [i, [content, problems]] of HALF_WRITTEN.entries()) {
      const file = `config-${i + 1}.yml`;
      fs.writeFileSync(path.join(cwd, file), content);
      const t = terminal(['config', file], { cwd });
      expect({ content, code: await t.exit(), said: t.text() }).toEqual({
        content,
        code: EXIT.config,
        said: `${invalid(file, content, problems, 'tep config')}  tep config does not overwrite a file it cannot read: fix ${file}, or move it aside and run tep config again.\n`,
      });
      expect(fs.readFileSync(path.join(cwd, file), 'utf8')).toBe(content);
    }
  });

  test('tep config with every answer as it is offered writes ./tep.yml, and tep g and the library read it', { tag: ['@feature:tep-cli', '@feature:library'] }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    const t = terminal(['config'], { cwd });
    const asked = await walk(t, { [REVIEW]: SAVE });
    expect(await t.exit(), t.text()).toBe(EXIT.ok);
    expect(asked).toEqual([...FIRST_QUESTIONS, reviewOf(5)]);

    const shown = t.text();
    expect(shown).toContain('Writing tep.yml. Ctrl+C stops at any point without writing anything.');
    expect(shown).toContain('Your answers, for tep.yml');
    for (const line of [
      '1  Typing mode  Ten-finger',
      '2  Site rules   Typical site (12-32, A + 1 + #)',
      '3  Options      the Ten-finger preset: strength target Everyday (40 bits)',
      '4  Count        5 at a terminal, 1 when piped',
      '5  Order        Difficulty',
      'Saved tep.yml. Make passwords with: tep g',
    ]) {
      expect(shown).toContain(line);
    }
    expect(shown).toMatch(SAMPLE);

    const file = path.join(cwd, 'tep.yml');
    expect(fs.readdirSync(cwd)).toEqual(['tep.yml']);
    expect(written(file)).toBe(
      text(...WRITTEN_BY, TYPING_MODE_LINE('ten-finger'), '', 'site: typical-site          # 12-32, A + 1 + #', '', 'options: preset             # the Ten-finger options as tep sets them, now and as they change'),
    );
    // The preset options are what a configuration has when it names none, so the library leaves them out.
    expect(lib.configFromYaml(fs.readFileSync(file, 'utf8'))).toEqual({ ok: true, config: { version: 2, 'app-mode': 'sentences', 'typing-mode': 'ten-finger', site: 'typical-site' } });

    const report = json(['g'], { cwd });
    expect({ ...report, warnings: [], suggestions: [] }).toEqual({
      mode: 'generated',
      typingMode: 'ten-finger',
      separators: [...DEFAULT_SEPARATORS],
      sort: 'difficulty',
      config: { file: 'tep.yml', path: file, why: null },
      warnings: [],
      suggestions: [],
    });
    expect(breakers(report.suggestions.map((s) => s.password), TYPICAL)).toEqual([]);
  });

  test('tep config with other answers writes them to the file named, tep g -c makes passwords from it, and the library reads it', { tag: ['@feature:tep-cli', '@feature:library'] }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    const t = terminal(['config', 'bank.yml'], { cwd });
    const asked = await walk(t, {
      'How will you type it?': UP + ENTER, // Ten-finger is offered: the one above is Two-finger
      "The site's rules": DOWN.repeat(3) + ENTER, // the fourth: Short max (16)
      'Output:': DOWN + ENTER, // change them
      'Number of suggestions': UP.repeat(2) + ENTER, // 5 is offered: 3
      Order: DOWN + ENTER, // Difficulty is offered: Strength is next
      [REVIEW]: SAVE,
    });
    expect(await t.exit(), t.text()).toBe(EXIT.ok);
    expect(asked).toEqual([...FIRST_QUESTIONS, 'Number of suggestions', 'Order', reviewOf(5)]);

    const shown = t.text();
    for (const line of [
      'Writing bank.yml. Ctrl+C stops at any point without writing anything.',
      '1  Typing mode  Two-finger',
      '2  Site rules   Short max (16)',
      '4  Count        3',
      '5  Order        Strength',
      'Warning: The strength target, Everyday (40 bits), is out of reach: these rules allow at most 30.4 bits',
      'Saved bank.yml. Make passwords with: tep g -c bank.yml',
    ]) {
      expect(shown).toContain(line);
    }
    expect(shown).toMatch(SAMPLE);

    expect(fs.readdirSync(cwd)).toEqual(['bank.yml']);
    expect(written(path.join(cwd, 'bank.yml'))).toBe(
      text(
        ...WRITTEN_BY,
        TYPING_MODE_LINE('two-finger'),
        '',
        'site: short-max-16          # 8-16, !@#$%&*',
        '',
        'options: preset             # the Two-finger options as tep sets them, now and as they change',
        '',
        'output:',
        '  count: 3',
        '  sort: strength',
      ),
    );
    const report = json(['g', '-c', 'bank.yml', '-q'], { cwd });
    expect({ typingMode: report.typingMode, sort: report.sort, count: report.suggestions.length }).toEqual({ typingMode: 'two-finger', sort: 'strength', count: 3 });
    expect(breakers(report.suggestions.map((s) => s.password), SITES['short-max-16']!)).toEqual([]);
    // The library reads the same file: the output section is the command line's, so the configuration is the rest.
    expect(lib.configFromYaml(fs.readFileSync(path.join(cwd, 'bank.yml'), 'utf8'))).toEqual({ ok: true, config: { version: 2, 'app-mode': 'sentences', 'typing-mode': 'two-finger', site: 'short-max-16' } });
  });

  test('tep config asks each rule and each option one by one when told to, and writes every one of them', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    const t = terminal(['config'], { cwd });
    const asked = await walk(t, {
      "The site's rules": DOWN.repeat(7) + ENTER, // the last: set each rule
      Options: DOWN + ENTER, // set each option
      'Output:': DOWN + ENTER, // change them
      [REVIEW]: SAVE,
    });
    expect(await t.exit(), t.text()).toBe(EXIT.ok);
    expect(asked).toEqual([
      'How will you type it?',
      "The site's rules",
      'Minimum length (1-128)',
      'Maximum length (12-128)',
      'Allowed symbols (type them together, such as !@#$%; leave empty for none)',
      'Spaces',
      'Required uppercase letters',
      'Required digits',
      'Required symbols',
      'Options',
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
      'Output: 5 passwords at a terminal (1 when piped), easiest to type first',
      'Number of suggestions',
      'Order',
      reviewOf(26),
    ]);
    expect(written(path.join(cwd, 'tep.yml'))).toBe(
      text(
        ...WRITTEN_BY,
        TYPING_MODE_LINE('ten-finger'),
        '',
        "rules:                      # the site's rules",
        '  min-length: 12',
        '  max-length: 32',
        '  min-uppercase: 1',
        '  min-lowercase: 0',
        '  min-digits: 1',
        '  min-symbols: 1',
        '  symbols: "!@#$%^&*-_.,?;"',
        '  spaces: true',
        '',
        'options:                    # set one by one; the Ten-finger preset fills in any left out',
        '  strength: everyday',
        '  shortest: false',
        '  comfort: balanced',
        '  avoid-pinky: true',
        '  shift-reach: false',
        '  ease-swaps: true',
        '  separator: auto',
        '  number: true',
        '  swaps: 2',
        '  initials: 0',
        '  two-letter: 0',
        '  made-up: 0',
        '  glue: false',
        '',
        'output:',
        '  count: 5',
        '  sort: difficulty',
      ),
    );
    // Spelled out, the answers are the defaults: tep g plans the same passwords from them.
    const report = json(['g', '--explain', '-q'], { cwd });
    expect(report.suggestions).toHaveLength(5);
    expect(report.plan!.bits).toBeCloseTo(45.994944, 5);
    expect(breakers(report.suggestions.map((s) => s.password), TYPICAL)).toEqual([]);
  });

  test('tep config reads rules pasted from a sign-up form, says how it read them, and writes them', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    const t = terminal(['config', 'shop.yml'], { cwd });
    expect(await t.question()).toBe('How will you type it?');
    t.send(ENTER);
    expect(await t.question()).toBe("The site's rules");
    t.send(DOWN.repeat(6) + ENTER); // the seventh: paste the site's rules
    expect(await t.question()).toBe("Paste the site's rules (one line)");
    t.send(ENTER);
    await t.shows('Paste the rules, or press Ctrl+C to stop.');
    t.send(`8-20 characters, at least one number and one of !@#$%${ENTER}`);
    await t.shows('Read as: 8-20 characters; a digit; a symbol from !@#$%.');
    const asked = await walk(t, { [REVIEW]: SAVE });
    expect(await t.exit(), t.text()).toBe(EXIT.ok);
    expect(asked.slice(0, 2)).toEqual(FIRST_QUESTIONS.slice(2));
    expect(asked.at(-1)).toMatch(/^Change a line \(1-\d+\), s to save, q to quit without saving$/);
    expect(t.text()).toContain('Saved shop.yml. Make passwords with: tep g -c shop.yml');

    const saved = written(path.join(cwd, 'shop.yml'));
    for (const line of ['  min-length: 8', '  max-length: 20', '  min-digits: 1', '  min-symbols: 1', '  symbols: "!@#$%"']) expect(linesOf(saved)).toContain(line);
    expect(saved).not.toContain('site:');
    const report = json(['g', '-c', 'shop.yml', '-n', '10', '-q'], { cwd });
    expect(report.suggestions).toHaveLength(10);
    expect(breakers(report.suggestions.map((s) => s.password), { ...TYPICAL, min: 8, max: 20, allowed: '!@#$%' })).toEqual([]);
  });

  test('tep config opens a file that is there on the review, goes back with Esc, and asks before it overwrites', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const original = `# the bank, by hand\n${BANK}`;
    const cwd = withFiles(tmp(), { 'bank.yml': original });
    const file = path.join(cwd, 'bank.yml');
    const overwrite = 'Overwrite bank.yml? Comments added to it by hand are not kept.';
    const t = terminal(['config', 'bank.yml'], { cwd });

    expect(await t.question()).toBe(reviewOf(5));
    expect(t.text()).toContain('Editing bank.yml: every answer is below, ready to change.');
    for (const line of ['1  Typing mode  Two-finger', '2  Site rules   Short max (16)', '4  Count        3', '5  Order        Strength']) expect(t.text()).toContain(line);

    t.send(`1${ENTER}`);
    expect(await t.question()).toBe('How will you type it?');
    t.send(ESCAPE);
    await t.shows('Back to the review; line 1 is unchanged.');
    expect(await t.question()).toBe(reviewOf(5));

    t.send(`4${ENTER}`);
    expect(await t.question()).toBe('Number of suggestions');
    t.send(UP + ENTER); // 3 is offered: 2
    await t.shows('4  Count        2');
    expect(await t.question()).toBe(reviewOf(5));

    t.send(SAVE);
    expect(await t.question()).toBe(overwrite);
    t.send('n');
    expect(await t.question()).toBe(reviewOf(5));
    expect(fs.readFileSync(file, 'utf8')).toBe(original);

    t.send(SAVE);
    expect(await t.question()).toBe(overwrite);
    t.send('y');
    expect(await t.exit(), t.text()).toBe(EXIT.ok);
    expect(t.text()).toContain('Saved bank.yml. Make passwords with: tep g -c bank.yml');
    expect(fs.readdirSync(cwd)).toEqual(['bank.yml']);
    expect(written(file)).toBe(
      text(
        ...WRITTEN_BY,
        TYPING_MODE_LINE('two-finger'),
        '',
        'site: short-max-16          # 8-16, !@#$%&*',
        '',
        'options: preset             # the Two-finger options as tep sets them, now and as they change',
        '',
        'output:',
        '  count: 2',
        '  sort: strength',
      ),
    );
  });

  test('quitting the review with q or Esc, or stopping with Ctrl+C, writes nothing', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const cwd = tmp();
    for (const leave of [QUIT, ESCAPE]) {
      const t = terminal(['config'], { cwd });
      expect(await walk(t, { [REVIEW]: leave })).toEqual([...FIRST_QUESTIONS, reviewOf(5)]);
      expect(await t.exit(), t.text()).toBe(EXIT.ok);
      expect(t.text()).toContain('Quit; nothing was written.');
      expect(t.text()).not.toContain('Saved');
    }

    const early = terminal(['config'], { cwd });
    expect(await early.question()).toBe('How will you type it?');
    early.send(CTRL_C);
    expect(await early.exit(), early.text()).toBe(EXIT.interrupted);
    expect(linesOf(early.text()).at(-1)).toBe('tep config: cancelled; nothing was written.');

    const late = terminal(['config'], { cwd });
    expect(await walk(late, { [REVIEW]: CTRL_C })).toEqual([...FIRST_QUESTIONS, reviewOf(5)]);
    expect(await late.exit(), late.text()).toBe(EXIT.interrupted);
    expect(linesOf(late.text()).at(-1)).toBe('tep config: cancelled; nothing was written.');
    expect(fs.readdirSync(cwd)).toEqual([]);
  });
});

// ------------------------------------------------------------ tep uninstall, and the link it removes

const uninstallError = (title: string, ...details: string[]) => said('tep uninstall: error', title, ...details);
const NOT_LINKED = 'tep is not linked from your PATH, ~/.local/bin or $TEP_BIN_DIR; nothing to remove.\n';
const HASH_R = 'A terminal that was already open may still look for tep there until you run hash -r.';
const theCheckoutStays = () => `The checkout stays, built: ${CHECKOUT}. pnpm link:cli there puts tep back.`;

/** A home of its own, with ~/.local/bin and other directories to link from; nothing of this machine's is in its environment. */
function household(...bins: string[]) {
  const root = tmp('home');
  const home = path.join(root, 'home');
  const local = path.join(home, '.local', 'bin');
  const dirs = Object.fromEntries(bins.map((name) => [name, path.join(root, name)]));
  for (const made of [local, ...Object.values(dirs)]) fs.mkdirSync(made, { recursive: true });
  return { root, home, local, dirs };
}

/** Links `tep` in a directory to the built tep, as pnpm link:cli does. */
function linkIn(directory: string, target = TEP): string {
  const link = path.join(directory, 'tep');
  fs.symlinkSync(target, link);
  return link;
}

/** Whether a link, even a broken one, is at the path. */
const isLink = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

/** Copies a file of the checkout, and every file it imports by a relative path, to the same place in another directory. */
function copyWithImports(relative: string, to: string) {
  const from = path.join(REPO, relative);
  const copy = path.join(to, relative);
  if (fs.existsSync(copy)) return;
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.copyFileSync(from, copy);
  for (const imported of fs.readFileSync(from, 'utf8').matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
    copyWithImports(path.relative(REPO, path.resolve(path.dirname(from), imported[1]!)), to);
  }
}

/** Runs the script behind pnpm link:cli in a stand-in checkout, with an environment of its own. */
function linkCli(checkout: string, env: Record<string, string>, ...args: string[]): Result {
  copyWithImports(path.join('scripts', 'linkCli.mjs'), checkout);
  if (!fs.existsSync(path.join(checkout, 'package.json'))) fs.writeFileSync(path.join(checkout, 'package.json'), '{ "private": true, "type": "module" }\n');
  const r = spawnSync(process.execPath, [path.join(checkout, 'scripts', 'linkCli.mjs'), ...args], { cwd: tmp(), env, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test.describe('tep uninstall, and the link pnpm link:cli makes', () => {
  test('tep uninstall with nothing linked says so and removes nothing', { tag: '@feature:tep-cli' }, () => {
    const { home, dirs } = household('bin');
    // A file named tep is not a link, so it is not tep's to remove.
    fs.writeFileSync(path.join(dirs.bin!, 'tep'), '#!/bin/sh\n');
    const env = { HOME: home, PATH: dirs.bin! };
    for (const args of [['uninstall'], ['uninstall', '--yes'], ['uninstall', '-y']]) {
      expect({ args, ...run(args, { env }) }).toEqual({ args, code: EXIT.ok, stdout: NOT_LINKED, stderr: '' });
    }
    expect(fs.existsSync(path.join(dirs.bin!, 'tep'))).toBe(true);
  });

  test('tep uninstall asks first, so piped without --yes it is refused with exit code 2 and the link stays', { tag: '@feature:tep-cli' }, () => {
    const { home, local } = household();
    const link = linkIn(local);
    expectRefused(
      EXIT.usage,
      [[['uninstall'], uninstallError('it asks before removing anything, so it needs a terminal, and stdin is not one.', 'Run it in a terminal, or say yes up front: tep uninstall --yes')]],
      { env: { HOME: home, PATH: NO_TOOLS } },
    );
    expect(isLink(link)).toBe(true);
  });

  test('tep uninstall --yes removes every link to a built tep, in $TEP_BIN_DIR, ~/.local/bin and the PATH, and nothing else', { tag: '@feature:tep-cli' }, () => {
    const { root, home, local, dirs } = household('own', 'on-path', 'theirs', 'files');
    const links = [linkIn(dirs.own!), linkIn(local), linkIn(dirs['on-path']!)];
    const elsewhere = path.join(root, 'something-else');
    fs.writeFileSync(elsewhere, '');
    const theirs = linkIn(dirs.theirs!, elsewhere);
    const aFile = path.join(dirs.files!, 'tep');
    fs.writeFileSync(aFile, '#!/bin/sh\n');
    // ~/.local/bin is on the PATH as well: its link is found, and removed, once.
    const env = { HOME: home, TEP_BIN_DIR: dirs.own!, PATH: [dirs['on-path'], dirs.theirs, dirs.files, local].join(path.delimiter) };

    expect(run(['uninstall', '--yes'], { env })).toEqual({ code: EXIT.ok, stdout: text(...links.map((link) => `Removed ${link}.`), theCheckoutStays(), HASH_R), stderr: '' });
    expect(links.map(isLink)).toEqual([false, false, false]);
    expect(isLink(theirs)).toBe(true);
    expect(fs.existsSync(aFile)).toBe(true);
    expect(fs.existsSync(TEP)).toBe(true);
    expect(run(['uninstall', '-y'], { env })).toEqual({ code: EXIT.ok, stdout: NOT_LINKED, stderr: '' });

    // -y is --yes.
    const again = linkIn(local);
    expect(run(['uninstall', '-y'], { env })).toEqual({ code: EXIT.ok, stdout: text(`Removed ${again}.`, theCheckoutStays(), HASH_R), stderr: '' });
  });

  test('a link that cannot be removed stops tep uninstall with exit code 1 and what to do', { tag: '@feature:tep-cli' }, () => {
    test.skip(process.getuid?.() === 0, 'root removes any file');
    const { home, dirs } = household('locked');
    const link = linkIn(dirs.locked!);
    fs.chmodSync(dirs.locked!, 0o555);
    try {
      const r = run(['uninstall', '--yes'], { env: { HOME: home, PATH: dirs.locked! } });
      expect({ code: r.code, stdout: r.stdout }).toEqual({ code: EXIT.failed, stdout: '' });
      const [title, ...details] = linesOf(r.stderr);
      // Why is in Node's words (its code, then "permission denied" one way or another), and the link is named once.
      expect(title).toMatch(/ could not be removed: EACCES[:,] permission denied[^']*\.$/i);
      expect(title!.split(link)).toEqual(['tep uninstall: error: ', expect.stringMatching(/^ could not be removed: EACCES/)]);
      expect(details).toEqual(['  Remove it by hand, or run tep uninstall as a user who can.']);
      expect(isLink(link)).toBe(true);
    } finally {
      fs.chmodSync(dirs.locked!, 0o755);
    }
  });

  test('tep uninstall takes --yes and nothing else', { tag: '@feature:tep-cli' }, () => {
    const only = 'tep uninstall takes --yes (-y) and nothing else.';
    expectRefused(EXIT.usage, [
      [['uninstall', 'extra'], uninstallError('"extra" is not a flag: tep uninstall takes only flags.', only)],
      [['uninstall', '--force'], uninstallError('unknown flag --force.', only)],
      [['uninstall', '--ye'], uninstallError('unknown flag --ye. Did you mean --yes?', only)],
      [['uninstall', '--yes=1'], uninstallError('--yes takes no value.', only)],
    ]);
  });

  test('at a terminal tep uninstall lists the links and asks: No keeps them, Ctrl+C stops with exit code 130, Yes removes them', { tag: '@feature:tep-cli' }, async () => {
    test.skip(!PTY, NEEDS_PTY);
    const { home, local } = household();
    const link = linkIn(local);
    // Wide enough that no line with a path in it is wrapped, wherever the temporary directory is.
    const options = { env: { HOME: home, PATH: NO_TOOLS }, cols: 200 + link.length + TEP.length };
    const sure = 'Are you sure? tep will no longer run from your PATH.';

    const no = terminal(['uninstall'], options);
    expect(await no.question()).toBe(sure);
    for (const shown of ['The link to remove', link, `-> ${TEP}`]) expect(no.text()).toContain(shown);
    no.send(ENTER); // No is offered
    expect(await no.exit(), no.text()).toBe(EXIT.ok);
    expect(no.text()).toContain('Nothing was removed.');
    expect(isLink(link)).toBe(true);

    const stopped = terminal(['uninstall'], options);
    expect(await stopped.question()).toBe(sure);
    stopped.send(CTRL_C);
    expect(await stopped.exit(), stopped.text()).toBe(EXIT.interrupted);
    expect(linesOf(stopped.text()).at(-1)).toBe('tep uninstall: cancelled; nothing was removed.');
    expect(isLink(link)).toBe(true);

    const yes = terminal(['uninstall'], options);
    expect(await yes.question()).toBe(sure);
    yes.send('y');
    expect(await yes.exit(), yes.text()).toBe(EXIT.ok);
    for (const shown of [`Removed ${link}.`, theCheckoutStays(), HASH_R]) expect(yes.text()).toContain(shown);
    expect(isLink(link)).toBe(false);
    expect(fs.existsSync(TEP)).toBe(true);
  });

  test('pnpm link:cli links tep from ~/.local/bin or $TEP_BIN_DIR, says whether the shell will find it, and the link runs', { tag: '@feature:tep-cli' }, () => {
    const scripts = readJson(path.join(REPO, 'package.json')).scripts as Record<string, string>;
    expect(scripts['link:cli']).toContain('node scripts/linkCli.mjs');
    const { home, local, dirs } = household('own', 'first');
    const link = path.join(local, 'tep');
    const nodeBin = path.dirname(process.execPath);

    // ~/.local/bin, not on the PATH yet.
    expect(linkCli(CHECKOUT, { HOME: home, PATH: nodeBin })).toEqual({
      code: 0,
      stdout: text(`Linked ${link} -> ${TEP}.`, `${local} is not on your PATH, so the shell will not find tep yet. Add this line to ~/.bashrc or ~/.zshrc and open a new terminal:`, `  export PATH="${local}:$PATH"`),
      stderr: '',
    });
    expect(fs.readlinkSync(link)).toBe(TEP);

    // Again, with it on the PATH: nothing to do, and the link runs tep (its first line asks for node).
    const onPath = { HOME: home, PATH: [local, nodeBin].join(path.delimiter) };
    expect(linkCli(CHECKOUT, onPath)).toEqual({ code: 0, stdout: text(`${link} already points to ${TEP}.`, 'Run tep help to start. In a terminal that was already open, run hash -r first.'), stderr: '' });
    const version = spawnSync(link, ['--version'], { env: onPath, cwd: tmp(), encoding: 'utf8' });
    expect({ code: version.status, stdout: version.stdout }).toEqual({ code: 0, stdout: `tep ${readJson(path.join(REPO, 'package.json')).version as string}\n` });

    // Another tep earlier on the PATH would run in its place.
    const other = path.join(dirs.first!, 'tep');
    fs.writeFileSync(other, '#!/bin/sh\n', { mode: 0o755 });
    expect(linkCli(CHECKOUT, { HOME: home, PATH: [dirs.first, local, nodeBin].join(path.delimiter) }).stdout).toBe(
      text(`${link} already points to ${TEP}.`, `Another tep comes first on your PATH: ${other}. Remove it, or put ${local} earlier in PATH.`),
    );

    // $TEP_BIN_DIR in place of ~/.local/bin, and tep uninstall finds what the script made.
    const own = path.join(dirs.own!, 'tep');
    const ownEnv = { HOME: home, TEP_BIN_DIR: dirs.own!, PATH: [dirs.own, nodeBin].join(path.delimiter) };
    expect(linkCli(CHECKOUT, ownEnv).stdout).toBe(text(`Linked ${own} -> ${TEP}.`, 'Run tep help to start. In a terminal that was already open, run hash -r first.'));
    // (Its PATH here is the stand-in directories alone: tep uninstall removes what it finds on the PATH.)
    expect(run(['uninstall', '--yes'], { env: { HOME: home, TEP_BIN_DIR: dirs.own!, PATH: dirs.own! } })).toEqual({
      code: EXIT.ok,
      stdout: text(`Removed ${own}.`, `Removed ${link}.`, theCheckoutStays(), HASH_R),
      stderr: '',
    });
  });

  test('pnpm link:cli leaves alone a tep that is not its own, and needs the build first', { tag: '@feature:tep-cli' }, () => {
    const { root, home, dirs } = household('file', 'theirs');
    const moveIt = '  Move it away, or set TEP_BIN_DIR to another directory on your PATH, and run this again.';
    const aFile = path.join(dirs.file!, 'tep');
    fs.writeFileSync(aFile, '#!/bin/sh\n');
    expect(linkCli(CHECKOUT, { HOME: home, TEP_BIN_DIR: dirs.file!, PATH: NO_TOOLS })).toEqual({ code: 1, stdout: '', stderr: text(`${aFile} is already there and is not a link; tep left it alone.`, moveIt) });
    expect(isLink(aFile)).toBe(false);

    const elsewhere = path.join(root, 'something-else');
    fs.writeFileSync(elsewhere, '');
    const theirs = linkIn(dirs.theirs!, elsewhere);
    expect(linkCli(CHECKOUT, { HOME: home, TEP_BIN_DIR: dirs.theirs!, PATH: NO_TOOLS })).toEqual({
      code: 1,
      stdout: '',
      stderr: text(`${theirs} is a link to ${elsewhere}, not to a built tep; tep left it alone.`, moveIt),
    });
    expect(fs.readlinkSync(theirs)).toBe(elsewhere);

    const unbuilt = path.join(root, 'unbuilt');
    expect(linkCli(unbuilt, { HOME: home, PATH: NO_TOOLS })).toEqual({
      code: 1,
      stdout: '',
      stderr: `${path.join(unbuilt, 'dist-cli', 'tep.mjs')} is not built yet. Run pnpm build:cli first (pnpm link:cli does both).\n`,
    });
    expect(fs.existsSync(path.join(home, '.local', 'bin', 'tep'))).toBe(false);
  });

  test('pnpm unlink:cli removes the link to a built tep and nothing else', { tag: '@feature:tep-cli' }, () => {
    const scripts = readJson(path.join(REPO, 'package.json')).scripts as Record<string, string>;
    expect(scripts['unlink:cli']).toContain('node scripts/linkCli.mjs --remove');
    const { home, local, dirs } = household('file');
    const env = { HOME: home, PATH: NO_TOOLS };
    const link = path.join(local, 'tep');
    expect(linkCli(CHECKOUT, env, '--remove')).toEqual({ code: 0, stdout: `There is no ${link}; nothing to remove.\n`, stderr: '' });

    linkCli(CHECKOUT, env);
    expect(isLink(link)).toBe(true);
    expect(linkCli(CHECKOUT, env, '--remove')).toEqual({ code: 0, stdout: `Removed ${link} (it pointed to ${TEP}).\n`, stderr: '' });
    expect(isLink(link)).toBe(false);
    expect(fs.existsSync(TEP)).toBe(true);

    const aFile = path.join(dirs.file!, 'tep');
    fs.writeFileSync(aFile, '#!/bin/sh\n');
    expect(linkCli(CHECKOUT, { ...env, TEP_BIN_DIR: dirs.file! }, '--remove')).toEqual({ code: 1, stdout: '', stderr: `${aFile} is not a link to a built tep (a file); left as it is.\n` });
    expect(fs.existsSync(aFile)).toBe(true);
  });
});

// ------------------------------------------------------------ the library

/** Every value the package's entry exports, and every type its declarations export. */
const EXPORTED_VALUES = ['APP_MODES', 'CONFIG_VERSION', 'CatalogError', 'DEFAULT_CONFIG', 'FIELDS', 'SITE_PRESETS', 'STRENGTH_PRESETS', 'TYPING_MODES', 'configFromYaml', 'configToYaml', 'generate', 'loadCatalog', 'loadDomains', 'readRulesText', 'resolveConfig', 'scorePassword', 'useCatalog'];
const EXPORTED_TYPES = [
  'Band',
  'Catalog',
  'CatalogDomains',
  'CatalogParts',
  'CatalogProblem',
  'Config',
  'ConfigValue',
  'DomainName',
  'DrawnSentence',
  'Field',
  'GenerateRequest',
  'Message',
  'ModeChoice',
  'Outcome',
  'PartFiles',
  'Problem',
  'Reading',
  'Readings',
  'RequirementCheck',
  'Resolved',
  'Settings',
  'SitePresetChoice',
  'StrengthPresetChoice',
  'Suggestion',
  'ValueChoice',
];

/** Every name a module's text exports: `export declare const X`, `export function X`, `export { X, type Y as Z }`. */
function exportedNames(source: string): string[] {
  const names = [...source.matchAll(/export\s+(?:declare\s+)?(?:async\s+)?(?:const|function|interface|type|class)\s+(\w+)/g)].map((m) => m[1]!);
  for (const m of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of m[1]!.split(',')) {
      const name = part
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)
        .pop()!
        .trim();
      if (name) names.push(name);
    }
  }
  return [...new Set(names)].sort();
}

/** Runs an ES module in the project that has the package installed, and gives the lines it printed. */
function inApp(name: string, source: string): string[] {
  const file = path.join(APP, name);
  fs.writeFileSync(file, source);
  const r = spawnSync(process.execPath, [file], { cwd: APP, env: { HOME, PATH: NO_TOOLS }, encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  return linesOf(r.stdout);
}

const deepFrozen = (value: unknown): boolean => typeof value !== 'object' || value === null || (Object.isFrozen(value) && Object.values(value).every(deepFrozen));

/** The settings of a configuration that is known to be valid. */
function settingsOf(config: unknown): unknown {
  const resolved = lib.resolveConfig(config);
  expect(resolved.problems).toBeUndefined();
  return resolved.settings;
}

/** The problems of a configuration that is not valid. */
function problemsOf(config: unknown): Message[] {
  const resolved = lib.resolveConfig(config);
  expect(Object.keys(resolved).sort()).toEqual(['ok', 'problems']);
  expect(resolved.ok).toBe(false);
  return resolved.problems!;
}

const TYPING_MODE_NAMES = 'The typing modes are: two-finger, ten-finger, one-handed, quick (or minimal-quick).';
const SITE_NAMES = 'The site presets are: typical-site, no-spaces, no-symbols, short-max-16, 8-20-few-symbols, nist-passphrase.';
const RULE_KEYS = 'The keys there are: min-length, max-length, min-uppercase, min-lowercase, min-digits, min-symbols, symbols, spaces.';
const LIBRARY_KEYS = 'The keys there are: version, app-mode, typing-mode, site, rules, options, sentence, swaps.';
const A_MAP = 'the file must be a map of keys (version: 2, typing-mode: ..., rules: ...)';
const STRENGTH_TEXT = 'for an attacker who knows English and the usual habits but not this tool; from the password alone';
const RAW_TEXT = 'brute force over the characters used, a repeated character counted once; what a naive meter reads';
const MEMORABILITY_TEXT = 'how closely it still looks like its hint';
/** A configuration that leaves a sentence as it is written: AS_WRITTEN, in the configuration's keys. */
const CONFIG_AS_WRITTEN = {
  version: 2,
  rules: { 'min-uppercase': 0, 'min-digits': 0, 'min-symbols': 0 },
  options: { swaps: 0, 'ease-swaps': false, separator: 'space', number: false, initials: 0, 'two-letter': 0, 'made-up': 0 },
  sentence: { shrink: 'none', 'small-initials': false },
};

test.describe('the library', () => {
  test('the package exports the names its README documents, from the files its package.json points at', { tag: '@feature:library' }, () => {
    expect(Object.keys(lib).sort()).toEqual(EXPORTED_VALUES);
    expect(Object.keys(zxcvbnEntry)).toEqual(['zxcvbnReading']);
    const readme = fs.readFileSync(path.join(REPO, 'packages', 'core', 'README.md'), 'utf8');
    for (const name of [...EXPORTED_VALUES, 'zxcvbnReading']) expect(readme, name).toMatch(new RegExp(`[\`{ ]${name}\\b`));

    const pkg = readJson(path.join(PACKAGE, 'package.json'));
    expect({ name: pkg.name, type: pkg.type, files: pkg.files, exports: pkg.exports }).toEqual({
      name: '@salientform/elegant-passwords',
      type: 'module',
      files: ['dist'],
      exports: {
        '.': { types: './dist/index.d.mts', default: './dist/index.mjs' },
        './zxcvbn': { types: './dist/zxcvbn.d.mts', default: './dist/zxcvbn.mjs' },
        './package.json': './package.json',
      },
    });
    // The build leaves every file the exports name, inside what the package ships.
    for (const file of ['dist/index.mjs', 'dist/index.d.mts', 'dist/zxcvbn.mjs', 'dist/zxcvbn.d.mts']) expect(fs.statSync(path.join(PACKAGE, file)).size, file).toBeGreaterThan(0);
    // Each dependency the built files import is one the package declares.
    const imported = ['index.mjs', 'zxcvbn.mjs'].flatMap((file) => {
      const source = fs.readFileSync(path.join(PACKAGE, 'dist', file), 'utf8');
      return [...source.matchAll(/^import\s[^\n]*?\sfrom\s*["']([^"'\n]+)["'];?$/gm), ...source.matchAll(/\bimport\(\s*["']([^"'\n]+)["']\s*\)/g)].map((m) => m[1]!);
    });
    expect([...new Set(imported)].sort()).toEqual(Object.keys(pkg.dependencies as object).sort());
  });

  test('the type declarations are built and declare the same names, and the main entry never loads zxcvbn', { tag: '@feature:library' }, () => {
    const built = (file: string) => fs.readFileSync(path.join(PACKAGE, 'dist', file), 'utf8');
    expect(exportedNames(built('index.d.mts'))).toEqual([...EXPORTED_VALUES, ...EXPORTED_TYPES].sort());
    expect(exportedNames(built('zxcvbn.d.mts'))).toEqual(['ZxcvbnLabel', 'ZxcvbnReading', 'zxcvbnReading']);
    expect(exportedNames(built('index.mjs'))).toEqual(EXPORTED_VALUES);
    // An import of it, not the word: "zxcvbn" is on the common-passwords list the main entry carries.
    expect(built('index.mjs')).not.toMatch(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']zxcvbn["']/);
    expect(built('zxcvbn.mjs')).toMatch(/import\(["']zxcvbn["']\)/);
  });

  test('a project that has the package installed imports both entries, and its package.json, by name', { tag: '@feature:library' }, () => {
    const [printed] = inApp(
      'by-name.mjs',
      text(
        "import * as main from '@salientform/elegant-passwords';",
        "import * as zxcvbn from '@salientform/elegant-passwords/zxcvbn';",
        "import { createRequire } from 'node:module';",
        "const pkg = createRequire(import.meta.url)('@salientform/elegant-passwords/package.json');",
        'const resolved = main.resolveConfig(main.DEFAULT_CONFIG);',
        'const outcome = main.generate(resolved.settings, { count: 2 });',
        'console.log(JSON.stringify({ main: Object.keys(main), zxcvbn: Object.keys(zxcvbn), name: pkg.name, passwords: outcome.suggestions.map((s) => s.password) }));',
      ),
    );
    const got = JSON.parse(printed!) as { main: string[]; zxcvbn: string[]; name: string; passwords: string[] };
    expect({ ...got, passwords: [] }).toEqual({ main: EXPORTED_VALUES, zxcvbn: ['zxcvbnReading'], name: '@salientform/elegant-passwords', passwords: [] });
    expect(got.passwords).toHaveLength(2);
    expect(breakers(got.passwords, TYPICAL)).toEqual([]);
  });

  test('the examples in the README run as written against the installed package', { tag: '@feature:library' }, async () => {
    const readme = path.join(REPO, 'packages', 'core', 'README.md');
    const [brief, zxcvbn] = fenced(readme, 'ts');
    expect(brief).toContain("from '@salientform/elegant-passwords'");
    expect(zxcvbn).toContain("from '@salientform/elegant-passwords/zxcvbn'");

    // "In brief", then a line that prints what it made. Its own console.log prints a line first: the password, the
    // hint, the bits and the Strength figure, each as it is.
    const printed = inApp('readme-brief.mjs', `${brief}\nconst [first] = outcome.suggestions;\nconsole.log(JSON.stringify({ outcome: outcome.ok, password: first.password, hint: first.hint, bits: first.bits, strength: first.readings.strength.value, own: typeof own.ok }));\n`);
    expect(printed).toHaveLength(2);
    const made = JSON.parse(printed[1]!) as { outcome: boolean; password: string; hint: string; bits: number; strength: string; own: string };
    expect({ outcome: made.outcome, own: made.own }).toEqual({ outcome: true, own: 'boolean' });
    expect(broken(made.password, SITES['short-max-16']!)).toEqual([]);
    expect(printed[0]).toBe(`${made.password} ${made.hint} ${made.bits} ${made.strength}`);

    // The same line with a password whose separator is "%", a symbol Auto draws: console.log would read a password
    // handed to it first as a format ("%d" a number, "%s" the next value), so the example must not print it that way.
    const [printing] = brief!.split('\n').filter((line) => line.includes('console.log('));
    expect(printing).toBeDefined();
    const percent = { password: 'E3lz%draw%7%tubs%sew%jam', hint: '3 lazy draws 7 tubs sew jam', bits: 41.5, readings: { strength: { value: '52' } } };
    expect(inApp('readme-percent.mjs', `const s = ${JSON.stringify(percent)};\n${printing}\n`)).toEqual(['E3lz%draw%7%tubs%sew%jam 3 lazy draws 7 tubs sew jam 41.5 52']);

    // The zxcvbn entry, with the password its comment is about.
    const [reading] = inApp('readme-zxcvbn.mjs', `const password = '5;W@vy;ztwrds;dr@w;rndr';\n${zxcvbn}\nconsole.log(JSON.stringify({ label, crackTime }));\n`);
    expect(JSON.parse(reading!)).toEqual({ label: 'strong', crackTime: 'centuries' });

    // The configuration it shows, as YAML: read, resolved, and made into passwords that obey it.
    const [yaml] = fenced(readme, 'yaml');
    const read = lib.configFromYaml(yaml!);
    expect(read).toEqual({
      ok: true,
      config: { version: 2, 'app-mode': 'sentences', 'typing-mode': 'one-handed', site: 'short-max-16', rules: { 'max-length': 20, symbols: '!@#$%' }, options: { strength: 'strong' }, sentence: { shrink: 'vowels' } },
    });
    const outcome = lib.generate(settingsOf(read.config), { count: 10 });
    expect(outcome.ok).toBe(true);
    expect(breakers(outcome.suggestions!.map((s) => s.password), { ...SITES['short-max-16']!, max: 20, allowed: '!@#$%' })).toEqual([]);
  });

  test('the choices to build a form from are the modes, the site presets and the strength presets, frozen', { tag: '@feature:library' }, () => {
    expect(lib.APP_MODES).toEqual([{ name: 'sentences', label: 'Sentences', description: 'A password made from a sentence: one drawn for you, or your own.' }]);
    expect(lib.TYPING_MODES).toEqual([
      { name: 'two-finger', label: 'Two-finger', description: 'One finger of each hand looks for every key: length, travel and symbols count most; rolls and same-finger moves no longer matter.' },
      { name: 'ten-finger', label: 'Ten-finger', description: 'Touch typing, both hands on the home row: the standard rubric.' },
      { name: 'one-handed', label: 'One-handed', description: 'One hand on the keyboard. That hand holds Shift too, so each capital or symbol counts, and one more than 4 keys from either Shift key counts most.' },
      { name: 'quick', label: 'Minimal-quick', description: 'As fast as possible: rolls along a row and staying on it (“dadsad”, “you;poop”) count most, and every row jump costs.' },
    ]);
    const labels: Record<string, [label: string, note: string]> = {
      'typical-site': ['Typical site', '12-32, A + 1 + #'],
      'no-spaces': ['No spaces', 'as typical, no spaces'],
      'no-symbols': ['No symbols', 'letters and digits'],
      'short-max-16': ['Short max (16)', '8-16, !@#$%&*'],
      '8-20-few-symbols': ['8-20, few symbols', 'one of !@#$%^&*'],
      'nist-passphrase': ['NIST passphrase', '15-64, no must-haves'],
    };
    expect(lib.SITE_PRESETS).toEqual(
      Object.entries(SITES).map(([name, rules]) => ({
        name,
        label: labels[name]![0],
        note: labels[name]![1],
        rules: {
          'min-length': rules.min,
          'max-length': rules.max,
          'min-uppercase': rules.upper,
          'min-lowercase': rules.lower,
          'min-digits': rules.digits,
          'min-symbols': rules.symbols,
          symbols: rules.allowed,
          spaces: rules.spaces,
        },
      })),
    );
    expect(lib.STRENGTH_PRESETS).toEqual([
      { name: 'minimal', label: 'Minimal', bits: 4, hint: "Just the site's rules: for Minimal-quick typing or a throwaway account" },
      { name: 'everyday', label: 'Everyday', bits: 40, hint: 'Accounts with login rate limits' },
      { name: 'strong', label: 'Strong', bits: 50, hint: 'Email, banking, most important accounts' },
      { name: 'very-strong', label: 'Very strong', bits: 60, hint: 'Accounts worth a dedicated offline attack' },
      { name: 'master-password', label: 'Master password', bits: 72, hint: 'Password manager or disk encryption' },
    ]);
    expect(lib.DEFAULT_CONFIG).toEqual({ version: 2 });
    expect(lib.CONFIG_VERSION).toBe(2);
    expect([lib.APP_MODES, lib.TYPING_MODES, lib.SITE_PRESETS, lib.STRENGTH_PRESETS, lib.FIELDS, lib.DEFAULT_CONFIG].map(deepFrozen)).toEqual([true, true, true, true, true, true]);
  });

  test('FIELDS describes every rules, options and sentence key: its kind, its range or choices, its default and its label', { tag: '@feature:library' }, () => {
    const none: string[] = [];
    expect(lib.FIELDS.map((f) => [f.key, f.kind, f.min ?? null, f.max ?? null, f.default, f.label, (f.choices ?? []).map((c) => c.value)])).toEqual([
      ['rules.min-length', 'int', 1, 128, 12, 'Minimum length', none],
      ['rules.max-length', 'int', 1, 128, 32, 'Maximum length', none],
      ['rules.min-uppercase', 'int', 0, 8, 1, 'Required uppercase letters', none],
      ['rules.min-lowercase', 'int', 0, 8, 0, 'Required lowercase letters', none],
      ['rules.min-digits', 'int', 0, 4, 1, 'Required digits', none],
      ['rules.min-symbols', 'int', 0, 8, 1, 'Required symbols', none],
      ['rules.symbols', 'symbols', null, null, TYPICAL_SYMBOLS, 'Allowed symbols', none],
      ['rules.spaces', 'bool', null, null, true, 'Spaces', none],
      ['options.strength', 'strength', 0, 256, 'everyday', 'Strength target', ['minimal', 'everyday', 'strong', 'very-strong', 'master-password']],
      ['options.shortest', 'bool', null, null, false, 'Shortest that meets the target', none],
      ['options.comfort', 'choice', null, null, 'balanced', 'Typing comfort', ['strict', 'balanced', 'relaxed']],
      ['options.avoid-pinky', 'bool', null, null, true, 'Avoid pinky stretches', none],
      ['options.shift-reach', 'bool', null, null, false, 'Keep Shift within reach', none],
      ['options.ease-swaps', 'bool', null, null, true, 'Ease awkward words with deliberate swaps', none],
      ['options.separator', 'separator', null, null, 'auto', 'Separator', ['auto', 'space', 'none']],
      ['options.number', 'bool', null, null, true, 'Include a number', none],
      ['options.swaps', 'int', 0, 3, 2, 'Minimum swaps', none],
      ['options.initials', 'int', 0, 3, 0, 'Capital initials', none],
      ['options.two-letter', 'int', 0, 3, 0, 'Two-letter words', none],
      ['options.made-up', 'int', 0, 3, 0, 'Made-up nouns', none],
      ['options.glue', 'bool', null, null, false, 'Glue', none],
      ['sentence.shrink', 'choice', null, null, 'vowels', 'Shrink style', ['none', 'vowels', 'ends']],
      ['sentence.shrink-from', 'int', 2, 20, 6, 'Shrink words from', none],
      ['sentence.target-length', 'target-length', 1, 128, 'none', 'Target length', ['none']],
      ['sentence.drop', 'bool', null, null, true, 'Dropping words', none],
      ['sentence.small-initials', 'bool', null, null, true, 'Small-word initials', none],
      ['sentence.padding', 'bool', null, null, true, 'Padding', none],
      ['sentence.length-tag', 'choice', null, null, 'total', 'Length tag', ['total', 'factor', 'none']],
    ]);
    for (const f of lib.FIELDS) {
      expect(f.key).toBe(`${f.section}.${f.name}`);
      expect(f.description.length, f.key).toBeGreaterThan(0);
      for (const choice of f.choices ?? []) expect(choice.label.length, `${f.key} ${choice.value}`).toBeGreaterThan(0);
    }
    // Every default together is a configuration, and the same one as leaving them all out.
    const spelledOut: Record<string, Record<string, unknown>> = { rules: {}, options: {}, sentence: {} };
    for (const f of lib.FIELDS) spelledOut[f.section]![f.name] = f.default;
    expect(lib.resolveConfig({ version: 2, ...spelledOut })).toEqual(lib.resolveConfig({ version: 2 }));
  });

  test('resolveConfig gives settings, warnings, notes and changed options for a valid configuration, all plain data', { tag: '@feature:library' }, () => {
    const resolved = lib.resolveConfig({ version: 2 });
    expect(Object.keys(resolved).sort()).toEqual(['changed', 'notes', 'ok', 'settings', 'warnings']);
    expect({ ...resolved, settings: null }).toEqual({ ok: true, settings: null, warnings: [], notes: [], changed: [] });
    expect(lib.resolveConfig(lib.DEFAULT_CONFIG)).toEqual(resolved);
    expect(lib.resolveConfig({ version: 2, 'app-mode': 'sentences', 'typing-mode': 'ten-finger', site: 'typical-site', options: 'preset' })).toEqual(resolved);

    // The settings survive JSON and a structured clone, and generate takes the copy.
    const copy = JSON.parse(JSON.stringify(resolved.settings)) as unknown;
    expect(copy).toEqual(resolved.settings);
    expect(structuredClone(resolved.settings)).toEqual(resolved.settings);
    const outcome = lib.generate(copy, { count: 3 });
    expect(outcome.ok).toBe(true);
    expect(breakers(outcome.suggestions!.map((s) => s.password), TYPICAL)).toEqual([]);

    // changed lists the options that differ from the typing mode's own.
    expect(lib.resolveConfig({ version: 2, options: { strength: 'everyday', comfort: 'strict', swaps: 3 } }).changed).toEqual(['comfort', 'swaps']);
    expect(lib.resolveConfig({ version: 2, 'typing-mode': 'quick', options: 'preset' }).changed).toEqual([]);
    expect(lib.resolveConfig(CONFIG_AS_WRITTEN).changed).toEqual(['ease-swaps', 'separator', 'number', 'swaps']);
  });

  test('resolveConfig reads a version 1 configuration and says so in notes', { tag: '@feature:library' }, () => {
    const old = lib.resolveConfig({ version: 1, mode: 'quick' });
    expect({ ...old, settings: null }).toEqual({
      ok: true,
      settings: null,
      warnings: [],
      notes: ['This is a version 1 configuration: its mode was read as typing-mode. Written again, it is version 2.'],
      changed: [],
    });
    expect(old.settings).toEqual(settingsOf({ version: 2, 'typing-mode': 'quick' }));
  });

  test('resolveConfig refuses what is not a configuration, naming the key at fault', { tag: '@feature:library' }, () => {
    const empty = [{ keys: [], message: 'the configuration is empty. It starts with "version: 2".' }];
    expect(problemsOf(null)).toEqual(empty);
    expect(problemsOf(undefined)).toEqual(empty);
    expect(problemsOf('version: 2')).toEqual([{ keys: [], message: `${A_MAP}, not the text "version: 2"` }]);
    expect(problemsOf([{ version: 2 }])).toEqual([{ keys: [], message: `${A_MAP}, not a list` }]);
    expect(problemsOf({})).toEqual([{ keys: ['version'], message: 'the file has no version. Add "version: 2" as its first line.' }]);
    expect(problemsOf({ version: 3 })).toEqual([{ keys: ['version'], message: 'version 3 was written by a newer release; this one reads versions 1 and 2.' }]);
    expect(problemsOf({ version: 1, 'typing-mode': 'quick' })).toEqual([
      { keys: ['typing-mode'], message: '"typing-mode" is a version 2 key, and this configuration is version 1, where the typing mode is "mode". Write "version: 2" to use it.' },
    ]);
    expect(problemsOf({ version: 2, mode: 'quick' })).toEqual([{ keys: ['mode'], message: '"mode" is version 1\'s name for the typing mode; version 2 calls it typing-mode.' }]);
    // An unknown key is all that is said: the values are not checked until the keys are right.
    expect(problemsOf({ version: 2, site: 'nowhere', rules: { 'max-lenght': 20 } })).toEqual([{ keys: ['rules.max-lenght'], message: `unknown key "max-lenght" in rules. Did you mean max-length? ${RULE_KEYS}` }]);
    // tep.yml's output section is the command line's, not the library's.
    expect(problemsOf({ version: 2, output: { count: 3 } })).toEqual([{ keys: ['output'], message: `unknown key "output" in the top level. ${LIBRARY_KEYS}` }]);
  });

  test('resolveConfig reports every value that is not valid at once, each with its key', { tag: '@feature:library' }, () => {
    expect(problemsOf({ version: 2, rules: { 'min-digits': 9 }, 'typing-mode': 'three-finger', site: 'x', options: { strength: 'huge' }, sentence: { shrink: 'no' } })).toEqual([
      { keys: ['typing-mode'], message: `typing-mode: "three-finger" is not a typing mode. ${TYPING_MODE_NAMES} Did you mean ten-finger?` },
      { keys: ['site'], message: `site: "x" is not a site preset. ${SITE_NAMES}` },
      { keys: ['rules.min-digits'], message: 'rules.min-digits must be from 0 to 4; found 9.' },
      { keys: ['sentence.shrink'], message: 'sentence.shrink must be one of none, vowels, ends; found "no". Did you mean none?' },
      { keys: ['options.strength'], message: 'options.strength must be minimal, everyday, strong, very-strong, master-password, or a number of bits from 0 to 256; found "huge".' },
    ]);
  });

  test('resolveConfig refuses rules that contradict each other, and fixes nothing to make them fit', { tag: '@feature:library' }, () => {
    expect(lib.resolveConfig({ version: 2, rules: { 'min-length': 30, 'max-length': 20 } })).toEqual({
      ok: false,
      problems: [{ keys: ['rules.min-length', 'rules.max-length'], message: 'The minimum length (30) is above the maximum (20).' }],
    });
    expect(lib.resolveConfig({ version: 2, site: 'no-symbols', options: { separator: ';' } })).toEqual({
      ok: false,
      problems: [{ keys: ['options.separator'], message: '";" is chosen as the separator, but it is not an allowed symbol. Choose Auto to use one the site allows.' }],
    });
  });

  test('resolveConfig warns, and still resolves, when a target is out of reach, an option has no use or no sentence fits exactly', { tag: '@feature:library' }, () => {
    const reach = lib.resolveConfig({ version: 2, site: 'short-max-16', 'typing-mode': 'two-finger', options: { strength: 'master-password', 'avoid-pinky': true } });
    expect({ ...reach, settings: null }).toEqual({
      ok: true,
      settings: null,
      warnings: [
        { keys: ['options.strength', 'rules.max-length'], message: 'The target of 72 bits is out of reach: these rules allow at most 30.4 bits, so the strongest passwords they allow are made instead.' },
        {
          keys: ['options.avoid-pinky'],
          message: 'options.avoid-pinky sets avoid pinky stretches to on, which Two-finger typing has no use for (two index fingers have no pinky to stretch). It still shapes the passwords as set.',
        },
      ],
      notes: [],
      changed: ['strength', 'avoid-pinky'],
    });

    const narrow = lib.resolveConfig({ version: 2, rules: { 'min-length': 4, 'max-length': 6, 'min-uppercase': 0, 'min-digits': 0, 'min-symbols': 0 } });
    expect(narrow.warnings).toEqual([
      {
        keys: ['rules.min-length', 'rules.max-length'],
        message: 'No sentence the tool draws fits these rules exactly, so generate draws the nearest one and fits it. No sentence fits between 4 and 6 characters. Try widening the length range.',
      },
    ]);
    const nearest = lib.generate(narrow.settings, { count: 3 });
    expect(nearest.ok).toBe(true);
    expect(breakers(nearest.suggestions!.map((s) => s.password), { ...TYPICAL, min: 4, max: 6, upper: 0, digits: 0, symbols: 0 })).toEqual([]);
    expect(nearest.warnings!.length).toBeGreaterThan(0);
  });

  test('generate draws a sentence and makes one password from it, with its checks, its readings and its bits', { tag: '@feature:library' }, () => {
    const outcome = lib.generate(settingsOf({ version: 2 }));
    expect(Object.keys(outcome).sort()).toEqual(['drawnBits', 'ok', 'sentence', 'suggestions', 'warnings']);
    expect(outcome.ok).toBe(true);
    expect(outcome.drawnBits).toBeCloseTo(45.99494416920281, 9);
    expect(outcome.sentence!.text).toMatch(/^\S+( \S+){3,}$/);
    expect(outcome.suggestions).toHaveLength(1);

    const s = outcome.suggestions![0]!;
    expect(Object.keys(s).sort()).toEqual(['bits', 'checks', 'hint', 'password', 'readings']);
    expect(s.hint).toBe(outcome.sentence!.text);
    expect(broken(s.password, TYPICAL)).toEqual([]);
    expect(s.checks.map((c) => [c.rule, c.met])).toEqual([
      ['12-32 characters', true],
      ['Only allowed symbols', true],
      ['Uppercase letter', true],
      ['Digit', true],
      ['Symbol', true],
      ['Not a common password', true],
    ]);
    for (const check of s.checks) expect(check.how.length, check.rule).toBeGreaterThan(0);
    expect(s.bits).toBeGreaterThan(0);

    const { strength, raw, difficulty, memorability } = s.readings;
    expect(strength).toEqual({ label: 'Strength', value: expect.stringMatching(/^\d+$/), band: expect.stringMatching(/^(high|mid|low)$/), text: expect.stringMatching(new RegExp(`^Strength \\d+ bits, (high|fair|low): ${STRENGTH_TEXT}$`)) });
    expect(raw).toEqual({ label: 'Raw', value: expect.stringMatching(/^\d+$/), band: null, text: `Raw ${raw.value} bits: ${RAW_TEXT}` });
    expect(difficulty).toEqual({
      label: 'Difficulty',
      value: expect.stringMatching(/^\d+$/),
      band: expect.stringMatching(/^(high|mid|low)$/),
      level: expect.any(Number),
      text: `Difficulty ${difficulty.value}, ${DIFFICULTY_LABELS[difficulty.level!]!.toLowerCase()} (ten-finger)`,
    });
    expect(memorability).toEqual({ label: 'Memorability', value: expect.stringMatching(/^\d+$/), band: expect.stringMatching(/^(high|mid|low)$/), text: `Memorability ${memorability.value} of 100: ${MEMORABILITY_TEXT}` });
    // The readings are the ones scorePassword gives for the password and its hint.
    expect(s.readings).toEqual(lib.scorePassword(s.password, s.hint, 'ten-finger'));
  });

  test('generate makes as many passwords as asked, 1 to 20, and keeps a drawn sentence for Refresh, even through JSON', { tag: '@feature:library' }, () => {
    const settings = settingsOf({ version: 2 });
    const first = lib.generate(settings, { count: 20 });
    expect(first.suggestions).toHaveLength(20);
    expect(new Set(first.suggestions!.map((s) => s.password)).size).toBe(20);
    expect(new Set(first.suggestions!.map((s) => s.hint))).toEqual(new Set([first.sentence!.text]));
    for (const s of first.suggestions!) expect(s.checks.filter((c) => !c.met), s.password).toEqual([]);

    const kept = JSON.parse(JSON.stringify(first.sentence)) as unknown;
    const again = lib.generate(settings, { sentence: kept, count: 3 });
    expect(again.suggestions).toHaveLength(3);
    expect({ text: again.sentence!.text, drawnBits: again.drawnBits, hints: [...new Set(again.suggestions!.map((s) => s.hint))] }).toEqual({ text: first.sentence!.text, drawnBits: first.drawnBits, hints: [first.sentence!.text] });
    // Another draw, with no sentence given, is another sentence (one in 2^46 that it is not).
    expect(lib.generate(settings).sentence!.text).not.toBe(first.sentence!.text);

    for (const [count, found] of [[0, '0'], [21, '21'], [2.5, '2.5'], ['3', '3']] as const) {
      expect(lib.generate(settings, { count })).toEqual({ ok: false, problem: { keys: [], message: `count must be a whole number from 1 to 20; found ${found}.` } });
    }
  });

  test('generate fits a sentence of your own, and one left as written has one version with the same figures as tep g', { tag: '@feature:library' }, () => {
    const own = lib.generate(settingsOf(CONFIG_AS_WRITTEN), { sentence: SENTENCE, count: 3 });
    expect(own).toEqual({
      ok: true,
      suggestions: [
        {
          password: LOWERCASE,
          hint: SENTENCE,
          checks: [
            { rule: '12-32 characters', met: true, how: '28 characters' },
            { rule: 'Only allowed symbols', met: true, how: 'no symbols used' },
            { rule: 'Not a common password', met: true, how: 'not one of the 10,001 most common passwords' },
          ],
          readings: {
            strength: { label: 'Strength', value: '56', band: 'high', text: `Strength 56 bits, high: ${STRENGTH_TEXT}` },
            raw: { label: 'Raw', value: '153', band: null, text: `Raw 153 bits: ${RAW_TEXT}` },
            difficulty: { label: 'Difficulty', value: '25', band: 'high', level: 1, text: 'Difficulty 25, easy (ten-finger)' },
            memorability: { label: 'Memorability', value: '85', band: 'high', text: `Memorability 85 of 100: ${MEMORABILITY_TEXT}` },
          },
          bits: expect.closeTo(48.816988561920084, 9),
        },
      ],
      warnings: [ONE_VERSION],
    });
    // With the defaults it is fitted like any sentence, and nothing says it was drawn.
    const fitted = lib.generate(settingsOf({ version: 2 }), { sentence: SENTENCE, count: 10 });
    expect(Object.keys(fitted).sort()).toEqual(['ok', 'suggestions', 'warnings']);
    expect(fitted.suggestions).toHaveLength(10);
    expect(breakers(fitted.suggestions!.map((s) => s.password), TYPICAL)).toEqual([]);
    for (const s of fitted.suggestions!) expect(s.hint).toMatch(/^\d+ Sally eats sweets on Sundays$/);
  });

  test('generate gives a problem, never an exception, for a sentence it cannot use', { tag: '@feature:library' }, () => {
    const settings = settingsOf({ version: 2 });
    const problem = (sentence: unknown, from = settings) => {
      const outcome = lib.generate(from, { sentence });
      expect(Object.keys(outcome).sort()).toEqual(['ok', 'problem']);
      expect(outcome.ok).toBe(false);
      return outcome.problem!.message;
    };
    expect(problem('   ')).toBe('Type a sentence, such as "Sally eats sweets on Sundays".');
    expect(problem('!!! ???')).toBe('It has no words made of the letters a-z or digits, which are what the keyboard model types (accents are fine), such as "Sally eats sweets on Sundays".');
    expect(problem({ text: 'not drawn' })).toBe('sentence must be a string, or a DrawnSentence from an earlier outcome.');
    expect(problem('x'.repeat(1000))).toBe('The sentence is 1000 characters; 512 is the most this tool takes. Use a shorter sentence.');
    // Left as written, the sentence has one length, so the figure in the problem is the same on every run.
    const noPadding = settingsOf({ ...CONFIG_AS_WRITTEN, rules: { ...CONFIG_AS_WRITTEN.rules, 'min-length': 40, 'max-length': 60 }, sentence: { ...CONFIG_AS_WRITTEN.sentence, padding: false } });
    expect(problem(SENTENCE, noPadding)).toBe('Your sentence makes 28 characters, under the 40 minimum. Add a few words or lower the minimum.');
  });

  test('every site preset with every typing mode resolves and makes passwords that obey the preset', { tag: '@feature:library' }, () => {
    for (const [site, rules] of Object.entries(SITES)) {
      for (const mode of lib.TYPING_MODES) {
        const outcome = lib.generate(settingsOf({ version: 2, site, 'typing-mode': mode.name }), { count: 5 });
        const made = `${site} with ${mode.name}`;
        expect(outcome.ok, made).toBe(true);
        expect(outcome.suggestions!.length, made).toBeGreaterThan(0);
        expect(breakers(outcome.suggestions!.map((s) => s.password), rules), made).toEqual([]);
        for (const s of outcome.suggestions!) {
          expect(s.checks.filter((c) => !c.met), `${made}: ${s.password}`).toEqual([]);
          expect(s.readings.difficulty.text).toContain(`(${mode.name === 'quick' ? 'minimal-quick' : mode.name})`);
        }
      }
    }
  });

  test('scorePassword reads a password from itself and its hint alone, for the typing mode given', { tag: '@feature:library' }, () => {
    const password = '5;W@vy;ztwrds;dr@w;rndr';
    const hint = '5 wavy stewards draw reindeer';
    const cold = lib.scorePassword(password, hint);
    expect(cold).toEqual({
      strength: { label: 'Strength', value: '70', band: 'high', text: `Strength 70 bits, high: ${STRENGTH_TEXT}` },
      raw: { label: 'Raw', value: '151', band: null, text: `Raw 151 bits: ${RAW_TEXT}` },
      difficulty: { label: 'Difficulty', value: '50', band: 'mid', level: 2, text: 'Difficulty 50, moderate (ten-finger)' },
      memorability: { label: 'Memorability', value: '67', band: 'mid', text: `Memorability 67 of 100: ${MEMORABILITY_TEXT}` },
    });
    // The same in a year: nothing but the two texts and the typing mode goes in.
    expect(lib.scorePassword(password, hint)).toEqual(cold);
    expect(lib.scorePassword(password, hint, 'ten-finger')).toEqual(cold);
    expect(lib.scorePassword(password, hint, 'one-handed').difficulty.text).toBe('Difficulty 50, moderate (one-handed)');
    expect(lib.scorePassword('x', 'y', 'minimal-quick').difficulty.text).toBe('Difficulty 25, easy (minimal-quick)');
    expect(lib.scorePassword('x', 'y', 'quick').difficulty.text).toBe('Difficulty 25, easy (minimal-quick)');

    // Without a hint there is nothing to measure memorability against, and no words to count for difficulty.
    const noHint = { label: 'Memorability', value: 'n/a', band: null, text: 'Memorability needs a hint: it measures how closely the password still looks like its sentence' };
    expect(lib.scorePassword(password, '')).toEqual({
      ...cold,
      difficulty: { label: 'Difficulty', value: '49', band: 'mid', level: 2, text: 'Difficulty 49, moderate (ten-finger)' },
      memorability: noHint,
    });
    expect(lib.scorePassword(password, ' ').memorability).toEqual(noHint);
    const weak = lib.scorePassword('Tr0ub4dor&3', '');
    expect([weak.strength.value, weak.strength.band, weak.raw.value, weak.difficulty.value, weak.difficulty.band, weak.difficulty.level]).toEqual(['32', 'low', '72', '34', 'high', 1]);

    expect(() => lib.scorePassword(password, hint, 'three-finger')).toThrow(RangeError);
    expect(() => lib.scorePassword(password, hint, 'three-finger')).toThrow(`"three-finger" is not a typing mode. ${TYPING_MODE_NAMES} Did you mean ten-finger?`);
  });

  test('text longer than the fields of the web app hold is refused at once, each function its own way: nothing hangs or runs out of memory', { tag: '@feature:library' }, () => {
    // In a process of its own, with little memory and a time limit: a password of 100,000 letters once ran out of memory,
    // and 100,000 characters of a password or 52,000 of a hint overflowed the stack. zxcvbn's reading had no limit at
    // all: 2,000 letters took 37 s.
    const file = path.join(APP, 'limits.mjs');
    fs.writeFileSync(
      file,
      text(
        "import { configFromYaml, generate, readRulesText, resolveConfig, scorePassword } from '@salientform/elegant-passwords';",
        "import { zxcvbnReading } from '@salientform/elegant-passwords/zxcvbn';",
        'const { settings } = resolveConfig({ version: 2 });',
        'const thrown = (call) => { try { call(); return null; } catch (e) { return `${e.name}: ${e.message}`; } };',
        'const rejected = (promise) => promise.then(() => null, (e) => `${e.name}: ${e.message}`);',
        "const long = 'x'.repeat(1_000_000);",
        'const started = performance.now();',
        'const out = {',
        "  letters: thrown(() => scorePassword('a'.repeat(100_000), '')),",
        "  mixed: thrown(() => scorePassword('ab1!'.repeat(25_000), '')),",
        "  hint: thrown(() => scorePassword('Correct Horse', 'x'.repeat(52_000))),",
        "  over: [thrown(() => scorePassword('a'.repeat(129), '')), thrown(() => scorePassword('a', 'x'.repeat(769)))],",
        "  within: scorePassword('a'.repeat(128), 'x'.repeat(768)).strength.label,",
        "  zxcvbn: [await rejected(zxcvbnReading('a'.repeat(2_000))), await rejected(zxcvbnReading('ab1!'.repeat(25_000))), await rejected(zxcvbnReading('a'.repeat(129)))],",
        "  zxcvbnWithin: (await zxcvbnReading('a'.repeat(128))).label,",
        "  typingMode: thrown(() => scorePassword('a', '', long))?.slice(0, 14),",
        "  sentence: generate(settings, { sentence: 'word '.repeat(200_000) }),",
        "  rules: readRulesText('8-20 characters. '.repeat(200_000)),",
        "  yaml: configFromYaml('version: 2\\n'.repeat(200_000)),",
        "  names: resolveConfig({ version: 2, 'typing-mode': long, site: long, [long]: 1 }).problems.map((p) => p.message.slice(0, 16)),",
        '};',
        'console.log(JSON.stringify({ ...out, quick: performance.now() - started < 5_000 }));',
      ),
    );
    const r = spawnSync(process.execPath, ['--max-old-space-size=256', file], { cwd: APP, env: { HOME, PATH: NO_TOOLS }, encoding: 'utf8', timeout: 60_000 });
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: '' });
    expect(JSON.parse(r.stdout)).toEqual({
      letters: 'RangeError: The password is 100000 characters; 128 is the most this tool scores.',
      mixed: 'RangeError: The password is 100000 characters; 128 is the most this tool scores.',
      // A hint up to the longest generate returns: the 512 of a sentence and what fitting adds.
      hint: 'RangeError: The hint is 52000 characters; 768 is the most this tool takes.',
      over: ['RangeError: The password is 129 characters; 128 is the most this tool scores.', 'RangeError: The hint is 769 characters; 768 is the most this tool takes.'],
      within: 'Strength',
      zxcvbn: [
        'RangeError: The password is 2000 characters; 128 is the most this tool scores.',
        'RangeError: The password is 100000 characters; 128 is the most this tool scores.',
        'RangeError: The password is 129 characters; 128 is the most this tool scores.',
      ],
      zxcvbnWithin: 'very weak',
      typingMode: 'RangeError: "x',
      sentence: { ok: false, problem: { keys: [], message: 'The sentence is 1000000 characters; 512 is the most this tool takes. Use a shorter sentence.' } },
      rules: { rules: {}, understood: [], unsupported: ['The rules text is 3400000 characters; 2000 is the most this tool reads. Copy just the password rules.'] },
      yaml: { ok: false, problems: [{ line: 1, message: 'the text is 2148 KB, too big to be a configuration (they are a few hundred bytes).' }] },
      names: ['unknown key "xxx'],
      quick: true,
    });
  });

  test('readRulesText reads sign-up text as rules, with what it understood and what it cannot keep', { tag: '@feature:library' }, () => {
    expect(lib.readRulesText('8-20 characters, at least one number and one of !@#$%')).toEqual({
      rules: { 'min-length': 8, 'max-length': 20, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#$%' },
      understood: ['8-20 characters', 'a digit', 'a symbol from !@#$%'],
      unsupported: [],
    });
    // The README's own example.
    expect(lib.readRulesText('8 to 20 characters, one symbol')).toEqual({ rules: { 'min-length': 8, 'max-length': 20, 'min-symbols': 1 }, understood: ['8-20 characters', 'a symbol'], unsupported: [] });
    expect(lib.readRulesText('any symbol except ; and ?')).toEqual({ rules: { symbols: '!@#$%^&*-_.,' }, understood: ['not ; ?'], unsupported: [] });
    expect(lib.readRulesText('exactly 300 characters')).toEqual({ rules: {}, understood: [], unsupported: ['exactly 300 characters: this tool makes at most 128'] });
    expect(lib.readRulesText('hello')).toEqual({ rules: {}, understood: [], unsupported: [] });
    expect(lib.readRulesText('x'.repeat(2001))).toEqual({ rules: {}, understood: [], unsupported: ['The rules text is 2001 characters; 2000 is the most this tool reads. Copy just the password rules.'] });
    // What it read merges into a configuration.
    const read = lib.readRulesText('8-20 characters, at least one number and one of !@#$%');
    const outcome = lib.generate(settingsOf({ version: 2, rules: read.rules }), { count: 5 });
    expect(breakers(outcome.suggestions!.map((s) => s.password), { ...TYPICAL, min: 8, max: 20, allowed: '!@#$%' })).toEqual([]);
  });

  test('configFromYaml reads tep.yml text as a configuration, or gives every problem with its line and key path', { tag: '@feature:library' }, () => {
    expect(lib.configFromYaml('version: 2\ntyping-mode: one-handed\nsite: short-max-16\n')).toEqual({ ok: true, config: { version: 2, 'typing-mode': 'one-handed', site: 'short-max-16' } });
    // A version 1 file comes back as version 2.
    expect(lib.configFromYaml('version: 1\nmode: quick\nrules:\n  max-length: 20\n')).toEqual({ ok: true, config: { version: 2, 'typing-mode': 'quick', rules: { 'max-length': 20 } } });

    expect(lib.configFromYaml('version: 2\nrules:\n  max-length: 999\n  min-digits: lots\n')).toEqual({
      ok: false,
      problems: [
        { path: 'rules.max-length', line: 3, message: 'rules.max-length must be from 1 to 128; found 999.' },
        { path: 'rules.min-digits', line: 4, message: 'rules.min-digits must be a whole number from 0 to 4; found "lots".' },
      ],
    });
    expect(lib.configFromYaml('')).toEqual({ ok: false, problems: [{ line: 1, message: 'the configuration is empty. It starts with "version: 2".' }] });
    expect(lib.configFromYaml('version: 3\n')).toEqual({ ok: false, problems: [{ path: 'version', line: 1, message: 'version 3 was written by a newer release; this one reads versions 1 and 2.' }] });
    expect(lib.configFromYaml('version: 2\nrules: [\n')).toEqual({ ok: false, problems: [{ line: 3, message: 'Flow sequence in block collection must be sufficiently indented and end with a ]' }] });
    // A pair half written, or a value that is not plain, is a problem with its line, as it is for tep.
    for (const [content, problems] of HALF_WRITTEN) {
      expect({ content, ...lib.configFromYaml(content) }).toMatchObject({ content, ok: false, problems: problems.map(([line, message]) => ({ line, message })) });
    }
    // A tep.yml may hold the command line's output section: it is checked as tep checks it, and is no part of the configuration.
    expect(lib.configFromYaml(BANK)).toEqual({ ok: true, config: { version: 2, 'typing-mode': 'two-finger', site: 'short-max-16' } });
    expect(lib.configFromYaml('version: 2\noutput:\n  count: 99\n  sort: random\n')).toEqual({
      ok: false,
      problems: [
        { path: 'output.count', line: 3, message: 'output.count must be from 1 to 20; found 99.' },
        { path: 'output.sort', line: 4, message: 'output.sort must be one of memorability, difficulty, strength; found "random".' },
      ],
    });
    expect(lib.configFromYaml('version: 2\noutput:\n  order: strength\n')).toEqual({ ok: false, problems: [{ path: 'output.order', line: 3, message: 'unknown key "order" in output. The keys there are: count, sort.' }] });
  });

  test('configToYaml writes a configuration as tep.yml text with comments, which configFromYaml reads back', { tag: '@feature:library' }, () => {
    const config = {
      version: 2,
      'app-mode': 'sentences',
      'typing-mode': 'two-finger',
      site: 'short-max-16',
      rules: { 'max-length': 14, symbols: '!@#' },
      options: { strength: 'strong', separator: 'none' },
      sentence: { shrink: 'ends', 'target-length': 'none' },
      swaps: { off: ['o>0'], custom: [{ from: 'tion', to: 'shn' }] },
    };
    const yaml = lib.configToYaml(config);
    expect(yaml).toBe(
      text(
        'version: 2',
        'app-mode: sentences         # sentences',
        'typing-mode: two-finger     # two-finger | ten-finger | one-handed | quick',
        '',
        'site: short-max-16          # 8-16, !@#$%&*; rules below replace its values',
        'rules:',
        '  max-length: 14',
        '  symbols: "!@#"',
        '',
        'options:                    # set one by one; the Two-finger preset fills in any left out',
        '  strength: strong',
        '  separator: none',
        '',
        'sentence:                   # how every sentence is fitted to the rules',
        '  shrink: ends',
        '  target-length: none',
        '',
        'swaps:',
        '  off: ["o>0"]',
        '  custom:',
        '    - { from: tion, to: shn }',
      ),
    );
    expect(lib.configFromYaml(yaml)).toEqual({ ok: true, config });
    expect(lib.configToYaml({ version: 2 })).toBe(
      text(
        'version: 2',
        'app-mode: sentences         # sentences',
        'typing-mode: ten-finger     # two-finger | ten-finger | one-handed | quick',
        '',
        '',
        'options: preset             # the Ten-finger options as Elegant Passwords sets them, now and as they change',
      ),
    );
    expect(() => lib.configToYaml({ version: 2, rules: { 'max-length': 999 } })).toThrow(TypeError);
    expect(() => lib.configToYaml({ version: 2, rules: { 'max-length': 999 } })).toThrow('not a valid configuration: rules.max-length must be from 1 to 128; found 999.');
  });

  test('the zxcvbn entry gives the zxcvbn reading of a password: its word, its crack time and how it was estimated', { tag: '@feature:library' }, async () => {
    const weak = await zxcvbnEntry.zxcvbnReading('password');
    expect(Object.keys(weak).sort()).toEqual(['checkedAt', 'crackTime', 'estimator', 'fill', 'guessesLog10', 'label', 'score']);
    expect({ ...weak, checkedAt: '', guessesLog10: 0 }).toEqual({
      label: 'very weak',
      crackTime: 'less than a second',
      fill: 10,
      score: 0,
      estimator: 'zxcvbn 4.4.2, offline slow hashing (10^4 guesses/s)',
      checkedAt: '',
      guessesLog10: 0,
    });
    expect(new Date(weak.checkedAt).toISOString()).toBe(weak.checkedAt);
    expect(Math.abs(Date.now() - Date.parse(weak.checkedAt))).toBeLessThan(60_000);

    const strong = await zxcvbnEntry.zxcvbnReading('5;W@vy;ztwrds;dr@w;rndr');
    expect({ label: strong.label, crackTime: strong.crackTime }).toEqual({ label: 'strong', crackTime: 'centuries' });
    expect(strong.guessesLog10).toBeGreaterThan(weak.guessesLog10);
    expect(strong.fill).toBeGreaterThan(weak.fill);
  });
});
