// Reads a site's password rules from pasted text ("Must be 8-20 characters
// and include at least one number and one of !@#$%") into the rule fields.
// Pure and deterministic: hand-written patterns, no network, no model. It
// returns only what it recognised, with a line for each, so the form can say
// what it understood and leave everything else as it was.
//
// The text is read in three passes. Symbol lists ("!@#$%", "! @ # $") are
// lifted out first, since their characters would otherwise read as
// punctuation. The rest is cut into clauses (lines, bullets, sentences), and
// each clause is searched for lengths and for mentions of a character class
// ("uppercase", "number", "special characters", "spaces", a lifted list).
// Each mention takes its meaning from the words nearest it: a count ("at
// least 2 digits") or a cue ("must", "no", "optional", "allowed"), else from
// its neighbours in the same list ("no spaces or symbols"), else from a
// heading line such as "Your password must contain:". A rule it reads but
// cannot keep (a length past what the tool makes, "no digits", "at most 2
// symbols") is never weakened quietly: it is named in `unsupported`, and
// nothing of it is applied.
//
// A choice of kinds ("at least 3 of the following 4: uppercase, lowercase,
// numbers, symbols", "a number or a symbol") cannot be a field: the rules
// are per-kind minimums. It is kept by requiring that many of the kinds
// listed, the ones already met first and then the cheapest to type, and
// the line says what was asked and what was kept; never all of them.
//
// The words and patterns it reads with are the language's vocabulary,
// languages/<code>/rule-text.json, compiled once for each catalogue
// (`vocabulary`); what is here is the order it reads in, English's rules
// reader (src/catalog/README.md, "Language hooks"). Symbols are not vocabulary: the text is plain ASCII
// by the time they are looked for, and ASCII's symbols are the same in
// every language, so the character classes of symbol lists stay here.

import { MENTION_KINDS, type CHOICE_KINDS, type COUNT_KINDS, type CUE_POLARITIES, type LANGUAGE_HOOKS, type LENGTH_READINGS } from '../catalog/schema';
import { expandPattern, joined, type Alternatives } from '../catalog/patterns';
import { catalog, derived, domain, limits } from './catalog';
import type { Requirements } from './generate';
import { settleRules, type RuleFields, type RuleKey } from './sitePresets';
import { plain } from './messages';

/**
 * Why a rules text is too long to read, or undefined when it is not: the
 * one check and wording for the web box and for tep. The longest text
 * either reads is limits.json's maxRulesTextLength.
 */
export function rulesTextLengthProblem(text: string): string | undefined {
  const most = limits().maxRulesTextLength;
  return text.length > most ? plain('core.ruleText.tooLong', { length: text.length, most }) : undefined;
}

export interface ParsedRules {
  /** Only the fields the text spoke to. */
  rules: Partial<RuleFields>;
  /** Symbols the text rules out ("any symbol except < and >"), removed from whatever is allowed. */
  excludedSymbols: string;
  /** What was understood, in words, for the form to show. Empty when nothing was. */
  understood: string[];
  /**
   * Rules the text states that this tool cannot keep, each with why
   * ("exactly 300 characters: this tool makes at most 128"). None of them
   * is applied; a front end must say them, and tep refuses them.
   */
  unsupported: string[];
}

type Polarity = { kind: 'req'; n: number; each?: boolean } | { kind: 'max'; n: number } | { kind: 'neg' | 'opt' | 'allow' };
/** The kinds with a count of their own. */
type CountKind = (typeof COUNT_KINDS)[number];
/** The kinds a choice can be among: the counted ones, and letters, which every password has. */
type ChoiceKind = (typeof CHOICE_KINDS)[number];
/** The kinds a mention can be of: a lifted symbol list, or a kind the vocabulary names (schema.ts's MENTION_KINDS). */
type Kind = (typeof MENTION_KINDS)[number] | 'list';

interface SymbolList {
  chars: string;
  /** Introduced by "such as" or "e.g.": a sample, not the full set. */
  example: boolean;
}

interface Mention {
  kind: Kind;
  start: number;
  end: number;
  /** The lifted list a 'list' mention stands for. */
  list?: SymbolList;
  pol?: Polarity;
  skip?: boolean;
  /** One of a choice's kinds: kept by the choice, not on its own. */
  chosen?: boolean;
}

interface Choice {
  /** How many of the kinds the text asks for. */
  n: number;
  /** The kinds listed, each with the count its own words give ("at least 2 digits"), else 1. */
  kinds: Map<ChoiceKind, number>;
}

/** A choice being read: the mentions that are its kinds so far. */
interface ChoiceDraft extends Choice {
  /** How many kinds the text says there are ("3 of the following 4"), when it says. */
  total?: number;
  /** Said with a class word ("character types", "categories"): with none listed, the usual four are meant. */
  named?: boolean;
  mentions: Mention[];
}

