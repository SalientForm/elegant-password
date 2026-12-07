# State and storage

`src/state/` owns everything the web app remembers: the settings, the current passwords, the sentence and My list. One
provider holds the state and runs generation; the stores read and write browser storage, and treat whatever they read
back as untrusted.

## What is kept, and where

- **Survives a refresh.**
  - The current passwords and the applied sentence live in sessionStorage (gone when the tab closes).
  - The applied settings, mode, mappings and your list live in localStorage.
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

## Generation

- **On the page's own thread.** A provider (`src/state/PasswordsProvider.tsx`) owns all state and runs generation
  where the page runs, 120 ms after a change is applied and within the engine's budget.
  - The worst permitted batch takes about a quarter of a second on a desktop, the defaults a hundredth.
  - The old batch stays on screen until the new one is ready.
  - Fitting finds the right compression by binary search over the ladder.

## Files

- `PasswordsProvider.tsx`: the provider that owns state, persistence and generation
- `storage.ts`, `settingsStore.ts`, `sessionStore.ts`, `selectedStore.ts`, `mappingStore.ts`: persistence with
  untrusted-input parsing
- `origin.ts`: whether the page is on the app's own origin, where secrets may be stored
- `slow.ts`: work over 2 s reported as a failure, which `SlowNotice` shows until dismissed
- `zxcvbnCheck.ts`: the zxcvbn reading, loaded when first needed
