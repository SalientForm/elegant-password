import { useState } from 'react';
import { defaultTypingMode, levels, levelRange, MAX_LEVEL, rubric, rubrics, typingModes, typingModeLabel, type Criterion, type Level } from '../lib/difficulty';
import { strengthPresets } from '../lib/generate';
import { LONG_REACH } from '../lib/ease';
import { formatProfileValue, modeMeasures, modeProfiles, PROFILE_KEYS, profileLabels, unusedIn } from '../lib/modeProfiles';
import { memorabilityWeights, bands } from '../lib/score';
import { attackScenarios, crackEstimates, formatDuration, largeNumber, numberWord, strengthWords, ZXCVBN_LABELS, zxcvbnLevels, zxcvbnWord } from '../lib/readings';
import { builtInMappings } from '../lib/swaps';
import { ZXCVBN_GUESSES_PER_SECOND, ZXCVBN_URL, ZXCVBN_VERSION } from '../lib/zxcvbnReading';
import { catalog, domain } from '../lib/catalog';
import { commonPasswordCount } from '../lib/common';
import {
  strengthFigures,
  consonantChoices,
} from '../lib/strength';
import { commas, plain } from '../lib/messages';
import { lowerCase } from '../lib/text';
import type { ZxcvbnLabel } from '../lib/zxcvbnReading';
import { Segmented, StackTable, titled } from './controls';
import { Message } from './Message';

const band = (c: Criterion, level: number) => {
  const lo = level === 0 ? undefined : c.cutPoints[level - 1];
  const hi = level === MAX_LEVEL ? undefined : c.cutPoints[level];
  // Where more is easier the cut-points run downwards: a value at or below one reaches the next level, so the first
  // level lies above the first cut-point and the last at or below the last.
  const [before, from] = c.higherIsEasier ? ['>', '≤'] : ['<', '≥'];
  if (lo === undefined) return `${before} ${c.format(hi!)}`;
  if (hi === undefined) return `${from} ${c.format(lo)}`;
  return `${c.format(lo)}–${c.format(hi)}`;
};

/** The whole rubric for one typing mode at a time: what each criterion measures and where its levels start. */
function RubricTable() {
  const [mode, setMode] = useState(defaultTypingMode());
  return (
    <>
      <Segmented className="segmented two rubric-modes" label={plain('scoringPage.rubric.mode')} options={typingModes().map((m) => ({ value: m.id, label: m.label }))} value={mode} onPick={setMode} />
      <p className="hint">{typingModes().find((m) => m.id === mode)!.hint}</p>
      <StackTable scroll head={[plain('scoringPage.rubric.criterion'), plain('scoringPage.rubric.weight'), ...levels()]} rows={rubrics()[mode].map((c) => ({ cells: [titled(c.name, c.measures), c.weight, ...levels().map((_, level) => band(c, level))] }))} />
    </>
  );
}

/**
 * The options each typing mode fills in, one column per mode, and what they
 * measure. An option a mode does not use shows "—" with a numbered footnote
 * giving the reason.
 */
