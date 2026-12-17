import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon } from './icons';

interface Props {
  text: string;
  /** Element whose text is selected when the clipboard is unavailable. */
  fallback?: React.RefObject<Element | null>;
  label?: string;
  className?: string;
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
export function CopyButton({ text, fallback, label = 'Copy', className, icon = false }: Props) {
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

  const name = state === 'copied' ? 'Copied' : label;
  return (
    <>
      <button type="button" className={icon ? `icon-button${className ? ` ${className}` : ''}` : className} onClick={copy} aria-label={icon ? name : undefined} title={icon ? name : undefined}>
        {icon ? state === 'copied' ? <CheckIcon /> : <CopyIcon /> : name}
      </button>
      <span role="status" className={state === 'failed' ? 'copy-status failed' : state === 'copied' ? 'copy-status sr-only' : 'copy-status'}>
        {state === 'idle' ? '' : state === 'copied' ? 'Copied' : 'Could not copy. The text is selected: copy it from the selection.'}
      </span>
    </>
  );
}
