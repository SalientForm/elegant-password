// Loading a catalogue: its base (each part checked against its schema, then
// the parts checked against each other, then frozen) and its domains, each
// checked and frozen when it is installed: at load for a domain given as
// files, on first need for one given as a loader. A front end loads one at
// startup and installs it (src/lib/catalog.ts); a check that fails stops
// startup, or the page that needed the domain, with the file and the path of
// every problem. The sources are in modules of their own (bundled.ts,
// web.ts, complete.ts), so a front end carries only the files it reads.

import { messageArgs, parseMessage } from './messageFormat';
import { expandPattern, type Alternatives } from './patterns';
import { APP_MODE_IDS, CHOICE_KINDS, COMFORTS, DOMAIN_SCHEMAS, LENGTH_TAGS, MESSAGE_ID, PART_SCHEMAS, SHRINK_STYLES, SORT_ORDERS, TYPING_MODE_IDS, WORD_LISTS, type Catalog, type CommonPasswords, type DomainData, type DomainName, type PartName, type RuleText } from './schema';
import { hasPosition, parseRule, ruleTokens } from './swapRules';

/** One part as read from its folder: the folder, for messages, and each file's contents by its name without ".json". */
export interface PartFiles {
  /** The part's folder within the catalogue: "languages/en". */
  folder: string;
  files: Readonly<Record<string, unknown>>;
}

/** The files of a catalogue's three parts: its base. */
export type CatalogParts = Record<PartName, PartFiles>;

/**
 * A domain's source: its file's contents, checked and installed with the
 * base, or a loader that resolves to them (a dynamic import(), so a bundler
 * puts the file in a chunk of its own), called when the domain is first
 * loaded (`loadDomain`). A loader is the one function; a file's contents
 * never are.
 */
export type DomainSource = unknown;

/** The domains a catalogue offers, by name. A domain left out is not part of the catalogue: tep has no web messages. */
export type CatalogDomains = Partial<Record<DomainName, DomainSource>>;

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
/** A message file: `core` is messages/core.json, `scoringPage` messages/scoring-page.json. */
const messagesFileOf = (folder: string, name: string) => fileOf(`${folder}/messages`, name);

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
    // A record's key that is not one (a message key) says why in the issue beneath it.
    const said = issue.code === 'invalid_key' ? (issue.issues[0]?.message ?? issue.message) : issue.message;
    // A file the part does not know comes as an unknown key of the part itself.
    if (file === undefined && issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ file: fileOf(part.folder, key), path: '', message: key in DOMAIN_SCHEMAS ? 'a domain, not a file of the base: give it with the domains' : 'a file the catalogue does not know' }));
    }
    if (file === undefined) return [{ file: part.folder, path: '', message: issue.message }];
    // The messages are a folder of files: messages/core.json, not a file of their own.
    if (file === 'messages' && name === 'language') {
      const [messageFile, ...within] = rest;
      if (messageFile === undefined && issue.code === 'unrecognized_keys') {
        return issue.keys.map((key) => ({ file: messagesFileOf(part.folder, key), path: '', message: `messages.${key}` in DOMAIN_SCHEMAS ? 'a domain, not a file of the base: give it with the domains' : 'a message file the catalogue does not know' }));
      }
      if (messageFile !== undefined) return [{ file: messagesFileOf(part.folder, String(messageFile)), path: pathText(within), message: within.length === 0 && issue.code === 'invalid_type' && issue.input === undefined ? 'the file is missing' : said }];
    }
    return [{ file: fileOf(part.folder, String(file)), path: pathText(rest), message: rest.length === 0 && issue.code === 'invalid_type' && issue.input === undefined ? 'the file is missing' : said }];
  });
  return { problems };
}

/**
 * A language's files checked against each other: every word spelled in its
 * alphabet, every list word within the word-length range and on its list
 * once, the vowels among the letters, the rule number words' units and tens
 * among them, and each padding run as long as its place says.
 */
function languageProblems({ language, words }: Catalog['language'], folder: string): CatalogProblem[] {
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
  return problems;
}

