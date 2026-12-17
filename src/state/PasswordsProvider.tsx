// One provider owns everything the app knows: the settings (the typing mode
// among them), the sentence in the box, the current passwords, and the user's
// own list. Edits are a draft until the user applies them; applied settings
// are what generation uses and what is persisted, so a reload brings back
// exactly what was applied. Picking a typing mode is a draft too: it fills
// in the options that suit the mode, and Submit applies both. Generation
// runs on the page's own thread, a debounce after the last change and within
// the engine's budget, keeping the old passwords on screen until the new
// batch is ready.
//
// Every write to the browser's storage reports whether it worked, so the
// app never says something is kept when it is not (persistence). My list is
// changed one change at a time on the list as stored, and follows changes
// another tab makes, so two tabs never write over each other's entries.

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { commonPasswordProblem, commonRank } from '../lib/common';
import type { TypingMode } from '../lib/difficulty';
import { inputsKey, runInputs, type GenerateInputs, type Outcome, type SentenceKind } from '../lib/engine';
import { clearScoreCaches } from '../lib/score';
import { timed } from './slow';
import type { SentenceOptions } from '../lib/fromSentence';
import type { GeneratedSentence, Requirements, Suggestion } from '../lib/generate';
import { clearReadingCache, checkWithZxcvbn, type ZxcvbnCheck } from './zxcvbnCheck';
import { activeMappings, type MappingSettings } from '../lib/mappingSettings';
import type { Config } from '../lib/config/json';
import { configOf, loadSettings, loadSort, resetNotice, saveSettings, saveSort, usedSymbols } from './configStore';
import { withProfile } from '../lib/modeProfiles';
import { inputsFor } from '../lib/pipeline';
import { fitFixes, type FitFix } from '../lib/fitFixes';
import { withListLock, persistListEdits, type ListEdit, loadSelected, SELECTED_KEY, withEntry, withoutEntry, withReading, type SelectedEntry } from './selectedStore';
import { clearRunning, clearSession, loadRunning, loadSession, markRunning, saveSession, SESSION_KEY } from './sessionStore';
import { browserStore, isOwnOrigin, memoryStore, removeKey, watchKey, type KeyValueStore } from './storage';
import { ruleProblems } from '../lib/validation';

/**
 * Where something the app keeps actually is: 'saved' in the browser's
 * storage, 'visit-only' by design (in memory, on a shared origin), or
 * 'failed': storage was meant to hold it and the last write did not work
 * (full, or blocked), so it lasts only until the tab closes.
 */
export type SaveState = 'saved' | 'visit-only' | 'failed';

export interface Persistence {
  /** My list. */
  list: SaveState | 'saving';
  /** The passwords on screen and the sentences, kept through a reload of this tab. */
  session: SaveState;
  /** The applied settings, which hold no secrets and are stored on every origin. */
  settings: 'saved' | 'failed';
}

/** A password chosen to practise in the typing test, from a card or My list. `id` tells two picks of the same password apart. */
export interface PracticeTarget {
  password: string;
  hint: string;
  id: number;
}

/** The inputs the user edits. A draft until applied. */
export interface Settings {
  req: Requirements;
  sentenceOptions: SentenceOptions;
  mappingSettings: MappingSettings;
  /**
   * The sentence box's text when it is not the generated sentence as drawn:
   * the user's own, typed or edited from the generated one. Null while the
   * box holds the generated sentence untouched. A new draw clears it.
   */
  editedSentence: string | null;
  /** How the passwords will be typed. Generation never reads it; the options it fills in are what change the passwords. */
  typingMode: TypingMode;
}

const PasswordsContext = createContext<PasswordsContextValue | null>(null);

export interface PasswordsProviderProps {
  children: ReactNode;
  /** Makes a batch from the inputs, never throwing. Defaults to the engine; tests pass one that counts. */
  engine?: (inputs: GenerateInputs) => Outcome;
  /** Settings and the list. Defaults to localStorage. */
  local?: KeyValueStore;
  /** The current passwords and sentence. Defaults to sessionStorage. */
  session?: KeyValueStore;
  /** How long to wait after a change before generating. */
  debounceMs?: number;
  /** Whether secrets (the list, the current batch) may go to the browser's storage. Defaults to whether the page is on the app's own origin. */
  persistSecrets?: boolean;
  /** Works out the zxcvbn reading for a password added to My list. Defaults to zxcvbn in this browser. */
  zxcvbn?: ZxcvbnCheck;
}

interface Result {
  key: string;
  round: number;
  outcome: Outcome;
  /** The ways out of a failed batch, worked out with it; not saved with the session. */
  fixes?: FitFix[];
  /** The configuration that made the batch, saved with a password added to My list; not saved with the session. */
  config?: Config;
}

