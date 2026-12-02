import { describe, expect, it } from 'vitest';
import { buildSpecPrompt } from './specPrompt';
import { BUILT_IN_MAPPINGS } from '../lib/twists';
import { RUBRIC } from '../lib/difficulty';

describe('spec prompt', () => {
  const prompt = buildSpecPrompt();

  it('covers every page, mode and option', () => {
    for (const s of ['Elegant Passwords', 'Fun', 'Custom Sentence', 'Generated Sentence', 'Generate sentence', 'Fitting the sentence', 'avoidPinkyStretch', 'initials', 'glue', 'minUppercase', 'Minimum swaps', 'Made-up nouns', 'Roll', 'Finger rolls', 'Reduce to 12', 'shorthand', 'Difficulty rubric', 'max 32', 'Padding', '%50', 'Submit changes', 'Algorithm flow (validation)', 'Where it is enforced', 'flowchart TD', 'Test a password', 'accessible name "Clear"', 'Scoring', 'most memorable first', 'easiest to type first', 'strongest first', 'Memorability', 'hamburger', 'edge to edge', 'never Refresh', 'drawn at random for each password', 'Rebuild this app from two prompts', 'Typical site', 'NIST passphrase', "Paste the site's rules", 'Understood:', 'easeSwaps', 'Deliberate swaps for typing ease', 'wyse', 'Automatic', 'ruleProblems', 'Fix this to submit:', 'Choose Auto to use one the site allows.', 'separator set to Auto', 'Not used:', 'version: 2', 'padding goes untagged', 'Minimal', 'Options by mode', 'Keep Shift within reach', 'Shortest that meets the target', 'shiftReach', 'shortest', 'Use One-handed options', 'Two index fingers have no pinky']) {
      expect(prompt, s).toContain(s);
    }
  });

  it('lists every mapping and rubric criterion from the live constants', () => {
    for (const m of BUILT_IN_MAPPINGS) expect(prompt).toContain(`\`${m.from}→${m.to}\``);
    for (const c of RUBRIC) expect(prompt).toContain(`| ${c.name} |`);
  });

  it("states Strength's reading of a run with no vowel from the core", () => {
    expect(prompt).toContain('a run of two letters or more with no vowel (a, e, i, o, u and y) is not English');
    expect(prompt).toContain('each letter one pick of 20 and each walk of 3 or more letters in it one pick of 1000');
    expect(prompt).toContain('beside one of @ ! |');
  });
});
