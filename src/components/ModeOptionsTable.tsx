import type { ReactNode } from 'react';
import { TYPING_MODES } from '../lib/difficulty';
import { formatProfileValue, MODE_MEASURES, MODE_PROFILES, PROFILE_KEYS, PROFILE_LABELS, unusedIn } from '../lib/modeProfiles';

/** A table that stacks on a phone: each cell carries its column's heading as its label. */
function StackTable({ label, head, rows }: { label: string; head: readonly string[]; rows: readonly ReactNode[][] }) {
  return (
    <div className="table-scroll">
      <table className="rubric stack" aria-label={label}>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) => (
                <td key={j} data-label={head[j]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The options each typing mode fills in, one column per mode, and what they
 * measure. An option a mode does not use shows "—" with a numbered footnote
 * giving the reason.
 */
export function ModeOptionsTable() {
  // Each distinct reason gets one footnote number, in column order.
  const footnotes = [...new Set(TYPING_MODES.flatMap((m) => unusedIn(m.id).map((u) => u.reason)))];
  const cell = (key: (typeof PROFILE_KEYS)[number], mode: (typeof TYPING_MODES)[number]['id']) => {
    const unused = MODE_PROFILES[mode].unused.find((u) => u.key === key);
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
      <StackTable label="Options by mode" head={['Option', ...TYPING_MODES.map((m) => m.label)]} rows={PROFILE_KEYS.map((key) => [PROFILE_LABELS[key], ...TYPING_MODES.map((m) => cell(key, m.id))])} />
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
export function ModeMeasuresTable() {
  const { asOf, n, rules, byMode, defaults } = MODE_MEASURES;
  return (
    <>
      <p className="hint">
        At the {rules} rules, {n.toLocaleString('en')} suggestions per mode, measured {asOf}. Difficulty is the mean in the mode's own
        rubric; "defaults" is the ten-finger options scored in that mode, the figure a mode's options have to beat. Bits is
        the mean of the cards' own figure, each fitted password counted with its hint.
      </p>
      <StackTable
        label="Measured by mode"
        head={['Mode', 'Difficulty', 'Defaults, in this mode', 'Bits', 'Memorability', 'Length']}
        rows={TYPING_MODES.map((m) => [m.label, ...[byMode[m.id].difficulty, defaults[m.id], byMode[m.id].bits, byMode[m.id].memorability, byMode[m.id].length].map((x) => x.toFixed(1))])}
      />
    </>
  );
}
