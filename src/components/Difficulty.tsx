import { useState } from 'react';
import { criterionOf, DEFAULT_TYPING_MODE, LEVELS, MAX_LEVEL, RUBRICS, TYPING_MODES, type Criterion, type Difficulty } from '../lib/difficulty';
import { difficultyBand } from '../lib/readings';

interface TableProps {
  /** The column headings; each also labels its cells where the table stacks. */
  head: readonly string[];
  /** A row's cells in column order, with any attributes of the row itself. */
  rows: readonly ({ cells: readonly React.ReactNode[] } & Pick<React.HTMLAttributes<HTMLTableRowElement>, 'className' | 'title'>)[];
  className?: string;
}

/** A table of the app that stacks on a narrow screen: every cell becomes a line labelled with its column's heading (`table.stack` in styles.css). */
export function StackTable({ head, rows, className = 'rubric stack' }: TableProps) {
  return (
    <table className={className}>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ cells, ...row }, i) => (
          <tr key={i} {...row}>
            {cells.map((cell, j) => (
              <td key={j} data-label={head[j]}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One password scored against each rubric criterion. */
export function DifficultyTable({ difficulty }: { difficulty: Difficulty }) {
  const rows = difficulty.criteria.map(({ id, value, level, points }) => {
    const criterion = criterionOf(id, difficulty.mode);
    const pip = <span className={`pip band-${difficultyBand(level)}`}>{LEVELS[level]}</span>;
    return { title: criterion.measures, cells: [criterion.name, criterion.format(value), pip, <>{points % 1 ? points.toFixed(1) : points} / {criterion.weight}</>] };
  });
  return <StackTable head={['Criterion', 'Measured', 'Level', 'Points']} rows={rows} />;
}

const band = (c: Criterion, level: number) => {
  const lo = level === 0 ? undefined : c.cutPoints[level - 1];
  const hi = level === MAX_LEVEL ? undefined : c.cutPoints[level];
  if (lo === undefined) return `< ${c.format(hi!)}`;
  if (hi === undefined) return `≥ ${c.format(lo)}`;
  return `${c.format(lo)}–${c.format(hi)}`;
};

/** A cell's first line with a quieter second under it: a name and what it means. */
export const titled = (title: React.ReactNode, detail: string) => (
  <>
    <strong>{title}</strong>
    <small>{detail}</small>
  </>
);

/** The whole rubric for one typing mode at a time: what each criterion measures and where its levels start. */
export function RubricTable() {
  const [mode, setMode] = useState(DEFAULT_TYPING_MODE);
  return (
    <>
      <div className="segmented two rubric-modes" role="group" aria-label="Typing mode">
        {TYPING_MODES.map((m) => (
          <button type="button" key={m.id} className={mode === m.id ? 'active' : ''} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="hint">{TYPING_MODES.find((m) => m.id === mode)!.hint}</p>
      <div className="table-scroll">
        <StackTable head={['Criterion', 'Weight', ...LEVELS]} rows={RUBRICS[mode].map((c) => ({ cells: [titled(c.name, c.measures), c.weight, ...LEVELS.map((_, level) => band(c, level))] }))} />
      </div>
    </>
  );
}
