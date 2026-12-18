import { describe, expect, it } from 'vitest';
import { buildSpecPrompt, CORE_MODULES, STATE_MODULES } from './specPrompt';
import { builtInMappings } from '../lib/swaps';
import { rubric } from '../lib/difficulty';

describe('spec prompt', () => {
  const prompt = buildSpecPrompt();

  it('covers every page, mode and option', () => {
    for (const s of ['Elegant Passwords', 'Fun', 'Generate sentence', 'Fitting the sentence', 'avoidPinkyStretch', 'initials', 'glue', 'minUppercase', 'Minimum swaps', 'Made-up nouns', 'Roll', 'Finger rolls', 'Reduce to 12', 'shorthand', 'Difficulty rubric', 'max 32', 'Padding', '%50', 'Submit changes', 'Algorithm flow (validation)', 'Where it is enforced', 'flowchart TD', 'Test a password', 'accessible name "Clear"', 'Scoring', 'most memorable first', 'easiest to type first', 'strongest first', 'Memorability', 'hamburger', 'edge to edge', 'never Refresh', 'drawn at random for each password', 'Rebuild this app from two prompts', 'Typical site', 'NIST passphrase', "Paste the site's rules", 'Understood:', 'easeSwaps', 'Deliberate swaps for typing ease', 'wyse', 'Automatic', 'ruleProblems', 'Fix this to submit:', 'Choose Auto to use one the site allows.', 'separator set to Auto', 'Not used:', 'version: 2', 'padding goes untagged', 'Minimal', 'Options by mode', 'Keep Shift within reach', 'Shortest that meets the target', 'shiftReach', 'shortest', 'One-handed (changed)', 'Two index fingers have no pinky']) {
      expect(prompt, s).toContain(s);
    }
  });

  it('lists every mapping and rubric criterion from the live constants', () => {
    for (const m of builtInMappings()) expect(prompt).toContain(`\`${m.from}→${m.to}\``);
    for (const c of rubric()) expect(prompt).toContain(`| ${c.name} |`);
  });

  it("states Strength's reading of a run with no vowel from the core", () => {
    expect(prompt).toContain('a run of two letters or more with no vowel (a, e, i, o, u and y) is not English');
    expect(prompt).toContain('each letter one pick of 20 and each walk of 3 or more letters in it one pick of 1000');
    expect(prompt).toContain('beside one of @ ! |');
  });

  it('names every module of the core and of the web app\'s state, and only those', () => {
    const names = (files: Record<string, unknown>) => Object.keys(files).map((f) => f.replace(/^.*\/|\.tsx?$/g, ''));
    // The package's two entries and the tests' seeded randomness are not modules a rebuild designs.
    const core = names(import.meta.glob(['../lib/*.ts', '!../lib/*.test.ts', '!../lib/{index,zxcvbnEntry,testRandom}.ts']));
    const state = names(import.meta.glob(['../state/*.{ts,tsx}', '!../state/*.test.{ts,tsx}']));
    expect(new Set(CORE_MODULES)).toEqual(new Set(core));
    expect(new Set(STATE_MODULES)).toEqual(new Set(state));
    expect(prompt).toContain(`Core modules: ${CORE_MODULES.map((m) => `\`${m}\``).join(', ')}.`);
  });

  it('describes the catalogue: where it is, what it holds, how it is loaded and how a rebuild recreates it', () => {
    for (const s of ['**The catalogue**', '`src/catalog/`', '`shared/`', '`layouts/us-qwerty/`', '`languages/en/`', '`useCatalog`', '`src/main.tsx`', '`src/pages.ts`', '`derived()`', 'To rebuild it']) expect(prompt, s).toContain(s);
  });
});
