# TODO

Reviewed: 2026-12-29
Prefix: EP
Areas: app, core, cli, docs, repo
Sources: idea, user, dossier, audit, issues, feature-audit:

Ideas, tasks, small items and known problems (kind `bug`, with a workaround where there is one) that are not on the
[roadmap](ROADMAP.md). Each entry keeps its id for life, and ids are never reused: a counted one (`EP-<n>`) is from before
2026-12-29, a new one is random (`EP-X-<guid>`). An entry that is finished, promoted or dropped leaves this file for a row in
[COMPLETED.md](COMPLETED.md). Order is priority, highest first. Maintained by the `todo` skill.

## EP-2 Two modes: Sentences and Keyboard patterns

- **Kind:** feature
- **Area:** app
- **Source:** user
- **Added:** 2026-11-18

Plan for two modes at
the top of the app: Sentences, which is everything the app makes today,
and Keyboard patterns, passwords made from patterns on the keyboard.
The typing modes (Ten-finger, One-handed, Two-finger, Quick) serve both:
each still says how the password will be typed, and Difficulty is still
scored for it. Call the two of them modes, never super modes. To settle
before building:

- what a keyboard-pattern password is and how it is remembered (a shape
  on the keys, a starting key, shifts and repeats), and how its bits are
  counted exactly, as a drawn sentence's are;
- how it reads on the badges: Strength charges a keyboard walk as one
  pick of 1,000 (`qwertyuiop` reads 11 bits) and zxcvbn finds spatial
  patterns, so a pattern password reads weak to both unless the pattern
  is drawn from enough choices; its hint describes the pattern;