// ----------------------------------------------------------------- vocabulary

type LengthReading = (typeof LENGTH_READINGS)[number];

/** What each length reading records of its numbers. */
const READINGS: Record<LengthReading, (n: number[], l: Lengths) => void> = {
  exactly: ([n], l) => (l.mins.push(n!), l.maxes.push(n!)),
  range: ([a, b], l) => (l.mins.push(a!), l.maxes.push(b!)),
  min: ([n], l) => l.mins.push(n!),
  above: ([n], l) => l.mins.push(n! + 1),
  max: ([n], l) => l.maxes.push(n!),
  below: ([n], l) => l.maxes.push(n! - 1),
};

/** The polarity each kind of cue gives, in the order they are tried where two start at one place; `none` is no cue at all. */
const CUE_ORDER = [
  ['optional', 'opt'],
  ['ignored', 'none'],
  ['ruledOut', 'neg'],
  ['allowed', 'allow'],
  ['required', 'req'],
] as const satisfies readonly (readonly [(typeof CUE_POLARITIES)[number], string])[];

/** Text matched as itself in a pattern: "e.g" is "e\\.g". */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A symbol in a symbol list: the ASCII punctuation, all the normalised text has. */
const SYMBOL_CLASS = '[!-/:-@[-`{-~]';
const SYMBOL_CHAR = new RegExp(`^${SYMBOL_CLASS}$`);
const CLOSERS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };

/** The vocabulary compiled: what the reader reads with, passed down from readRules to each step. */
type Vocabulary = ReturnType<typeof vocabulary>;

/**
 * The installed language's vocabulary (rule-text.json, the domain ruleText, with language.json's
 * rule number words), compiled once for each catalogue. Each pattern takes
 * the flags its matching needs: `g` where every match is read or replaced.
 */
const vocabulary = () =>
  derived('ruleText.vocabulary', (c) => {
    const l = c.language.language;
    const v = domain('ruleText', c);
    const re = (pattern: Alternatives, flags = '') => new RegExp(expandPattern(pattern, v.pieces), flags);
    const joiners = v.listJoiners.map(literal).join('|');
    return {
      numbers: {
        values: l.ruleNumberWords,
        // A tens word joined to a unit ("twenty-one", "forty five"), and any one alone.
        joined: new RegExp(`\\b(${l.tens.join('|')})[\\s-](${l.units.join('|')})\\b`, 'g'),
        alone: new RegExp(`\\b(${Object.keys(l.ruleNumberWords).join('|')})\\b`, 'g'),
      },
      classRanges: Object.entries(v.classRanges).map(([range, word]) => [new RegExp(`\\[${literal(range)}\\]|(?<![\\w-])${literal(range)}(?![\\w-])`, 'g'), ` ${word}`] as const),
      signs: Object.entries(v.signs).map(([sign, words]) => [new RegExp(literal(sign), 'g'), ` ${words} `] as const),
      abbreviations: new RegExp(`\\b(${v.abbreviations.map(literal).join('|')})\\.`, 'g'),
      noise: v.noise.map((p) => re(p, 'g')),
      // Symbols standing alone on one line, which the joiners may join: "!@#$%", "! @ # $", "! or @". By now the only white space is spaces and line ends.
      symbolRun: new RegExp(`(?<!\\S)${SYMBOL_CLASS}+(?: +(?:(?:${joiners}) +)*${SYMBOL_CLASS}+)*(?!\\S)`, 'g'),
      joiners: new Set(v.listJoiners),
      listCue: re(v.listCue),
      exampleCue: re(v.exampleCue),
      aboutLength: re(v.lengths.aboutLength),
      namesLength: re(v.lengths.namesLength),
      lengths: v.lengths.patterns.map((p) => ({ re: re(p.pattern, 'g'), record: READINGS[p.reads], needs: p.needs })),
      bare: re(v.lengths.bare, 'g'),
      // The lifted lists' placeholders first, then each kind in the order of MENTION_KINDS.
      kinds: [['list', /«l(\d+)»/g] as const, ...MENTION_KINDS.map((kind) => [kind, re(v.kinds[kind], 'g')] as const)] as (readonly [Kind, RegExp])[],
      cue: new RegExp(CUE_ORDER.map(([key]) => `\\b(${joined(v.cues[key])})\\b`).join('|'), 'g'),
      countTail: re(v.countTail),
      countAfter: re(v.countAfter),
      split: re(v.split),
      edge: re(v.edge),
      except: re(v.except),
      choice: re(v.choice),
      orGap: re(v.orGap),
      onlyAlnum: re(v.onlyAlnum, 'g'),
      // Plain arrays, not the catalogue's frozen ones: they are read in the hot path.
      usualKinds: [...v.usualKinds],
      saidOrder: [...v.saidOrder],
      cheapest: [...v.cheapest],
    };
  });

// ---------------------------------------------------------------- normalising

