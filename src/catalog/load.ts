// Loading a catalogue: each part checked against its schema, then the parts
// checked against each other, then frozen. A front end loads one at startup
// and installs it (src/lib/catalog.ts); a check that fails stops startup
// with the file and the path of every problem. `bundled()` is the English
// catalogue this folder holds, built once.

import commonPasswords from './languages/en/common-passwords.json';
import grammar from './languages/en/grammar.json';
import language from './languages/en/language.json';
import words from './languages/en/words.json';
import layout from './layouts/us-qwerty/layout.json';
import typing from './layouts/us-qwerty/typing.json';
import swaps from './languages/en/swaps.json';
import { PART_SCHEMAS, WORD_LISTS, type Catalog, type PartName } from './schema';
import limits from './shared/limits.json';
import presets from './shared/presets.json';
import { hasPosition, parseRule, ruleTokens } from './swapRules';

/** One part as read from its folder: the folder, for messages, and each file's contents by its name without ".json". */
export interface PartFiles {
  /** The part's folder within the catalogue: "languages/en". */
  folder: string;
  files: Readonly<Record<string, unknown>>;
}

/** The files of a catalogue's three parts. */
export type CatalogParts = Record<PartName, PartFiles>;

/** A problem in one file: the file, the path within it ("" for the whole file), and what is wrong. */
export interface CatalogProblem {
  file: string;
  path: string;
  message: string;
}

/** A catalogue that failed its check. Its message names every problem; `file` and `path` are the first one's. */
export class CatalogError extends Error {
  readonly file: string;
  readonly path: string;

  constructor(readonly problems: readonly CatalogProblem[]) {
    super(`The configuration library is not valid: ${problems.map((p) => `${p.file}${p.path ? ` at ${p.path}` : ''}: ${p.message}`).join('; ')}.`);
    this.name = 'CatalogError';
    this.file = problems[0]?.file ?? '';
    this.path = problems[0]?.path ?? '';
  }
}

/** The file a part's key names: `commonPasswords` is common-passwords.json. */
const fileOf = (folder: string, key: string) => `${folder}/${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}.json`;

/** A key path as written in a message: "rows[2].keys". */
const pathText = (path: readonly PropertyKey[]) => path.map((k, i) => (typeof k === 'number' ? `[${k}]` : `${i ? '.' : ''}${String(k)}`)).join('');

/** A part checked by its schema: its data (a copy, so freezing it leaves the caller's objects alone), or each issue placed in its file. */
function checkPart(name: PartName, part: PartFiles | undefined): { data?: unknown; problems: CatalogProblem[] } {
  if (!part || typeof part !== 'object' || typeof part.files !== 'object' || part.files === null) {
    return { problems: [{ file: `(${name})`, path: '', message: 'the part is missing: a catalogue has a shared part, a layout and a language' }] };
  }
  const checked = PART_SCHEMAS[name].safeParse(part.files);
  if (checked.success) return { data: checked.data, problems: [] };
  const problems = checked.error.issues.flatMap((issue): CatalogProblem[] => {
    const [file, ...rest] = issue.path;
    // A file the part does not know comes as an unknown key of the part itself.
    if (file === undefined && issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ file: fileOf(part.folder, key), path: '', message: 'a file the catalogue does not know' }));
    }
    if (file === undefined) return [{ file: part.folder, path: '', message: issue.message }];
    return [{ file: fileOf(part.folder, String(file)), path: pathText(rest), message: rest.length === 0 && issue.code === 'invalid_type' && issue.input === undefined ? 'the file is missing' : issue.message }];
  });
  return { problems };
}

/**
 * A language's files checked against each other: every word spelled in its
 * alphabet, every list word within the word-length range and on its list
 * once, the vowels among the letters, the rule number words' units and tens
 * among them, each padding run as long as its place says, and the common
 * passwords each listed once.
 */