- the names are settled (2026-11-18, the user's decision): Sentences
  and Keyboard patterns are the app mode (`app-mode` in the config),
  and what is called the mode today is the typing mode (`typing-mode`).
  The config format took both names as version 2 before the package
  shipped (`docs/decisions.md`, "Config files"), so building Keyboard
  patterns adds a value to `app-mode`, not a key.

## EP-3 zxcvbn-ts merged into our code, and research into a scoring algorithm of our own

- **Kind:** feature
- **Area:** core
- **Source:** user
- **Added:** 2026-11-18

Bring zxcvbn-ts's code (the maintained TypeScript rewrite
of zxcvbn: `@zxcvbn-ts/core` with its common and English language
packages) into this repository, under `src/lib`, so it is part of the
core and of the package. It is not a dependency: neither the app nor the
package lists or installs it, and the `zxcvbn` 4.4.2 dependency goes.
Keep its MIT licence notice with the copied files and in the package.
The fourth badge runs on the merged code, reversing "zxcvbn stays at
4.4.2" (`docs/decisions.md`, Scoring; audit L11): a bump of
`ZXCVBN_ESTIMATOR`, so My list's saved readings are worked out again
once. It still runs offline and loads on first use; measure its chunk
against today's 400 KB. The library is the reference at first: a test
holds the merged code's readings equal to the library's on a fixed set
of passwords, and Strength is measured against it for parity. Then
survey the other estimators (zxcvbn's ports
and forks, nbvcxz, KeePassXC's, PCFG and Markov guessers, neural
estimators such as Melicher et al.'s) for what each models that
Strength does not, and bring the elements worth having into Elegant
Passwords' own Strength algorithm. Each addition keeps Strength's rules:
from the password alone, the same reading every time, no knowledge of
this app, a hint never raising it, and no dictionary of English words
(the common-password list is its only list), so an element that needs
a dictionary is the user's decision.

## EP-4 Register the `salientform` organisation on npm

- **Kind:** infrastructure
- **Area:** repo
- **Source:** user
- **Added:** 2026-11-18

The user's step:
sign in on npmjs.com, Add Organization, `salientform`, the free plan.
It reserves the `@salientform` scope for `@salientform/elegant-passwords`
(free on 2026-11-03) and later packages. Publishing itself stays a
separate decision (`docs/decisions.md`, "The core as a package").

## EP-5 `options: preset` follows the profile

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

A re-measured mode
profile changes what an existing config generates, without the file
changing. Freezing the values at save time is the alternative.

## EP-6 `--typing-mode` replaces a config's own options

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

As in the web app.
The alternative: `--typing-mode` only changes which typing mode
difficulty is scored for.

## EP-7 Count 5 at a terminal, 1 when piped

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

Output that changes with
where it goes can surprise; a fixed default is the alternative.

## EP-8 Hint printed under each password by default

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

It leaves the
sentence in the terminal's scrollback beside the password. Showing it
only with `--explain` is the alternative.

## EP-9 Sentence mode reads stdin or a hidden prompt only

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

Never inline
text. Check it is not too awkward to use.

## EP-10 `./tep.yml` only

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

No parent-directory search, no global
`~/.config/tep/config.yml`.

## EP-11 Unused options warn, not fail

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

`--avoid-pinky` with two-finger.

## EP-12 No `key=value` arguments

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

The request's own example was
`mode=ten-finger`.

## EP-13 `quick` and `minimal-quick` both accepted

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

Instead of one name
everywhere.

## EP-14 Arrow-key menus

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

Arrow-key menus for the questions and a typed line number on the
review screen. Two input styles in one wizard.

## EP-15 No clipboard clearing

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

No clipboard clearing after `--copy`: see EP-18, "Clear the clipboard
after a copy".

## EP-16 `tep` is not on npm; `pnpm link:cli` links a checkout's build

- **Kind:** infrastructure
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-11-03

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

The
core goes to npm first, as `@salientform/elegant-passwords` (built
as EP-M1.1; publishing is EP-4); shipping `tep` as that package's bin is
a separate choice, for once the package is out.

## EP-17 Commands left out of v1

- **Kind:** feature
- **Area:** cli
- **Source:** docs/decisions.md
- **Added:** 2026-10-20

One of the `tep` CLI's decisions to revisit: the CLI was designed on
2026-10-20 with these decisions taken on the recommendation alone, with
low confidence; `docs/decisions.md` ("The command line") has the design as
built. Examine each once `tep` is in use, most uncertain first.

`tep score <password>`, `tep list`,
`tep config show`, shell completions.

## EP-18 Clear the clipboard after a copy

- **Kind:** feature
- **Area:** cli
- **Source:** audit
- **Added:** 2026-10-22

Not planned yet; kept here so it is not lost.

Accepted for now on 2026-10-22 (audit L16), to revisit. Neither Copy
button nor `tep --copy` clears the clipboard, so the password stays there
until something replaces it: clipboard history (Windows' Win+V, KDE's
Klipper and other managers) keeps it, some sync it to other devices, any
program can read it, and it can be pasted by mistake later. Password
managers clear it 10-90 seconds after a copy.

- In the browser, a page can overwrite the clipboard only while it is open
  and usually focused, so a delayed clear after switching to the sign-up
  tab often fails silently; it cannot check the clipboard still holds the
  password without a permission prompt, so a blind clear could wipe
  something copied since; and it cannot mark the copy to skip clipboard
  history.
- `tep` can do it properly: after about 30 s, read the clipboard back and
  clear it only if it still holds the password (a short-lived background
  process outlives the command), and mark the copy to skip history where
  the platform's tool supports it.
- Neither can remove a copy that clipboard history or sync already holds.

The recommendation when this is revisited: clear in `tep` only, as above,
and leave the web app as it is, with the reason recorded.

## EP-19 What knowing the app is worth

- **Kind:** feature
- **Area:** app
- **Source:** user
- **Added:** 2026-10-20

Not planned yet; kept here so it is not lost.

Asked for by the user on 2026-10-20, when the badges were split by attacker
knowledge (Raw: nothing; Strength: English and the usual habits; bits: this
tool exactly, session only). A fourth figure would say how much of a
password's strength rests on the tool being unknown: Strength minus the
bits for the same password, or the two side by side with the difference
named. It needs the session (the bits do), so it would show beside the bits
figure, never be saved, and never feed a score.

## EP-20 Strength below a card's bits

- **Kind:** feature
- **Area:** core
- **Source:** audit
- **Added:** 2026-10-22

Not planned yet; kept here so it is not lost.

Left open when audit L17 was built (2026-10-22; the figures are in
`docs/decisions.md`, Scoring). Two ways to narrow what remains, each for
the user to decide:

- **A card's bits in a shortest plan.** They ignore the length window, so
  with "shortest" on (Minimal-quick, or the Minimal target) a card can
  read well above the plan's exact figure, and Strength below the card
  (84 % of Minimal-quick cards with two made-up nouns) though never below
  the exact figure. Capping a card's bits at the plan's bits plus its swap
  bits would make the two agree; it changes the bits, not Strength, and
  the cards' bits would no longer be `scoreCold` alone.
- **Letter pairs English never uses.** Made-up nouns with a vowel
  (`cviu`, `OIFD`) still read as English letters: 16.5 % of ten-finger
  cards with two made-up nouns read below their bits. A table of the letter
  pairs English words do not contain, built from an English word list as
  `common-passwords.json` is from SecLists, flags 25 to 48 % of those nouns,
  but also 0.1 to 0.2 % of English words (`halfway`, `briefcase`,
  `pyjamas`), which would then read too high.

## EP-21 Deliberate swaps for more words

- **Kind:** feature
- **Area:** core
- **Source:** idea
- **Added:** 2026-11-03

Not planned yet; kept here so it is not lost.

180 of the 2,242 list words have a deliberate swap (`src/lib/ease.ts`;
the measurement is in `docs/decisions.md`, Generation). Most awkward moves
left are cross-hand reaches the model charges heavily (`l-e`, `a-p`,
`s-o`) and same-finger pairs no sound-alike spelling removes (`e-d`,
`u-n`, `b-r`). A larger table that stays readable, or a model that
rewards alternating hands, would be needed before relaxing the comfort
filter.

## EP-22 A CLI with no dependencies

- **Kind:** infrastructure
- **Area:** cli
- **Source:** idea
- **Added:** 2026-10-20

Not planned yet; kept here so it is not lost.

`tep` v1 uses `yaml`, `zod` and `@clack/prompts`, all inlined into the
bundle, so the built file needs only Node. Next, let it run from the
source with no installed packages at all: `node:readline` prompts (arrow
keys through raw mode), a hand-written check for the config schema, and a
reader and writer for the small YAML subset the config uses (maps,
scalars, comments). The spec keeps those dependencies inside `src/cli/`
so they can be swapped out without touching `src/lib`.

## EP-23 Keyboard layouts, and phones

- **Kind:** feature
- **Area:** core
- **Source:** audit
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

The typing model assumes QWERTY on a physical keyboard. Add Dvorak, Colemak,
AZERTY and QWERTZ. More distinctive is a phone keyboard model: there the cost
is not reach but switching layers (letters, numbers, symbols, Shift), so a
"typed mostly on a phone" setting would favour passwords that stay on the
letter layer and group digits and symbols together. The typing test already
reads a soft keyboard's typing from how the text changes, but difficulty is
still scored for physical keyboards, so phone results are not claimed to be
reliable; test on real Android and iOS keyboards before building a model
(left open by the 2026-10-20 audit).

## EP-24 Protect the saved list

- **Kind:** feature
- **Area:** app
- **Source:** idea
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

My list keeps passwords in localStorage in plain text, and since
2026-10-20 only on the app's own origin (`src/state/storage.ts`; on the
shared GitHub Pages origin it lives in memory for the visit). The user
decided the app will move to a domain of its own; the deploy is ready for
it (`PAGES_DOMAIN`, see `docs/SETUP.md`). Beyond that: offer to encrypt the list
with a passphrase (WebCrypto: PBKDF2 or Argon2 to AES-GCM), or a "hints
only" mode that keeps the sentence and drops the password. Scoring is
unaffected either way: it already needs only the password and hint.