/** Plain lowercase ASCII, one rule per line: dashes, quotes, bullets and number words all made regular. */
function normalise(text: string, v: Vocabulary): string {
  const { numbers } = v;
  let t = text
    .normalize('NFKC') // full-width "！" and friends become ASCII
    .replace(/\r\n?/g, '\n')
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―−]/g, '-');
  // "A-Z", "a-z" and "0-9" standing alone name a kind; read before lowercasing tells the first two apart.
  for (const [range, word] of v.classRanges) t = t.replace(range, word);
  for (const [sign, words] of v.signs) t = t.replace(sign, words); // "≥" reads "at least"
  t = t
    .replace(/[•‣⁃∙▪▫●○◦✓✔✖✗✘❌✅·]/g, '\n') // bullets and ticks start a rule
    .replace(/[^\x20-\x7E\n]/g, ' ') // anything else outside ASCII is noise to these patterns
    .toLowerCase()
    .replace(v.abbreviations, (_, w: string) => w.replace('.', '')); // abbreviations are not sentence ends: "e.g." reads "eg"
  for (const noise of v.noise) t = t.replace(noise, ' '); // "base 10 digits" is not ten of them
  return t
    .replace(numbers.joined, (_, t: string, u: string) => String(numbers.values[t]! + numbers.values[u]!))
    .replace(numbers.alone, (w) => String(numbers.values[w]))
    .replace(/^[ \t]*(?:[-*+>]|\d{1,2}[.)]|\(\d{1,2}\))[ \t]+/gm, ''); // list markers: "- ", "* ", "1. ", "(2) "
}

// --------------------------------------------------------------- symbol lists

/** Lifts symbol lists out of the text, leaving a placeholder ("«l0»") where each was. */
function liftSymbolLists(text: string, v: Vocabulary): { text: string; lists: SymbolList[] } {
  const lists: SymbolList[] = [];
  const cuts: { start: number; end: number; index: number }[] = [];
  for (const run of text.matchAll(v.symbolRun)) {
    // "Symbols : !@#" starts after the colon; a full stop or comma stuck to the end is the sentence's, not the list's.
    let start = run.index + (/^: +/.exec(run[0])?.[0].length ?? 0);
    let end = run.index + run[0].length - (/\S[.,;:]$/.test(run[0]) ? 1 : 0);
    // Brackets or quotes round the whole list, or one left dangling by a bracket opened in the prose.
    for (;;) {
      const raw = text.slice(start, end);
      const opener = raw[0]!;
      if (raw.length > 2 && CLOSERS[opener] && raw.at(-1) === CLOSERS[opener]) {
        start++;
        end--;
      } else if ('([{'.includes(opener) && raw.length > 1 && !raw.includes(CLOSERS[opener]!)) start++;
      else if (')]}'.includes(raw.at(-1)!) && raw.length > 1 && !raw.includes({ ')': '(', ']': '[', '}': '{' }[raw.at(-1)!]!)) end--;
      else break;
    }
    let parts = text
      .slice(start, end)
      .split(/\s+/)
      .filter((p) => p && !v.joiners.has(p));
    // "!, @, #" separates with commas; a comma standing alone is a member.
    if (parts.length > 1) parts = parts.map((p) => (p.length > 1 && p.endsWith(',') ? p.slice(0, -1) : p));
    const chars = [...new Set(parts.join(''))].filter((c) => SYMBOL_CHAR.test(c)).join('');
    const nearby = text.slice(Math.max(0, start - 60), start) + ' ' + text.slice(end, end + 30);
    if (chars.length < 2 || (chars.length === 2 && !v.listCue.test(nearby))) continue;
    const before = text.slice(Math.max(0, start - 30), start);
    lists.push({ chars, example: v.exampleCue.test(before) });
    cuts.push({ start, end, index: lists.length - 1 });
  }
  let out = text;
  for (const c of [...cuts].reverse()) out = `${out.slice(0, c.start)} «l${c.index}» ${out.slice(c.end)}`;
  return { text: out, lists };
}

// -------------------------------------------------------------------- lengths

type Lengths = Record<'mins' | 'maxes' | 'bare', number[]>;

/** What was read, blanked out so it is not read again as something else: the offsets of the rest stay as they were. */
const blank = (read: string) => ' '.repeat(read.length);

/** Records the lengths a clause states and blanks them out, so their numbers are not read again as counts. */
function readLengths(clause: string, l: Lengths, v: Vocabulary): string {
  // A pattern that needs the clause to be about length, or to name it ("0-9" in a list of digits is not a length), is tried only then.
  const about = { aboutLength: v.aboutLength.test(clause), namesLength: v.namesLength.test(clause) };
  let c = clause;
  for (const { re, record, needs } of v.lengths) {
    if (needs && !about[needs]) continue;
    c = c.replace(re, (m, ...groups: unknown[]) => {
      const nums = groups.filter((g): g is string => typeof g === 'string' && /^\d+$/.test(g)).map(Number);
      if (nums.length === 2 && !(nums[0]! >= 1 && nums[1]! > nums[0]!)) return m; // "0 through 9" is a set of digits
      if (nums.some((n) => n < 1 || n > 999)) return m;
      record(nums, l);
      return blank(m);
    });
  }
  for (const m of c.matchAll(v.bare)) l.bare.push(Number(m[1]));
  return c;
}

