// The app's own controls: number fields, rows of toggle buttons, tick boxes,
// tables that stack, tabs, the Copy button and the instant tip. The icons are
// in icons.tsx, the small hooks they share in hooks.ts.

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { plain } from '../lib/messages';
import { listen } from './hooks';
import { CheckIcon, CopyIcon } from './icons';

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'type'>;

interface NumberFieldProps extends InputProps {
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
export function NumberField({ value, min, max, onCommit, allowEmpty = false, onFocus, onBlur, onKeyDown, ...rest }: NumberFieldProps) {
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
    const next = n === undefined ? value : n === null ? null : Math.min(max, Math.max(min, n));
    if (n !== undefined) onCommit(next);
    setText(show(next));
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
  /** The id of what names the buttons, or the name itself: either makes them a group. */
  labelledBy?: string;
  label?: string;
  /** Whether each option's hint is its button's tooltip. */
  titles?: boolean;
  /** What one option's button has beyond the others: disabled, a tooltip of its own, a problem's marks. */
  buttonProps?: (option: O, pressed: boolean) => ButtonHTMLAttributes<HTMLButtonElement>;
}

/** One setting's choices as a row of buttons, the chosen one pressed: every toggle row and preset grid in the app. */
export function Segmented<T, O extends Option<T> = Option<T>>({ options, value, onPick, className = 'segmented', buttonClass = '', labelledBy, label, titles = false, buttonProps }: SegmentedProps<T, O>) {
  return (
    <div className={className} role={(labelledBy || label) && 'group'} aria-labelledby={labelledBy} aria-label={label}>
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

/** A first line with a quieter second under it: a preset's name over a line about it, a table cell's name and what it means. */
export const titled = (title: ReactNode, detail: string) => (
  <>
    <strong>{title}</strong>
    <small>{detail}</small>
  </>
);

/** The options for a small count: None, then 1 to `max`. */
export const countOptions = (max: number): Option<number>[] => Array.from({ length: max + 1 }, (_, n) => ({ value: n, label: n === 0 ? plain('web.count.none') : n }));

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  icon: ReactNode;
  /** The button's name: what a screen reader says, and its tooltip unless `title` says more. */
  label: string;
  /** How it is drawn besides being an icon button: quiet ("ghost") unless it says otherwise. */
  look?: string;
}

/** A small square button that shows only an icon; its label is its name and its tooltip. */
export function IconButton({ icon, label, title = label, look = 'ghost', ...rest }: IconButtonProps) {
  return (
    <button type="button" className={`icon-button ${look}`.trim()} aria-label={label} title={title} {...rest}>
      {icon}
    </button>
  );
}

/** A tick box with its label. */
export function Check({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

interface TableProps {
  /** The column headings; each also labels its cells where the table stacks. */
  head: readonly string[];
  /** A row's cells in column order, with any attributes of the row itself. */
  rows: readonly ({ cells: readonly ReactNode[] } & Pick<React.HTMLAttributes<HTMLTableRowElement>, 'className' | 'title'>)[];
  className?: string;
  /** The table's accessible name. */
  label?: string;
  /** Whether a table too wide for its column scrolls sideways in a box of its own. */
  scroll?: boolean;
}

/** A table of the app that stacks on a narrow screen: every cell becomes a line labelled with its column's heading (`table.stack` in styles.css). */
export function StackTable({ head, rows, className = 'rubric stack', label, scroll = false }: TableProps) {
  const table = (
    <table className={className} aria-label={label}>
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
  return scroll ? <div className="table-scroll">{table}</div> : table;
}

export interface Tab<T extends string> {
  id: T;
  label: string;
}

interface TabsProps<T extends string> {
  tabs: readonly Tab<T>[];
  value: T;
  onChange: (next: T) => void;
  /** Accessible name for the tab list. */
  label: string;
  /** Prefix for the tab and panel element ids. */
  idPrefix: string;
  className?: string;
}

export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/**
 * Where a key moves to from item `i` of a row of `n` that is one tab stop:
 * the arrow keys step and wrap (up and down too when `vertical`), Home and
 * End jump to the ends; undefined for any other key, which is left alone.
 */
export function rovingTarget(key: string, i: number, n: number, vertical = false): number | undefined {
  const step = { ArrowRight: 1, ArrowLeft: -1, ...(vertical ? { ArrowDown: 1, ArrowUp: -1 } : {}) }[key];
  return key === 'Home' ? 0 : key === 'End' ? n - 1 : step === undefined ? undefined : (i + step + n) % n;
}

/**
 * A tab list following the WAI-ARIA tabs pattern: one tab stop, arrow keys
 * (and Home/End) move between tabs and select them, each tab names the
 * panel it controls.
 */
export function Tabs<T extends string>({ tabs, value, onChange, label, idPrefix, className = 'tabs' }: TabsProps<T>) {
  return (
    <div className={className} role="tablist" aria-label={label}>
      {tabs.map((tab, i) => (
        <button
          type="button"
          role="tab"
          key={tab.id}
          id={tabId(idPrefix, tab.id)}
          aria-selected={tab.id === value}
          aria-controls={panelId(idPrefix, tab.id)}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => onChange(tab.id)}
          onKeyDown={(e) => {
            const j = rovingTarget(e.key, i, tabs.length, true);
            if (j === undefined) return;
            e.preventDefault();
            onChange(tabs[j]!.id);
            (e.currentTarget.parentElement!.children[j] as HTMLElement).focus();
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

interface PanelProps {
  idPrefix: string;
  id: string;
  active: boolean;
  className?: string;
  children: React.ReactNode;
}

export function TabPanel({ idPrefix, id, active, className, children }: PanelProps) {
  return (
    <div role="tabpanel" id={panelId(idPrefix, id)} aria-labelledby={tabId(idPrefix, id)} hidden={!active} className={className}>
      {active && children}
    </div>
  );
}

interface CopyProps {
  text: string;
  /** Element whose text is selected when the clipboard is unavailable. */
  fallback?: React.RefObject<Element | null>;
  label?: string;
  /** Show an icon instead of the label; the label becomes the accessible name and tooltip. */
  icon?: boolean;
}

/** Select an element's text so the user can copy it by hand. */
function selectText(el: Element): void {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.focus();
    el.select(); // a field's text is its value, not its contents
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/**
 * A Copy button that reports success. The clipboard API rejects outside
 * secure contexts and when the page is not focused; then the text in
 * `fallback` is selected instead, so one keystroke finishes the job, and the
 * button says so.
 */
export function CopyButton({ text, fallback, label = plain('web.copy.label'), icon = false }: CopyProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      ok = false;
      if (fallback?.current) selectText(fallback.current);
    }
    setState(ok ? 'copied' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), ok ? 1500 : 4000);
  };

  const name = state === 'copied' ? plain('web.copy.copied') : label;
  return (
    <>
      <button type="button" className={icon ? 'icon-button' : undefined} onClick={copy} aria-label={icon ? name : undefined} title={icon ? name : undefined}>
        {icon ? state === 'copied' ? <CheckIcon /> : <CopyIcon /> : name}
      </button>
      <span role="status" className={state === 'failed' ? 'copy-status failed' : state === 'copied' ? 'copy-status sr-only' : 'copy-status'}>
        {state === 'idle' ? '' : plain(state === 'copied' ? 'web.copy.copied' : 'web.copy.failed')}
      </span>
    </>
  );
}

interface TipProps {
  /** What the tip shows. */
  content: React.ReactNode;
  /** Whether to open; defaults to always. */
  when?: (anchor: HTMLElement | null) => boolean;
  className?: string;
  children: React.ReactNode;
}

/** True inside a TipGroup: the group, not each tip, decides which anchor is the tab stop. */
const InGroup = createContext(false);

const EDGE = 8; // px kept clear of the viewport edges
const GAP = 4; // px between the anchor and the tip

/**
 * The app's own tip: appears at once on hover or focus (no browser delay),
 * stays while the pointer is over it, can be selected, and closes on leave,
 * scroll or Escape. It is rendered at the document level with fixed
 * positioning, so no card or column can clip it, and it is kept inside
 * the viewport: shifted left near the right edge, flipped above the anchor
 * when there is no room below.
 */
export function InstantTip({ content, when = () => true, className, children }: TipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number }>();
  const anchor = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const closing = useRef<number>(undefined);
  const id = useId();
  const grouped = useContext(InGroup);

  const show = () => {
    window.clearTimeout(closing.current);
    setOpen(when(anchor.current));
  };
  const hide = () => setOpen(false);
  /** Leaving the anchor gives the pointer a moment to reach the tip. */
  const leaveSoon = () => {
    window.clearTimeout(closing.current);
    closing.current = window.setTimeout(hide, 120);
  };
  useEffect(() => () => window.clearTimeout(closing.current), []);

  // Place the tip once it exists, then keep it on screen.
  useLayoutEffect(() => {
    if (!open || !anchor.current || !tip.current) return;
    const a = anchor.current.getBoundingClientRect();
    const t = tip.current.getBoundingClientRect();
    const below = a.bottom + GAP;
    setPos({
      left: Math.max(EDGE, Math.min(a.left, window.innerWidth - EDGE - t.width)),
      top: below + t.height > window.innerHeight - EDGE ? Math.max(EDGE, a.top - GAP - t.height) : below,
    });
  }, [open, content]);

  // Anything scrolling moves the anchor away from a fixed tip: close it.
  useEffect(() => (open ? listen(window, 'scroll', hide, { capture: true, passive: true }) : undefined), [open]);

  return (
    <span
      ref={anchor}
      className={`pw-tip-anchor${className ? ` ${className}` : ''}`}
      tabIndex={grouped ? undefined : 0}
      aria-describedby={open ? id : undefined}
      onMouseEnter={show}
      onMouseLeave={leaveSoon}
      onFocus={show}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hide();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation(); // closing the tip is all Escape does here
          hide();
        }
      }}
    >
      {children}
      {open &&
        createPortal(
          <span
            ref={tip}
            role="tooltip"
            id={id}
            className="pw-tip"
            style={pos ? { left: pos.left, top: pos.top, visibility: 'visible' } : { left: 0, top: 0, visibility: 'hidden' }}
            onMouseEnter={show}
            onMouseLeave={hide}
          >
            {content}
          </span>,
          document.body,
        )}
    </span>
  );
}

/**
 * A row of tips that is one tab stop, like the mode tabs: Tab lands on one
 * anchor (the last one focused, else the first), the arrow keys move to the
 * next or previous, wrapping, and Home and End to the ends; each opens its
 * tip on focus as before. It lays out as if absent (display: contents), so
 * its anchors stay items of the row around it.
 */
export function TipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  const group = useRef<HTMLSpanElement>(null);
  const anchors = () => [...(group.current?.querySelectorAll<HTMLElement>('.pw-tip-anchor') ?? [])];
  const makeStop = (stop: HTMLElement | undefined) => {
    for (const a of anchors()) a.tabIndex = a === stop ? 0 : -1;
  };

  // After every render exactly one anchor is the stop: the one that was, while it is still here, else the first.
  useLayoutEffect(() => {
    const all = anchors();
    makeStop(all.find((a) => a.tabIndex === 0) ?? all[0]);
  });

  return (
    <span
      ref={group}
      role="group"
      aria-label={label}
      className="tip-group"
      onFocus={(e) => {
        if (anchors().includes(e.target as HTMLElement)) makeStop(e.target as HTMLElement); // a click or an arrow: Tab comes back here
      }}
      onKeyDown={(e) => {
        const all = anchors();
        const i = all.indexOf(e.target as HTMLElement);
        const j = i < 0 ? undefined : rovingTarget(e.key, i, all.length);
        if (j === undefined) return;
        e.preventDefault();
        all[j]!.focus();
      }}
    >
      <InGroup.Provider value={true}>{children}</InGroup.Provider>
    </span>
  );
}