A custom domain on GitHub Pages still sends no headers. Once the app is on
a host that does, send `Content-Security-Policy: frame-ancestors 'none'`
(the rest of the policy may move into the header with it): framing is then
refused before any script runs, which the meta tag cannot do, and the
start-up check in `src/frameGuard.ts` can go (audit L7, 2026-10-22;
`docs/decisions.md`, "Build and deploy").

## EP-25 A worker again, once everything works without one

- **Kind:** infrastructure
- **Area:** app
- **Source:** user
- **Added:** 2026-10-21

Not planned yet; kept here so it is not lost.

Asked for by the user on 2026-10-21, when the audit's bet was taken: the
engine is bounded first and the worker removed on that measurement
(`docs/decisions.md`, "Generation"; audit H1 and H2). Once the
app runs without one and the real stall on a phone is known, consider
putting a worker back, and only if there is a reason the measurement
gives: the worst permitted batch stalls a slow phone for longer than a
user tolerates, or a feature needs work that cannot be bounded (a Stop
button, a batch the user can watch grow). If it comes back, it comes back
without the faults the audit found: the worker says when it is ready and
a slow or dead worker settles the request with an error and is replaced,
never run inline for the rest of the session (H1's withdrawn first spec
had that design); caches keyed by content, not array identity, so a
structured clone still hits (L2); no replacement of a busy worker that
re-ranks every pool (L3); one copy of the common-password list across the
chunks (L10).

## EP-26 Recall practice

- **Kind:** feature
- **Area:** app
- **Source:** idea
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

