import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'type'>;

interface Props extends InputProps {
  value: number | null;
  min: number;
  max: number;
  /** Called with every valid whole number typed, and with the clamped value on blur. */
  onCommit: (value: number | null) => void;
  /** An empty field means "no value" and commits null. */
  allowEmpty?: boolean;
}

/**
 * A number input you can type through. The text is kept as typed, so "1"
 * on the way to "10" is not snapped to the minimum; only valid whole
 * numbers in range are committed as you type, and leaving the field clamps
 * whatever is there into range (or restores the last value).
 */
export function NumberField({ value, min, max, onCommit, allowEmpty = false, onFocus, onBlur, onKeyDown, ...rest }: Props) {
  const show = (v: number | null) => (v === null ? '' : String(v));
  const [text, setText] = useState(show(value));
  const [editing, setEditing] = useState(false);

  // Changes from outside (a preset button, a reset) show up unless the user is mid-edit.
  useEffect(() => {
    if (!editing) setText(show(value));
  }, [value, editing]);

  const parse = (s: string): number | null | undefined => {
    if (s.trim() === '') return allowEmpty ? null : undefined;
    const n = Number(s);
    return Number.isInteger(n) ? n : undefined;
  };
  /** Clamp whatever is typed into range (or restore the last value) and commit it. */
  const commit = () => {
    const n = parse(text);
    if (n === null) {
      onCommit(null);
      setText('');
    } else if (n === undefined) {
      setText(show(value));
    } else {
      const clamped = Math.min(max, Math.max(min, n));
      onCommit(clamped);
      setText(String(clamped));
    }
  };

  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text}
      {...rest}
      onFocus={(e) => {
        setEditing(true);
        onFocus?.(e);
      }}
      onChange={(e) => {
        const s = e.target.value;
        setText(s);
        const n = parse(s);
        if (n === null) onCommit(null);
        else if (n !== undefined && n >= min && n <= max) onCommit(n);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit(); // so what Enter submits is what the field shows, clamped, not an earlier valid prefix
        onKeyDown?.(e);
      }}
      onBlur={(e) => {
        setEditing(false);
        commit();
        onBlur?.(e);
      }}
    />
  );
}

export interface Option<T> {
  value: T;
  label: ReactNode;
  /** A sentence about the choice, for a tooltip. */
  hint?: string;
}

interface SegmentedProps<T, O extends Option<T>> {
  options: readonly O[];
  /** The option that is pressed, if any. */
  value: T | undefined;
  onPick: (value: T) => void;
  className?: string;
  /** Each button's class, before "active": the presets are cards of their own. */
  buttonClass?: string;
  /** The id of what names the buttons, which makes them a group. */
  labelledBy?: string;
  /** Whether each option's hint is its button's tooltip. */
  titles?: boolean;
  /** What one option's button has beyond the others: disabled, a tooltip of its own, a problem's marks. */
  buttonProps?: (option: O, pressed: boolean) => ButtonHTMLAttributes<HTMLButtonElement>;
}

/** One setting's choices as a row of buttons, the chosen one pressed: every toggle row and preset grid in the app. */
export function Segmented<T, O extends Option<T> = Option<T>>({ options, value, onPick, className = 'segmented', buttonClass = '', labelledBy, titles = false, buttonProps }: SegmentedProps<T, O>) {
  return (
    <div className={className} role={labelledBy && 'group'} aria-labelledby={labelledBy}>
      {options.map((o, i) => {
        const pressed = o.value === value;
        return (
          <button type="button" key={i} className={pressed ? `${buttonClass} active`.trim() : buttonClass} aria-pressed={pressed} title={titles ? o.hint : undefined} onClick={() => onPick(o.value)} {...buttonProps?.(o, pressed)}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A preset's button: its name over a line about it. */
export const presetLabel = (name: string, note: string) => (
  <>
    <strong>{name}</strong>
    <small>{note}</small>
  </>
);

/** The options for a small count: None, then 1 to `max`. */
export const countOptions = (max: number): Option<number>[] => Array.from({ length: max + 1 }, (_, n) => ({ value: n, label: n === 0 ? 'None' : n }));

/** A tick box with its label. */
export function Check({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
