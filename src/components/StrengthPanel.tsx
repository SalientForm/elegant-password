import { memo } from 'react';
import type { Plan, Suggestion } from '../lib/generate';
import { plain } from '../lib/messages';
import { attackScenarios, crackEstimates, formatDuration, largeNumber } from '../lib/readings';
import { andEach } from '../lib/text';
import { StackTable } from './controls';
import { Message } from './Message';

/** The attackers' speeds as they read: "10", "100,000", "100 billion" (a message joins them with "and"). */
const speeds = () => attackScenarios().map((a) => largeNumber(a.guessesPerSecond));

/**
 * The bits: the exact entropy of the current plan, for an attacker who knows
 * this tool. This is the generator's figure for these settings and this
 * session; it is never saved with a password. The badges on the cards
 * (Strength, Raw) assume an attacker who does not know the tool, and travel
 * with the password.
 */
export const StrengthPanel = memo(function StrengthPanel({ plan, target }: { plan: Plan; target: number }) {
  const counted = plan.breakdown.filter((b) => b.poolSize > 1);
  // Auto draws the separator from several symbols: a row of the table, not a fixed rule.
  const drawn = plan.breakdown.some((b) => b.slot === 'separator');
  const rules = ['capitalisation', ...(drawn ? [] : ['separator']), ...(plan.easeSwaps ? ['ease'] : [])].map((rule) => plain(`web.strength.rule.${rule}`));
  // What the length limits cost, when they cost anything: the table's last row.
  const lost = plan.shortest ? [plain('web.strength.shortest'), plain('web.strength.shortestCost', { most: plan.maxLength })] : [plain('web.strength.limits'), plain('web.strength.limitsCost')];

  return (
    <section className="panel strength">
      <div className="strength-head">
        <div>
          <h2>{plain('web.strength.heading')}</h2>
          <p className="hint">{plain('web.strength.intro')}</p>
        </div>
        <div className={plan.meetsTarget ? 'bits ok' : 'bits low'}>
          <strong>{plan.bits.toFixed(1)}</strong>
          <span>{plain('web.strength.target', { target })}</span>
        </div>
      </div>

      <StackTable
        className="stack"
        head={[plain('web.strength.word'), plain('web.strength.chosenFrom'), plain('web.strength.adds')]}
        rows={[
          ...counted.map((b) => ({ cells: [b.label, plain('web.strength.options', { n: b.poolSize }), plain('web.strength.bits', { bits: b.bits.toFixed(1) })] })),
          ...(plan.lengthPenaltyBits > 0.05 ? [{ className: 'minus', cells: [...lost, plain('web.strength.lostBits', { bits: plan.lengthPenaltyBits.toFixed(1) })] }] : []),
        ]}
      />

      <p className="hint">{plain(drawn ? 'web.strength.fixedDrawn' : 'web.strength.fixed', { rules: andEach(rules), n: rules.length })}</p>
      <p className="hint">{plain('web.strength.favourite')}</p>

      <dl className="crack">
        {crackEstimates(plan.bits).map((e) => (
          <div key={e.scenario}>
            <dt>{e.scenario}</dt>
            <dd>{formatDuration(e.seconds)}</dd>
          </div>
        ))}
      </dl>
      <p className="hint">{plain('web.strength.speeds', { speeds: speeds() })}</p>
    </section>
  );
});

/** The bits card when there is no plan to count the sentence against: the user's own sentence, or one drawn under earlier rules. */
export function SentenceStrength({ suggestions, sentence, drawn = false }: { suggestions: Suggestion[]; sentence: string; drawn?: boolean }) {
  const bits = suggestions.map((s) => s.bits);
  const lo = Math.min(...bits);
  const hi = Math.max(...bits);
  return (
    <section className="panel strength">
      <h2>{plain(drawn ? 'web.sentenceBits.drawnHeading' : 'web.sentenceBits.ownHeading')}</h2>
      <p className="sentence-text sentence-in-question" data-testid="sentence-in-question">
        {sentence}
      </p>
      <p>{plain(drawn ? 'web.sentenceBits.drawnText' : 'web.sentenceBits.ownText', { bits: lo === hi ? lo.toFixed(1) : plain('web.sentenceBits.range', { lo: lo.toFixed(1), hi: hi.toFixed(1) }) })}</p>
      {drawn ? (
        <p className="hint">{plain('web.sentenceBits.drawnHint')}</p>
      ) : (
        <p className="hint">
          <Message id="web.sentenceBits.ownHint" />
        </p>
      )}
    </section>
  );
}