// ------------------------------------------------------------------- mentions

function findMentions(clause: string, lists: SymbolList[], v: Vocabulary): Mention[] {
  const found: Mention[] = [];
  for (const [kind, re] of v.kinds) {
    for (const m of clause.matchAll(re)) found.push({ kind, start: m.index, end: m.index + m[0].length, list: kind === 'list' ? lists[Number(m[1])] : undefined });
  }
  // Earliest first; of two that overlap, the longer ("non-alphanumeric" over "alphanumeric").
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Mention[] = [];
  for (const m of found) if (!out.length || m.start >= out.at(-1)!.end) out.push(m);
  return out;
}

function cuesIn(text: string, v: Vocabulary): Polarity[] {
  const out: Polarity[] = [];
  for (const m of text.matchAll(v.cue)) {
    const which = CUE_ORDER[m.slice(1).findIndex((g) => g !== undefined)]![1];
    if (which === 'none') continue;
    out.push(which === 'req' ? { kind: 'req', n: 1 } : { kind: which });
  }
  return out;
}

/** What a mention's own words say about it: a count, the nearest cue before it, else the first cue after it. */
function ownPolarity(before: string, after: string, v: Vocabulary): Polarity | undefined {
  const piece = before.split(v.split).at(-1)!;
  const count = v.countTail.exec(piece);
  if (count) {
    const n = /^\d+$/.test(count[2]!) ? Number(count[2]) : 1;
    if (count[1]) return { kind: 'max', n }; // "at most 2 symbols" sets a limit this app does not model: reported, not kept
    return { kind: 'req', n, ...(count[3] ? { each: true } : {}) };
  }
  const head = after.split(v.split)[0]!;
  const later = v.countAfter.exec(head);
  if (later) return { kind: 'req', n: Number(later[1] ?? later[2]) };
  const following = cuesIn(head, v)[0];
  // "Passwords with spaces are not accepted": a "not" or "optional" after outranks a weak cue before.
  if (following && (following.kind === 'neg' || following.kind === 'opt')) return following;
  return cuesIn(piece, v).at(-1) ?? following;
}

// ------------------------------------------------------------------- choices

const choiceKind = (k: Kind): ChoiceKind | undefined => (k === 'list' ? 'symbol' : k === 'space' ? undefined : k);

/**
 * How a kind is said (core.ruleText.kind.*): in a choice's list ("uppercase"), as the kind ("uppercase letters"),
 * which also names it in a rule this tool cannot keep, and letters as one ("a letter").
 */
const kindWord = (k: ChoiceKind, form: 'listed' | 'many' | 'one') => plain(`core.ruleText.kind.${k}.${form}`);
const COUNT_FIELDS = { upper: 'minUppercase', lower: 'minLowercase', digit: 'minDigits', symbol: 'minSymbols' } as const;
/** A count of a kind as it is said: "a digit", with its article, or "2 digits". */
const counting = (k: CountKind, n: number) => plain(`core.ruleText.kind.${k}.count`, { n });
/** A mention that can be one of a choice's kinds: a kind it can keep, not "no", "optional" or "at most". */
const canChoose = (m: Mention) => choiceKind(m.kind) !== undefined && m.pol?.kind !== 'neg' && m.pol?.kind !== 'opt' && m.pol?.kind !== 'max';

/** Adds a mention to a choice as one of its kinds, with the count its own words give: "at least 2 digits" is 2, anything else 1. */
function addKind(d: ChoiceDraft, m: Mention, pol: Polarity | undefined) {
  const k = choiceKind(m.kind)!;
  d.mentions.push(m);
  d.kinds.set(k, Math.max(d.kinds.get(k) ?? 0, pol?.kind === 'req' ? pol.n : 1));
}

// --------------------------------------------------------------------- reading

interface Found {
  req: Partial<Record<CountKind, number>>;
  opt: Set<CountKind>;
  /** Kinds the text says "no" to. Symbols can be left out; the others cannot, which is said in `unsupported` unless the text also requires them. */
  ruledOut: Set<CountKind>;
  spaces?: boolean;
  /** "Letters and numbers only" or a synonym: no symbols, and no spaces unless the text allows them. */
  alnumOnly?: boolean;
  allowed: string[];
  examples: string[];
  excluded: string[];
  unsupported: string[];
  /** Choices of kinds ("3 of the following 4"), kept in `finish` once the whole text is read. */
  choices: Choice[];
}

