import { describe, expect, it } from 'vitest';
import { mergeTyped, textChange } from './mergeText';

describe('textChange', () => {
  it('finds the one stretch that differs', () => {
    expect(textChange('abc', 'abc')).toBeNull();
    expect(textChange('uno dos', 'uno y dos')).toEqual({ from: 4, to: 4, insert: 'y ' });
    expect(textChange('aa', 'aaa')).toEqual({ from: 2, to: 2, insert: 'a' });
    expect(textChange('', 'x')).toEqual({ from: 0, to: 0, insert: 'x' });
  });
});

describe('mergeTyped', () => {
  it('one side only', () => {
    expect(mergeTyped('a', 'a', 'b')).toBe('b');
    expect(mergeTyped('a', 'b', 'a')).toBe('b');
    expect(mergeTyped('a', 'b', 'b')).toBe('b');
  });
  it('different places: both changes', () => {
    expect(mergeTyped('one\ntwo\nthree', 'ONE\ntwo\nthree', 'one\ntwo\nthree\nfour')).toBe('ONE\ntwo\nthree\nfour');
    expect(mergeTyped('one\ntwo\nthree', 'one\ntwo\nthree, typed', 'zero\none\ntwo\nthree')).toBe('zero\none\ntwo\nthree, typed');
  });
  it('the same place: the other stays, and what was typed follows', () => {
    expect(mergeTyped('start', 'start mine', 'start theirs')).toBe('start theirs mine');
    expect(mergeTyped('', 'mine', 'theirs')).toBe('theirs\nmine');
    expect(mergeTyped('one two', 'one', 'one two three')).toContain('three');
  });
  it('never loses a word typed on either side', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 2000; i++) {
      const base = Array.from({ length: random(6) }, (_, k) => `b${k}`).join(random(2) ? ' ' : '\n');
      const typed = (word: string) => {
        const at = random(base.length + 1);
        return `${base.slice(0, at)}${word}${base.slice(at + random(4))}`;
      };
      const merged = mergeTyped(base, typed('MINE'), typed('YOURS'));
      expect(merged).toContain('MINE');
      expect(merged).toContain('YOURS');
    }
  });
});
