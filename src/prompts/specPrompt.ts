// Builds the "Fun" page prompt: a complete spec of this app that another
// developer or model could rebuild it from. Its words are the catalogue's
// messages (prompts.spec.* in languages/en/messages/prompts.json); its shape
// is here, and every figure, list and table comes from the live code and
// catalogue, so it always matches them.

import { rubrics, levels, levelWidth, typingModes, type TypingMode } from '../lib/difficulty';
import { farShiftLetters, farShiftSymbols, isPinkyStretch, pinkyStretchSymbols } from '../lib/keyboard';
import { LONG_REACH } from '../lib/ease';
import { defaultSentenceOptions, MAX_ATTEMPTS_PER_SUGGESTION, MAX_RULE_TWISTS } from '../lib/fromSentence';
import { mustContain } from '../lib/validation';
import { lowerFirst } from '../lib/text';
import { FIT_FIX_TRIALS, FIT_FIXES_MAX_TRIALS } from '../lib/fitFixes';
import { defaultSort } from '../lib/pipeline';
import { sortChoices } from '../lib/choices';
import { MAX_REPEATS, MIN_WORD } from '../lib/fluff';
import { ZXCVBN_GUESSES_PER_SECOND, ZXCVBN_VERSION } from '../lib/zxcvbnReading';
import {
  defaultRequirements,
  maxDigits,
  separatorExample,
  separatorBits,
  separatorsFor,
  strengthPresets,
} from '../lib/generate';
import { catalog, limits } from '../lib/catalog';
import { commonPasswordCount } from '../lib/common';
import { comfortShares, keyRolls, madeUpNouns, slotLabels } from '../lib/grammar';
import { formatProfileValue, modeMeasures, modeProfiles, PROFILE_KEYS, profileLabels, unusedIn } from '../lib/modeProfiles';
import { memorabilityWeights, bands, twistsToTry } from '../lib/score';
import { attackScenarios, strengthWords } from '../lib/readings';
import {
  strengthFigures,
  consonantChoices,
} from '../lib/strength';
import { SELECTED_KEY } from '../state/selectedStore';
import { SESSION_KEY } from '../state/sessionStore';
import { CONFIG_KEY, COUNT_KEY, SORT_KEY } from '../state/configStore';
import { RULE_KEYS, sitePresets } from '../lib/sitePresets';
import { VARIANT_CACHE_LIMIT } from '../lib/twists';
import { builtInMappings, builtInSets, easeRules, endPreference, mappingsOf, tagSymbols } from '../lib/swaps';
import algorithmFlow from '../../docs/algorithm-flow.md?raw';
import { code, say, table, testList } from './markdown';
import { commas, formatNumber, type MessageParams } from '../lib/messages';
import { parseRuleText, rulesTextLengthProblem } from '../lib/ruleText';

/**
 * The core's modules (src/lib), by name: every one but the package's entries (index.ts, zxcvbnEntry.ts) and the tests'
 * seeded randomness (testRandom.ts). specPrompt.test.ts checks the list against the files.
 */
export const CORE_MODULES = ['random', 'keyboard', 'language', 'ease', 'grammar', 'lengthModel', 'twists', 'swaps', 'generate', 'fromSentence', 'fluff', 'text', 'cache', 'score', 'strength', 'common', 'difficulty', 'typingTest', 'engine', 'validation', 'consistency', 'fitFixes', 'pipeline', 'readings', 'choices', 'explain', 'sitePresets', 'ruleText', 'modeProfiles', 'zxcvbnReading', 'devStats', 'catalog', 'messages'] as const;

/** The web app's state and persistence (src/state), by name; specPrompt.test.ts checks the list against the files. */
export const STATE_MODULES = ['PasswordsProvider', 'storage', 'keyValue', 'configStore', 'sessionStore', 'selectedStore', 'slow', 'zxcvbnCheck'] as const;

/** How the paste box says a choice of kinds it keeps, and one it cannot: the parser's own words. */
const choiceExample = () => parseRuleText(say('spec.requirements.choiceKept')).understood[0]!;
const choiceUnknown = () => parseRuleText(say('spec.requirements.choiceUnknown')).unsupported[0]!;