function languageProblems({ language, words, commonPasswords }: Catalog['language'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (key: string, path: string, message: string) => problems.push({ file: fileOf(folder, key), path, message });
  const alphabet = new Set(language.alphabet);
  if (alphabet.size !== language.alphabet.length || language.alphabet !== language.alphabet.toLowerCase()) at('language', 'alphabet', 'the alphabet is lowercase letters, each once');
  const spelled = (w: string) => [...w].every((c) => alphabet.has(c));
  for (const key of ['vowels', 'strengthVowels'] as const) if (!spelled(language[key])) at('language', key, `"${language[key]}" has a letter outside the alphabet`);
  for (const key of ['smallWords', 'easeExcluded'] as const) {
    language[key].forEach((w, i) => spelled(w) || at('language', `${key}[${i}]`, `"${w}" is not spelled in the alphabet`));
  }
  for (const key of ['units', 'tens'] as const) {
    language[key].forEach((w, i) => w in language.ruleNumberWords || at('language', `${key}[${i}]`, `"${w}" is not one of ruleNumberWords`));
  }
  language.paddingSequences.forEach((runs, i) =>
    runs.forEach((run, j) => run.length === i + 1 || at('language', `paddingSequences[${i}][${j}]`, `"${run}" is not ${i + 1} digit${i ? 's' : ''} long, as its place says`)),
  );

  const { min, max } = words.wordLength;
  if (min > max) at('words', 'wordLength', `the shortest, ${min}, is longer than the longest, ${max}`);
  for (const key of WORD_LISTS) {
    const seen = new Set<string>();
    words[key].forEach((w, i) => {
      const problem = !spelled(w) ? 'is not spelled in the alphabet' : w.length < min || w.length > max ? `is not ${min}-${max} letters long` : seen.has(w) ? 'is on the list twice' : undefined;
      if (problem) at('words', `${key}[${i}]`, `"${w}" ${problem}`);
      seen.add(w);
    });
  }

  const passwords = new Set<string>();
  commonPasswords.passwords.forEach((p, i) => {
    if (passwords.has(p)) at('commonPasswords', `passwords[${i}]`, `"${p}" is on the list twice`);
    passwords.add(p);
  });
  return problems;
}

/**
 * A language's swap sets checked: ids once each; one set of the user's own
 * (custom, its rules empty: they come from the settings) and one of the
 * swaps for typing ease; every other set with rules, each rule in the
 * notation (swapRules.ts) with its `from` spelled in the alphabet; a
 * position only on the ease set (the twists are drawn anywhere: a position
 * there would be ignored); an ease swap's `to` in the alphabet too, so it
 * never adds a digit or symbol; a built-in swap's `to` without capitals, and
 * its key (`from>to`, what `swaps.off` names) in no other built-in set.
 * Whether a `to` is on the keyboard is the layout's to say (swapsOnLayout).
 */
function swapProblems({ language, swaps }: Catalog['language'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (path: string, message: string) => problems.push({ file: fileOf(folder, 'swaps'), path, message });
  const alphabet = new Set(language.alphabet);
  const spelled = (w: string) => [...w].every((c) => alphabet.has(c));
  const ids = new Set<string>();
  const keys = new Map<string, string>();
  for (const kind of ['custom', 'ease'] as const) {
    const count = swaps.sets.filter((s) => s.kind === kind).length;
    if (count !== 1) at('sets', `a language has one set of kind ${kind}; this one has ${count}`);
  }
  swaps.sets.forEach((set, i) => {
    if (ids.has(set.id)) at(`sets[${i}].id`, `"${set.id}" names two sets`);
    ids.add(set.id);
    const tokens = ruleTokens(set.rules);
    if (set.kind === 'custom') {
      if (tokens.length) at(`sets[${i}].rules`, "the user's own swaps come from their settings, so this set's rules are empty");
      return;
    }
    if (!tokens.length) at(`sets[${i}].rules`, 'a set has at least one rule');
    const seen = new Set<string>();
    for (const token of tokens) {
      const rule = parseRule(token);
      const problem = !rule
        ? 'is not a swap rule: write from>to, from^>to (word end only) or from!letters>to (not before those letters)'
        : !spelled(rule.from) || (rule.notBefore !== undefined && !spelled(rule.notBefore))
          ? 'has a letter outside the alphabet'
          : set.kind !== 'ease' && hasPosition(rule)
            ? 'has a position, which only the swaps for typing ease take'
            : set.kind === 'ease' && !spelled(rule.to)
              ? 'swaps to something other than letters: a swap for typing ease never adds a digit or symbol'
              : rule.to !== rule.to.toLowerCase()
                ? 'swaps to a capital, which would make the case alternate inside a word'
                : rule.from === rule.to
                  ? 'swaps a text for itself'
                  : seen.has(`${rule.from}>${rule.to}`)
                    ? 'is in the set twice'
                    : set.kind !== 'ease' && keys.has(`${rule.from}>${rule.to}`)
                      ? `is in the set "${keys.get(`${rule.from}>${rule.to}`)}" too, so swaps.off could not tell them apart`
                      : undefined;
      if (problem) at(`sets[${i}].rules`, `"${token}" ${problem}`);
      if (!rule) continue;
      seen.add(`${rule.from}>${rule.to}`);
      if (set.kind !== 'ease') keys.set(`${rule.from}>${rule.to}`, set.id);
    }
  });
  return problems;
}

/**
 * A language's grammar checked: no clause listed twice; the joiner spelled
 * in the alphabet; the slot priorities each naming a slot once, and never
 * the number (it is no word: it never becomes an initial or two letters,
 * and glues onto the next word on its own); the number range low to high,
 * from 1 (a number never starts with 0) and within the most digits.
 * Which slots a clause holds, and which word list a pool names, the schema
 * checks.
 */
function grammarProblems({ language, grammar }: Catalog['language'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (path: string, message: string) => problems.push({ file: fileOf(folder, 'grammar'), path, message });
  const clauses = new Set<string>();
  grammar.clauses.forEach((clause, i) => {
    if (clauses.has(String(clause))) at(`clauses[${i}]`, 'the clause is listed twice');
    clauses.add(String(clause));
  });
  if (![...grammar.joiner].every((c) => language.alphabet.includes(c))) at('joiner', `"${grammar.joiner}" is not spelled in the alphabet`);
  for (const [key, slots] of Object.entries(grammar.slotPriorities)) {
    slots.forEach((slot, i) => {
      if (slot === 'num') at(`slotPriorities.${key}[${i}]`, 'the number is no word: it takes no priority');
      else if (slots.indexOf(slot) !== i) at(`slotPriorities.${key}[${i}]`, `"${slot}" is listed twice`);
    });
  }
  const { min, max } = grammar.numberRange;
  if (min < 1) at('numberRange.min', 'a number starts at 1: it never starts with 0');
  if (min > max) at('numberRange', `the lowest, ${min}, is above the highest, ${max}`);
  if (String(max).length > grammar.maxDigits) at('numberRange.max', `${max} has more than maxDigits (${grammar.maxDigits}) digits`);
  return problems;
}

/** The shared presets checked: the comfort shares rise from the strictest comfort to the most relaxed. */
function presetProblems({ presets }: Catalog['shared'], folder: string): CatalogProblem[] {
  const shares = Object.entries(presets.comfortShares);
  return shares.flatMap(([comfort, share], i) =>
    i > 0 && share <= shares[i - 1]![1]
      ? [{ file: fileOf(folder, 'presets'), path: `comfortShares.${comfort}`, message: `${share} is not above the stricter comfort's ${shares[i - 1]![1]}: each comfort keeps more words than the one before` }]
      : [],
  );
}

/** Every character a layout's keys type: each row's base and shifted characters, and the space bar's. */
const layoutChars = (layout: Catalog['layout']['layout']): Set<string> => new Set([...layout.rows.flatMap((r) => [...r.base, ...r.shifted]), layout.space.key]);

/** A symbol: neither a letter nor a digit (in any script) nor white space. */
const isSymbolChar = (c: string) => !/[\p{L}\p{N}\s]/u.test(c);

/**
 * A layout's files checked against each other: each character on the board
 * once and none of the rows' white space (only the space bar types that),
 * each row's shifted characters as many as its base ones, every base key
 * under exactly one finger and no finger on a key the rows lack, the home
 * keys under their own hand and the pinkies' under the pinkies, the
 * off-model press on the board; then typing.json's symbols on the board,
 * symbols and each once, the default allowed ones among them, and a name
 * for each row and the space bar.
 */
function layoutProblems({ layout, typing }: Catalog['layout'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (key: string, path: string, message: string) => problems.push({ file: fileOf(folder, key), path, message });
  const placed = new Map<string, string>();
  const place = (c: string, path: string) => {
    if (placed.has(c)) at('layout', path, `"${c}" is on the board twice (at ${placed.get(c)} too)`);
    else placed.set(c, path);
  };
  layout.rows.forEach((row, i) => {
    const base = [...row.base];
    const shifted = [...row.shifted];
    if (base.length !== shifted.length) at('layout', `rows[${i}]`, `the row has ${base.length} base characters and ${shifted.length} shifted ones: each key types one of each`);
    for (const [key, chars] of [['base', base], ['shifted', shifted]] as const) {
      for (const c of chars) {
        if (/\s/.test(c)) at('layout', `rows[${i}].${key}`, 'a key on the rows types white space: only the space bar does');
        else place(c, `rows[${i}].${key}`);
      }
    }
  });
  place(layout.space.key, 'space.key');

  const bases = new Set(layout.rows.flatMap((r) => [...r.base]));
  const fingerOf = new Map<string, number>();
  layout.fingers.forEach((keys, f) => {
    for (const c of keys) {
      if (!bases.has(c)) at('layout', `fingers[${f}]`, `"${c}" is not a base key on the rows`);
      else if (fingerOf.has(c)) at('layout', `fingers[${f}]`, `"${c}" is under two fingers`);
      else fingerOf.set(c, f);
    }
  });
  const unfingered = [...bases].filter((c) => !fingerOf.has(c));
  if (unfingered.length) at('layout', 'fingers', `no finger presses ${unfingered.map((c) => `"${c}"`).join(' ')}`);
  const under = (key: 'homeKeys' | 'pinkyHome', side: 'left' | 'right', fingers: readonly number[], whose: string) => {
    const c = layout[key][side];
    if (!bases.has(c)) at('layout', `${key}.${side}`, `"${c}" is not a base key on the rows`);
    else if (!fingers.includes(fingerOf.get(c) ?? -1)) at('layout', `${key}.${side}`, `"${c}" is not under the ${whose}`);
  };
  under('homeKeys', 'left', [0, 1, 2, 3], 'left hand');
  under('homeKeys', 'right', [4, 5, 6, 7], 'right hand');
  under('pinkyHome', 'left', [0], 'left pinky');
  under('pinkyHome', 'right', [7], 'right pinky');
  if (!placed.has(layout.offModelPress)) at('layout', 'offModelPress', `"${layout.offModelPress}" is not on the board`);

  const symbols = new Set<string>();
  for (const c of typing.allSymbols) {
    const problem = !placed.has(c) ? 'is not on the board' : !isSymbolChar(c) ? 'is not a symbol' : symbols.has(c) ? 'is listed twice' : undefined;
    if (problem) at('typing', 'allSymbols', `"${c}" ${problem}`);
    symbols.add(c);
  }
  const allowed = new Set<string>();
  for (const c of typing.defaultAllowedSymbols) {
    const problem = !symbols.has(c) ? 'is not one of allSymbols' : allowed.has(c) ? 'is listed twice' : undefined;
    if (problem) at('typing', 'defaultAllowedSymbols', `"${c}" ${problem}`);
    allowed.add(c);
  }
  if (typing.rowNames.length !== layout.rows.length + 1) {
    at('typing', 'rowNames', `${typing.rowNames.length} names for ${layout.rows.length} rows and the space bar: one each`);
  }
  return problems;
}

/** Every swap's `to` on the layout's keys, so a swap never makes a character the typing model has no key for. */
function swapsOnLayout(catalog: Catalog, parts: CatalogParts): CatalogProblem[] {
  const keys = layoutChars(catalog.layout.layout);
  return catalog.language.swaps.sets.flatMap((set, i) =>
    ruleTokens(set.rules).flatMap((token) => {
      const missing = [...(parseRule(token)?.to ?? '')].filter((c) => !keys.has(c));
      return missing.length
        ? [{ file: fileOf(parts.language.folder, 'swaps'), path: `sets[${i}].rules`, message: `"${token}" swaps to ${missing.map((c) => `"${c}"`).join(' ')}, which ${parts.layout.folder} has no key for` }]
        : [];
    }),
  );
}

/**
 * The parts checked against each other, and the files of a part against
 * each other. As more data moves in, the checks of spec §5.1 join them:
 * every message id the data names exists, every preset's typing mode
 * exists.
 */
function crossProblems(catalog: Catalog, parts: CatalogParts): CatalogProblem[] {
  return [
    ...layoutProblems(catalog.layout, parts.layout.folder),
    ...languageProblems(catalog.language, parts.language.folder),
    ...grammarProblems(catalog.language, parts.language.folder),
    ...presetProblems(catalog.shared, parts.shared.folder),
    ...swapProblems(catalog.language, parts.language.folder),
    ...swapsOnLayout(catalog, parts),
  ];
}

/** Freeze plain data all the way down. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/**
 * A catalogue from its parts' files: each part checked by its schema, then
 * the parts against each other, the result frozen. Throws a CatalogError
 * naming every problem's file and path.
 */
export function loadCatalog(parts: CatalogParts): Catalog {
  const names = Object.keys(PART_SCHEMAS) as PartName[];
  const checked = names.map((name) => [name, checkPart(name, parts[name])] as const);
  const problems = checked.flatMap(([, c]) => c.problems);
  if (problems.length) throw new CatalogError(problems);
  const catalog = Object.fromEntries(checked.map(([name, c]) => [name, c.data])) as unknown as Catalog;
  const crossed = crossProblems(catalog, parts);
  if (crossed.length) throw new CatalogError(crossed);
  return deepFreeze(catalog);
}

/** The files of the bundled catalogue: the shared part, us-qwerty and English. */
export const BUNDLED_PARTS: CatalogParts = {
  shared: { folder: 'shared', files: { limits, presets } },
  layout: { folder: 'layouts/us-qwerty', files: { layout, typing } },
  language: { folder: 'languages/en', files: { language, words, grammar, swaps, commonPasswords } },
};

let built: Catalog | undefined;

/** The bundled catalogue (us-qwerty, English), loaded on first use and the same object after. */
export function bundled(): Catalog {
  built ??= loadCatalog(BUNDLED_PARTS);
  return built;
}
