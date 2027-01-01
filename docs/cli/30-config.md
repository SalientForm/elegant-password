---
title: Config
order: 30
summary: tep config writes a config file through a few questions; the file can also be written by hand.
command: tep config
---

```sh
tep config [file]    # writes ./tep.yml, or the file named
```

## The wizard

`tep config` asks the questions that make a config file: the typing mode, the site's rules (a preset, pasted wording, or
each rule), the options and the output. Then it shows every answer with a line number: pick a line to change it, `s` to
save, `q` to quit without saving. An existing file is loaded first, so its answers are the starting point.

- Each question offers only what fits the answers before it. A choice that would contradict an earlier answer is shown
  but cannot be picked, with the answer that rules it out; one no sentence can be drawn for is offered with a warning.
- Settings that cannot make passwords are shown on the review by line, with the single changes that would fix them, and
  the file is not saved until one is made.
- A pasted rule the wizard cannot keep is named as it is dropped and listed on the review.
- **Esc means back**: from a line back to the review with the line unchanged, and out of the review without saving.
  Ctrl+C always stops, writing nothing.
- It needs a terminal: with stdin not a terminal it stops (exit 2) and points at writing the file by hand.

Then `tep g -c <file>` uses it, or plain `tep g` when the file is `./tep.yml` in the current directory.

## The file

The file is YAML. Every key is optional except `version`, and the keys are `tep g`'s flags without their dashes (see
[Generate](20-generate.md)):

| Key | Holds |
| --- | --- |
| `version` | `2`, required. |
| `app-mode` | `sentences`. |
| `typing-mode` | `two-finger`, `ten-finger`, `one-handed` or `quick`. |
| `site` | A site preset: `typical-site`, `no-spaces`, `no-symbols`, `short-max-16`, `8-20-few-symbols`, `nist-passphrase`. |
| `rules` | The site's rules by name (`min-length`, `max-length`, `symbols`, …), over the site preset. |
| `options` | `preset` (the typing mode's own options as they are), or a map of options (`strength`, `comfort`, …) over the preset. |
| `sentence` | The sentence-fitting options (`shrink`, `padding`, …). |
| `output` | `count` and `sort`. |

```yaml
version: 2
typing-mode: two-finger
site: typical-site
rules:
  symbols: "!@#$%"      # symbols are quoted, as YAML gives many a meaning
options:
  strength: everyday
sentence:
  shrink: vowels
output:
  count: 3
  sort: strength
```

A version 1 file, which names the typing mode `mode`, still reads; `tep config` writes version 2.

## Errors in a file

A file that cannot be read, does not exist (when named by `tep g -c`), is a directory, is far too large, or is not a valid
config is exit 4. An invalid file lists every problem with its line number and the line quoted (a very long line cut
short), and every message about a setting names the file and line it came from (`tep.yml line 7 (rules.max-length)`).

The values are plain YAML: text, numbers, `true` or `false`, lists and maps of keys. Anchors and aliases, and tags for
other kinds of value (`!!set`, `!!omap`), are errors. A file is read as YAML 1.2 even when it says `%YAML 1.1`:
`yes`, `on` and `no` are text, not `true` or `false`, and `024` is 24.
