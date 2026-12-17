import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { rovingTarget } from './Tabs';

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
  useEffect(() => {
    if (!open) return undefined;
    const onScroll = () => setOpen(false);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', onScroll, { capture: true });
  }, [open]);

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
