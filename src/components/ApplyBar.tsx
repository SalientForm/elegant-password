import { useEffect, useSyncExternalStore } from 'react';
import { usePasswords } from '../state/PasswordsProvider';
import { currentSlow, dismissSlow, subscribeSlow } from '../state/slow';
import { listen } from './hooks';
import { useShownProblems } from './RequirementsForm';
import { limits } from '../lib/catalog';
import { plain } from '../lib/messages';

/** Controls where Enter already means something else; the global shortcut leaves them alone. */
const OWN_ENTER = new Set(['BUTTON', 'A', 'SELECT', 'TEXTAREA', 'SUMMARY']);

/** Whether the key went to a text field, where Escape means "leave the field", not "discard the draft". */
const inTextField = (el: HTMLElement | null) =>
  !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range'].includes((el as HTMLInputElement).type)));

interface Props {
  /** Opens the options column at the first problem, wherever it is on screen. */
  onShowProblems?: () => void;
  /** Whether the Passwords page is the one showing. It stays mounted behind Scoring and Fun, and its keys must not act there. Defaults to true. */
  active?: boolean;
}

/**
 * A snackbar at the foot of the page while there are unapplied changes: a
 * card, 1.5 rem above the bottom, saying so at its left (or naming the first
 * problem, with Show) and holding the two buttons at its right. Discard
 * throws the changes away, Submit changes saves them and regenerates.
 * While they are showing, Enter anywhere submits (except on a button, link,
 * select or summary, where Enter has its own job) and Escape discards; in a text
 * field Escape means back: it leaves the field and discards nothing, so the
 * next Escape discards. Keys that are part of an IME composition are left
 * alone, and so is every key while another page is showing. Gone as soon as there is nothing to submit. Submitting while a batch is still being
 * made simply supersedes that batch; the one thing that disables Submit is a
 * contradiction in the rules, said above the buttons until it is fixed.
 */
export function ApplyBar({ onShowProblems, active = true }: Props) {
  const { dirty, apply, discard, problems: live } = usePasswords();
  const problems = useShownProblems(live); // apply() itself still refuses any draft with problems

  useEffect(() => {
    if (!dirty || !active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !OWN_ENTER.has(tag))) {
        e.preventDefault();
        // An input commits its own value on this same key press; let that render first, then apply what it left.
        if (tag === 'INPUT') queueMicrotask(apply);
        else apply();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (inTextField(target)) target!.blur();
        else discard();
      }
    };
    return listen(window, 'keydown', onKey);
  }, [dirty, active, apply, discard]);

  if (!dirty) return null;
  const blocked = problems.length > 0;
  return (
    <div className="apply-bar" role="region" aria-label={plain('web.apply.unapplied')}>
      <div className={blocked ? 'snackbar blocked' : 'snackbar'}>
        {blocked ? (
          <p className="snackbar-text" id="apply-problems" role="alert">
            <strong>{plain('web.apply.fix', { n: problems.length })}</strong> {problems[0]!.message}
          </p>
        ) : (
          <p className="snackbar-text">{plain('web.apply.unapplied')}</p>
        )}
        <div className="snackbar-actions">
          {blocked && onShowProblems && (
            <button type="button" className="ghost" onClick={onShowProblems}>
              {plain('web.apply.show')}
            </button>
          )}
          <button type="button" className="ghost" onClick={discard} title={plain('web.apply.discardTitle')}>
            {plain('web.apply.discard')}
          </button>
          <button
            type="button"
            className="primary"
            onClick={apply}
            disabled={blocked}
            aria-describedby={blocked ? 'apply-problems' : undefined}
            title={plain(blocked ? 'web.submit.blocked' : 'web.apply.submitTitle')}
          >
            {plain('web.apply.submit')}
          </button>
        </div>
      </div>
    </div>
  );
}

const seconds = (ms: number) => plain('web.slow.seconds', { seconds: (ms / 1000).toFixed(1) });

/**
 * A floating error while some work took longer than limits.json's slowMs: a snackbar in
 * the error colour, 1.5 rem above the foot of the page (above the
 * unapplied-changes bar when both show), naming what was slow and how long
 * it took, until Dismiss (or Escape inside it). A newer failure replaces it.
 */
export function SlowNotice() {
  const slow = useSyncExternalStore(subscribeSlow, currentSlow);
  if (!slow) return null;
  return (
    <div
      className="slow-notice"
      role="region"
      aria-label={plain('web.slow.region')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          dismissSlow();
        }
      }}
    >
      <div className="snackbar failed">
        <p className="snackbar-text" role="alert">
          {plain('web.slow.text', { what: slow.what, took: seconds(slow.ms), most: seconds(limits().slowMs) })}
        </p>
        <div className="snackbar-actions">
          <button type="button" className="ghost" onClick={dismissSlow}>
            {plain('web.slow.dismiss')}
          </button>
        </div>
      </div>
    </div>
  );
}
