// Everything tep touches outside itself, behind one interface, so every
// command can be run in a test with a fake terminal: the streams, the
// environment, the clock, the prompts and the clipboard.

import type { ClipboardRunner } from './clipboard';

export interface OutStream {
  write(text: string): void;
  isTTY: boolean;
}

export interface Io {
  stdout: OutStream;
  stderr: OutStream;
  stdin: {
    isTTY: boolean;
    chunks(): AsyncIterable<string> | Iterable<string>;
  };
  env: Record<string, string | undefined>;
  /** Where relative paths start. */
  cwd: string;
  platform: NodeJS.Platform;
  now(): Date;
  /** The interactive prompts; only asked for when stdin is a terminal. */
  prompter(): Prompter;
  clipboard: ClipboardRunner;
}

export interface SelectOption<T> {
  value: T;
  label: string;
  /** Shown beside the option: what it means, or why it cannot be chosen. */
  hint?: string;
  /** Shown, dimmed, but cannot be chosen. */
  disabled?: boolean;
}

/** The user left a prompt: Ctrl+C stops everything; Escape means back, where there is a back to go to (the wizard's review). */
export class Cancelled extends Error {
  constructor(readonly key: 'ctrl-c' | 'escape' = 'ctrl-c') {
    super('Cancelled');
    this.name = 'Cancelled';
  }
}

/** Interactive questions. Each throws Cancelled when the user cancels. */
export interface Prompter {
  select<T>(q: { message: string; options: SelectOption<T>[]; initialValue?: T }): Promise<T>;
  /** A line of text. `validate` returns why an answer is refused, or undefined to accept it. */
  text(q: { message: string; initialValue?: string; placeholder?: string; validate?: (value: string) => string | undefined }): Promise<string>;
  /** A line of text that is not shown as it is typed. */
  secret(q: { message: string; validate?: (value: string) => string | undefined }): Promise<string>;
  confirm(q: { message: string; initialValue?: boolean }): Promise<boolean>;
  /** A block of information, with an optional title. */
  note(message: string, title?: string): void;
  /** The columns a note's lines can use. A longer line is wrapped at the box's left edge, so callers wrap first (wrapHanging) to keep their columns. */
  readonly noteWidth: number;
  warn(message: string): void;
  error(message: string): void;
  info(message: string): void;
}

// Wrapping for boxes drawn at the terminal. The prompter's box wraps a long
// line at the screen's edge and starts the rest at the box's left side, which
// breaks columns apart; a line wrapped here first keeps its run-on text under
// its own column instead.

/** Below this many columns for the text, a hanging indent leaves too little room and the run-on lines start at the left. */
const MIN_TEXT = 16;

/**
 * A line cut into lines of at most `width` columns, at spaces where it can,
 * every line after the first starting with `indent` spaces. A word longer
 * than a line is split. A width of Infinity leaves the line whole.
 */
export function wrapHanging(line: string, width: number, indent: number): string[] {
  if (line.length <= width) return [line];
  const w = Math.max(1, Math.floor(width));
  const pad = ' '.repeat(w - indent >= MIN_TEXT ? indent : 0);
  const out: string[] = [];
  let current = '';
  let gap = '';
  for (const [, space, word] of line.matchAll(/( +)|([^ ]+)/g)) {
    if (space !== undefined) {
      // Spaces at the very start stay; between words they wait for the next word.
      if (current.trim()) gap += space;
      else current += space;
      continue;
    }
    let rest = word!;
    if (current.trim() && current.length + gap.length + rest.length > w) {
      // A word too long for any line is split from where the line is, not moved down first, if there is room left.
      const tooLong = rest.length > w - pad.length;
      if (!tooLong || current.length + gap.length >= w) {
        out.push(current);
        current = pad;
        gap = '';
      }
    }
    current += gap;
    gap = '';
    while (current.length + rest.length > w) {
      const room = w - current.length;
      if (room <= 0) {
        current = pad; // only a lead of spaces as wide as the line gets here: dropped
        continue;
      }
      out.push(current + rest.slice(0, room));
      rest = rest.slice(room);
      current = pad;
    }
    current += rest;
  }
  if (current.trim()) out.push(current);
  return out;
}