/**
 * What the text says about the site's rules, read by the installed
 * language's rules reader. A text past limits.json's maxRulesTextLength is
 * not read at all: it comes back with nothing but a line in `unsupported`
 * (front ends check first, with rulesTextLengthProblem, and say it better).
 */
export function parseRuleText(input: string): ParsedRules {
  if (input.length > limits().maxRulesTextLength) {
    return { rules: {}, excludedSymbols: '', understood: [], unsupported: [plain('core.ruleText.unsupported.tooLong', { length: input.length, most: limits().maxRulesTextLength })] };
  }
  return READERS[catalog().language.language.hooks](input);
}

/**
 * English's rules reader: the order the text is read in, with the
 * installed language's vocabulary. A language whose rules are said in
 * another order adds a reader of its own to READERS.
 */
function readRules(input: string): ParsedRules {
  const v = vocabulary();
  const { text, lists } = liftSymbolLists(normalise(input, v), v);
  const lengths: Lengths = { mins: [], maxes: [], bare: [] };
  const f: Found = { req: {}, opt: new Set(), ruledOut: new Set(), allowed: [], examples: [], excluded: [], unsupported: [], choices: [] };
  let heading: Polarity | undefined; // from a line such as "Password must contain:"
  let pending: ChoiceDraft | undefined; // a choice whose kinds are the lines under it
  const close = () => {
    if (pending) settleChoice(pending, f, v);
    pending = undefined;
  };

  for (const raw of text.split(/\n|[.!?;](?=\s|$)/)) {
    const read = readLengths(raw, lengths, v);
    const clause = read.replace(v.onlyAlnum, blank);
    if (clause !== read) {
      f.ruledOut.add('symbol');
      f.alnumOnly = true;
    }
    const mentions = findMentions(clause, lists, v);
    if (!mentions.length) {
      if (raw.trim()) close(); // a line that names no kind ends the list under a choice
      pending ??= readChoices(clause, raw, [], f, v);
      if (raw.trim().endsWith(':')) heading = cuesIn(clause, v).at(-1);
      continue;
    }

    for (const [i, m] of mentions.entries()) {
      const before = clause.slice(i ? mentions[i - 1]!.end : 0, m.start);
      const after = clause.slice(m.end, mentions[i + 1]?.start ?? clause.length);
      // "no leading or trailing spaces": passwords here never start or end with one anyway
      if (m.kind === 'space' && (v.edge.test(before.slice(-40)) || v.edge.test(after.slice(0, 40)))) m.skip = true;
      else if (m.kind === 'list' && v.except.test(before)) {
        // "no symbols other than !@#" allows the list; "any symbol except < >" rules it out.
        const rest = clause.slice(0, m.start).replace(v.except, ' ') + ' ' + clause.slice(m.end);
        m.pol = cuesIn(rest, v).some((p) => p.kind === 'neg') ? { kind: 'allow' } : { kind: 'neg' };
      } else m.pol = ownPolarity(before, after, v);
    }
    // Mentions with no words of their own take their neighbours' ("uppercase, lowercase and numbers are required").
    const live = mentions.filter((m) => !m.skip);
    for (const [i, m] of live.entries()) {
      if (m.pol) continue;
      const prev = live.slice(0, i).reverse().find((p) => p.pol)?.pol;
      const next = live.slice(i + 1).find((p) => p.pol)?.pol;
      const from = prev ?? next ?? cuesIn(clause.slice(0, live[0]!.start), v).at(-1) ?? heading;
      m.pol = from?.kind === 'req' && !from.each ? { kind: 'req', n: 1 } : from;
    }

    const hasList = live.some((m) => m.kind === 'list');
    if (pending) {
      // A line of kinds under "at least 3 of the following:" is one of the choice's kinds, not a rule of its own.
      if (live.length && live.every(canChoose)) {
        for (const m of live) addKind(pending, m, m.pol);
        if (pending.kinds.size >= (pending.total ?? Infinity)) close();
        continue;
      }
      close();
    }
    pending = readChoices(clause, raw, live, f, v);
    for (const m of live) if (!m.chosen) record(m, hasList, f);
  }
  close();

  return finish(lengths, f, v);
}

/**
 * Finds the choices a clause states, marks their kinds and keeps them: a
 * count of kinds with its kinds after it ("at least 3 of: uppercase,
 * lowercase, numbers, symbols"), and kinds joined by "or" ("a number or a
 * symbol"). Returns the choice when its kinds are the lines under it
 * ("at least 3 of the following:" then a list).
 */
