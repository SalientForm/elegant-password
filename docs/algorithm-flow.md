# Algorithm flow: from site rules to a password

How Elegant Passwords turns a set of requirements into a password, where each
criterion is enforced, and how a password is scored afterwards. The code is
the source of truth; this is the map. The figures, lists and tables it
quotes are data in the catalogue, `src/catalog/` (its README says what each
file holds), each pointed to where it is used. Generic criteria (anything of the form
"at least N of class X", or "between A and B long") are handled by one
mechanism each. Specific criteria (the separator, pinky stretches, initials,
two-letter words, made-up nouns, glue, deliberate and random swaps) each have
their own step.

## 1. The criteria

| Criterion | Kind | Where it is enforced |
| --- | --- | --- |
| Length between min and max | generic (range) | Drawing: the length model counts only word sequences whose letters plus separators and closing marks fit (the nearest sentence when none does). Fitting, for every sentence, compresses to the target, limits swaps to the length window, pads a sentence under the minimum (section 3) and refuses anything still outside the range. |
| At least N uppercase letters | generic (class count) | Planning never picks a shape with fewer letters than N; swaps keep at least N letters; fitting capitalises one letter (N = 1) or whole words (N ≥ 2), starting at the first ordinary word, like a sentence, before the swaps, which match lowercase letters only, so the capital is always a word's first character; with Shift reach on, the words one hand can capitalise come first and the rest follow, so the rule is met either way. Capital initials and ALL-CAPS made-up nouns count first. A suggestion that fails any check is dropped, never shown. |
| At least N digits | generic (class count) | A drawn sentence's number has N digits. Otherwise half the time digit swaps first (`e→3`, `for→4`), then a comfortable number of the missing digits goes in front or at the end, at random, and into the hint there. |
| At least N symbols | generic (class count) | Symbol separators count; the shortfall is symbol swaps (a random number of them up to three) or a closing symbol drawn at random for each password from the allowed comfortable set (never that password's separator), repeated. |
| Only these symbols, spaces or not | generic (alphabet) | Every symbol the tool picks on its own (separator, closing mark, swap output) is filtered by the allowed set; closing marks and swap outputs are never the separator character, since a password never starts or ends with its separator (shapes that would need such marks are skipped; when no shape is left, the request is refused and the separator named). A separator chosen by hand must be allowed: the form will not submit one that is not (section 1a). |
| Separator | specific | Automatic (the default) → one symbol drawn at random for each password, the same in every gap, from the allowed symbols that are comfortable to type and do not read as a vowel (never `@ ! \|`; 10 under the default rules), else a space if allowed, else none; never a problem, whatever the rules. The draw adds log2 of the choices to the plan's bits and each card's, once per password (3.3 bits at the defaults; 0 with one choice). Space, None and a chosen separator draw nothing; a chosen one is honoured even if it is a stretch. |
| Avoid pinky stretches | specific | Symbols more than one key from a pinky's home are removed from the set the tool may pick from (swap outputs, closing marks, the symbols Automatic draws from). If every allowed symbol is a stretch, one is used and a warning says so. |
| Keep Shift within reach | specific | Shifted symbols more than 4 keys from both Shift keys (`$ % ^ & * (`) are removed from the same set; the opening capital goes to a word whose first letter capitalises in reach (not T G B Y H N U J I) when the sentence has one, else a warning says so. If every allowed symbol is out of reach, one is used and a warning says so. |
| Typing comfort | specific | Each word pool (and the number pool) is ranked by typing cost and cut to the easiest 40 / 70 / 100 % (`comfortShares` in `src/catalog/shared/presets.json`). With deliberate swaps on, words are ranked as typed with their swap. |
| Deliberate swaps (typing ease) | specific | On by default. A whole word with a same-finger jump or a reach of 6+ key widths is typed with one fixed sound-alike misspelling that removes it (`wise` → `wyse`: the `ease` set of `src/catalog/languages/en/swaps.json`, applied by `ease.ts`). A fixed function of the word: 0 bits. Planning counts words at their typed length with unchanged pool sizes; letters only, so the separator and symbol rules never meet it; fitting swaps the words still whole unless that leaves too few letters for the uppercase rule. |
| Target bits | specific | Among templates that reach the target, the shortest expected length wins; otherwise the strongest, with a warning. A warning also says when no fitted password reaches the target, for a drawn sentence or the user's own, and each card below it is marked. |
| Shortest that meets the target | specific | Before the choice, each template's length windows are cut, together, to the fewest characters at which its count reaches 2^target (one length when the first that fits already does; left alone when no cut reaches it). Bits are exact over the cut set. Fitting then compresses each password toward the shortest whose figure still reaches the target, for every sentence, kept or typed; a compress-toward length wins over it, and a sentence padded up to the minimum is not shortened first. |
| Number | specific | Drawn: placed in front of a random noun phrase; the position is counted as bits. A sentence with no number gets one in front when a leading number is asked for or a digit is required, in the hint too. |
| Capital initials | specific | Fitting turns N random words into one capital letter, keeping enough letters for the uppercase rule. Drawing counts them at fixed-priority positions (the slot's pool becomes its distinct initials) so the sentence is long enough. Never swapped. |
| Two-letter words | specific | Fitting types N random words of four or more letters as first letter + last consonant, the hint keeping the word. Drawing counts them at fixed-priority positions (pool becomes distinct pairs). Never swapped. |
| Made-up nouns | specific | Drawn: the first N noun slots draw from the key-roll words (all lowercase or ALL CAPS). A sentence with fewer: nouns on the list become them, in the hint too, with a warning when there are too few. Never shrunk, swapped or recased. |
| Glue | specific | The number and small-word initials attach to the next word without a separator; the separator count drops accordingly. |
| Swaps (twists) | specific | The minimum N, or half the time N + 1 (never above 3, `maxTwists` in `src/catalog/shared/limits.json`), drawn from the built-in sets of `src/catalog/languages/en/swaps.json` and the user's own, where the letters allow, placed uniformly among every distinct outcome inside the length and letter limits, on the words as typed (deliberate swaps included); fewer with a warning when they do not. |
| Count | generic | Each suggestion is fitted afresh from the batch's one sentence; a repeat is dropped. |

## 1a. Rules that contradict each other

One pure function, `ruleProblems` (`src/lib/validation.ts`), lists every
contradiction in a set of requirements. The form shows each one beside the
fields it names, Submit, Enter and Refresh are refused while there is any,
stored settings are repaired with it on load, and the engine's `validate`
throws its first, so no password is ever made from a contradiction.

| Contradiction | How it is reached | What happens |
| --- | --- | --- |
| Minimum above the maximum | Typing either length | Shown under Length; Submit blocked. Pasted rules move the bound the text did not state, and say so. |
| A length, count or range out of bounds (lengths 1-128, counts 0-8 / 0-4 / 0-8, target 0-256 bits, initials, two-letter words, made-up nouns and swaps 0-3, 1-20 suggestions: `src/catalog/shared/limits.json`) | Stored settings, or a tampered store; the number fields clamp | Shown under the field's fieldset; Submit blocked. Stored: reset to the default, named in a warning. |
| Required uppercase + digits + symbols more than the maximum | Raising the counts or lowering the maximum | Shown under Length, every count marked; Submit blocked. Pasted rules lower the counts the text did not state, largest first, or raise an unstated maximum. |
| Symbols required, no keyboard symbol allowed | Emptying the symbols field, or filling it with letters or symbols off the keyboard | Shown under Site allows, the count marked; Submit blocked. Pasted rules bring back the default symbols (or drop the count the text did not set). |
| Chosen separator not allowed, spaces chosen with spaces ruled out, a letter or digit, two characters, off the keyboard | Changing the allowed symbols or Spaces after choosing; typing it | Shown under the separator; Submit blocked. A preset or pasted rules set it to Automatic and say so; Space cannot be picked while spaces are not allowed. Stored: back to Automatic. |
| Symbols that are only reachable through the separator, too many to fit | Allowing only the separator's symbol and requiring many | Not a contradiction for drawing: shapes short of separators are skipped, and when none is left the nearest sentence is drawn. Fitting names the separator when no state of the sentence can meet the symbol rule. |
| No drawn sentence fits the length range; too few letters for the uppercase rule | A narrow range (a drawn sentence needs about 13-15 characters) | Not a contradiction: found by planning, the nearest sentence is drawn and fitted, with a warning. Only when fitting fails too is there an error in place of the suggestions. |
| Length tag symbol not allowed | Rules without `% $ #` (or `@` for the factor tag) | Not a contradiction: padding goes untagged, and the form says so. |
| Custom or built-in swap whose output is not allowed | Narrowing the symbols | Not a contradiction: the swap is skipped (struck through, with the reason), with a warning if none is left. |
| Compress-toward target outside the length range | Fitting options | Not a contradiction: clamped into the range. |

## 1b. Pasted rules: a choice of kinds

The criteria above are per-class minimums, so a site's "at least 3 of the
following 4: uppercase, lowercase, numbers, symbols" has no field of its
own. `parseRuleText` (`src/lib/ruleText.ts`, its words and patterns in
`src/catalog/languages/en/rule-text.json`) keeps it as minimums: it
requires that many of the kinds listed, set to 1 (or the kind's own count,
"2 digits"), and leaves the others as the form had them, so every password
meets the site's rule. The kinds are chosen from the text alone, so the
web preview and `tep` agree:

1. letters, when listed: every password has them, so they set nothing;
2. kinds the text requires anyway, or an earlier choice kept;
3. then the cheapest to type: a lowercase letter, an uppercase letter, a
   digit, a symbol.

A kind the text rules out ("no special characters", "letters and numbers
only") is never chosen. A choice is read from a count of kinds ("3 of",
"3 out of 4", "any 2 of", "3 character types") with the kinds after it in
the clause, or on the lines under it (a bulleted or numbered list, ending
at the first line naming no kind, or at the stated total); with no list
and a class word, the usual four. Kinds joined by "or" ("a number or a
symbol", "numbers and/or symbols") are a choice of one. "One of each" is
all of them, and a count over one kind ("one of !@#$%", "2 of the
following special characters") is a count of that kind. A choice it
cannot keep (fewer kinds recognised than asked, too few left after the
text's own exclusions, an unnamed count other than four) is named in
`unsupported` and nothing of it is applied. A text past
`maxRulesTextLength` (2,000 characters, `src/catalog/shared/limits.json`) is
not read at all.

## 2. Drawing a sentence (Generated)

Drawing only supplies a sentence; every password is made from it by fitting
(section 3), the one engine every sentence goes through. The templates are
built from the grammar's clauses and word pools
(`src/catalog/languages/en/grammar.json` and `words.json`).

```mermaid
flowchart TD
  A[Requirements] --> B[validate: ruleProblems, section 1a]
  B --> C[separators Automatic draws from, and the closing mark\nallowed set ∩ comfortable set\n(pinky rule, Shift reach)]
  C --> D{for each template × number placement}
  D --> E[shape: initials, two-letter, made-up, glue positions]
  E --> F[overhead = separators + closing marks\nletters must fit min−overhead … max−overhead]
  F --> G{enough letters\nfor the uppercase rule?}
  G -- no --> D
  G -- yes --> H[LengthModel: count sequences by total letters,\nwords as typed with deliberate swaps when on\nbits = log2 Σ counts + log2 separators drawn from]
  H --> H2[shortest option: cut each template's windows\nto the fewest characters that reach the target less the draw]
  H2 --> I{any plan?}
  I -- no --> I2[nearest: drop the letter and symbol counts,\nthen the shortest sentence at any length;\nwarn that it was fitted]
  I -- yes --> I3[choose plan: meets target → shortest;\nelse strongest + warning]
  I2 --> J
  I3 --> J[sample one sentence per batch: variant ∝ count,\ntotal length ∝ count, word lengths ∝ completions,\nword uniform; a whole word, as written, for each\nplanned initial or two-letter word]
  J --> K[fit it: section 3]
```

Why planning before sampling: the entropy of the draw must be known
exactly, so the set of possible sentences is counted first and the sentence
is then drawn uniformly from exactly that set. The plan counts initials and
two-letter words where the shape puts them, so the sentence is drawn long
enough for fitting to type some words short and still reach the target; the
sentence itself holds a whole word for each, drawn among those that type the
same, and fitting chooses which words to type short. A deliberate swap is a
function of its word, no two list words share a swapped spelling, and the
model counts each word at its typed length, so the count stays exact with
them on. Every separator Automatic draws from is one symbol, so it takes the
same room whichever is drawn and multiplies the count alike: the plan adds
log2 of their number once, as a separator row. The strength panel shows this count; each card's own figure is
counted from its fitted password (section 4), so it can be lower.

When no plan fits the rules (a window too short for any sentence, too few
letters for the capitals, no closing symbol for the symbol rule), this is
no failure: the nearest sentence is drawn and fitted, with a warning. Only
fitting's own failure is an error; a newly drawn sentence fitting cannot fit
is drawn again, up to 8 sentences (`maxSentenceDraws` in
`src/catalog/shared/limits.json`).

The sentence is kept until the user generates a new one ("Generate
sentence", the die beside the box), submits the box empty, or applies a new
typing mode, whose options reshape it (a custom sentence in the box stays,
and a new generated one is drawn behind it). Edited in the box, it is a
custom sentence until edited back to the drawn words; spacing alone does not
count as an edit. Refresh and rule changes skip drawing and fit the kept
sentence again under the new rules, whatever they are. A kept sentence must
be one the tool could have drawn (a shape it makes, every word on its slot's
list); one that is not is refused, and on load it is dropped and a new one
drawn.

## 3. Fitting (every sentence)

The sentence in the box, drawn (section 2) or the user's own (typed, or the
generated one edited; the app labels it Custom), is fitted with the options
in the "Fitting the sentence" card; `tep g --sentence` takes the same path.

```mermaid
flowchart TD
  A[Sentence] --> B[typed: normalise: strip accents, lowercase,\nremove apostrophes, split on non a-z0-9;\ndrawn: its words, with their parts of speech]
  B --> B2[once per batch: a leading number first when asked for\nor a digit is required, and there is none; nouns on the list → made-up nouns\nuntil there are as many as asked; both in the hint]
  B2 --> C[tokens: word / number / small word / made-up noun]
  C --> D[small words → capital initials;\nN random words → initials;\nN random words of 4+ letters → two letters;\nall keep enough letters for the uppercase rule]
  D --> E[shrink long words: drop vowels or first + last]
  E --> F[compression ladder: one small change per step\nvowels → interior letters → long numbers → drop small words\n→ longest word to initial → drop shortest piece]
  F --> G[binary search the ladder for the least-compressed\nstate whose finished password fits the target\nand keeps every rule]
  G --> H[finish a state, under the separator this attempt drew:\ndeliberate swaps on whole words;\ncapitalise the first word that can take it;\ndigits by swaps or a number in front or at the end;\nsymbols by separators, some swaps, a closing symbol drawn per password;\nrandom swaps in the length window; glue and join]
  H --> I{fits min…target?}
  I -- too long even when fully compressed --> J[explain: use fewer words or raise the maximum]
  I -- too short at the start --> K[back off: keep long words whole,\nthen fewer two-letter words, then fewer random initials;\nout of work: straight to every word whole]
  K -- still short --> P[pad, planned once:\nword if > 3 short → repeated digit/symbol\n→ digit run → closing marks → length tag last\n%N = whole length, @N divides the length before it]
  P --> L
  I -- yes --> S{Shortest on, no compress-toward length,\nnot padded?}
  S -- yes --> S2[binary search further down the ladder for the\nmost compressed state whose figure still reaches the target]
  S2 --> L
  S -- no --> L[cold score from password + sentence]
```

Every card in a batch is fitted from the same sentence, so reordering the
cards never changes it; the cards differ in which words are typed short,
their separator (when Automatic draws from several: once per password,
before anything else about it, and counted in its bits), their swaps and
their closing symbol, drawn at random for each password for variety (the
closing symbol counts no bits). Swaps, closing marks, padding's `!` and the
length tag never use the password's own separator. A draw that repeats a password
already in the batch is dropped, so a sentence with little to vary gives
fewer cards. Messages say "your sentence" for the user's own and "the
sentence" for a drawn one.

Fitting a batch is bounded by work, counted and never timed (`fitBudget` in
`src/catalog/shared/limits.json`, 4,000,000 units: two per token of the state for a
compression step, one for a rung walked, and 64, three per character and 24
per token for a state finished; about a second on a desktop, a hundred
times what an ordinary batch spends). The steps from a state depend on the
state alone, so the ladders of one batch share every state they have in
common. What reaches the budget is a long sentence under rules no state of
it meets, where backing off searches again for every count of initials, of
two-letter words and of words kept whole, in every attempt: the attempt in
hand then goes straight to the last step of backing off (every word whole),
no other attempt is made, and the batch ends with the passwords it has or
with that attempt's problem.

Padding is arithmetic, not trial: a total tag's number is the one N with
N = length + 1 + digits(N), so 47 characters get `%50` and 48 get `%51`;
a factor tag picks the smallest divisor of the length to its left. The
filler before the tag is sized to land exactly on the minimum.

The ladder is monotone: every step shortens the bare text, so the first
state that fits is found with log₂(states) finishes instead of one per
state. Each state is finished once; the result is reused. No step takes
the letters the uppercase rule needs, but a state can still break a rule
by being compressed: with the separator the only symbol allowed, a state
that dropped words has fewer separators than the symbol rule needs. The
search steers by such a state's length all the same, and the pick passes
over it to the nearest state that keeps every rule: the least compressed
that fits the target, else the most compressed over it but within the
maximum. A sentence is refused only when no state keeps every rule.

## 4. Scoring a password cold

Two scores come from the password alone, one from the password and its
hint, and one figure from the password, the hint and the session. Nothing
else goes in: no count, no history. The scores are the same everywhere a
password appears (a card, the saved list, a year later); the session's
figure is shown only in the session.

| Figure | The attacker knows | From | Where |
| --- | --- | --- | --- |
| Raw | nothing | the password (`strength.ts`): characters × log2 of the alphabet the classes present make; a repeated character once | badge |
| Strength | English and the usual habits, not this tool | the password (`strength.ts`, its figures in `src/catalog/shared/scoring.json`): letters as English-like text at 2.3 bits each, a repeated letter once, one bit for a capital in a run; a run of 2+ letters with no vowel (a e i o u y) as consonants, one pick of 20 each with a walk of 3+ one pick of 1,000, at most an English word with one letter changed, unless beside a digit, `@ ! \|` or a symbol typed once between letters (a swapped-out vowel); digits by their digits, a memorable run one pick; each distinct symbol one pick; a block typed again once (+ log2 of the times); a keyboard or alphabet walk of 4+ letters one pick of 1,000; a password exactly on the 10,001 most common passwords (`src/catalog/languages/en/common-passwords.json`, read by `common.ts`) log2 of its place, and not allowed; no other lists, no table, no hint | badge, sorts "Strength" order |
| Difficulty | — | the password and its memory load (hint words + random swaps; `difficulty.ts`), for the chosen typing mode, by its rubric (`src/catalog/shared/scoring.json`) and keyboard (`src/catalog/layouts/us-qwerty/`) | badge |
| Memorability | — | the password and its hint (`score.ts`; its weights in `src/catalog/shared/scoring.json`) | badge |
| Bits | this tool exactly, and the swaps in force in this session | the password, the hint and the session's swap list (`score.ts`, below), plus Automatic's separator draw (log2 of its choices under the session's rules) | dim beside a card's badges, the bits panel, `tep g` |
| zxcvbn | (not a score) the zxcvbn library's second opinion | the password: zxcvbn 4.4.2's crack time at 10^4 guesses/s, read as very weak / weak / good / strong (`zxcvbnReading.ts`, `state/zxcvbnCheck.ts`; the bands in `src/catalog/shared/scoring.json`), worked out in the browser | the fourth badge everywhere; saved with a My list entry |

The Strength badge is green from 50 bits, yellow from 40 and red below
(the bands in `src/catalog/shared/scoring.json`),
judged on the figure as shown, and its tip names the band: high, fair or
low. The presets are targets for the bits and never describe Strength.
Strength assumes less than the bits, and reads below a card's bits only
where the bits price a short string as one pick of a list that also holds
long ones (a made-up noun, a number), count a swap by where it landed
when it leaves the text as long, or ignore a shortest plan's length
window, or count Automatic's separator draw, which Strength reads as one
pick of 32 symbols as it always has; never below the plan's exact figure
less the draw in a shortest plan (figures in `docs/decisions.md`, Scoring).

```mermaid
flowchart TD
  A[password + hint] --> B[normalise the hint into words]
  B --> C[align each word in the password:\nwhole, deliberately swapped, shortened, initial, number,\nor randomly swapped spelling from the built-in table, deliberate winning a tie;\nfailing those, any spelling within a few single-character edits, each edit one step;\nelse further along the run of symbols that follows]
  C --> C2[a match with a symbol at its edge is also read without it\n(the separator, not a swap) when that reads more of the password;\nrepeated digits or symbols count as the\nsame word; a length tag's digits are a number word]
  C2 --> D{hint matches a\nsentence template?\na number of five digits or more\nis never the tool's}
  D -- yes --> E[most restrictive comfort level whose pools\ncontain every word, pools ranked as written or as typed,\nfewer bits kept → pool sizes →\nsentence bits = Σ log2 sizes + number position]
  D -- no --> F[each word from its text: a list pick,\n2.3 bits a letter, or its digits]
  E --> I[+ log2 C(eligible words, initials):\nfitting draws which words become initials]
  F --> I
  I --> G[swap bits = log2 of the distinct outcomes\nfor exactly the random swaps found,\nover the session's swap list;\ndeliberate swaps 0 bits]
  G --> H[bits, capped at the password's own text reading,\nthen + the separator's draw;\ndifficulty rubric on the password,\nmemory load = words + random swaps;\nmemorability: deliberate swaps cost nothing]
```

Finding the hint's words never looks at the session: the fixed shortening
rules, the built-in table, and failing those a spelling within a few edits
(up to three for a word of ten letters or fewer, never more than a third of
its letters), so a word reached through a custom swap is the word, one step
away, not a dropped word. Only the bits see the session's list, when they
count where the swaps could have landed (one custom swap makes the count
run over 65 mappings, not 64).

The count, like the draw it mirrors, writes out one word's swapped spellings
only within a fixed budget (`spellingBudget` in `src/catalog/shared/limits.json`: spellings ×
the word's letters, 524,288 characters). A word past it takes one swap fewer
until it fits: three swaps on any word up to some 20 letters, two up to some
40, one beyond, none on a word of several hundred swap letters. What is left
out are the placements with more swaps on that one word, in the draw and in
the count alike, so the bits stay exact for what the tool can draw and are
never above what no limit would give, and the work for one password or one
batch is bounded whatever the text.

What the bits deliberately leave out: the length limits (not knowable cold,
so a card's figure can sit above the plan's exact figure), whether
deliberate swaps were on (both comfort rankings are tried and the lower
figure kept), and any selection bias. A deliberate swap is recognised from
the hint but not charged: it comes with its word by one fixed rule, so it
adds no memory load, costs no memorability, and the swapped word counts as
kept whole. Recognising it still matters, or it would read as a random swap
and be charged as one. Choosing a favourite among suggestions, or rolling
again until one is liked, is a bias the figures do not discount; the bits
panel says so in one sentence.

## 5. When the flow runs

Edits are a draft. Picking a typing mode (Mode, in the Presets card) is one too: it
fills in the mode's options (`src/lib/modeProfiles.ts`; strength, comfort
and style, never the site's rules) in the draft, previews the mode's
difficulty at once, and is applied with them. The generator reads the
options, never the mode. The flow above runs when the draft is applied (the
floating "Submit changes" bar, Ctrl+Enter, "Refresh", which applies and
rolls new versions of the same sentence, or "Generate sentence", which
applies and draws a new one), and once on load if the stored batch was not made from the
applied inputs. A draft with a contradiction (section 1a) cannot be
applied, so the applied inputs never hold one. Applied inputs are
persisted; drafts are not.

## 6. Guarantees that tests hold

- Every generated password passes every check across random requirement
  combinations (`generate.test.ts`), including uppercase rules with
  initials, two-letter words and letter-removing swaps.
- Every drawn sentence is one the tool could have drawn, and a stored one
  that is not is dropped, never built (`generate.test.ts`,
  `sessionStore.test.ts`).
- Every contradiction is found, named and blocked; Automatic only ever
  draws a separator the rules allow, once per password, and adds exactly
  log2 of its choices (`validation.test.ts`); presets and pasted rules never
  leave a contradiction the text did not state; stored contradictions load
  repaired (`validation.test.ts`, `sitePresets.test.ts`,
  `ruleText.test.ts`, `configStore.settings.test.ts`).
- A pasted choice of N kinds is kept as exactly N named kinds, never all
  of them, and every password then meets it (`ruleText.test.ts`, the
  smoke suite).
- Any sentence with a letter reduces to 12 characters that pass every rule
  (`reduceTo12.test.ts`).
- Swap counts are exact and sampling is uniform; a word never vanishes;
  enough letters always remain (`twists.test.ts`).
- Cold scores are pure, serialisable, and agree with what the cards show
  (`score.test.ts`, `generate.test.ts`).
- Strength is never below the plan's exact figure less the separator's
  draw in a shortest plan, in any mode, made-up nouns or not; without
  made-up nouns, outside shortest plans, it is below a card's bits less the
  draw for at most 3 % of cards and by at most 4.5 bits, and below the bits
  for at most 13 % and by at most 8; a run with no vowel never reads below its English reading
  (`strengthFloor.test.ts`, `strength.test.ts`).
- Deliberate swaps only ever remove an awkward move, keep the first letter,
  never merge two words, are recognised cold at zero bits and never read as
  random swaps, and keep the plan's count equal to a brute-force count over
  the typed lengths (`ease.test.ts`, `score.test.ts`, `generate.test.ts`).
