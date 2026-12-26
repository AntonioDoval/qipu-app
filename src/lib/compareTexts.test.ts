import { describe, expect, it } from 'vitest';
import { combineTexts, compareTexts } from './compareTexts';

const only = (parts: ReturnType<typeof compareTexts>, side: 'mine' | 'theirs') => parts.flatMap((p) => ('same' in p ? p.same : p[side])).join('\n');

describe('two versions of a note', () => {
  it('shows what both have once, and each difference apart', () => {
    expect(compareTexts('One\n\nTwo\n\nThree', 'One\n\nDos\n\nThree\nFour')).toEqual([
      { same: ['One', ''] },
      { mine: ['Two'], theirs: ['Dos'] },
      { same: ['', 'Three'] },
      { mine: [], theirs: ['Four'] },
    ]);
    expect(compareTexts('a\nb', 'a\nb')).toEqual([{ same: ['a', 'b'] }]);
  });

  it('combines what is ticked; by default, all', () => {
    const parts = compareTexts('One\nTwo\nThree', 'One\nDos\nThree');
    expect(combineTexts(parts, {})).toBe('One\nTwo\n\nDos\nThree');
    expect(combineTexts(compareTexts('- a\n- b', '- a\n- c'), {})).toBe('- a\n- b\n- c');
    expect(combineTexts(parts, { 1: { mine: false, theirs: true } })).toBe('One\nDos\nThree');
    expect(combineTexts(parts, { 1: { mine: false, theirs: false } })).toBe('One\nThree');
  });

  it('each side can always be read whole, whatever the texts', () => {
    let n = 7;
    const random = (max: number) => (n = (n * 1103515245 + 12345) % 2147483648) % max;
    for (let i = 0; i < 300; i++) {
      const text = () => Array.from({ length: random(9) }, () => 'abc '[random(4)]).join('\n');
      const [a, b] = [text(), text()];
      const parts = compareTexts(a, b);
      expect([only(parts, 'mine'), only(parts, 'theirs')]).toEqual([a, b]);
    }
  });

  it('very long notes do not stop the page', () => {
    const long = (word: string) => Array.from({ length: 5000 }, (_, i) => `${word} ${i}`).join('\n');
    expect(compareTexts(long('a'), long('b'))).toHaveLength(1);
  });
});