function readChoices(clause: string, raw: string, live: Mention[], f: Found, v: Vocabulary): ChoiceDraft | undefined {
  let opened: ChoiceDraft | undefined;
  const t = v.choice.exec(clause);
  const cue = t && cuesIn(clause.slice(0, t.index), v).at(-1);
  if (t && Number(t[1]) >= 1 && cue?.kind !== 'neg' && cue?.kind !== 'opt') {
    const end = t.index + t[0].length;
    const draft: ChoiceDraft = { n: Number(t[1]), total: t[3] ? Number(t[3]) : undefined, named: !!(t[5] ?? t[6]), kinds: new Map(), mentions: [] };
    for (const [i, m] of live.entries()) {
      if (m.start < end) continue;
      if (!canChoose(m)) break;
      // Its own words only, never the count of kinds before it: "any 3 of uppercase" is one uppercase letter.
      const before = clause.slice(Math.max(end, live[i - 1]?.end ?? 0), m.start);
      addKind(draft, m, ownPolarity(before, clause.slice(m.end, live[i + 1]?.start ?? clause.length), v));
    }
    if (draft.kinds.size >= 2) settleChoice(draft, f, v);
    else if (draft.kinds.size === 1) {
      // One kind after the count is a count of that kind: "one of !@#$%" is a symbol, "2 of the following symbols: ! @ #" two.
      for (const m of draft.mentions) if (m.pol?.kind === 'req') m.pol = { kind: 'req', n: Math.max(m.pol.n, draft.n) };
    } else if (raw.trim().endsWith(':') || t[2] || t[4]) opened = draft;
    else if (draft.named) settleChoice(draft, f, v); // "3 of 4 character types": the usual four
  }

  let chain: ChoiceDraft = { n: 1, kinds: new Map(), mentions: [] };
  for (const [i, m] of [...live, undefined].entries()) {
    const prev = live[i - 1];
    const joined =
      prev && m && !prev.chosen && !m.chosen && prev.pol?.kind === 'req' && m.pol?.kind === 'req' && choiceKind(prev.kind) && choiceKind(m.kind) && v.orGap.test(clause.slice(prev.end, m.start));
    if (joined) {
      if (!chain.mentions.length) addKind(chain, prev, prev.pol);
      addKind(chain, m, m.pol);
    } else {
      if (chain.kinds.size >= 2) settleChoice(chain, f, v);
      chain = { n: 1, kinds: new Map(), mentions: [] };
    }
  }
  return opened;
}

/** Keeps a choice read whole: its kinds, which it alone now speaks for, and the symbols a list among them allows. */
function settleChoice(d: ChoiceDraft, f: Found, { usualKinds }: Vocabulary) {
  if (!d.mentions.length) {
    if (d.named && (d.total === undefined || d.total === usualKinds.length)) f.choices.push({ n: d.n, kinds: new Map(usualKinds.map((k) => [k, 1])) });
    else f.unsupported.push(d.named ? plain('core.ruleText.unsupported.unnamedKinds', { n: d.n, total: d.total! }) : plain('core.ruleText.unsupported.noKindsKnown', { n: d.n }));
  } else if (d.kinds.size >= 2) {
    // A list inside a choice ("special characters (!@#$%^&*)") is still the set the site accepts; examples only describe the kind.
    for (const m of d.mentions) {
      m.chosen = true;
      if (m.list && !m.list.example) f.allowed.push(m.list.chars);
    }
    f.choices.push(d);
  }
  // One kind it knows under "3 of the following:": the others are kinds it cannot read, so the choice cannot be kept.
  else if (d.n >= 2) f.unsupported.push(plain('core.ruleText.unsupported.onlyKnown', { n: d.n, kinds: [kindWord([...d.kinds.keys()][0]!, 'listed')] }));
  else for (const m of d.mentions) record(m, false, f); // "1 of the following:" over one kind: that kind
}

/** Keeps what one mention says of its kind. `hasList`: its clause also has a symbol list, so a "no" to symbols is about the list. */
function record(m: Mention, hasList: boolean, f: Found) {
  const pol: Polarity | undefined = m.pol ?? (m.list ? { kind: 'allow' } : undefined); // a list on its own is what the site accepts
  const kind = choiceKind(m.kind);
  if (!pol) return;
  if (pol.kind === 'max') {
    const what = m.list ? plain('core.ruleText.symbolsFrom', { chars: m.list.chars }) : kind ? kindWord(kind, 'many') : plain('core.ruleText.spaces');
    f.unsupported.push(plain('core.ruleText.unsupported.max', { n: pol.n, what }));
  }
  if (m.list) (pol.kind === 'neg' ? f.excluded : m.list.example ? f.examples : f.allowed).push(m.list.chars);
  if (!kind) f.spaces = pol.kind !== 'neg' && f.spaces !== false; // "no spaces" anywhere wins
  else if (kind === 'letter') {
    if (pol.kind === 'neg') f.unsupported.push(plain('core.ruleText.unsupported.noLetters'));
  } else if (pol.kind === 'req') f.req[kind] = Math.max(f.req[kind] ?? 0, pol.n);
  else if (m.list) return;
  else if (pol.kind === 'opt') f.opt.add(kind);
  // "4-digit PIN not allowed" beside "including a number" is not about digits, so a "no" is only kept until the text requires the kind.
  else if (pol.kind === 'neg' && !(kind === 'symbol' && hasList)) f.ruledOut.add(kind);
}

