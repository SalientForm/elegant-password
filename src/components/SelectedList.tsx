import { useEffect, useRef, useState } from 'react';
import { plain } from '../lib/messages';
import { zxcvbnLine } from '../lib/readings';
import { ZXCVBN_URL } from '../lib/zxcvbnReading';
import { usePasswords } from '../state/PasswordsProvider';
import { useConfirm } from './hooks';
import { Message } from './Message';
import { ListEntry } from './SuggestionCard';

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
      setAnnounced(plain('web.list.announced', { line: zxcvbnLine(entry.zxcvbn) }));
      added.current = undefined;
    }
  }, [selected]);

  return (
    <section className="panel selected" aria-labelledby="selected-heading">
      <div className="results-head">
        <h2 id="selected-heading">{plain('web.list.heading')}</h2>
        {selected.length > 0 && (
          <button type="button" className="ghost" {...confirm}>
            {plain(armed ? 'web.list.reallyRemoveAll' : 'web.list.removeAll')}
          </button>
        )}
      </div>
      {persistence.list === 'failed' && (
        <div className="warning storage-failed" role="alert">
          <p>{plain('web.list.saveFailed')}</p>
          <button type="button" onClick={retrySaving}>
            {plain('web.storage.tryAgain')}
          </button>
        </div>
      )}
      <p className="hint">
        <Message id="web.list.about" params={{ where: plain(`web.list.where.${persistence.list}`), url: ZXCVBN_URL }} />
      </p>
      <p className="sr-only" role="status">
        {announced}
      </p>
      {selected.length === 0 ? (
        <p className="hint">{plain('web.list.empty')}</p>
      ) : (
        <ul className="selected-list" aria-label={plain('web.list.label')}>
          {selected.map((entry) => (
            <ListEntry key={entry.password} entry={entry} onRemove={removeSelected} typingMode={typingMode} practise={practise} failed={zxcvbnFailed.has(entry.password)} />
          ))}
        </ul>
      )}
    </section>
  );
}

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
      <h2 id="session-heading">{plain('web.session.heading')}</h2>
      <p className="hint">{plain('web.session.about', { where: plain(`web.session.where.${persistence.session}`) })}</p>
      <div className="actions">
        <button type="button" className={armed ? 'danger' : ''} {...confirm}>
          {plain(armed ? 'web.session.reallyForget' : 'web.session.forget')}
        </button>
        {persistence.session === 'failed' && (
          <button type="button" className="ghost" onClick={retrySaving}>
            {plain('web.session.trySaving')}
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {done ? plain('web.session.forgotten') : ''}
      </p>
    </section>
  );
}