/** A code span that may hold a backtick: fenced with two, padded so a backtick at either end reads. */
const codeAny = (s: string) => (s.includes('`') ? `\`\` ${s} \`\`` : code(s));
const list = (items: readonly string[]) => items.map((i) => `- ${i}`).join('\n');
/** A count chosen with buttons: "None / 1 / 2 / 3". */
const buttons = (max: number) => [say('spec.buttons.none'), ...Array.from({ length: max }, (_, i) => String(i + 1))].join(' / ');
/** "10^4" for 10 000. */
const powerOfTen = (n: number) => (Number.isInteger(Math.log10(n)) ? `10^${Math.log10(n)}` : formatNumber(n));

/** How many swaps scoring tries on a word, as runs of word lengths: "3 swaps for a word of up to 10 letters, 2 up to 16, 1 beyond". */
function twistsTried(): string {
  const runs: { swaps: number; upTo: number }[] = [];
  for (let n = 1; n <= limits().maxLength; n++) {
    const swaps = twistsToTry(n);
    const last = runs.at(-1);
    if (last?.swaps === swaps) last.upTo = n;
    else runs.push({ swaps, upTo: n });
  }
  const [first, ...rest] = runs;
  const beyond = rest.pop();
  if (!beyond) return say('spec.scores.twistsTried.all', { swaps: first!.swaps });
  return commas([say('spec.scores.twistsTried.first', first!), ...rest.map((r) => say('spec.scores.twistsTried.next', r)), say('spec.scores.twistsTried.beyond', beyond)]);
}

/** The order toggle's three buttons, as the page shows them. */
const sortButtons = () =>
  sortChoices()
    .map((c) => say(c.value === defaultSort() ? 'spec.pages.sortButton.default' : 'spec.pages.sortButton', { label: c.label, hint: lowerFirst(c.hint) }))
    .join('; ');

function mappingSection(): string {
  return builtInSets()
    .map((set) => {
      const items = mappingsOf(set.id).map((m) => code(`${m.from}→${m.to}`));
      return say('spec.swaps.set', { label: set.label, n: items.length, swaps: items.join(' ') });
    })
    .join('\n\n');
}

function easeRulesText(): string {
  const shown = (end: boolean) =>
    easeRules()
      .filter((r) => !!r.end === end)
      .map((r) => {
        const rule = code(`${r.from}→${r.to}`);
        return r.notBefore ? say('spec.swaps.ease.notBefore', { rule, letters: [...r.notBefore].join(' ') }) : rule;
      });
  return say('spec.swaps.ease.rules', { anywhere: shown(false).join(' '), atEnd: shown(true).join(' ') });
}

const rubricTable = (mode: TypingMode) =>
  table(
    [say('spec.rubric.table.criterion'), say('spec.rubric.table.measures'), say('spec.rubric.table.weight'), ...levels().slice(1).map((level) => say('spec.rubric.table.from', { level }))],
    rubrics()[mode].map((c) => [c.name, c.measures, c.weight, ...c.cutPoints.map((v) => c.format(v))]),
  );

function requirementsTable(): string {
  const d = defaultRequirements();
  const l = limits();
  const meaning = (key: string, params?: MessageParams) => say(`spec.requirements.table.${key}`, params);
  const rows: [string, string, string][] = [
    ['minLength / maxLength', `${d.minLength} / ${d.maxLength}`, meaning('lengths', { min: l.minLength, max: l.maxLength })],
    ['minUppercase', String(d.minUppercase), meaning('atLeast', { max: l.maxUppercase })],
    ['minLowercase', String(d.minLowercase), meaning('minLowercase', { max: l.maxLowercase })],
    ['minDigits', String(d.minDigits), meaning('atLeast', { max: maxDigits() })],
    ['minSymbols', String(d.minSymbols), meaning('atLeast', { max: l.maxSymbols })],
    ['allowedSymbols', code(d.allowedSymbols), meaning('allowedSymbols')],
    ['allowSpaces', String(d.allowSpaces), meaning('allowSpaces')],
    ['separator', meaning('separator.default', { separator: d.separator }), meaning('separator')],
    ['includeNumber', String(d.includeNumber), meaning('includeNumber')],
    ['targetBits', String(d.targetBits), meaning('targetBits', { presets: commas(strengthPresets().map((p) => `${p.label} ${p.bits}`)), max: l.maxTargetBits, low: strengthWords().low, yellow: bands().strength.yellow })],
    ['shortest', String(d.shortest), meaning('shortest')],
    ['comfort', d.comfort, meaning('comfort', { shares: Object.values(comfortShares()).map((s) => `${s * 100}%`).join(' / ') })],
    [say('spec.requirements.table.twists.option'), String(d.twists), meaning('twists', { max: l.maxTwists })],
    ['initials', String(d.initials), meaning('initials', { max: l.maxInitials })],
    ['shorthand', String(d.shorthand), meaning('shorthand', { max: l.maxShorthand })],
    ['madeUp', String(d.madeUp), meaning('madeUp', { max: l.maxMadeUp })],
    ['glue', String(d.glue), meaning('glue')],
    ['avoidPinkyStretch', String(d.avoidPinkyStretch), meaning('avoidPinkyStretch')],
    ['shiftReach', String(d.shiftReach), meaning('shiftReach', { reach: catalog().layout.layout.oneHandShiftReach })],
    ['easeSwaps', String(d.easeSwaps), meaning('easeSwaps')],
    ['count', String(d.count), meaning('count', { min: l.minCount, max: l.maxCount })],
  ];
  return table([say('spec.requirements.table.option'), say('spec.requirements.table.default'), say('spec.requirements.table.meaning')], rows);
}