const unique = (parts: string[]) => [...new Set(parts.join(''))].join('');

/**
 * Keeps each choice by requiring that many of its kinds: letters first (every
 * password has them), then kinds the text requires anyway or an earlier
 * choice kept, then the cheapest to type; never one the text rules out. A
 * choice it cannot keep is said, with why, and nothing of it is kept.
 */
function keepChoices(f: Found, { saidOrder, cheapest }: Vocabulary): { kept: Partial<Record<CountKind, number>>; lines: string[]; unsupported: string[] } {
  const kept: Partial<Record<CountKind, number>> = {};
  const lines: string[] = [];
  const unsupported: string[] = [];
  const met = (k: ChoiceKind) => k === 'letter' || (f.req[k] ?? 0) > 0 || kept[k] !== undefined;
  const ruledOut = (k: ChoiceKind) => k !== 'letter' && f.ruledOut.has(k) && !f.req[k];
  const counted = (c: Choice, k: ChoiceKind) => (k === 'letter' ? kindWord('letter', 'many') : counting(k, c.kinds.get(k)!));
  for (const c of f.choices) {
    const listed = saidOrder.filter((k) => c.kinds.has(k));
    const named = (ks: ChoiceKind[]) => ks.map((k) => kindWord(k, 'listed'));
    const said =
      c.n === 1 ? plain('core.ruleText.anyOf', { kinds: listed.map((k) => (k === 'letter' ? kindWord('letter', 'one') : counted(c, k))) }) : plain('core.ruleText.atLeastOf', { n: c.n, kinds: named(listed) });
    if (listed.length < c.n) {
      unsupported.push(plain('core.ruleText.unsupported.onlyKnown', { n: c.n, kinds: named(listed) }));
      continue;
    }
    const open = listed.filter((k) => !ruledOut(k));
    if (open.length < c.n) {
      unsupported.push(plain('core.ruleText.unsupported.ruledOut', { said, kinds: named(listed.filter(ruledOut)) }));
      continue;
    }
    const chosen = [...open].sort((a, b) => Number(met(b)) - Number(met(a)) || cheapest.indexOf(a) - cheapest.indexOf(b)).slice(0, c.n);
    // All of them ("2 of the following: uppercase, digits") is no choice: each is required, and said, on its own.
    const into = chosen.length === listed.length ? f.req : kept;
    for (const k of chosen) if (k !== 'letter') into[k] = Math.max(into[k] ?? 0, c.kinds.get(k)!);
    if (into === f.req || chosen.every((k) => k === 'letter')) continue; // met by every password: nothing to keep, nothing to say
    lines.push(plain('core.ruleText.choiceKept', { said, kinds: saidOrder.filter((k) => chosen.includes(k)).map((k) => counted(c, k)) }));
  }
  return { kept, lines, unsupported };
}