function ModeOptionsTable() {
  // Each distinct reason gets one footnote number, in column order.
  const footnotes = [...new Set(typingModes().flatMap((m) => unusedIn(m.id).map((u) => u.reason)))];
  const cell = (key: (typeof PROFILE_KEYS)[number], mode: (ReturnType<typeof typingModes>)[number]['id']) => {
    const unused = modeProfiles()[mode].unused.find((u) => u.key === key);
    // One child beside the stacked label, so the footnote mark stays on the value's line on a phone.
    return (
      <span>
        {formatProfileValue(key, mode)}
        {unused && <sup> {footnotes.indexOf(unused.reason) + 1}</sup>}
      </span>
    );
  };
  return (
    <>
      <StackTable scroll label={plain('scoringPage.options.label')} head={[plain('scoringPage.options.option'), ...typingModes().map((m) => m.label)]} rows={PROFILE_KEYS.map((key) => ({ cells: [profileLabels()[key], ...typingModes().map((m) => cell(key, m.id))] }))} />
      {footnotes.length > 0 && (
        <ol className="footnotes">
          {footnotes.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ol>
      )}
    </>
  );
}

/** What each mode's options measure at the Typical site rules, from the committed measurement. */
function ModeMeasuresTable() {
  const { asOf, n, rules, byMode, defaults } = modeMeasures();
  return (
    <>
      <p className="hint">{plain('scoringPage.measured.text', { rules, n, asOf })}</p>
      <StackTable
        scroll
        label={plain('scoringPage.measured.label')}
        head={['mode', 'difficulty', 'defaults', 'bits', 'memorability', 'length'].map((key) => plain(`scoringPage.measured.${key}`))}
        rows={typingModes().map((m) => ({ cells: [m.label, ...[byMode[m.id].difficulty, defaults[m.id], byMode[m.id].bits, byMode[m.id].memorability, byMode[m.id].length].map((x) => x.toFixed(1))] }))}
      />
    </>
  );
}

/** How many criteria the modes use between them. */
const criteriaCount = () => new Set(Object.values(rubrics()).flatMap((r) => r.map((c) => c.id))).size;
/** The totals each difficulty level covers: "0–20 effortless, 21–40 easy, …". */
const levelTotals = () =>
  commas(
    levels().map((label, level) => {
      const { min, max } = levelRange(level as Level);
      return plain('scoringPage.difficulty.total', { min, max, level: lowerCase(label) });
    }),
  );

/** The Scoring page: how difficulty and strength are scored, in one place. Its prose is scoring-page.json's (scoringPage.*); its tables' shape is here. */
export function ScoringPage() {
  const { language } = catalog().language;
  const commonPasswords = domain('commonPasswords');
  const { classSizes } = catalog().layout.typing;
  const figures = strengthFigures();
  const weights = memorabilityWeights();
  const t = (key: string) => plain(`scoringPage.${key}`);
  return (
    <main className="scoring">
      <section className="panel">
        <h2>{t('strength.heading')}</h2>
        <p>{t('strength.intro')}</p>
        <h3>{t('raw.heading')}</h3>
        <p>
          <Message id="scoringPage.raw.text" params={classSizes} />
        </p>
        <h3>{t('strengthReading.heading')}</h3>
        <p>
          <Message
            id="scoringPage.strengthReading.text"
            params={{ bitsPerLetter: figures.bitsPerLetter, digitBits: Math.log2(classSizes.digit).toFixed(1), memorableDigits: figures.memorableDigitsChoices, symbols: figures.symbolChoices }}
          />
        </p>
        <p>
          <Message
            id="scoringPage.strengthReading.consonants"
            params={{ vowels: [...language.strengthVowels], consonants: consonantChoices(), walk: numberWord(figures.minConsonantWalk), walkChoices: figures.keyWalkChoices, lower: classSizes.lower, standIns: [...language.vowelStandIns].join(' ') }}
          />
        </p>
        <p>
          <Message
            id="scoringPage.strengthReading.habits"
            params={{ source: commonPasswords.source, common: commonPasswordCount(), minKeyWalk: figures.minKeyWalk, walkChoices: figures.keyWalkChoices, green: bands().strength.green, yellow: bands().strength.yellow, ...strengthWords() }}
          />
        </p>
        <h3>{t('zxcvbn.heading')}</h3>
        <p>
          <Message
            id="scoringPage.zxcvbn.text"
            params={{
              url: ZXCVBN_URL,
              version: ZXCVBN_VERSION,
              speed: largeNumber(ZXCVBN_GUESSES_PER_SECOND),
              count: numberWord(ZXCVBN_LABELS.length),
              levels: commas(Object.entries(zxcvbnLevels()).map(([label, time]) => plain('scoringPage.zxcvbn.level', { word: zxcvbnWord(label as ZxcvbnLabel), time }))),
            }}
          />
        </p>
        <h3>{t('bits.heading')}</h3>
        <p>{t('bits.text')}</p>
        <p>{plain('scoringPage.bits.plan', { withCustom: builtInMappings().length + 1, builtIn: builtInMappings().length })}</p>
        <h3>{t('ease.heading')}</h3>
        <p>{plain('scoringPage.ease.text', { longReach: numberWord(LONG_REACH) })}</p>
        <h3>{t('hint.heading')}</h3>
        <p>{t('hint.text')}</p>
        <h3>{t('favourite.heading')}</h3>
        <p>{t('favourite.text')}</p>
        <h3>{t('time.heading')}</h3>
        <p className="hint">{plain('scoringPage.time.hint', { count: numberWord(attackScenarios().length) })}</p>
        <StackTable
          scroll
          head={[t('time.target'), ...attackScenarios().map((a) => a.scenario)]}
          rows={strengthPresets().map((p) => ({ cells: [titled(plain('scoringPage.time.preset', { label: p.label, bits: p.bits }), p.hint), ...crackEstimates(p.bits).map((e) => formatDuration(e.seconds))] }))}
        />
      </section>

      <section className="panel">
        <h2>{t('difficulty.heading')}</h2>
        <p>{plain('scoringPage.difficulty.text', { criteria: criteriaCount(), inOneMode: rubric().length, first: levels()[0]!, last: levels()[MAX_LEVEL]!, max: MAX_LEVEL, totals: levelTotals() })}</p>
        <p>{t('difficulty.modes')}</p>
        <RubricTable />
        <h3>{t('options.heading')}</h3>
        <p>{plain('scoringPage.options.text', { shortest: profileLabels().shortest, quick: typingModeLabel('quick'), shiftReach: profileLabels().shiftReach, oneHanded: typingModeLabel('one-handed') })}</p>
        <ModeOptionsTable />
        <h3>{t('measured.heading')}</h3>
        <ModeMeasuresTable />
      </section>

      <section className="panel">
        <h2>{t('memorability.heading')}</h2>
        <p>
          {plain('scoringPage.memorability.text', {
            fidelity: weights.fidelityWeight * 100,
            brevity: weights.brevityWeight * 100,
            shortAt: weights.shortAt,
            longAt: weights.longAt,
            swapPenalty: weights.swapPenalty,
            maxSwapPenalty: weights.maxSwapPenalty,
            green: bands().memorability.green,
            yellow: bands().memorability.yellow,
          })}
        </p>
      </section>
    </main>
  );
}