/** The site presets as the Presets card's sentence lists them. */
const sitePresetList = () =>
  sitePresets()
    .map((p) =>
      say(p.rules.allowSpaces ? 'spec.requirements.sitePreset.spaces' : 'spec.requirements.sitePreset.noSpaces', {
        label: p.label,
        min: p.rules.minLength,
        max: p.rules.maxLength,
        uppercase: p.rules.minUppercase,
        digits: p.rules.minDigits,
        symbols: p.rules.minSymbols,
        allowed: p.rules.allowedSymbols ? code(p.rules.allowedSymbols) : say('spec.requirements.sitePreset.none'),
      }),
    )
    .join('; ');

/** The Style fieldset's three counts: one sentence when their buttons are alike, each its own when not. */
const styleCounts = () => {
  const l = limits();
  return l.maxInitials === l.maxShorthand && l.maxShorthand === l.maxMadeUp
    ? say('spec.requirements.styleCounts.same', { buttons: buttons(l.maxInitials) })
    : say('spec.requirements.styleCounts.each', { initials: buttons(l.maxInitials), shorthand: buttons(l.maxShorthand), madeUp: buttons(l.maxMadeUp) });
};

/** The ranges of the counts a contradiction names: one range when they are alike, each its own when not. */
const styleRanges = () => {
  const l = limits();
  return new Set([l.maxInitials, l.maxShorthand, l.maxMadeUp, l.maxTwists]).size === 1
    ? say('spec.requirements.styleRanges.same', { max: l.maxTwists })
    : say('spec.requirements.styleRanges.each', { initials: l.maxInitials, shorthand: l.maxShorthand, madeUp: l.maxMadeUp, twists: l.maxTwists });
};

/** The options each typing mode fills in, one column per mode; an unused option is "—" with its reason in a footnote. */
function profileTable(): string {
  const reasons: string[] = [];
  for (const m of typingModes()) for (const u of unusedIn(m.id)) if (!reasons.includes(u.reason)) reasons.push(u.reason);
  const rows = PROFILE_KEYS.map((key) => {
    const cells = typingModes().map((m) => {
      const unused = modeProfiles()[m.id].unused.find((u) => u.key === key);
      return `${formatProfileValue(key, m.id)}${unused ? ` (${reasons.indexOf(unused.reason) + 1})` : ''}`;
    });
    return [profileLabels()[key], ...cells];
  });
  const notes = reasons.map((r, i) => `(${i + 1}) ${r}`);
  return [table([say('spec.requirements.table.option'), ...typingModes().map((m) => m.label)], rows), '', ...notes].join('\n');
}

/** What each mode's options measure at the Typical site rules. */
function measuresTable(): string {
  const { byMode, defaults } = modeMeasures();
  const rows = typingModes().map((m) => {
    const r = byMode[m.id];
    return [m.label, ...[r.difficulty, defaults[m.id], r.bits, r.memorability, r.length].map((n) => n.toFixed(1))];
  });
  return table((['mode', 'difficulty', 'defaults', 'bits', 'memorability', 'length'] as const).map((h) => say(`spec.rubric.measuresTable.${h}`)), rows);
}