function finish(l: Lengths, f: Found, v: Vocabulary): ParsedRules {
  const rules: Partial<RuleFields> = {};
  const understood: string[] = [];
  const unsupported: string[] = [];

  let min = l.mins.length ? Math.max(...l.mins) : l.bare.length ? Math.max(...l.bare) : undefined; // "must be 8 characters" means at least 8
  let stated = l.maxes.length ? Math.min(...l.maxes) : undefined;
  // A maximum below the minimum is a slip in the text: the minimum stands and the maximum is raised to it, never swapped.
  let max = min !== undefined && stated !== undefined && min > stated ? min : stated;
  const said = () =>
    min === undefined
      ? plain('core.ruleText.length.max', { max: max! })
      : max === undefined
        ? plain('core.ruleText.length.min', { min })
        : min === max
          ? plain('core.ruleText.length.exactly', { min })
          : plain('core.ruleText.length.range', { min, max });
  // A minimum past what the tool makes cannot be met: the length is not kept at all, rather than cut to fit and claimed.
  const most = limits().maxLength; // the form's own limit
  if (min !== undefined && min > most) {
    unsupported.push(plain('core.ruleText.unsupported.pastMost', { said: said(), most }));
    min = max = stated = undefined;
  }
  if (min !== undefined) rules.minLength = min;
  // A maximum past the tool's own is no limit on it: every password it makes is shorter, so the site's rule is kept, and the line says so.
  if (max !== undefined) rules.maxLength = Math.min(max, most);
  if (min !== undefined || max !== undefined) {
    understood.push(
      stated !== max
        ? plain('core.ruleText.length.maxBelowMin', { said: said(), stated: stated!, min: min! })
        : max !== undefined && max > most
          ? plain('core.ruleText.length.pastMost', { said: said(), most })
          : said(),
    );
  }

  const choices = keepChoices(f, v);
  unsupported.push(...choices.unsupported);
  // A kind a choice kept is set here and said on the choice's line, not on a line of its own.
  const counted = (key: CountKind) => {
    const n = f.req[key];
    if (n === undefined && choices.kept[key] === undefined && !f.opt.has(key)) return undefined;
    rules[COUNT_FIELDS[key]] = Math.max(n ?? 0, choices.kept[key] ?? 0);
    return n !== undefined ? counting(key, n) : choices.kept[key] === undefined ? plain('core.ruleText.optional', { kind: kindWord(key, 'listed') }) : undefined;
  };
  understood.push(...(['upper', 'lower', 'digit'] as const).flatMap((key) => counted(key) ?? []), ...choices.lines);

  const allowed = unique(f.allowed);
  const symbol = counted('symbol');
  if (allowed) {
    rules.allowedSymbols = allowed;
    understood.push(symbol && rules.minSymbols ? plain('core.ruleText.symbols.requiredFrom', { count: symbol, allowed }) : symbol ? plain('core.ruleText.symbols.from', { count: symbol, allowed }) : plain('core.ruleText.symbols.allowed', { allowed }));
  } else if (f.ruledOut.has('symbol') && !rules.minSymbols) {
    rules.allowedSymbols = '';
    rules.minSymbols = 0;
    understood.push(plain('core.ruleText.symbols.none'));
  } else {
    const examples = unique(f.examples);
    if (symbol && examples) understood.push(plain('core.ruleText.symbols.countSuchAs', { count: symbol, examples }));
    else if (symbol) understood.push(symbol);
    else if (examples) understood.push(plain('core.ruleText.symbols.suchAs', { examples }));
  }
  const excluded = [...unique(f.excluded)].filter((c) => !allowed.includes(c)).join('');
  if (excluded) understood.push(plain('core.ruleText.symbols.not', { symbols: [...excluded].join(' ') }));

  // A space is neither a letter nor a number: "letters and numbers only" rules spaces out too, unless the text says
  // otherwise. "No special characters" says nothing about spaces, so it leaves them as they were.
  if (f.alnumOnly && f.spaces === undefined) f.spaces = false;
  if (f.spaces !== undefined) {
    rules.allowSpaces = f.spaces;
    understood.push(plain(f.spaces ? 'core.ruleText.spaces.allowed' : 'core.ruleText.spaces.none'));
  }
  for (const kind of f.ruledOut) {
    if (kind !== 'symbol' && !f.req[kind]) unsupported.push(plain('core.ruleText.unsupported.cannotRuleOut', { kind: kindWord(kind, 'many') }));
  }
  return { rules, excludedSymbols: excluded, understood, unsupported: [...new Set([...unsupported, ...f.unsupported])] };
}

/**
 * The rules readers, by the language's hooks (language.json's `hooks`):
 * a language hook (src/catalog/README.md, "Language hooks") kept beside its code, not in language.ts,
 * whose hooks the core's sentence code imports: the reader's types reach
 * that code (RuleFields, Requirements), and imports never go round in a
 * circle (src/boundaries.test.ts).
 */
const READERS: Readonly<Record<(typeof LANGUAGE_HOOKS)[number], (text: string) => ParsedRules>> = { en: readRules };

// ------------------------------------------------------------------- applying

/**
 * The requirements with what was understood filled in, and anything else as
 * it was. Where the result would not be valid on its own (a new minimum above
 * the old maximum, more digits than the form allows, a separator the text
 * rules out), the smallest fix is made to what the text did not say, and
 * named.
 */
export function applyParsedRules(req: Requirements, parsed: ParsedRules): { req: Requirements; notes: string[] } {
  return settleRules(mergeParsedRules(req, parsed).rules, new Set(Object.keys(parsed.rules) as (keyof RuleFields)[]));
}

/**
 * The rules with what the text states put in and the symbols it rules out
 * taken from the allowed ones: nothing else changes and nothing is fixed to
 * fit. `fields` are the ones it set. The form settles the result
 * (applyParsedRules); tep keeps it as it is and reports a contradiction.
 */
export function mergeParsedRules<T extends RuleFields>(rules: T, parsed: ParsedRules): { rules: T; fields: RuleKey[] } {
  const merged: T = { ...rules, ...parsed.rules };
  const fields = Object.keys(parsed.rules) as RuleKey[];
  if (!parsed.excludedSymbols) return { rules: merged, fields };
  const allowedSymbols = [...merged.allowedSymbols].filter((c) => !parsed.excludedSymbols.includes(c)).join('');
  return { rules: { ...merged, allowedSymbols }, fields: fields.includes('allowedSymbols') ? fields : [...fields, 'allowedSymbols'] };
}
