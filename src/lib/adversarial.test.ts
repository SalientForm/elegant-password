import { describe, expect, it } from 'vitest';
import { defaultSentenceOptions, fromSentence, type SentenceOptions } from './fromSentence';
import { defaultRequirements, RequirementsError, type Requirements } from './generate';

import { passwordScores } from './readings';
import { clearScoreCaches } from './score';
import { seeded } from './testRandom';

import { cachedSpellingCount, VARIANT_CACHE_LIMIT } from './twists';
import { maxMadeHintLength } from './validation';
import { limits } from './catalog';

// The adversarial sweep. Every input here is within what the fields hold (a password of limits.json's maxLength characters, a
// sentence of limits.json's maxHintLength) and once ran for seconds, for ever, or out of memory: the work grew with the length of
// one word to the power of the swaps found (items 1, N2, N3), or with ten to the power of a number's digits (item 2).
// Each case is one piece of work for the page, so each must end inside limits.json's slowMs, the line past which the app reports
// slow work. That line is far above what they take (the slowest some 300 ms where this was written, most under 50),
// so the clock fails only when the work is unbounded again; the bound itself is counted in twists.test.ts.
//
// A long sentence under rules no state of it meets is bounded by the fit budget, a count of work, and the count is
// what is asserted for it: such a batch runs for most of a second by design, too near the line to time in a suite.

/** How long the work took, from cold caches, and that what it kept is within the cache's cap. */
function timed(work: () => unknown): number {
  clearScoreCaches();
  const started = performance.now();
  work();
  const ms = performance.now() - started;
  expect(cachedSpellingCount()).toBeLessThanOrEqual(VARIANT_CACHE_LIMIT);
  return ms;
}

/** The tester's reading of a password, with its hint or from its text alone. */
const scoring = (password: string, hint?: string) => () => {
  expect(password.length).toBeLessThanOrEqual(limits().maxLength);
  const scores = passwordScores(password, hint, 'ten-finger');
  expect(Number.isFinite(scores.strength) && scores.difficulty.score >= 0).toBe(true);
};

/** A batch from the user's own sentence. */
const fitting = (sentence: string, req: Partial<Requirements> = {}, opts: Partial<SentenceOptions> = {}) => () => {
  expect(sentence.length).toBeLessThanOrEqual(limits().maxHintLength);
  const r = fromSentence(sentence, { ...defaultRequirements(), ...req }, { ...defaultSentenceOptions(), ...opts }, { rng: seeded(7) });
  expect(r.suggestions.length).toBeGreaterThan(0);
  for (const s of r.suggestions) expect(s.checks.every((c) => c.met), s.password).toBe(true);
};

/** The fitting work a batch from the user's own sentence spends, whether it ends in passwords or in a problem, as a share of the budget. */
const fittingWork = (sentence: string, req: Partial<Requirements>, opts: Partial<SentenceOptions> = {}) => {
  expect(sentence.length).toBeLessThanOrEqual(limits().maxHintLength);
  const work = { left: 100 * limits().fitBudget };
  try {
    const r = fromSentence(sentence, { ...defaultRequirements(), ...req }, { ...defaultSentenceOptions(), ...opts }, { rng: seeded(7), work });
    for (const s of r.suggestions) expect(s.checks.every((c) => c.met), s.password).toBe(true);
  } catch (e) {
    expect(e).toBeInstanceOf(RequirementsError);
  }
  return (100 * limits().fitBudget - work.left) / limits().fitBudget;
};

/** Each swappable letter of a word swapped the first way that comes: a password that reads back with many swaps. */
const swapped = (word: string) => word.replace(/a/g, '@').replace(/s/g, '$').replace(/i/g, '1').replace(/e/g, '3').replace(/o/g, '0').replace(/t/g, '+').replace(/l/g, '!');
/** `n` letters, every one with swaps, no two words alike. */
const heavy = (n: number, salt = 0) => Array.from({ length: n }, (_, i) => 'sailteogbzchx'[(i * 7 + salt * 3 + ((i * i) % 5)) % 13]).join('');

