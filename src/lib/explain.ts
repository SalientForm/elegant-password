// What a password's "Why?" says, as plain sentences: the web card renders
// them (with its keyboard map and tables around them), and `tep g
// --explain` prints them, so the two always explain a password the same
// way. Everything here is read from the suggestion (its separator included)
// and its cold score, like the card always did.

import { catalog } from './catalog';
import { describeRemoved, easeOf, type Ease } from './ease';
import type { Suggestion } from './generate';
import { isPinkyStretch, lookupKey, type TypingProfile } from './keyboard';
import { plain } from './messages';
import { scoreCold, type ScoredWord } from './score';
import { kindLabel } from './swaps';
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
    ...(initials ? [`${initials} capital initial${initials > 1 ? 's' : ''}`] : []),
    ...(capsWords.length ? [`held once for the word${capsWords.length > 1 ? 's' : ''} in capitals (${capsWords.join(' ')})`] : []),
    ...(opening === 1 ? ['the opening capital'] : opening > 1 ? [`capitals on ${opening} words`] : []),
  ];
  const shiftedSymbols = [...new Set(password)].filter((c) => isSymbol(c) && lookupKey(c)?.shifted);
  if (shiftedSymbols.length) reasons.push(shiftedSymbols.map((c) => `"${c}"`).join(' '));
  return reasons.join(' and ');
}

/** What the separator does for typing, and what its draw adds when Auto drew it from several (`options`). */
export function separatorPhrase(sep: string, options = 1): string {
  if (sep === ' ') return 'Spaces between words go to your thumb, so your fingers never leave the letters.';
  if (sep === '') return 'Words run together with no separator keys at all.';
  const stretch = isPinkyStretch(sep) ? ' It is a pinky stretch, kept because you chose it.' : '';
  const drawn =
    options > 1
      ? ` Auto drew it at random, once for the whole password, from the ${options} symbols the site allows that are comfortable to type, which adds ${Math.log2(options).toFixed(1)} bits.`
      : '';
  return `Words are joined with "${sep}", the same key every time, so it becomes a rhythm.${stretch}${drawn}`;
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
  return [
    typing.shiftPresses === 0
      ? 'All lowercase: no Shift key at all.'
      : `${typing.shiftPresses} Shift press${typing.shiftPresses > 1 ? 'es' : ''}${why ? ` (${why})` : ''}.${typing.caseChanges <= 1 ? ' Case never alternates.' : ` Capital initials flip the case ${typing.caseChanges} times.`}`,
    `${Math.round(typing.sameRowShare * 100)}% of letter-to-letter moves stay on the same keyboard row.`,
    `Average reach is ${typing.averageDistance.toFixed(1)} key widths, with ${typing.sameFingerPairs} same-finger${typing.sameFingerPairs === 1 ? ' pair' : ' pairs'}.`,
    `Letters come from the ${letterRows.map((r) => plain(rowNames[r]!)).join(', ')}${typing.rowsUsed.includes(0) ? ', plus short trips to the number row' : ''}.`,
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
export const easedLine = (e: Ease) => `${e.rule.from} → ${e.rule.to} in "${e.word}" (${e.text}) removes ${describeRemoved(e)} (deliberate swap)`;

/** A swap's kind as the card names it: "symbol swap", "number swap", "misspelling"... */
export const twistKind = (t: AppliedTwist) => kindLabel(t.mapping.kind).toLowerCase().replace(/s$/, '');

/** A random swap as a sentence: "a → @ in "cat" (symbol swap)". */
export const twistLine = (t: AppliedTwist) => `${t.mapping.from} → ${t.mapping.to || '–'} in "${t.before}" (${twistKind(t)})`;

/** Where the random swaps landed, when that adds strength. */
export const twistOptionsLine = (s: Pick<Suggestion, 'twistOptions' | 'twistBits'>) =>
  s.twistOptions > 1
    ? `Remember the sentence first, then the swaps. Where they landed was one of ${s.twistOptions.toLocaleString('en')} possibilities, which adds ${s.twistBits.toFixed(1)} bits.`
    : undefined;