The typing test measures typing, not memory. A spaced-repetition drill would
show the hint, ask for the password, and schedule the next try further out
after each success (a day, three days, a week), all stored locally. It aims
at the real failure: forgetting the password, not mistyping it.

## EP-27 Offline and installable

- **Kind:** feature
- **Area:** app
- **Source:** idea
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

Everything already runs in the browser. A service worker and manifest make it
installable and usable offline, which turns "never sent anywhere" from a
promise into something a user can check by switching the network off.

## EP-28 Browser extension

- **Kind:** feature
- **Area:** app
- **Source:** idea
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

Read a site's rules from the `passwordrules` attribute or Apple's public
password-rules quirks list, suggest a password that fits, and fill it in.
Cold scoring already depends only on the password and hint, so the engine
needs no changes to run there.

## EP-29 Other languages

- **Kind:** feature
- **Area:** core
- **Source:** idea
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

Word lists in other languages, paired with their keyboard layouts (Spanish
on Spanish QWERTY, German on QWERTZ). The grammar, comfort model and padding
all assume English today, so this is real work, but it would show the design
generalises.

The catalogue (`src/catalog/`, EP-M2.1, shipped 2026-12-17) is the groundwork:
the word lists, grammar, swaps, keyboard layout, rules-text vocabulary and every
message are data there, so a language is a new folder of the same files
(`languages/<code>/`, and `layouts/<id>/` for its keyboard), plus language hooks
where its algorithms differ from English (`src/catalog/README.md`). What is left
is the language's data and a way to pick it (a picker, a `--language` flag).

## EP-30 Master password mode

- **Kind:** feature
- **Area:** app
- **Source:** idea
- **Added:** 2026-10-15

Not planned yet; kept here so it is not lost.

