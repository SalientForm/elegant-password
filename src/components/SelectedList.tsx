import { useEffect, useRef, useState } from 'react';
import { zxcvbnLine } from '../lib/readings';
import { ZXCVBN_URL } from '../lib/zxcvbnReading';
import { usePasswords } from '../state/PasswordsProvider';
import { useConfirm } from './hooks';
import { ListEntry } from './SuggestionCard';

/** Where My list is, in words, for each way it can be kept. */
const WHERE = {
  saving: 'with changes waiting to be saved in this browser.',
  saved: 'kept in this browser’s storage only and never sent anywhere, until you remove them.',
  'visit-only':
    'kept for this visit only: this site’s address is shared with other sites, which could read this browser’s storage, so nothing is saved here until the app has an address of its own.',
  failed: 'meant to be kept in this browser’s storage, but the last save did not work.',
} as const;

/** The user's own short list of chosen passwords with their hints, kept in this browser. */
export function SelectedList() {
  const { selected, removeSelected, clearSelected, persistence, retrySaving, typingMode, practise, zxcvbnFailed } = usePasswords();
  const { armed, ...confirm } = useConfirm(clearSelected);
  // Said once the reading of a password just added is in: what zxcvbn says about it.
  const [announced, setAnnounced] = useState('');
  const added = useRef<string | undefined>(undefined);
  const size = useRef(selected.length);
  useEffect(() => {
    if (selected.length > size.current) added.current = selected.at(-1)?.password;
    size.current = selected.length;
    const entry = selected.find((e) => e.password === added.current);
    if (entry?.zxcvbn) {
      setAnnounced(`Added. ${zxcvbnLine(entry.zxcvbn)}.`);
      added.current = undefined;
    }
  }, [selected]);

  return (
    <section className="panel selected" aria-labelledby="selected-heading">
      <div className="results-head">
        <h2 id="selected-heading">My list</h2>
        {selected.length > 0 && (
          <button type="button" className="ghost" {...confirm}>
            {armed ? 'Really remove all?' : 'Remove all'}
          </button>
        )}
      </div>
      {persistence.list === 'failed' && (
        <div className="warning storage-failed" role="alert">
          <p>
            My list could not be saved: this browser’s storage is full or blocked. The passwords below last only until this
            tab closes; copy any you need into your password manager now.
          </p>
          <button type="button" onClick={retrySaving}>
            Try again
          </button>
        </div>
      )}
      <p className="hint">
        A shortlist of passwords you are choosing between, each with its hint, {WHERE[persistence.list]} Each one is scored
        from the password and hint alone (difficulty for the chosen mode), so it reads the same every time, and carries what
        the{' '}
        <a href={ZXCVBN_URL} target="_blank" rel="noreferrer">
          zxcvbn
        </a>{' '}
        library says about it: worked out here when you add it, and kept with it. Keep the one you pick in a
        password manager; this list is not one.
      </p>
      <p className="sr-only" role="status">
        {announced}
      </p>
      {selected.length === 0 ? (
        <p className="hint">Nothing yet. Use “Add” on a suggestion.</p>
      ) : (
        <ul className="selected-list" aria-label="My passwords">
          {selected.map((entry) => (
            <ListEntry key={entry.password} entry={entry} onRemove={removeSelected} typingMode={typingMode} practise={practise} failed={zxcvbnFailed.has(entry.password)} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Where the session is kept, in words. */
const SESSION_WHERE = {
  saved: 'The passwords on screen and the sentence, drawn or your own, are kept through a reload of this tab, and gone when it closes.',
  'visit-only': 'The passwords on screen and the sentence, drawn or your own, are kept in memory only, and gone when this tab reloads or closes.',
  failed: 'The passwords on screen and the sentence, drawn or your own, could not be saved for a reload (this browser’s storage is full or blocked): a reload loses them.',
} as const;

/**
 * Where this session is kept, and a deliberate way to forget it: the
 * passwords on screen, the made-up sentence and your own sentence, and the
 * password under test, from memory and from this tab's storage. My list and
 * the settings stay; My list has its own Remove all.
 */
export function SessionControls() {
  const { persistence, forgetSession, retrySaving } = usePasswords();
  const [done, setDone] = useState(false);
  const { armed, ...confirm } = useConfirm(() => {
    forgetSession();
    setDone(true);
  });
  return (
    <section className="panel session" aria-labelledby="session-heading">
      <h2 id="session-heading">This session</h2>
      <p className="hint">
        {SESSION_WHERE[persistence.session]} Forgetting the session clears them and the password under test, and draws a new
        sentence; My list and your settings stay.
      </p>
      <div className="actions">
        <button type="button" className={armed ? 'danger' : ''} {...confirm}>
          {armed ? 'Really forget?' : 'Forget this session'}
        </button>
        {persistence.session === 'failed' && (
          <button type="button" className="ghost" onClick={retrySaving}>
            Try saving again
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {done ? 'Session forgotten: the passwords, sentences and password under test are cleared.' : ''}
      </p>
    </section>
  );
}