const NO_FIXES: FitFix[] = [];

/** Said in place of a batch this tab stopped in the middle of, which is not made again until the user asks. */
export const UNFINISHED =
  'This tab stopped while these passwords were being made, so they have not been made again: making them may be what stopped it. Change the sentence or the options, or press Refresh to try again.';

const sameSettings = (a: Settings, b: Settings) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** The settings with the box holding the generated sentence again: a new draw replaces the sentence, edits and all. */
const unedited = (s: Settings) => (s.editedSentence === null ? s : { ...s, editedSentence: null });

/** The same words in the same order: spaces at the ends and between words do not make a sentence the user's own. */
const sameWords = (text: string, drawn: string) => text.trim().split(/\s+/).join(' ') === drawn;
const drawnText = (g: GeneratedSentence | null) => g?.words.join(' ') ?? null;

/** Whether a box holding `edited` (null: untouched) over the drawn sentence `drawn` holds the user's own sentence. */
export function isCustom(edited: string | null, drawn: string | null): boolean {
  if (edited === null || !edited.trim()) return false;
  return drawn === null || !sameWords(edited, drawn);
}

/** Runs a write to the browser's storage after each render in which `deps` changed, and says whether the last one worked. */
function useWrite(write: () => boolean, deps: unknown[]): boolean {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(write()), deps);
  return ok;
}

