# State and storage

`src/state/` owns everything the web app remembers: the settings, the current passwords, the sentence and My list. One
provider holds the state and runs generation; the stores read and write browser storage, and treat whatever they read
back as untrusted.

## What is kept, and where

- **Survives a refresh.**
  - The current passwords and the applied sentence live in sessionStorage (gone when the tab closes).
  - The applied settings live in localStorage as one configuration (`elegant-passwords:config:v1`): the config format
    `tep.yml` and the package use, as JSON. Options are written as values, never `preset`, so a typing mode re-measured
    later does not change your passwords; rules are written in full, with no site preset. The number of suggestions
    and the order keep keys of their own, as `tep` keeps them in its `output` section.
  - The allowed symbols are applied and saved as the keyboard symbols in the field, each once. What else the field
    held (a space, a letter, a symbol typed again: the form names them "Not used") is left out when the draft is
    submitted, so what is saved passes the check on the next load. A configuration an earlier release saved with the
    field as typed is read the same way.
  - Settings saved before (four keys: requirements, sentence options, typing mode, swaps) are read once with their
    repairs, written as the configuration, and removed.
  - Your list lives in localStorage too. Each password added from a card is saved with the configuration that made it;
    scoring never reads it.
  - On reload the same passwords come back; nothing is rolled again until something is applied. Unapplied drafts are
    not kept.
- **Private.** The sentence is kept in this tab only (sessionStorage) so a refresh does not lose it, and is never sent
  anywhere. It is only kept longer if you add a password to your list, as that password's hint.
- **Secrets stay on the app's own origin.** The list and the current batch go to browser storage only on the app's own
  origin: a local server, or the hosts named at build time in `VITE_OWN_HOSTS`.
  - On a shared origin such as `salientform.github.io`, where every site of the organisation can read the same
    storage, they stay in memory for the visit, anything an earlier version stored there is removed, and My list says
    so.
  - Settings are stored everywhere.
- **Failed writes are reported.** Every write reports whether it worked: when one fails, My list or the settings show
  an alert with Try again, and nothing on screen is lost.
- **This session.** A "This session" card under My list says where the session is kept. "Forget this session"
  (pressed twice) drops the passwords on screen, both sentences and the password under test, from memory and storage,
  and draws a new sentence; My list and the settings stay.
- **Stored data is untrusted.** A stored session that does not parse is removed on load, and a kept sentence the tool
  could not have drawn is dropped and a new one drawn.
  - A session parses only when everything the page reads of it is there and of its kind: each figure the cards, the
    bits panel and the difficulty table format, every measurement another typing mode scores a card again from, and
    at least one password in a batch that made some.
  - A stored password is at most 128 characters and its hint at most 768 (`maxMadeHintLength()`: a sentence at its 512-character cap, plus
    the number, the padding and the length tag fitting adds, which the password's length bounds). A session or a My
    list entry with a longer one is dropped: every stored password is scored as the page is drawn, on every load.
- **A batch that stopped the tab is not made again.** While the engine makes a batch, the key of its inputs is in
  sessionStorage (`elegant-passwords:running:v1`), and removed when the batch is made. A tab that stopped in the
  middle of one (it crashed, ran out of memory or was closed) finds the mark on its next load and does not make that
  batch on its own: the Suggestions column says so, with the sentence still in the box and the options as applied.
  Refresh, or any change, runs the engine as usual.

## Generation

- **On the page's own thread.** A provider (`src/state/PasswordsProvider.tsx`) owns all state and runs generation
  where the page runs, 120 ms after a change is applied and within the engine's budget.
  - The worst permitted batch takes about a quarter of a second on a desktop, the defaults a hundredth.
  - The old batch stays on screen until the new one is ready.
  - Fitting finds the right compression by binary search over the ladder.

## Files

- `PasswordsProvider.tsx`: the provider that owns state, persistence and generation
- `configStore.ts`: the applied settings as one configuration, checked with the shared schema on load; the suggestion
  order and count beside it; and the earlier keys (the requirements, the sentence options, the typing mode, the
  swaps), read once with their repairs and moved into it
- `keyValue.ts`: reading and writing the browser's storage, and forgetting the session, with no need of the core, so
  the error page can offer it whatever has failed to load
- `storage.ts`, `sessionStore.ts`, `selectedStore.ts`: persistence with untrusted-input parsing; `storage.ts` also
  says whether the page is on the app's own origin, where secrets may be stored
- `slow.ts`: work over 2 s reported as a failure, which `SlowNotice` shows until dismissed; what was slow is named by a
  message (`web.slow.*`), as are the notices the provider and the settings store give (`web.batch.unfinished`,
  `web.settings.reset`)
- `zxcvbnCheck.ts`: the zxcvbn reading, loaded when first needed, and the hook that reads it for a password on screen
