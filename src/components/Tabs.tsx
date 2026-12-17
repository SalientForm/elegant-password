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
