// tep g: settings from the defaults, the config file and the flags; every
// contradiction reported in full and nothing made from one; then the
// shared pipeline, the same calls the web app makes: inputsFor, runInputs,
// presentSuggestions.

import { existsSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { configProblems, drawProblems, warningsOf } from '../lib/consistency';
import { runInputs } from '../lib/engine';
import { fitFixes } from '../lib/fitFixes';
import { nearestWarning, shortfallWarning } from '../lib/generate';
import { inputsFor, presentSuggestions } from '../lib/pipeline';
import { sentenceProblem } from '../lib/text';
import { copyToClipboard } from './clipboard';
import { DEFAULT_CONFIG_FILE, layerOf, loadConfig } from './config';
import { CliError, EXIT, ISSUES, usageError } from './errors';
import { parseGenerateArgs } from './flags';
import { generateHelp } from './help';
import type { Io } from './io';
import { contradictionError, drawingWarning, explainWarning, FIT_FIXES_INTRO, fitFixLines, renderExplained, type Refer } from './messages';
import { COLOR, configLine, PLAIN, render, renderNotice, useColor, type Config } from './output';
import { resolve, type Layer } from './resolve';
import { limits } from '../lib/catalog';

async function readSentence(io: Io): Promise<string> {
  if (io.stdin.isTTY) {
    return (await io.prompter().secret({ message: 'Your sentence (not shown as you type)', validate: sentenceProblem })).trim();
  }
  let sentence = '';
  let whitespace = '';
  let ended = false;
  for await (const chunk of io.stdin.chunks()) {
    for (const char of chunk) {
      if (char === '\n') {
        ended ||= !!sentence;
        whitespace = '';
      } else if (char.trim() === '') {
        if (sentence && !ended && whitespace.length <= limits().maxHintLength) whitespace += char;
      } else {
        if (ended) throw usageError('--sentence - found 2 lines on stdin; it takes one sentence, on one line.');
        if (sentence.length + whitespace.length + char.length > limits().maxHintLength) {
          throw usageError(`--sentence -: the sentence on stdin exceeds ${limits().maxHintLength} characters. Use a shorter sentence.`);
        }
        sentence += whitespace + char;
        whitespace = '';
      }
    }
  }
  if (!sentence) throw usageError('--sentence - found nothing on stdin.', 'Pipe a sentence in (tep g --sentence - < sentence.txt), or run at a terminal to type it.');
  const problem = sentenceProblem(sentence);
  if (problem) throw usageError(`--sentence -: the sentence on stdin cannot be used. ${problem}`);
  return sentence;
}

export async function generateCommand(argv: string[], io: Io): Promise<number> {
  const flags = parseGenerateArgs(argv);
  if (flags.help) {
    io.stdout.write(generateHelp());
    return EXIT.ok;
  }

  // Which config file the settings come from is always said: a stray ./tep.yml changes everything quietly otherwise.
  let file: Layer | undefined;
  let config: Config = { file: null, path: null, why: '--no-config' };
  if (!flags.noConfig) {
    const path = flags.config ?? DEFAULT_CONFIG_FILE;
    const abs = resolvePath(io.cwd, path);
    if (flags.config !== undefined || existsSync(abs)) {
      file = layerOf(loadConfig(abs, path));
      config = { file: path, path: abs, why: null };
    } else config = { file: null, path: null, why: `no ${DEFAULT_CONFIG_FILE} in ${io.cwd}` };
  }

  const sentence = flags.sentence ? await readSentence(io) : undefined;
  const r = resolve(file, flags.layer, { tty: io.stdout.isTTY, ...(sentence !== undefined ? { sentence } : {}) });
  const req = r.generation.req;
  const refer: Refer = (f) => r.sources[f.name]!;

  // One check for every configuration, whatever the sentence: the rules themselves. A sentence the rules do not let
  // the tool draw is not one: the nearest is drawn and fitted, with a warning.
  const problems = configProblems(req);
  if (problems.length) throw contradictionError(problems, r);
  const own = r.generation.sentence.trim() !== '';
  const drawing = own ? [] : drawProblems(req);
  const drawn = drawing.length ? drawingWarning(drawing, r) : undefined;

  const err = useColor(io.stderr.isTTY, io.env, flags.color) ? COLOR : PLAIN;
  const say = (kind: 'warning' | 'note', lines: string[]) => {
    if (flags.quiet || !lines.length) return;
    io.stderr.write(renderNotice('tep g', kind, lines, err));
  };

  const targetWarnings = !own ? warningsOf(req).map((w) => renderExplained(explainWarning(w, req, refer))) : [];

  const outcome = runInputs(inputsFor(r.generation));
  if (!outcome.ok) {
    if (outcome.unexpected) {
      throw new CliError(EXIT.unexpected, 'something went wrong inside tep: this is a bug, not your settings.', [
        outcome.error,
        `Please report it at ${ISSUES} with the command you ran${own ? ' (but not your sentence)' : ''}.`,
      ]);
    }
    // Each way out is tried with the engine first, so a fix named makes passwords.
    const fixes = fitFixLines(fitFixes(inputsFor(r.generation)), refer);
    throw new CliError(EXIT.contradiction, own ? 'your sentence cannot be made to fit these rules, so no passwords were made:' : 'no passwords can be made from these settings:', [
      outcome.error,
      ...(fixes.length
        ? [FIT_FIXES_INTRO, ...fixes.map((l) => `  ${l}`)]
        : [own ? 'Try a longer or shorter sentence, or widen the length range (--min-length, --max-length).' : 'Widen the length range (--min-length, --max-length) or require fewer characters.']),
    ]);
  }

  // The engine's own shortfall warning says less than tep's, which names the sources and the length that would reach the target.
  const shortfall = outcome.plan && !outcome.plan.meetsTarget ? shortfallWarning(outcome.plan.bits, req) : undefined;
  // The engine's note that the nearest sentence was drawn says less than tep's, which names the rules and the fixes.
  const engineWarnings = outcome.warnings.filter((w) => w !== shortfall && !(drawn && w === nearestWarning()));
  const shown = {
    outcome,
    suggestions: presentSuggestions(outcome.suggestions, r.typingMode, r.sort),
    typingMode: r.typingMode,
    sort: r.sort,
    targetBits: req.targetBits,
    config,
    warnings: [...r.warnings, ...(drawn ? [drawn.join('\n')] : []), ...targetWarnings.map((w) => w.join('\n')), ...engineWarnings],
  };
  // --explain asks for the why of each password, which plain output (the passwords alone) cannot carry: piped, it gets the table.
  const format = flags.format ?? (io.stdout.isTTY || flags.explain ? 'table' : 'plain');
  io.stdout.write(render(format, shown, useColor(io.stdout.isTTY, io.env, flags.color) ? COLOR : PLAIN, flags.explain));

  if (format === 'plain') say('note', [configLine(config)]);
  say('note', r.notes);
  for (const w of r.warnings) say('warning', [w]);
  if (drawn) say('warning', drawn);
  for (const w of targetWarnings) say('warning', w);
  for (const w of engineWarnings) say('warning', [w]);

  if (flags.copy) {
    const tool = copyToClipboard(shown.suggestions[0]!.password, io.platform, io.env, io.clipboard);
    if (!flags.quiet) io.stderr.write(`${err.dim('tep g:')} copied password 1 to the clipboard (${tool}).\n`);
  }
  return EXIT.ok;
}
