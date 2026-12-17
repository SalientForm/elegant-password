// The bundled catalogue's base: the files every front end reads from its
// first page, imported statically so they load with the code that reads
// them. The domains are given by each front end's source (bundled.ts,
// web.ts, complete.ts).

import grammar from './languages/en/grammar.json';
import language from './languages/en/language.json';
import coreMessages from './languages/en/messages/core.json';
import swaps from './languages/en/swaps.json';
import words from './languages/en/words.json';
import layout from './layouts/us-qwerty/layout.json';
import typing from './layouts/us-qwerty/typing.json';
import type { CatalogParts } from './load';
import limits from './shared/limits.json';
import measures from './shared/measures.json';
import presets from './shared/presets.json';
import scoring from './shared/scoring.json';

/** The base's files: the shared part, us-qwerty, and English with the core's messages. */
export const BASE_PARTS: CatalogParts = {
  shared: { folder: 'shared', files: { limits, presets, scoring, measures } },
  layout: { folder: 'layouts/us-qwerty', files: { layout, typing } },
  language: { folder: 'languages/en', files: { language, words, grammar, swaps, messages: { core: coreMessages } } },
};