describe('bounded work on any input: the adversarial sweep', () => {
  it('reads the triaged passwords that froze or killed the tab (items 1 and N2), each inside the line for slow work', () => {
    const cases: Record<string, () => void> = {
      'long passphrase after three swapped words': scoring('P@ssw0rd-T!g3r-M0nk3y-thisismyverylongpassphrasethatnobodywilleverguess'),
      'a 20-letter word after four swapped words': scoring('c0rr3ct-h0rs3-b@tt3ry-st@pl3-internationalization'),
      'the same with its hint': scoring('c0rr3ct-h0rs3-b@tt3ry-st@pl3-internationalization', 'correct horse battery staple internationalization'),
      'a swapped word nine times': scoring('Ass@ss1nates-'.repeat(9)),
      'a swapped word six times': scoring('M1ss!ssippi '.repeat(6)),
      "item 1's password, words run together to 128 characters": scoring('2990spacedOsentenzherestickersgarlandstomatoesmanateesmammothstrophiestrolleyswarriorstouristsvulturesthimblesbranchesbuttonspre'),
    };
    for (const [name, work] of Object.entries(cases)) expect(timed(work), name).toBeLessThan(limits().slowMs);
  });

  it('fits the triaged sentences that ran out of memory (items 1 and N3), each inside the line for slow work', () => {
    const cases: Record<string, () => void> = {
      'one letter 60 times': fitting(`${'a'.repeat(60)} hmm`, { maxLength: 128 }, { shrink: 'none' }),
      'a word of swap letters eight times over, as one word': fitting(`${'sassiest'.repeat(8)} is one word`, { maxLength: 128 }, { shrink: 'none' }),
      'one letter 126 times': fitting(`${'a'.repeat(126)} bb`, { maxLength: 128 }, { shrink: 'none' }),
      'the same at the most swaps and the most passwords': fitting(`${'a'.repeat(126)} bb`, { maxLength: 128, twists: 3, count: 20 }, { shrink: 'none' }),
      "item 1's rules: 128 characters exactly, four digits, three swaps, no spaces": fitting('spaced out sentence here', { minLength: 128, maxLength: 128, minDigits: 4, allowedSymbols: '@', allowSpaces: false, twists: 3 }),
    };
    for (const [name, work] of Object.entries(cases)) expect(timed(work), name).toBeLessThan(limits().slowMs);
  });

  it('reads a word of nothing but swap letters at any length to 128, plain or swapped, with its hint or without', () => {
    for (const n of [1, 2, 3, 5, 8, 10, 11, 13, 16, 17, 21, 26, 34, 55, 89, 128]) {
      const word = heavy(n);
      expect(timed(scoring(word)), `${n} letters`).toBeLessThan(limits().slowMs);
      expect(timed(scoring(swapped(word))), `${n} letters, swapped`).toBeLessThan(limits().slowMs);
      expect(timed(scoring(swapped(word), word)), `${n} letters, swapped, with its hint`).toBeLessThan(limits().slowMs);
    }
    expect(timed(scoring('a'.repeat(128), 'a'.repeat(128))), 'one letter 128 times').toBeLessThan(limits().slowMs);
  });

  it('reads passwords of swap symbols and of repeated blocks against the longest hints', () => {
    const tenLetterWords = Array.from({ length: 58 }, (_, i) => heavy(10, i)).join(' ');
    const blocks = Array.from({ length: 11 }, (_, i) => swapped(heavy(10, i)));
    const cases: Record<string, () => void> = {
      'only the symbol a swap makes': scoring('@'.repeat(128)),
      'only swap symbols and digits': scoring('$5z'.repeat(42), 's'.repeat(maxMadeHintLength())),
      'a symbol against 58 different words': scoring('@'.repeat(128), tenLetterWords),
      'a symbol against one word 58 times': scoring('@'.repeat(128), `${heavy(10)} `.repeat(58)),
      'eleven swapped words, with their hint': scoring(blocks.join('-'), tenLetterWords),
      'eleven swapped words run together, from the text alone': scoring(blocks.join('')),
      'a word of swap letters 80 times in the hint': scoring(swapped('sassiest').repeat(16), 'sassiest '.repeat(80)),
    };
    for (const [name, work] of Object.entries(cases)) expect(timed(work), name).toBeLessThan(limits().slowMs);
  });

  it('fits sentences of long words of swap letters at the most swaps', () => {
    const cases: Record<string, () => void> = {
      'one word of 128 swap letters': fitting(heavy(128), { maxLength: 128, twists: 3 }, { shrink: 'none' }),
      'one word as long as a sentence may be': fitting(heavy(limits().maxHintLength), { maxLength: 128, twists: 3 }),
      'twelve ten-letter words': fitting(Array.from({ length: 12 }, (_, i) => heavy(10, i)).join(' '), { maxLength: 128, twists: 3 }, { shrink: 'none' }),
      'two long real words': fitting('supercalifragilisticexpialidocious antidisestablishmentarianism', { maxLength: 128, twists: 3 }, { shrink: 'none' }),
    };
    for (const [name, work] of Object.entries(cases)) expect(timed(work), name).toBeLessThan(limits().slowMs);
  });

  it('fits or refuses a sentence of many words under rules no state of it meets within the fit budget, where it took a minute', { timeout: 30_000 }, () => {
    const sixteen = 'sleepy otters swimming daily around bigger lakes without getting tired because swimming makes otters happier';
    const sentences: Record<string, string> = {
      '48 words': `${sixteen} ${sixteen} ${sixteen}`,
      '46 ten-letter words of swap letters': Array.from({ length: 46 }, (_, i) => heavy(10, i)).join(' '),
      '102 four-letter words': Array.from({ length: 102 }, (_, i) => heavy(4, i)).join(' '),
      '256 one-letter words': Array.from({ length: 256 }, (_, i) => 'abcdefghijklmnopqrstuvwxyz'[i % 26]).join(' '),
    };
    // Initials leave no lowercase letter in 16 characters, and the only symbol is the separator; then no room for eight lowercase letters.
    const rules: Partial<Requirements>[] = [
      { minLength: 6, maxLength: 16, minUppercase: 2, minLowercase: 1, minDigits: 1, minSymbols: 2, allowedSymbols: '-', separator: '-', twists: 1, initials: 3, count: 20 },
      { minLength: 16, maxLength: 16, minUppercase: 2, minLowercase: 8, initials: 3, shorthand: 3, count: 20 },
    ];
    // Each sentence under one of the two (fromSentence.test.ts has the other for the first and the last): a batch at the budget is most of a second.
    for (const [i, [name, sentence]] of Object.entries(sentences).entries()) {
      expect(fittingWork(sentence, rules[(i + 1) % 2]!, { shrinkFrom: 7 }), name).toBeLessThan(1.25);
    }
  });

  it('reads and fits a number of any length without building every number that long (item 2)', () => {
    const cases: Record<string, () => void> = {};
    for (const number of ['12345', '123456', '1234567', '12345678', '00123', '20261217', '9'.repeat(60)]) {
      cases[`${number} in front`] = scoring(`${number};Fresh;raccoons;spill;paddles`, `${number} fresh raccoons spill paddles`);
      cases[`${number} in the middle`] = scoring(`Fresh;raccoons;${number};spill;paddles`, `fresh raccoons ${number} spill paddles`);
      cases[`${number} in the user's sentence`] = fitting(`${number} fresh raccoons spill paddles`, { maxLength: 128 });
    }
    for (const [name, work] of Object.entries(cases)) expect(timed(work), name).toBeLessThan(limits().slowMs);
  });
});
