import { describe, expect, it } from 'vitest';
import { farShiftLetters, farShiftSymbols, isFarShift, isPinkyStretch, isRoll, keyboardRows, letterRows, lookupKey, offModelPress, pinkyStretchSymbols, pressFor, rollRows, transitionCost, typingProfile, wordCost } from './keyboard';

const key = (c: string) => lookupKey(c)!.key;

describe('keyboard model', () => {
  it('prefers neighbouring keys on one row over reaches across rows', () => {
    expect(transitionCost(key('a'), key('s'))).toBeLessThan(transitionCost(key('a'), key('p')));
    expect(transitionCost(key('a'), key('s'))).toBeLessThan(transitionCost(key('a'), key('w')));
  });

  it('penalises one finger moving between rows', () => {
    expect(transitionCost(key('d'), key('e'))).toBeGreaterThan(transitionCost(key('d'), key('w')));
  });

  it('makes rolls the cheapest move, including the index finger stepping sideways', () => {
    for (const [a, b] of ['as', 'sd', 'df', 'fg', 'rt', 'kl', 'lk', 'nm']) {
      expect(isRoll(key(a!), key(b!)), a! + b!).toBe(true);
      expect(transitionCost(key(a!), key(b!))).toBeLessThan(transitionCost(key('a'), key('d')));
    }
    expect(isRoll(key('g'), key('h'))).toBe(false); // crosses hands
    expect(isRoll(key('d'), key('e'))).toBe(false); // changes row
    expect(typingProfile('asdf').rollShare).toBe(1);
  });

  it('ranks row-friendly words as easier', () => {
    expect(wordCost('salad')).toBeLessThan(wordCost('zebra'));
    expect(wordCost('pour')).toBeLessThan(wordCost('cobra'));
  });

  it('counts Shift presses and case flips', () => {
    expect(typingProfile('Sleepy otters').shiftPresses).toBe(1);
    expect(typingProfile('Sleepy otters').caseChanges).toBe(1);
    expect(typingProfile('sLeEpy').caseChanges).toBe(4);
    expect(typingProfile('qwerty').sameRowShare).toBe(1);
  });

  it('flags symbols the pinky must stretch for', () => {
    for (const c of '!)-_=+\\|`~]}10') expect(isPinkyStretch(c), c).toBe(true);
    for (const c of "[{'\"/?;:.,@#$%^&*(pqaz") expect(isPinkyStretch(c), c).toBe(false);
  });

  it('charges characters outside the model as a shifted press of the farthest key instead of rejecting them', () => {
    expect(() => typingProfile('café')).not.toThrow();
    expect(typingProfile('café').shiftPresses).toBe(typingProfile('cafe').shiftPresses + 1);
  });

  it('knows which shifted keys one hand can reach while holding Shift', () => {
    expect(['Z', 'A', 'Q', 'E', 'R', '!', '@', '#', 'P', 'K', 'M', ':', '"', '?', '>', '{', '+', ')'].filter(isFarShift)).toEqual([]);
    expect(['T', 'G', 'B', 'Y', 'H', 'N', 'U', 'J', 'I', '$', '%', '^', '&', '*', '('].every(isFarShift)).toBe(true);
    expect(isFarShift('t')).toBe(false); // not shifted
  });

  it('builds its keys from the layout: rows, stagger, fingers and the space bar as they always were', () => {
    expect(keyboardRows()).toEqual([
      { keys: [...'`1234567890-='], offset: 0 },
      { keys: [...'qwertyuiop[]\\'], offset: 1.5 },
      { keys: [..."asdfghjkl;'"], offset: 1.75 },
      { keys: [...'zxcvbnm,./'], offset: 2.25 },
    ]);
    expect(lookupKey('g')).toEqual({ key: { base: 'g', x: 5.75, y: 2, finger: 3 }, shifted: false });
    expect(lookupKey('?')).toEqual({ key: { base: '/', x: 11.25, y: 3, finger: 7 }, shifted: true });
    expect(lookupKey(' ')).toEqual({ key: { base: ' ', x: 6.5, y: 4, finger: 8 }, shifted: false });
    expect(lookupKey('Q')!.key).toBe(lookupKey('q')!.key);
    expect(offModelPress()).toEqual({ key: lookupKey('`')!.key, shifted: true });
    expect(pressFor('£')).toBe(offModelPress());
  });

  it('derives the rows a walk and a key roll run along from the layout, the same as the rows once written out', () => {
    expect(letterRows()).toEqual(['qwertyuiop', 'asdfghjkl', 'zxcvbnm']);
    expect(rollRows()).toEqual(['qwert', 'asdfg', 'zxcvb', 'yuiop', 'hjkl', 'nm']);
  });

  it('names the stretch and far Shift keys in keyboard order', () => {
    expect(pinkyStretchSymbols().join(' ')).toBe('` ~ ! ) - _ + = ] } \\ |');
    expect(farShiftSymbols().join(' ')).toBe('$ % ^ & * (');
    expect(farShiftLetters().join(' ')).toBe('T G B Y H N U J I');
  });
});
