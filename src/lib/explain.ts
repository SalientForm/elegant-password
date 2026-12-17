// What a password's "Why?" says, as plain sentences: the web card renders
// them (with its keyboard map and tables around them), and `tep g
// --explain` prints them, so the two always explain a password the same
// way. Everything here is read from the suggestion (its separator included)
// and its cold score, like the card always did.

import { catalog } from './catalog';
import { describeRemoved, easeOf, type Ease } from './ease';
import type { Suggestion } from './generate';
import { isPinkyStretch, lookupKey, type TypingProfile } from './keyboard';
import { commas, plain } from './messages';
import { scoreCold, type ScoredWord } from './score';
import { kindOne } from './swaps';
import { andEach } from './text';
import type { AppliedTwist } from './twists';
import { isSymbol } from './validation';

/**
 * Why Shift is pressed: capital initials, words in capitals (a made-up noun,
 * or a whole word for the uppercase rule), an opening capital; then any
 * shifted symbols. The words carry no case of their own (capitals are put
 * on at the end), so each word is found in the password, in order, and its
 * case read there.
 */
export function shiftReasons(password: string, words: readonly { text: string }[]): string {
  const lower = password.toLowerCase();
  let pos = 0;
  let initials = 0;
  let opening = 0;
  const capsWords: string[] = [];
  for (const w of words) {
    if (!w.text) continue;
    const i = lower.indexOf(w.text.toLowerCase(), pos);
    if (i < 0) continue;
    const typed = password.slice(i, i + w.text.length);
    pos = i + w.text.length;
    if (/^[A-Z]$/.test(w.text)) initials++;
    else if (typed.length > 1 && /[A-Z]/.test(typed) && typed === typed.toUpperCase()) capsWords.push(typed);
    else if (/^[A-Z]/.test(typed)) opening++; // "B2b" too: a digit after the capital
  }
  const reasons = [
    ...(initials ? [plain('core.explain.shift.initials', { n: initials })] : []),
    ...(capsWords.length ? [plain('core.explain.shift.capsWords', { n: capsWords.length, words: capsWords.join(' ') })] : []),
    ...(opening === 1 ? [plain('core.explain.shift.opening')] : opening > 1 ? [plain('core.explain.shift.openings', { n: opening })] : []),
  ];
  const shiftedSymbols = [...new Set(password)].filter((c) => isSymbol(c) && lookupKey(c)?.shifted);
  if (shiftedSymbols.length) reasons.push(shiftedSymbols.map((c) => plain('core.text.quote', { text: c })).join(' '));
  return andEach(reasons);
}

/** What the separator does for typing, and what its draw adds when Auto drew it from several (`options`). */
export function separatorPhrase(sep: string, options = 1): string {
  if (sep === ' ') return plain('core.explain.separator.space');
  if (sep === '') return plain('core.explain.separator.none');
  return [
    plain('core.explain.separator.symbol', { separator: sep }),
    isPinkyStretch(sep) ? plain('core.explain.separator.stretch') : '',
    options > 1 ? plain('core.explain.separator.drawn', { options, bits: Math.log2(options).toFixed(1) }) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Words typed as one capital letter. */
export const capitalInitials = (words: Suggestion['words']) => words.filter((w) => /^[A-Z]$/.test(w.text));

/** The "Fast to type" lines, in the card's order. */
export function typingLines(s: Pick<Suggestion, 'password' | 'words' | 'separator' | 'separatorOptions'> & { typing: TypingProfile }): string[] {
  const { typing, password } = s;
  const why = typing.shiftPresses ? shiftReasons(password, s.words) : '';
  const { layout: { rows }, typing: { rowNames } } = catalog().layout;
  // The rows past the first (the number row) and before the space bar's.
  const letterRows = typing.rowsUsed.filter((r) => r > 0 && r < rows.length);
  const shift = () =>
    [
      plain(why ? 'core.explain.typing.shiftWhy' : 'core.explain.typing.shift', { n: typing.shiftPresses, why }),
      typing.caseChanges <= 1 ? plain('core.explain.typing.caseSteady') : plain('core.explain.typing.caseFlips', { n: typing.caseChanges }),
    ].join(' ');
  const rowsSaid = commas(letterRows.map((r) => plain(rowNames[r]!)));
  return [
    typing.shiftPresses === 0 ? plain('core.explain.typing.noShift') : shift(),
    plain('core.explain.typing.sameRow', { percent: Math.round(typing.sameRowShare * 100) }),
    plain('core.explain.typing.reach', { reach: typing.averageDistance.toFixed(1), pairs: typing.sameFingerPairs }),
    plain(typing.rowsUsed.includes(0) ? 'core.explain.typing.rowsAndNumbers' : 'core.explain.typing.rows', { rows: rowsSaid }),
    separatorPhrase(s.separator, s.separatorOptions),
  ];
}

/** Hint words that were shortened or dropped. A deliberately swapped word is whole as typed ("cool" as "cul"). */
export const changedWordsOf = (words: readonly ScoredWord[]) => words.filter((w) => w.form === 'dropped' || [...w.text].length < [...(w.form === 'eased' ? w.base : w.word)].length);

/** The deliberate swaps in a password, read from its cold score. */
export const easedOf = (words: readonly ScoredWord[]): Ease[] => words.flatMap((w) => (w.form === 'eased' ? (easeOf(w.word) ?? []) : []));

/** The deliberate swaps in a password, read from the password and its hint. */
export const easedIn = (password: string, hint: string): Ease[] => easedOf(scoreCold(password, hint).words);

/** A deliberate swap as a sentence: "i → y in "wise" (wyse) removes the same-finger jump e-d". */
export const easedLine = (e: Ease) => plain('core.explain.eased', { from: e.rule.from, to: e.rule.to, word: e.word, text: e.text, removed: describeRemoved(e) });

/** A swap's kind as the card names it: "symbol swap", "number swap", "misspelling"... */
export const twistKind = (t: AppliedTwist) => kindOne(t.mapping.kind);

/** A random swap as a sentence: "a → @ in "cat" (symbol swap)". */
export const twistLine = (t: AppliedTwist) => plain('core.explain.twist', { from: t.mapping.from, to: t.mapping.to || '–', word: t.before, kind: twistKind(t) });

/** Where the random swaps landed, when that adds strength. */
export const twistOptionsLine = (s: Pick<Suggestion, 'twistOptions' | 'twistBits'>) =>
  s.twistOptions > 1
    ? plain('core.explain.twistOptions', { n: s.twistOptions, bits: s.twistBits.toFixed(1) })
    : undefined;