A separate flow for the one password typed every day (a password manager's,
a laptop's): longer sentences, 70 bits or more, and recall practice built in,
since this is the password people actually forget.

## EP-31 Keep splitting the large modules

- **Kind:** infrastructure
- **Area:** core
- **Source:** audit
- **Added:** 2026-10-20

Still open from the 2026-10-20 follow-up audit, whose decisions are in
`docs/decisions.md`.

Keep splitting the large modules (`generate.ts`, `score.ts`,
`fromSentence.ts`, `ruleText.ts`) a responsibility at a time. (`checks.ts`
was split out first, then joined `validation.ts` on 2026-12-17 with the
other small modules: see `docs/decisions.md`.) The one engine (2026-12-01) split `generate.ts` into
drawing and `fromSentence.ts` into fitting, with `engine.ts` joining
them.

## EP-32 Say why the sentence box is empty when the die finds nothing

- **Kind:** bug
- **Area:** app
- **Source:** audit
- **Added:** 2026-12-17

When the die finds no sentence that fits, the sentence box is left empty with no label, yet the alert still says "the sentence makes N characters". Say plainly that nothing fitted, and drop the character count. (Review item 28, low.)

## EP-33 Clear the paste-rules status after Discard

- **Kind:** bug
- **Area:** app
- **Source:** audit
- **Added:** 2026-12-17

After Discard, the paste-rules box still says "Filled in: …". After a refused paste followed by "Fill in", the status still says "Not pasted…". Both should reset. (Review item 29; the other half of the item is fixed.)

## EP-34 Let a second symbol replace the first in the separator box

- **Kind:** bug
- **Area:** app
- **Source:** audit
- **Added:** 2026-12-17

The separator symbol box has `maxLength=1`, so its handler's "take the last character typed" path never runs: you cannot type a second symbol over the first. Drop the limit and keep the last character, or remove the dead path. (Review item 31, low.)

## EP-35 Make the first Discard click work while a number field is focused

- **Kind:** bug
- **Area:** app
- **Source:** audit
- **Added:** 2026-12-17

When a number field holding a typed value has focus, the first synthetic click on Discard does nothing, because the field's blur commit runs first. (Review item 33, low.)

## EP-36 Give a site preset the right length advice in the wizard

- **Kind:** bug
- **Area:** cli
- **Source:** audit
- **Added:** 2026-12-17

For a site preset, the wizard's strength warning offers "A maximum length of 22 would reach it", while `tep g` says the maximum is the site's own rule. The wizard should follow `tep g`. (Review item 16, low.)

## EP-37 Bound what loads from storage

- **Kind:** bug
- **Area:** app
- **Source:** audit
- **Added:** 2026-12-17

Some stored data has no size limit when it loads. A list of 1,000 entries makes a reload take 3.5 s, and 5,000 take 21 s. A zxcvbn reading's `crackTime` string of 1 MB is kept as it is. A saved config with tens of thousands of custom swaps was slow before the check became linear; measure it again. Every case needs hand-edited storage, or another script on the same origin. Fix: cap the list length and the length of each reading string, and drop anything longer. (Fixes review F3, low.)

## EP-38 Give deeply nested YAML a worded error

- **Kind:** bug
- **Area:** cli
- **Source:** audit
- **Added:** 2026-12-17

A deeply nested config exits with code 4 and points to the right line, but its message is the engine's own "Maximum call stack size exceeded". Catch it and say the file is nested too deeply.

## EP-39 Match the order in help's `--sort` description to its value list

- **Kind:** bug
- **Area:** cli
- **Source:** audit
- **Added:** 2026-12-17

The description lists difficulty first, while the value list `<memorability|difficulty|strength>` puts memorability first. The docs now follow the value list. Several tests pin the help text, so update them in the same change.

## EP-40 Treat a separator symbol as a separator in the hint's text reading

- **Kind:** bug
- **Area:** core
- **Source:** audit
- **Added:** 2026-12-17

`inferredHint` still reads `E$S$S` as "esssss", so its bits come out lower (16.3, against 19.4 with `;`). Strength already treats a symbol typed twice as a separator. Using that rule here changed 4,045 of 15,956 password and hint pairs (EP-M2.1's golden master, since retired), in both directions, so decide this as a scoring change and record it in `docs/decisions.md`.

## EP-41 Name the re-exports of `generate.ts`

- **Kind:** infrastructure
- **Area:** core
- **Source:** audit
- **Added:** 2026-12-17

`src/lib/generate.ts` still has `export * from './validation'`. Name the exports, as `src/cli/fields.ts` now does, so the public surface stays deliberate.

## EP-X-kmxs5nj A copied password stays on the clipboard

- **Kind:** bug
- **Area:** app
- **Source:** issues
- **Added:** 2026-10-22
- **Workaround:** copy something else, or clear the clipboard by hand, after pasting the password.

Neither the Copy buttons nor `tep --copy` clears the clipboard (accepted 2026-10-22, audit L16), so the password stays
there until something replaces it: clipboard history and sync can keep it, any program can read it, and it can be
pasted by mistake later. `docs/decisions.md`, "Input and persistence", has why the web app cannot clear it reliably.

What would fix it: EP-18

Its area was given as: app, cli

## EP-X-wedtexk My list is not kept on the shared GitHub Pages address

- **Kind:** bug
- **Area:** app
- **Source:** issues
- **Added:** 2026-10-20
- **Workaround:** run the app on its own origin (`pnpm dev`, or a deploy with `PAGES_DOMAIN` set), where the list is stored.

`salientform.github.io` is an origin the organisation's other Pages sites share, so there the app keeps My list and
the current batch in memory for the visit only (`src/state/storage.ts`). On its own origin the list is kept in
localStorage in plain text.

What would fix it: the app's own domain (`PAGES_DOMAIN`, `docs/SETUP.md`, "Deploy"), then EP-24

## EP-X-5e5z91z Framing is refused by a script, not a header

- **Kind:** bug
- **Area:** app
- **Source:** issues
- **Added:** 2026-10-22

GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag, which cannot refuse
framing. The built app, put in a frame, mounts nothing and shows a notice with a link instead (`src/frameGuard.ts`,
audit L7); a host that sends `frame-ancestors 'none'` would refuse it before any script runs.

What would fix it: EP-24

## EP-X-sjn4faf Difficulty is scored for a physical QWERTY keyboard only

- **Kind:** bug
- **Area:** core
- **Source:** issues
- **Added:** 2026-10-20
- **Workaround:** read Difficulty as a desktop QWERTY figure; on another layout or a phone it does not apply.

The typing model assumes QWERTY on a physical keyboard. The typing test reads a soft keyboard's typing, but Difficulty
is not claimed to be reliable for phones, nor for Dvorak, Colemak, AZERTY or QWERTZ.

What would fix it: EP-23

## EP-X-vnk1h50 Strength can read below a card's bits

- **Kind:** bug
- **Area:** core
- **Source:** issues
- **Added:** 2026-10-22

Strength is worked out from the password alone and the bits from this tool exactly, so the two can disagree: with
Shortest on, a card's bits ignore the length window and can read well above the plan's exact figure, and made-up nouns
with a vowel still read as English letters (16.5 % of ten-finger cards with two made-up nouns read below their bits).
The figures are in `docs/decisions.md`, Scoring.

What would fix it: EP-20
