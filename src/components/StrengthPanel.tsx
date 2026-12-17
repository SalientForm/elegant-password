import { memo } from 'react';
import type { Plan, Suggestion } from '../lib/generate';
import { andList, attackScenarios, crackEstimates, formatDuration, largeNumber } from '../lib/readings';
import { StackTable } from './controls';

/** The attackers' speeds as they read: "10, 100,000 and 100 billion". */
const speeds = () => andList(attackScenarios().map((a) => largeNumber(a.guessesPerSecond)));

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
  const rules = ['Capitalisation', ...(drawn ? [] : ['the separator']), ...(plan.easeSwaps ? ['the deliberate swaps that ease awkward words'] : [])];
  const fixed = `${rules.join(' and ')} ${rules.length > 1 ? 'follow fixed rules' : 'follows a fixed rule'}`;
  // What the length limits cost, when they cost anything: the table's last row.
  const lost = plan.shortest ? ['Shortest sentence', `keeps only the sentences of up to ${plan.maxLength} characters`] : ['Length limits', 'rule out some combinations'];

  return (
    <section className="panel strength">
      <div className="strength-head">
        <div>
          <h2>Bits: for an attacker who knows this tool</h2>
          <p className="hint">
            The exact entropy of drawing this sentence, assuming the attacker knows this tool, its word lists and the
            sentence pattern. Fitting then types it to the rules and the fitting options (shrinking words, initials,
            two-letter words), so the bits beside each card, counted from its password, can be lower. The Strength and
            Raw badges on the cards assume an attacker who does not know the tool; this figure is for one who does, and
            it stays in this session.
          </p>
        </div>
        <div className={plan.meetsTarget ? 'bits ok' : 'bits low'}>
          <strong>{plan.bits.toFixed(1)}</strong>
          <span>bits (target {target})</span>
        </div>
      </div>

      <StackTable
        className="stack"
        head={['Word', 'Chosen from', 'Adds']}
        rows={[
          ...counted.map((b) => ({ cells: [b.label, <>{b.poolSize.toLocaleString('en')} options</>, <>{b.bits.toFixed(1)} bits</>] })),
          ...(plan.lengthPenaltyBits > 0.05 ? [{ className: 'minus', cells: [...lost, <>−{plan.lengthPenaltyBits.toFixed(1)} bits</>] }] : []),
        ]}
      />

      <p className="hint">
        {fixed}, and the closing symbol, though drawn at random for variety, is not counted, so they add nothing
        here.{drawn ? " The separator row is Auto's draw, once for each password." : ''} Random swaps add more on top. The bits figure beside each card's badges is counted from that password
        and its hint with the swaps in force in this session; it does not know the length limits, so it can sit above
        this one, by more when Shortest is on.
      </p>
      <p className="hint">
        Choosing a favourite is a bias the figures here do not discount: seeing several suggestions, or pressing Refresh
        until you like one, leans your choice toward what you find likeable. Take the first one you can live
        with rather than the one you love.
      </p>

      <dl className="crack">
        {crackEstimates(plan.bits).map((e) => (
          <div key={e.scenario}>
            <dt>{e.scenario}</dt>
            <dd>{formatDuration(e.seconds)}</dd>
          </div>
        ))}
      </dl>
      <p className="hint">Average time to guess, for an attacker who knows the tool, at {speeds()} guesses per second.</p>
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
      <h2>{drawn ? 'Bits for this sentence' : 'Bits for your sentence'}</h2>
      <p className="sentence-text sentence-in-question" data-testid="sentence-in-question">
        {sentence}
      </p>
      <p>
        Counted from each password and {drawn ? 'its' : 'your'} sentence, for an attacker who knows this tool: a word on this tool's
        lists counts as one pick from that list, any other word as English-like text, a capital initial as one letter,
        a number as its digits, and the swaps as the number of ways they could have landed over the swaps in force.
        That gives {lo === hi ? lo.toFixed(1) : `${lo.toFixed(1)}–${hi.toFixed(1)}`} bits here, this session's figure;
        the Strength and Raw badges assume an attacker who does not know the tool.
      </p>
      {drawn ? (
        <p className="hint">
          The tool drew this sentence under earlier rules, and these rules would not draw its shape, so there is no plan
          to count it against: the passwords are fitted to the rules all the same. Generate a new sentence for one these
          rules draw.
        </p>
      ) : (
        <p className="hint">
          It is an estimate of the text, not of how guessable your sentence is to someone who knows you. A private, slightly
          odd sentence of five or more words is good. Quotes, lyrics, proverbs and anything about you (names, pets, teams)
          are weak, because attackers try them first, along with the usual swaps like <code>a → @</code>.
        </p>
      )}
    </section>
  );
}