/** The common passwords (the domain commonPasswords) each listed once. */
function commonPasswordProblems({ passwords }: CommonPasswords, file: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const seen = new Set<string>();
  passwords.forEach((p, i) => {
    if (seen.has(p)) problems.push({ file, path: `passwords[${i}]`, message: `"${p}" is on the list twice` });
    seen.add(p);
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

/** How many groups a compiled pattern captures. */
const groupsIn = (re: RegExp) => new RegExp(`${re.source}|`).exec('')!.length - 1;

/**
 * A language's rules-text vocabulary checked: every pattern, its pieces put
 * in (patterns.ts), compiles; each captures the groups the reader takes
 * from it (a length pattern its numbers, one or two for a range; a cue
 * none, as the reader groups each polarity's cues itself); and the orders
 * of kinds name each kind once, the said and the cheapest orders every one.
 */
function ruleTextProblems(ruleText: RuleText, file: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (path: string, message: string) => problems.push({ file, path, message });
  const compiled = (path: string, pattern: Alternatives, groups?: number) => {
    let re: RegExp;
    try {
      re = new RegExp(expandPattern(pattern, ruleText.pieces));
    } catch (e) {
      at(path, (e as Error).message);
      return;
    }
    const found = groupsIn(re);
    if (groups !== undefined && found !== groups) at(path, `the pattern captures ${found} group${found === 1 ? '' : 's'}; the reader takes ${groups} from it`);
  };
  for (const name of Object.keys(ruleText.pieces)) compiled(`pieces.${name}`, `{${name}}`);
  ruleText.noise.forEach((p, i) => compiled(`noise[${i}]`, p));
  compiled('listCue', ruleText.listCue);
  compiled('exampleCue', ruleText.exampleCue);
  const { lengths } = ruleText;
  compiled('lengths.aboutLength', lengths.aboutLength);
  compiled('lengths.namesLength', lengths.namesLength);
  lengths.patterns.forEach((p, i) => compiled(`lengths.patterns[${i}].pattern`, p.pattern, p.reads === 'range' ? 2 : 1));
  compiled('lengths.bare', lengths.bare, 1);
  for (const [kind, p] of Object.entries(ruleText.kinds)) compiled(`kinds.${kind}`, p);
  for (const [polarity, cues] of Object.entries(ruleText.cues)) cues.forEach((p, i) => compiled(`cues.${polarity}[${i}]`, p, 0));
  compiled('countTail', ruleText.countTail, 3);
  compiled('countAfter', ruleText.countAfter, 2);
  for (const key of ['split', 'edge', 'except', 'orGap', 'onlyAlnum'] as const) compiled(key, ruleText[key]);
  compiled('choice', ruleText.choice, 6);
  for (const key of ['usualKinds', 'saidOrder', 'cheapest'] as const) {
    const kinds: readonly string[] = ruleText[key];
    kinds.forEach((k, i) => kinds.indexOf(k) !== i && at(`${key}[${i}]`, `"${k}" is listed twice`));
    if (key !== 'usualKinds') {
      const missing = CHOICE_KINDS.filter((k) => !kinds.includes(k));
      if (missing.length) at(key, `${missing.map((k) => `"${k}"`).join(' and ')} ${missing.length === 1 ? 'is' : 'are'} missing: the order has every kind a choice can be among`);
    }
  }
  return problems;
}

/**
 * A message file checked (core.json with the base, any other as its domain):
 * each message written in the message format (messageFormat.ts), so none
 * fails when it is first shown.
 */
function messageProblems(texts: Readonly<Record<string, string>>, file: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  for (const [key, text] of Object.entries(texts)) {
    try {
      parseMessage(text);
    } catch (e) {
      problems.push({ file, path: key, message: (e as Error).message });
    }
  }
  return problems;
}

/**
 * Every message id the data names (labels, hints, notes, names) a message of
 * the language, taking no more values than the code gives it: a label left
 * out of the messages would fail when it is first shown. The data is the
 * base's, so the messages it names are the base's too, core.json's: a
 * label that named a domain's message would fail on a page that has not
 * loaded the domain. `params` are the values the code fills each kind of
 * text with.
 */
function messageIdProblems(catalog: Catalog, parts: CatalogParts): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const { core } = catalog.language.messages;
  const check = (file: string, path: string, id: string, params: readonly string[] = []) => {
    const key = MESSAGE_ID.test(id) && id.startsWith('core.') ? id.slice('core.'.length) : undefined;
    const text = key !== undefined && Object.hasOwn(core, key) ? core[key] : undefined;
    if (text === undefined) {
      const said = MESSAGE_ID.test(id) && !id.startsWith('core.') ? `"${id}" is not a message of ${messagesFileOf(parts.language.folder, 'core')}: the data names only the base's messages, which every front end loads first` : `"${id}" is not a message of ${parts.language.folder}`;
      problems.push({ file, path, message: said });
      return;
    }
    let args: string[];
    try {
      args = messageArgs(parseMessage(text));
    } catch {
      return; // messageProblems names it
    }
    const unknown = args.filter((a) => !params.includes(a));
    if (unknown.length) problems.push({ file, path, message: `"${id}" takes ${unknown.map((a) => `{${a}}`).join(' ')}, which the code does not fill in here${params.length ? `: it fills in ${params.map((a) => `{${a}}`).join(' ')}` : ''}` });
  };
  const shared = (key: string) => fileOf(parts.shared.folder, key);
  const { presets, scoring } = catalog.shared;
  for (const [key, f] of Object.entries(presets.requirementFields)) {
    check(shared('presets'), `requirementFields.${key}.label`, f.label);
    if (f.heading) check(shared('presets'), `requirementFields.${key}.heading`, f.heading);
  }
  presets.strengthPresets.forEach((p, i) => ['label', 'hint'].forEach((k) => check(shared('presets'), `strengthPresets[${i}].${k}`, p[k as 'label' | 'hint'])));
  presets.sitePresets.forEach((p, i) => ['label', 'note', 'hint'].forEach((k) => check(shared('presets'), `sitePresets[${i}].${k}`, p[k as 'label' | 'note' | 'hint'], ['lengths'])));
  presets.typingModes.forEach((m, i) => ['label', 'hint'].forEach((k) => check(shared('presets'), `typingModes[${i}].${k}`, m[k as 'label' | 'hint'], ['oneHandShiftReach'])));
  for (const [mode, profile] of Object.entries(presets.modeProfiles)) profile.unused.forEach((u, i) => check(shared('presets'), `modeProfiles.${mode}.unused[${i}].reason`, u.reason));
  for (const [key, list] of Object.entries(presets.choices)) {
    if (!Array.isArray(list)) continue;
    (list as readonly { label: string; hint: string }[]).forEach((c, i) => ['label', 'hint'].forEach((k) => check(shared('presets'), `choices.${key}[${i}].${k}`, c[k as 'label' | 'hint'], key === 'comforts' ? ['share', 'dropped'] : [])));
  }
  scoring.levels.forEach((l, i) => check(shared('scoring'), `levels[${i}]`, l));
  for (const [id, c] of Object.entries(scoring.criteria)) {
    check(shared('scoring'), `criteria.${id}.name`, c.name);
    check(shared('scoring'), `criteria.${id}.measures`, c.measures, ['oneHandShiftReach']);
  }
  for (const [mode, rubric] of Object.entries(scoring.rubrics)) {
    for (const [id, own] of Object.entries(rubric.own)) if (own?.measures) check(shared('scoring'), `rubrics.${mode}.own.${id}.measures`, own.measures, ['oneHandShiftReach']);
  }
  for (const [band, word] of Object.entries(scoring.strengthWords)) check(shared('scoring'), `strengthWords.${band}`, word);
  scoring.attackScenarios.forEach((a, i) => check(shared('scoring'), `attackScenarios[${i}].scenario`, a.scenario));
  for (const [label, words] of Object.entries(scoring.zxcvbn.levels)) check(shared('scoring'), `zxcvbn.levels.${label}`, words);
  catalog.layout.typing.rowNames.forEach((n, i) => check(fileOf(parts.layout.folder, 'typing'), `rowNames[${i}]`, n));
  for (const [slot, label] of Object.entries(catalog.language.grammar.slotLabels)) check(fileOf(parts.language.folder, 'grammar'), `slotLabels.${slot}`, label);
  catalog.language.swaps.sets.forEach((s, i) => {
    check(fileOf(parts.language.folder, 'swaps'), `sets[${i}].label`, s.label);
    check(fileOf(parts.language.folder, 'swaps'), `sets[${i}].one`, s.one);
  });
  return problems;
}

/** Each entry's id and aliases, across the list, name only it: a name in a configuration picks one entry. */
function namesOnce(entries: readonly { id: string; aliases?: readonly string[] }[], path: string, at: (path: string, message: string) => void): void {
  const named = new Map<string, number>();
  entries.forEach((entry, i) => {
    for (const name of [entry.id, ...(entry.aliases ?? [])]) {
      const before = named.get(name);
      if (before !== undefined) at(`${path}[${i}]`, `"${name}" names ${path}[${before}] too: an id or alias names one entry`);
      else named.set(name, i);
    }
  });
}

/** A list the code knows every id of: each of them there, once (namesOnce finds a second). */
function everyId(entries: readonly { id: string }[], ids: readonly string[], path: string, at: (path: string, message: string) => void): void {
  const listed = new Set(entries.map((e) => e.id));
  for (const id of ids) if (!listed.has(id)) at(path, `"${id}" is missing: the code knows it, so the list has it`);
}

/**
 * shared/limits.json against itself: each least at most its most, the
 * ranges and the defaults within the limits.
 */
function limitProblems({ limits, presets }: Catalog['shared'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (key: string, path: string, message: string) => problems.push({ file: fileOf(folder, key), path, message });
  const atMost = (lowName: string, low: number, highName: string, high: number) => {
    if (low > high) at('limits', lowName, `${low} is above ${highName}, ${high}`);
  };
  atMost('minLength', limits.minLength, 'maxLength', limits.maxLength);
  atMost('minCount', limits.minCount, 'maxCount', limits.maxCount);
  atMost('shrinkFrom.min', limits.shrinkFrom.min, 'shrinkFrom.max', limits.shrinkFrom.max);
  atMost('targetLength.min', limits.targetLength.min, 'targetLength.max', limits.targetLength.max);
  atMost('targetLength.max', limits.targetLength.max, 'maxLength', limits.maxLength);
  atMost('versionWalkWork', limits.versionWalkWork, 'fitBudget', limits.fitBudget);
  const within = (path: string, value: number, min: number, max: number) => {
    if (value < min || value > max) at('presets', path, `${value} is not from ${min} to ${max}, as limits.json allows`);
  };
  const d = presets.requirementFields;
  within('requirementFields.minLength.default', d.minLength.default, limits.minLength, d.maxLength.default);
  within('requirementFields.maxLength.default', d.maxLength.default, limits.minLength, limits.maxLength);
  within('requirementFields.count.default', d.count.default, limits.minCount, limits.maxCount);
  within('requirementFields.targetBits.default', d.targetBits.default, 0, limits.maxTargetBits);
  within('requirementFields.twists.default', d.twists.default, 0, limits.maxTwists);
  within('requirementFields.initials.default', d.initials.default, 0, limits.maxInitials);
  within('requirementFields.shorthand.default', d.shorthand.default, 0, limits.maxShorthand);
  within('requirementFields.madeUp.default', d.madeUp.default, 0, limits.maxMadeUp);
  const o = presets.defaultSentenceOptions;
  within('defaultSentenceOptions.shrinkFrom', o.shrinkFrom, limits.shrinkFrom.min, limits.shrinkFrom.max);
  if (o.targetLength !== null) within('defaultSentenceOptions.targetLength', o.targetLength, limits.targetLength.min, limits.targetLength.max);
  presets.strengthPresets.forEach((preset, i) => {
    if (preset.bits > limits.maxTargetBits) at('presets', `strengthPresets[${i}].bits`, `${preset.bits} is above maxTargetBits, ${limits.maxTargetBits}`);
  });
  return problems;
}

/**
 * shared/presets.json against itself: each list's ids and aliases name one
 * entry, every id the code knows listed, the defaults among them; the
 * strength presets weakest first and the first site preset the defaults;
 * a profile's strength an existing preset; each sort order's tie-breakers
 * the other orders, once; the comfort shares rising.
 */
function presetProblems({ presets }: Catalog['shared'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (path: string, message: string) => problems.push({ file: fileOf(folder, 'presets'), path, message });
  const { choices } = presets;
  namesOnce(presets.strengthPresets, 'strengthPresets', at);
  namesOnce(presets.sitePresets, 'sitePresets', at);
  namesOnce(presets.typingModes, 'typingModes', at);
  everyId(presets.typingModes, TYPING_MODE_IDS, 'typingModes', at);
  for (const [key, ids] of [['appModes', APP_MODE_IDS], ['comforts', COMFORTS], ['sorts', SORT_ORDERS], ['shrinks', SHRINK_STYLES], ['lengthTags', LENGTH_TAGS]] as const) {
    namesOnce(choices[key], `choices.${key}`, at);
    everyId(choices[key], ids, `choices.${key}`, at);
  }
  namesOnce(choices.separators, 'choices.separators', at);
  const values = choices.separators.map((c) => c.value);
  for (const value of ['auto', ' ', ''] as const) if (values.filter((v) => v === value).length !== 1) at('choices.separators', `the value ${JSON.stringify(value)} is not there once: Automatic, a space and none each have one entry`);
  presets.strengthPresets.forEach((p, i) => {
    if (i > 0 && p.bits <= presets.strengthPresets[i - 1]!.bits) at(`strengthPresets[${i}].bits`, `${p.bits} is not above the weaker preset's ${presets.strengthPresets[i - 1]!.bits}: the presets go weakest first`);
  });
  if (Object.keys(presets.sitePresets[0]!.rules).length) at('sitePresets[0].rules', 'the first site preset is the defaults: it states no rules');
  const strengths = new Set(presets.strengthPresets.map((p) => p.id));
  for (const [mode, profile] of Object.entries(presets.modeProfiles)) {
    const bits = profile.values.targetBits;
    if (typeof bits === 'string' && !strengths.has(bits)) at(`modeProfiles.${mode}.values.targetBits`, `"${bits}" is not a strength preset`);
    const unused = profile.unused.map((u) => u.key);
    unused.forEach((key, i) => {
      if (unused.indexOf(key) !== i) at(`modeProfiles.${mode}.unused[${i}]`, `${key} is named twice`);
    });
  }
  for (const [order, then] of Object.entries(presets.sortOrders.then)) {
    const others = SORT_ORDERS.filter((o) => o !== order);
    if (then.length !== others.length || !others.every((o) => then.includes(o))) at(`sortOrders.then.${order}`, `the ties are broken by the other orders, each once: ${others.join(' and ')}`);
  }
  const shares = Object.entries(presets.comfortShares);
  shares.forEach(([comfort, share], i) => {
    if (i > 0 && share <= shares[i - 1]![1]) at(`comfortShares.${comfort}`, `${share} is not above the stricter comfort's ${shares[i - 1]![1]}: each comfort keeps more words than the one before`);
  });
  return problems;
}

/**
 * shared/scoring.json against itself: each rubric's weights adding up to
 * 100 and its own readings of criteria it weighs; every criterion's
 * cut-points in order, rising (falling where a higher value is easier);
 * the bands' green above their yellow; memorability's weights adding up
 * to 1 and its lengths in order.
 */
function scoringProblems({ scoring }: Catalog['shared'], folder: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const at = (path: string, message: string) => problems.push({ file: fileOf(folder, 'scoring'), path, message });
  const inOrder = (cuts: readonly number[], easier: boolean | undefined, path: string) => {
    if (!cuts.every((c, i) => i === 0 || (easier ? c < cuts[i - 1]! : c > cuts[i - 1]!))) at(path, `the cut-points ${easier ? 'fall' : 'rise'} from level 1 to 4${easier ? ': a higher value is easier' : ''}`);
  };
  for (const [id, c] of Object.entries(scoring.criteria)) inOrder(c.cutPoints, c.higherIsEasier, `criteria.${id}.cutPoints`);
  for (const [mode, rubric] of Object.entries(scoring.rubrics)) {
    const weights = Object.values(rubric.weights) as number[];
    const total = weights.reduce((a, b) => a + b, 0);
    if (total !== 100) at(`rubrics.${mode}.weights`, `the weights add up to ${total}, not 100`);
    for (const [id, own] of Object.entries(rubric.own)) {
      if (!(id in rubric.weights)) at(`rubrics.${mode}.own.${id}`, `${mode} does not weigh ${id}`);
      if (own?.cutPoints) inOrder(own.cutPoints, scoring.criteria[id as keyof typeof scoring.criteria].higherIsEasier, `rubrics.${mode}.own.${id}.cutPoints`);
    }
  }
  for (const [kind, band] of Object.entries(scoring.bands)) if (band.green <= band.yellow) at(`bands.${kind}`, `green, ${band.green}, is not above yellow, ${band.yellow}`);
  const m = scoring.memorability;
  if (Math.abs(m.fidelityWeight + m.brevityWeight - 1) > 1e-9) at('memorability', `fidelityWeight and brevityWeight add up to ${m.fidelityWeight + m.brevityWeight}, not 1`);
  if (m.shortAt >= m.longAt) at('memorability.shortAt', `${m.shortAt} is not below longAt, ${m.longAt}`);
  if (m.swapPenalty > m.maxSwapPenalty) at('memorability.swapPenalty', `${m.swapPenalty} is above maxSwapPenalty, ${m.maxSwapPenalty}`);
  return problems;
}

/** The symbols the presets state on the layout: the default allowed symbols and each site preset's. */
function presetsOnLayout(catalog: Catalog, parts: CatalogParts): CatalogProblem[] {
  const all = new Set(catalog.layout.typing.allSymbols);
  const { requirementFields, sitePresets } = catalog.shared.presets;
  const stated: [string, string | { readonly layout: string }][] = [
    ['requirementFields.allowedSymbols.default', requirementFields.allowedSymbols.default],
    ...sitePresets.map((p, i): [string, string | { readonly layout: string }] => [`sitePresets[${i}].rules.allowedSymbols`, p.rules.allowedSymbols ?? '']),
  ];
  return stated.flatMap(([path, symbols]) => {
    const off = typeof symbols === 'string' ? [...new Set(symbols)].filter((c) => !all.has(c)) : [];
    return off.length ? [{ file: fileOf(parts.shared.folder, 'presets'), path, message: `${off.map((c) => `"${c}"`).join(' ')} ${off.length === 1 ? 'is not one of' : 'are not among'} ${parts.layout.folder}'s symbols` }] : [];
  });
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
 * The base's parts checked against each other, and the files of a part
 * against each other: every message id the data names a message of
 * core.json. The presets' symbols are checked
 * against a layout only once the layout passes its own check.
 */
function crossProblems(catalog: Catalog, parts: CatalogParts): CatalogProblem[] {
  const layoutFound = layoutProblems(catalog.layout, parts.layout.folder);
  return [
    ...layoutFound,
    ...languageProblems(catalog.language, parts.language.folder),
    ...grammarProblems(catalog.language, parts.language.folder),
    ...limitProblems(catalog.shared, parts.shared.folder),
    ...presetProblems(catalog.shared, parts.shared.folder),
    ...scoringProblems(catalog.shared, parts.shared.folder),
    ...(layoutFound.length ? [] : presetsOnLayout(catalog, parts)),
    ...swapProblems(catalog.language, parts.language.folder),
    ...swapsOnLayout(catalog, parts),
    ...messageProblems(catalog.language.messages.core, messagesFileOf(parts.language.folder, 'core')),
    ...messageIdProblems(catalog, parts),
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

/** A domain's file: `commonPasswords` is languages/en/common-passwords.json, `messages.web` languages/en/messages/web.json. */
export function domainFile(parts: CatalogParts, name: DomainName): string {
  return name.startsWith('messages.') ? messagesFileOf(parts.language.folder, name.slice('messages.'.length)) : fileOf(parts.language.folder, name);
}

/** A domain's own checks, beyond its schema. Each is given the checked base too, for a check against it. */
const DOMAIN_CHECKS: { readonly [N in DomainName]: (data: DomainData[N], file: string, base: Catalog) => CatalogProblem[] } = {
  commonPasswords: commonPasswordProblems,
  ruleText: ruleTextProblems,
  'messages.config': messageProblems,
  'messages.cli': messageProblems,
  'messages.web': messageProblems,
  'messages.scoringPage': messageProblems,
  'messages.prompts': messageProblems,
};

/** A domain's file checked by its schema and its own checks: its data (a copy, frozen), or each problem placed in its file. */
function checkDomain(base: Catalog, parts: CatalogParts, name: DomainName, files: unknown): { data?: unknown; problems: CatalogProblem[] } {
  const file = domainFile(parts, name);
  const checked = DOMAIN_SCHEMAS[name].safeParse(files);
  if (!checked.success) {
    return {
      problems: checked.error.issues.map((issue) => ({
        file,
        path: pathText(issue.path),
        message: issue.path.length === 0 && issue.code === 'invalid_type' && issue.input === undefined ? 'the file is missing' : issue.code === 'invalid_key' ? (issue.issues[0]?.message ?? issue.message) : issue.message,
      })),
    };
  }
  const problems = (DOMAIN_CHECKS[name] as (data: unknown, file: string, base: Catalog) => CatalogProblem[])(checked.data, file, base);
  return problems.length ? { problems } : { data: deepFreeze(checked.data), problems };
}

/** A catalogue's domains: where each comes from, those installed, and each load begun. */
interface Domains {
  readonly parts: CatalogParts;
  readonly sources: CatalogDomains;
  readonly installed: Map<DomainName, unknown>;
  readonly loading: Map<DomainName, Promise<void>>;
}

/** Each catalogue's domains. They belong to the catalogue, so installing another (a test's) leaves this one's alone. */
const domainsOf = new WeakMap<Catalog, Domains>();

/**
 * A catalogue from its base's files and its domains' sources: each part
 * checked by its schema, then the parts against each other, the result
 * frozen; then each domain given as files checked and installed. A domain
 * given as a loader waits for `loadDomain`. Throws a CatalogError naming
 * every problem's file and path.
 */
export function loadCatalog(parts: CatalogParts, domains: CatalogDomains = {}): Catalog {
  const names = Object.keys(PART_SCHEMAS) as PartName[];
  const checked = names.map((name) => [name, checkPart(name, parts[name])] as const);
  const problems = checked.flatMap(([, c]) => c.problems);
  if (problems.length) throw new CatalogError(problems);
  const catalog = Object.fromEntries(checked.map(([name, c]) => [name, c.data])) as unknown as Catalog;
  const crossed = crossProblems(catalog, parts);
  if (crossed.length) throw new CatalogError(crossed);
  deepFreeze(catalog);

  const unknown = Object.keys(domains).filter((name) => !(name in DOMAIN_SCHEMAS));
  if (unknown.length) throw new CatalogError(unknown.map((name) => ({ file: `(${name})`, path: '', message: `a domain the catalogue does not know: the domains are ${Object.keys(DOMAIN_SCHEMAS).join(', ')}` })));
  const store: Domains = { parts, sources: { ...domains }, installed: new Map(), loading: new Map() };
  const given = (Object.entries(domains) as [DomainName, DomainSource][]).filter(([, source]) => typeof source !== 'function');
  const results = given.map(([name, files]) => [name, checkDomain(catalog, parts, name, files)] as const);
  const domainProblems = results.flatMap(([, r]) => r.problems);
  if (domainProblems.length) throw new CatalogError(domainProblems);
  for (const [name, r] of results) store.installed.set(name, r.data);
  domainsOf.set(catalog, store);
  return catalog;
}

/** The catalogue's domains, or an error for one that loadCatalog did not make. */
function storeOf(catalog: Catalog): Domains {
  const store = domainsOf.get(catalog);
  if (!store) throw new Error('This catalogue was not made by loadCatalog, so it has no domains.');
  return store;
}

/** Whether the catalogue offers a domain: from its files or a loader. */
export const offersDomain = (catalog: Catalog, name: DomainName): boolean => storeOf(catalog).sources[name] !== undefined;

/** Whether a domain of the catalogue is installed: checked and ready to read. */
export const domainLoaded = (catalog: Catalog, name: DomainName): boolean => storeOf(catalog).installed.has(name);

/**
 * A domain's data. Throws, naming the domain, when it is not installed: the
 * code that reads it runs before the page that needs it loaded it, a bug in
 * the code (the page's needs leave it out), never in the data.
 */
export function domainOf<N extends DomainName>(catalog: Catalog, name: N): DomainData[N] {
  const store = storeOf(catalog);
  if (!store.installed.has(name)) {
    throw new Error(
      store.sources[name] === undefined
        ? `The ${name} domain is not part of this catalogue: this front end does not offer it.`
        : `The ${name} domain was not loaded before use: a page that needs it must load it first (loadDomains).`,
    );
  }
  return store.installed.get(name) as DomainData[N];
}

/**
 * Load a domain of the catalogue: call its loader, check what it gives and
 * install it. The same promise for every call with the catalogue and the
 * domain, settled at once for a domain already installed; it rejects with
 * the CatalogError of a domain that fails its check (and stays rejected:
 * the files will not change), or an Error for a domain the catalogue does
 * not offer.
 */
export function loadDomain(catalog: Catalog, name: DomainName): Promise<void> {
  const store = storeOf(catalog);
  let loading = store.loading.get(name);
  if (!loading) {
    const source = store.sources[name];
    loading = store.installed.has(name)
      ? Promise.resolve()
      : typeof source !== 'function'
        ? Promise.reject(new Error(`The ${name} domain is not part of this catalogue: this front end does not offer it.`))
        : Promise.resolve()
            .then(source as () => Promise<unknown>)
            .then((files) => {
              const { data, problems } = checkDomain(catalog, store.parts, name, files);
              if (problems.length) throw new CatalogError(problems);
              store.installed.set(name, data);
            });
    store.loading.set(name, loading);
  }
  return loading;
}