export function buildSpecPrompt(): string {
  const { language, words, grammar } = catalog().language;
  const { layout, typing } = catalog().layout;
  const cost = typing.cost;
  const seconds = typing.seconds;
  const pools = (['adjectives', 'nouns', 'verbs', 'adverbs', 'endings', 'prepositions'] as const).map((pool) => [say(`spec.drawing.wordPools.pool.${pool}`), words[pool].length] as const);
  const madeUp = madeUpNouns().length;

  return `# ${say('spec.title')}

${say('spec.intro')}

## 1. ${say('spec.principles.heading')}

- ${say('spec.principles.memorable')}
- ${say('spec.principles.fastToType')}
- ${say('spec.principles.honestStrength')}
- ${say('spec.principles.private')}
- ${say('spec.principles.explained')}

## 2. ${say('spec.stack.heading')}

${say('spec.stack.body', { modules: CORE_MODULES.map(code).join(', '), stateModules: STATE_MODULES.map(code).join(', ') })}

${say('spec.stack.catalog')}

## 3. ${say('spec.pages.heading')}

${say('spec.pages.routing')}

${say('spec.pages.passwordsPage')}
- ${say('spec.pages.grid', { sortButtons: sortButtons() })}
- ${say('spec.pages.orderToggle')}
- ${say('spec.pages.scrolling')}
- ${say('spec.pages.columnEnds')}
- ${say('spec.pages.snackbar')}
- ${say('spec.pages.slowWork', { slowSeconds: limits().slowMs / 1000, slowSecondsFixed: (limits().slowMs / 1000).toFixed(1) })}
- ${say('spec.pages.twoColumns')}
- ${say('spec.pages.oneColumn')}
- ${say('spec.pages.phones')}
- ${say('spec.pages.phonePanels')}
- ${say('spec.pages.noSideways')}

${say('spec.pages.otherPages')}

## 4. ${say('spec.requirements.heading')}

${say('spec.requirements.fieldsets', { styleCounts: styleCounts() })}

${requirementsTable()}

- ${say('spec.requirements.presets', { ruleKeys: RULE_KEYS.map(code).join(', '), sitePresets: sitePresetList() })}
- ${say('spec.requirements.pasteRules', { maxLength: limits().maxLength, choiceExample: choiceExample(), choiceUnknown: choiceUnknown(), maxRulesTextLength: limits().maxRulesTextLength, tooLong: rulesTextLengthProblem('x'.repeat(limits().maxRulesTextLength + 1))!, slowSeconds: limits().slowMs / 1000 })}
- ${say('spec.requirements.mustContain', { rows: mustContain().map((m) => m.label).join(', '), onByDefault: mustContain().filter((m) => defaultRequirements()[m.key] > 0).map((m) => m.label) })}
- ${say('spec.requirements.draftsAndSubmit')}
- ${say('spec.requirements.contradictions', { minLength: limits().minLength, maxLength: limits().maxLength, maxTargetBits: limits().maxTargetBits, styleRanges: styleRanges(), minCount: limits().minCount, maxCount: limits().maxCount })}
- ${say('spec.requirements.numberFields')}
- ${say('spec.requirements.separator', { example: separatorExample(), separatorCount: separatorsFor(defaultRequirements()).length, separatorBits: separatorBits(separatorsFor(defaultRequirements())).toFixed(1) })}
- ${say('spec.requirements.errors')}

## 5. ${say('spec.keyboard.heading')}

- ${say('spec.keyboard.layout', { numberRow: layout.rows[0]!.offset, top: layout.rows[1]!.offset, home: layout.rows[2]!.offset, bottom: layout.rows[3]!.offset })}
- ${say('spec.keyboard.roll')}
- ${say('spec.keyboard.cost', { roll: cost.roll, repeat: cost.repeat, distance: cost.distance, rowChange: cost.rowChange, sameFinger: cost.sameFinger, thumb: cost.thumb, shift: cost.shift })}
- ${say('spec.keyboard.offModel')}
- ${say('spec.keyboard.pinkyStretch', { pinkyReach: layout.pinkyReach, leftPinky: layout.pinkyHome.left, rightPinky: layout.pinkyHome.right, stretchSymbols: codeAny(pinkyStretchSymbols().join(' ')), stretchDigits: [...'0123456789'].filter(isPinkyStretch) })}

## 6. ${say('spec.drawing.heading')}

### ${say('spec.drawing.wordPools.heading')}
${list(pools.map(([name, n]) => `${n} ${name}`))}
- ${say('spec.drawing.wordPools.words', { joiner: grammar.joiner, wordLengthMin: words.wordLength.min, wordLengthMax: words.wordLength.max })}
- ${say('spec.drawing.wordPools.typingComfort', { shares: Object.entries(comfortShares()).map(([k, v]) => `${k} ${v * 100}%`).join(', '), minPool: grammar.minPool })}
- ${say('spec.drawing.wordPools.madeUpNouns', { keyRolls: keyRolls().length, wordLengthMin: words.wordLength.min, wordLengthMax: words.wordLength.max, madeUp, madeUpBits: Math.log2(madeUp).toFixed(1) })}

### ${say('spec.drawing.sentenceTemplates.heading')}
${say('spec.drawing.sentenceTemplates.clauses')}
${list(grammar.clauses.map((c) => c.map((s) => slotLabels()[s]).join(' ')))}

${say('spec.drawing.sentenceTemplates.joined', { joiner: grammar.joiner, firstClauseWords: grammar.joinedFirstClauseWords })}

### ${say('spec.drawing.number.heading')}
- ${say('spec.drawing.number.range', { numberRangeMin: grammar.numberRange.min, numberRangeMax: grammar.numberRange.max })}
- ${say('spec.drawing.number.placement', { joiner: grammar.joiner })}

### ${say('spec.drawing.entropy.heading')}
- ${say('spec.drawing.entropy.count')}
- ${say('spec.drawing.entropy.sample', { maxAttemptsPerSuggestion: MAX_ATTEMPTS_PER_SUGGESTION })}
- ${say('spec.drawing.entropy.planChoice')}
- ${say('spec.drawing.entropy.uppercaseGuarantee')}
- ${say('spec.drawing.entropy.everyRule', { commonPasswords: commonPasswordCount(), maxSentenceDraws: limits().maxSentenceDraws })}

### ${say('spec.drawing.rendering.heading')}
- ${say('spec.drawing.rendering.separator', { separators: separatorsFor(defaultRequirements()).map(code).join(' '), separatorBits: separatorBits(separatorsFor(defaultRequirements())).toFixed(1) })}
- ${say('spec.drawing.rendering.comfortableSymbols', { oneHandShiftReach: layout.oneHandShiftReach, farShiftSymbols: farShiftSymbols().join(' ') })}
- ${say('spec.drawing.rendering.symbols', { endPreference: endPreference().map(code).join(' ') })}
- ${say('spec.drawing.rendering.edges')}
- ${say('spec.drawing.rendering.uppercase', { farShiftLetters: farShiftLetters().join(' ') })}
- ${say('spec.drawing.rendering.capitalInitials', { priority: grammar.slotPriorities.initial.map((s) => slotLabels()[s]).join(' > ') })}
- ${say('spec.drawing.rendering.twoLetterWords', { priority: grammar.slotPriorities.shorthand.map((s) => slotLabels()[s]).join(' > ') })}
- ${say('spec.drawing.rendering.glue', { smallSlots: grammar.slotPriorities.small.map((s) => slotLabels()[s]).join(', ') })}
- ${say('spec.drawing.rendering.warnings', { maxTargetDraws: limits().maxTargetDraws })}

## 7. ${say('spec.swaps.heading')}

${say('spec.swaps.intro', { maxTwists: limits().maxTwists, twists: defaultRequirements().twists })}

${mappingSection()}

- ${say('spec.swaps.panel', { buttons: buttons(limits().maxTwists), maxMappingLength: limits().maxMappingLength })}
- ${say('spec.swaps.skipped')}
- ${say('spec.swaps.never')}
- ${say('spec.swaps.counting')}
- ${say('spec.swaps.bounded', { spellingBudget: limits().spellingBudget, maxLength: limits().maxLength, maxHintLength: limits().maxHintLength, variantCacheLimit: VARIANT_CACHE_LIMIT })}

### ${say('spec.swaps.ease.heading')}

${say('spec.swaps.ease.intro')}
1. ${say('spec.swaps.ease.awkwardMoves', { longReach: LONG_REACH })}
2. ${say('spec.swaps.ease.candidates', { rules: easeRulesText() })}
3. ${say('spec.swaps.ease.counts', { excluded: language.easeExcluded.map(code).join(' ') })}
4. ${say('spec.swaps.ease.winner')}
5. ${say('spec.swaps.ease.shared')}
- ${say('spec.swaps.ease.wholeWords')}
- ${say('spec.swaps.ease.scored')}
- ${say('spec.swaps.ease.why')}

## 8. ${say('spec.fitting.heading')}

${say('spec.fitting.box', { maxHintLength: limits().maxHintLength, maxLength: limits().maxLength, shrinkFrom: defaultSentenceOptions().shrinkFrom, shrinkFromMin: limits().shrinkFrom.min, shrinkFromMax: limits().shrinkFrom.max, targetLengthMin: limits().targetLength.min, targetLengthMax: limits().targetLength.max, totalTags: tagSymbols().total.map(code).join(' '), factorTags: tagSymbols().factor.map(code) })}

1. ${say('spec.fitting.normalise')}
1a. ${say('spec.fitting.oncePerBatch')}
2. ${say('spec.fitting.smallWords', { smallWords: language.smallWords.slice(0, 12).join(', ') })}
3. ${say('spec.fitting.shrink')}
4. ${say('spec.fitting.compressionLadder')}
5. ${say('spec.fitting.binarySearch')}
6. ${say('spec.fitting.finishing', { maxRuleTwists: MAX_RULE_TWISTS, maxTwists: limits().maxTwists })}
7. ${say('spec.fitting.padding', { minWord: MIN_WORD, maxRepeats: MAX_REPEATS, totalTag: tagSymbols().total[0]!, otherTotalTags: tagSymbols().total.slice(1).map((t) => code(`${t}N`)).join(', '), factorTag: tagSymbols().factor[0]! })}

${say('spec.fitting.shortest')}

${say('spec.fitting.wording')}

${say('spec.fitting.guarantee')}

${say('spec.fitting.distinct', { maxAttemptsPerSuggestion: MAX_ATTEMPTS_PER_SUGGESTION, fitBudget: limits().fitBudget })}

${say('spec.fitting.ownBits')}

## 9. ${say('spec.cards.heading')}

${say('spec.cards.order')}
- ${say('spec.cards.top')}
- ${say('spec.cards.narrow')}
- ${say('spec.cards.badges', { strengthGreen: bands().strength.green, strengthYellow: bands().strength.yellow, strengthWordsHigh: strengthWords().high, strengthWordsMid: strengthWords().mid, strengthWordsLow: strengthWords().low })}
- ${say('spec.cards.instantTips')}
- ${say('spec.cards.why')}

## 10. ${say('spec.bitsPanel.heading')}

${say('spec.bitsPanel.body', { scenarios: attackScenarios().map((a) => `${a.scenario} (${a.guessesPerSecond.toExponential(0)}/s)`).join('; ') })}

## 11. ${say('spec.rubric.heading')}

${say('spec.rubric.levels', { levels: levels().map((l, i) => `${i} ${l}`).join(', '), higherIsEasier: rubrics()['ten-finger'].filter((c) => c.higherIsEasier).map((c) => c.name).join(', '), totals: levels().map((l, i) => `${i === 0 ? 0 : i * levelWidth() + 1}-${(i + 1) * levelWidth()} ${l}`).join(', ') })}

${say('spec.rubric.modes', { modes: typingModes().map((m) => `**${m.label}** (${m.hint})`).join('; ') })}

${say('spec.rubric.optionsByMode')}

${profileTable()}

${say('spec.rubric.measured', { n: modeMeasures().n, asOf: modeMeasures().asOf })}

${measuresTable()}

${say('spec.rubric.tenFinger')}

${rubricTable('ten-finger')}

${say('spec.rubric.tenFingerTime', { tenFingerKeystroke: seconds.tenFinger.keystroke, tenFingerPerCost: seconds.tenFinger.perCost, tenFingerShift: seconds.tenFinger.shift })}

${say('spec.rubric.twoFinger', { left: layout.homeKeys.left.toUpperCase(), right: layout.homeKeys.right.toUpperCase(), twoFingerKeystroke: seconds.twoFinger.keystroke, twoFingerPerKey: seconds.twoFinger.perKey, twoFingerShift: seconds.twoFinger.shift })}

${rubricTable('two-finger')}

${say('spec.rubric.oneHanded', { oneHandKeystroke: seconds.oneHand.keystroke, oneHandPerKey: seconds.oneHand.perKey, oneHandShift: seconds.oneHand.shift, oneHandFarShift: seconds.oneHand.farShift, oneHandShiftReach: layout.oneHandShiftReach })}

${rubricTable('one-handed')}

${say('spec.rubric.minimalQuick')}

${rubricTable('quick')}

## 12. ${say('spec.scores.heading')}

${say('spec.scores.intro', { lower: typing.classSizes.lower, upper: typing.classSizes.upper, digit: typing.classSizes.digit, symbol: typing.classSizes.symbol, other: typing.classSizes.other, bitsPerLetter: strengthFigures().bitsPerLetter, vowels: [...language.strengthVowels], consonantChoices: consonantChoices(), minConsonantWalk: strengthFigures().minConsonantWalk, keyWalkChoices: strengthFigures().keyWalkChoices, standIns: [...language.vowelStandIns].join(' '), memorableDigitsChoices: strengthFigures().memorableDigitsChoices, symbolChoices: strengthFigures().symbolChoices, minKeyWalk: strengthFigures().minKeyWalk, commonPasswords: commonPasswordCount() })}

1. ${say('spec.scores.normalise')}
2. ${say('spec.scores.align', { twistsTried: twistsTried() })}
3. ${say('spec.scores.template', { maxDigits: maxDigits(), madeUp, memorableDigitsChoices: strengthFigures().memorableDigitsChoices, bitsPerLetter: strengthFigures().bitsPerLetter })}
4. ${say('spec.scores.swapBits', { withCustom: builtInMappings().length + 1, builtIn: builtInMappings().length })}
5. ${say('spec.scores.ceiling')}
6. ${say('spec.scores.difficulty')}
7. ${say('spec.scores.memorability', { fidelityWeight: memorabilityWeights().fidelityWeight, shortAt: memorabilityWeights().shortAt, longAt: memorabilityWeights().longAt, brevityWeight: memorabilityWeights().brevityWeight, swapPenalty: memorabilityWeights().swapPenalty, maxSwapPenalty: memorabilityWeights().maxSwapPenalty, memorabilityGreen: bands().memorability.green, memorabilityYellow: bands().memorability.yellow })}

${say('spec.scores.leftOut')}

## 13. ${say('spec.state.heading')}

- ${say('spec.state.provider')}
- ${say('spec.state.generation', { fitFixTrials: FIT_FIX_TRIALS, fitFixesMaxTrials: FIT_FIXES_MAX_TRIALS })}
- ${say('spec.state.batches')}
- ${say('spec.state.storage', { configKey: CONFIG_KEY, countKey: COUNT_KEY, sortKey: SORT_KEY, selectedKey: SELECTED_KEY, sessionKey: SESSION_KEY })}
- ${say('spec.state.myList', { version: ZXCVBN_VERSION, guessesPerSecond: powerOfTen(ZXCVBN_GUESSES_PER_SECOND) })}

- ${say('spec.state.thisSession')}
- ${say('spec.state.practise')}

## 14. ${say('spec.testing.heading')}

${say('spec.testing.field')}
- ${say('spec.testing.underTest', { maxLength: limits().maxLength })}
- ${say('spec.testing.row')}
- ${say('spec.testing.badges', { builtIn: builtInMappings().length })}
- ${say('spec.testing.perRun')}

## 15. ${say('spec.flow.heading')}

${say('spec.flow.intro')}

${algorithmFlow.replace(/^# .*\n/, '').replace(/^## /gm, '### ')}

## 16. ${say('spec.security.heading')}

- ${say('spec.security.csp')}
- ${say('spec.security.frames')}
- ${say('spec.security.copy')}
- ${say('spec.security.downloads')}
- ${say('spec.security.tabs')}

## 17. ${say('spec.tests.heading')}

${say('spec.tests.intro')}

### ${say('spec.tests.byFile.heading')}

${say('spec.tests.byFile.intro')}

${testList((file) => !file.startsWith('src/cli/'))}

## 18. ${say('spec.acceptance.heading')}

- ${say('spec.acceptance.defaults', { maxLength: defaultRequirements().maxLength, targetBits: defaultRequirements().targetBits, twists: defaultRequirements().twists, separator: defaultRequirements().separator, count: defaultRequirements().count })}
- ${say('spec.acceptance.speed', { maxCount: limits().maxCount, maxTwists: limits().maxTwists })}
- ${say('spec.acceptance.themes')}
`;
}