/** Everything the provider gives its page: the state, and the actions, which never change. */
function usePasswordsState({ engine = runInputs, local, session, debounceMs = 120, persistSecrets, zxcvbn = checkWithZxcvbn }: Omit<PasswordsProviderProps, 'children'>) {
  // Secrets stay in memory on a shared origin, where other sites could read the browser's storage; a list or a
  // session an earlier version left there is removed.
  const [{ secretsPersisted, localStore, listStore, sessionStore, restored, loaded, stoppedOn }] = useState(() => {
    const secretsPersisted = persistSecrets ?? isOwnOrigin();
    const localStore = local ?? browserStore('local');
    const browserSession = session ?? browserStore('session');
    if (!secretsPersisted) {
      removeKey(localStore, SELECTED_KEY);
      removeKey(browserSession, SESSION_KEY);
    }
    const sessionStore = secretsPersisted ? browserSession : memoryStore();
    // The settings are one configuration (configStore.ts); settings saved under the earlier keys move into it here, once.
    return { secretsPersisted, localStore, listStore: secretsPersisted ? localStore : memoryStore(), sessionStore, restored: loadSession(sessionStore), loaded: loadSettings(localStore), stoppedOn: loadRunning(sessionStore) };
  });

  /** Saved settings that had to be reset on load, said once until the next submit; else null. */
  const [notice, setNotice] = useState(() => resetNotice(loaded.reset));
  /** What generation and persistence use. */
  const [applied, setApplied] = useState<Settings>(() => ({
    req: loaded.req,
    sentenceOptions: loaded.sentenceOptions,
    mappingSettings: loaded.mappingSettings,
    editedSentence: restored?.edited ?? null,
    typingMode: loaded.typingMode,
  }));
  /** What the forms show: the user's edits, applied or not. */
  const [draft, setDraft] = useState<Settings>(applied);
  /** How suggestions are ordered on screen. Takes effect at once. */
  const [sort, setSort] = useState(() => loadSort(localStore));
  const [selected, setSelected] = useState(() => loadSelected(listStore));
  // Whether the last write of the list worked; a store the browser would not give us has never worked.
  const [listStatus, setListStatus] = useState<'saving' | 'saved' | 'failed'>(() => listStore ? 'saved' : 'failed');
  const [retries, setRetries] = useState(0);
  /** The password picked to practise, if any. */
  const [practice, setPractice] = useState<PracticeTarget | null>(null);
  /** Goes up by one each time the session is forgotten, so components holding their own copies (the typing test) can drop them. */
  const [sessionEpoch, setSessionEpoch] = useState(0);
  /** Passwords whose zxcvbn reading could not be worked out (the estimator failed to load). */
  const [zxcvbnFailed, setZxcvbnFailed] = useState<ReadonlySet<string>>(() => new Set());
  const [round, setRound] = useState(restored?.round ?? 0);
  /** The generated sentence, kept until newSentence; null before the first draw. A custom sentence in the box takes its place. */
  const [generated, setGenerated] = useState<GeneratedSentence | null>(restored?.generated ?? null);
  const [result, setResult] = useState<Result | null>(
    restored?.outcome ? { key: restored.key, round: restored.round, outcome: restored.outcome } : null,
  );

  // One list object for every batch until the mappings themselves change, so the caches keyed on it hold.
  const appliedMappings = useMemo(() => activeMappings(applied.mappingSettings), [applied.mappingSettings]);
  // One box, one engine: the box's text as the user's own when it differs from the drawn sentence, else the drawn sentence.
  const inputs = useMemo<GenerateInputs>(
    () => inputsFor({ req: applied.req, sentence: applied.editedSentence ?? '', sentenceOptions: applied.sentenceOptions, mappingSettings: applied.mappingSettings }, generated, appliedMappings),
    [applied, generated, appliedMappings],
  );
  const key = useMemo(() => inputsKey(inputs), [inputs]);

  // What the actions and the timer read when they run: this render's values. The actions themselves never change.
  const latest = { draft, applied, generated, result, inputs, key, engine };
  const now = useRef(latest);
  now.current = latest;
  // My list changes one change at a time, made to the list as stored just now, so another tab's additions survive.
  const selectedRef = useRef(selected);
  const pending = useRef<ListEdit[]>([]);
  const practiceId = useRef(0);

  const [actions] = useState(() => {
    const showList = (list: SelectedEntry[]) => {
      selectedRef.current = list;
      setSelected(list);
    };
    const flushList = () => {
      if (!pending.current.length) return;
      setListStatus('saving');
      withListLock(listStore, () => {
        if (!pending.current.length) return;
        const list = persistListEdits(listStore, pending.current);
        if (list) {
          pending.current = [];
          showList(list);
        }
        setListStatus(list ? 'saved' : 'failed');
      }, () => setListStatus('failed'));
    };
    const changeList = (edit: ListEdit) => {
      pending.current.push(edit);
      showList(edit(selectedRef.current));
      flushList();
    };
    const edit = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }));
    // The applied settings never hold a contradiction: a draft with one stays a draft, and the form says why.
    const apply = () => {
      const { draft, applied, generated } = now.current;
      if (ruleProblems(draft.req).length) return false;
      const edited = draft.editedSentence;
      // A box submitted empty generates a new sentence, as the Generate button does.
      const blank = edited !== null && !edited.trim();
      // A new typing mode brings its own options (comfort, made-up nouns, initials, the number), which shape the drawn
      // sentence, so it draws a new one in the mode's shape. Fitting could refit the kept one, but it would still be a
      // sentence drawn for the old mode. A custom sentence is the user's own and stays.
      if (blank || draft.typingMode !== applied.typingMode) setGenerated(null);
      // What is applied is what is saved: the symbols field goes in as the configuration holds it, without what the
      // form names "Not used", so a reload brings back these very rules, and the batch made from them.
      const symbols = usedSymbols(draft.req.allowedSymbols);
      let next = symbols === draft.req.allowedSymbols ? draft : { ...draft, req: { ...draft.req, allowedSymbols: symbols } };
      // An edit that is only spacing is the generated sentence as drawn.
      if (edited !== null && (blank || !isCustom(edited, drawnText(generated)))) next = { ...next, editedSentence: null };
      if (next !== draft) setDraft(next);
      setApplied((current) => (sameSettings(current, next) ? current : next));
      setNotice(null);
      return true;
    };
    return {
      showList,
      changeList,
      /** Make the draft the applied settings: persist it and regenerate. Refused (false) while the draft has problems. */
      apply,
      /** Throw the draft away. */
      discard: () => setDraft(now.current.applied),
      setReq: (next: Requirements) => edit('req', next),
      setSentenceOptions: (next: SentenceOptions) => edit('sentenceOptions', next),
      setMappingSettings: (next: MappingSettings) => edit('mappingSettings', next),
      /** Edit the sentence box, in the draft. Edited back to the words as drawn, it is the generated sentence again. */
      setSentence: (next: string) => edit('editedSentence', next === drawnText(now.current.generated) ? null : next),
      /** Pick a typing mode, in the draft. A mode brings its options with it: the strength, comfort and style that suit it, over whatever the draft held (visible in the form, undone by Discard). */
      setTypingMode: (next: TypingMode) => setDraft((d) => ({ ...d, typingMode: next, req: withProfile(d.req, next).req })),
      setSort,
      /** Apply any draft and ask for a fresh batch from the same sentence. Refused while the draft has problems. */
      regenerate: () => {
        if (apply()) setRound((r) => r + 1);
      },
      /** Apply any draft and generate a new sentence into the box, replacing what is there. Refused while the draft has problems. */
      newSentence: () => {
        if (!apply()) return;
        setDraft(unedited);
        setApplied(unedited);
        setGenerated(null);
        setRound((r) => r + 1);
      },
      /** Try every failed write again; pending list edits are replayed against the current stored list. */
      retrySaving: () => {
        flushList();
        setRetries((n) => n + 1);
      },
      /** Add a password to My list. Refused, with the reason, for a password on the common list (common.ts). */
      addSelected: ({ password, hint }: Pick<Suggestion, 'password' | 'hint'>): { added: boolean; problem?: string } => {
        const rank = commonRank(password);
        if (rank !== undefined) return { added: false, problem: commonPasswordProblem(rank) };
        // The configuration that made the batch on screen: the applied one when a batch restored from the session was
        // made from it, none when that is not known.
        const { result: batch, key, applied } = now.current;
        const config = batch?.config ?? (batch && batch.key === key ? configOf(applied) : undefined);
        changeList((list) => withEntry(list, { password, hint, ...(config ? { config } : {}) }));
        return { added: true };
      },
      removeSelected: (password: string) => changeList((list) => withoutEntry(list, password)),
      clearSelected: () => {
        const removed = new Set(selectedRef.current.map((entry) => entry.password));
        changeList((entries) => entries.filter((entry) => !removed.has(entry.password)));
      },
      /** Make this password the one under test in the typing test. `id` tells two picks of the same password apart. */
      practise: (s: Pick<Suggestion, 'password' | 'hint'>) => setPractice({ password: s.password, hint: s.hint, id: ++practiceId.current }),
      /**
       * Forget this session: the passwords on screen, the sentence in the box
       * and the generated one, and the password under test, from memory and from
       * this tab's storage. A new batch is drawn. My list and the settings stay.
       */
      forgetSession: () => {
        clearSession(sessionStore);
        clearScoreCaches();
        clearReadingCache();
        setResult(null); // a timer pending for the old sentence is cleared when the inputs change
        setGenerated(null);
        setApplied(unedited);
        setDraft(unedited);
        setRound((r) => r + 1);
        setPractice(null);
        setSessionEpoch((n) => n + 1);
      },
    };
  });
  const { showList, changeList, ...shared } = actions;

  // Applied settings survive for good; they hold no secrets. The list holds passwords: it goes to the browser only on the app's own origin.
  const settingsSaved = useWrite(() => saveSettings(localStore, applied), [applied.req, applied.sentenceOptions, applied.mappingSettings, applied.typingMode, retries]);
  const sortSaved = useWrite(() => saveSort(localStore, sort), [sort, retries]);
  // The current passwords and the applied sentence survive a reload, in this tab only.
  const sessionSaved = useWrite(
    () => saveSession(sessionStore, { key: result?.key ?? key, round: result?.round ?? round, outcome: result?.outcome ?? null, ...(generated ? { generated } : {}), ...(applied.editedSentence !== null ? { edited: applied.editedSentence } : {}) }),
    [result, applied.editedSentence, key, round, generated, retries],
  );

  // Another tab's change shows here at once, unless this tab holds entries storage does not (its last write failed).
  useEffect(
    () =>
      watchKey(listStore, SELECTED_KEY, () => {
        if (!pending.current.length) showList(loadSelected(listStore));
      }),
    [listStore, showList],
  );

  // Generate when the applied inputs or the round change, unless the batch on
  // screen was already made from exactly these (as after a reload). The engine
  // runs on this thread, in a timer: the debounce is what lets the browser
  // paint "Working…" and the dimmed old batch before the thread is taken, and
  // a change applied during it cancels the timer, so only the newest inputs
  // run. Nothing can arrive while a batch runs, so there is nothing to supersede.
  //
  // A batch is marked in the tab's storage while the engine has it. A tab
  // that stopped in the middle of one (it crashed, or was closed) finds the
  // mark on its next load, and does not make that batch again on its own: if
  // making it is what stopped the tab, every reload would stop it again. It
  // says so instead, with the sentence and the options there to change;
  // Refresh, or any change, runs the engine as usual.
  const busy = !result || result.key !== key || result.round !== round;
  const unfinished = useRef(stoppedOn);
  useEffect(() => {
    if (!busy) {
      unfinished.current = undefined; // the batch on screen is whole: a mark left beside it is not for the next one asked for
      return undefined;
    }
    const timer = setTimeout(() => {
      const { inputs: request, applied, engine } = now.current;
      const stopped = unfinished.current === key;
      unfinished.current = undefined; // only the first batch after a load can be the one it stopped on
      if (stopped) {
        setResult({ key, round, outcome: { ok: false, error: UNFINISHED } });
        return;
      }
      // The inputs and the applied settings are from the same render: this is the configuration that makes the batch.
      const config = configOf(applied);
      markRunning(sessionStore, key);
      const outcome = timed('Making passwords', () => engine(request));
      // No passwords: try the ways out now, while "Working…" still shows, rather than when the error is drawn.
      const fixes = !outcome.ok && !outcome.unexpected ? timed('Finding fixes', () => fitFixes(request, { engine })) : undefined;
      clearRunning(sessionStore);
      // A new draw becomes the kept sentence, and the batch is filed under the inputs with it, so it is not made again.
      const drawn = request.sentence === null && outcome.ok ? outcome.generated : undefined;
      if (drawn) setGenerated(drawn);
      setResult({ key: drawn ? inputsKey({ ...request, sentence: drawn }) : key, round, outcome, ...(fixes ? { fixes } : {}), config });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [busy, key, round, debounceMs]);

  // Each entry gets its zxcvbn reading once, when it is added (or, for an entry saved before readings existed, on the next visit), and keeps it.
  const checking = useRef(new Set<string>());
  useEffect(() => {
    for (const entry of selected) {
      if (entry.zxcvbn || checking.current.has(entry.password) || zxcvbnFailed.has(entry.password)) continue;
      const { password } = entry;
      checking.current.add(password);
      zxcvbn(password)
        .then((reading) => changeList((list) => withReading(list, password, reading)))
        .catch(() => setZxcvbnFailed((prev) => new Set(prev).add(password)))
        .finally(() => checking.current.delete(password));
    }
  }, [selected, zxcvbn, zxcvbnFailed, changeList]);

  const drawn = drawnText(generated);
  /** The sentence box's text, as the draft holds it: the generated sentence, or the user's own. */
  const sentence = draft.editedSentence ?? drawn ?? '';
  /**
   * Where the sentence in the box comes from: 'drawn' while it is the
   * drawn sentence untouched (the pill says Generated), 'own' once the user
   * has typed or edited it (Custom), null while the box is empty.
   */
  const sentenceSource: SentenceKind | null = isCustom(draft.editedSentence, drawn) ? 'own' : sentence.trim() && drawn !== null ? 'drawn' : null;
  /** True when the draft differs from what is applied. */
  const dirty = useMemo(() => !sameSettings(draft, applied), [draft, applied]);
  /** What contradicts itself in the draft's rules. While there is anything, nothing can be applied. */
  const problems = useMemo(() => ruleProblems(draft.req), [draft.req]);
  /** Whether each kind of thing the app keeps was actually saved. */
  const persistence: Persistence = {
    list: !secretsPersisted ? 'visit-only' : listStatus,
    session: !secretsPersisted ? 'visit-only' : sessionSaved ? 'saved' : 'failed',
    settings: settingsSaved && sortSaved ? 'saved' : 'failed',
  };

  return {
    ...shared,
    draft,
    applied,
    dirty,
    problems,
    notice,
    sentence,
    sentenceSource,
    sort,
    /**
     * The draft's typing mode, which every difficulty score on screen is for
     * (shown at once, a preview). Picking one also fills in the options that
     * suit it, in the draft; Submit applies both, Discard reverts both.
     */
    typingMode: draft.typingMode,
    /** The last finished batch, kept on screen while the next one is made. */
    outcome: result?.outcome ?? null,
    /** When the last batch made no passwords: single changes, each tried with the engine, that would (lib/fitFixes.ts). Empty otherwise, and after a reload. */
    fixes: result?.fixes ?? NO_FIXES,
    /** True while a batch is being generated. */
    busy,
    /** True when the batch on screen was made from different inputs than the applied ones. */
    stale: !!result && result.key !== key,
    generated,
    selected,
    isSelected: (password: string) => selected.some((e) => e.password === password),
    persistence,
    zxcvbnFailed,
    practice,
    sessionEpoch,
  };
}

/** What `usePasswords` gives: the state and the actions above. */
export type PasswordsContextValue = ReturnType<typeof usePasswordsState>;

export function PasswordsProvider({ children, ...options }: PasswordsProviderProps) {
  return <PasswordsContext.Provider value={usePasswordsState(options)}>{children}</PasswordsContext.Provider>;
}

/** The context when inside a provider, null otherwise (the typing test works on its own too). */
export function usePasswordsOptional(): PasswordsContextValue | null {
  return useContext(PasswordsContext);
}

export function usePasswords(): PasswordsContextValue {
  const ctx = useContext(PasswordsContext);
  if (!ctx) throw new Error('usePasswords must be used inside PasswordsProvider');
  return ctx;
}
