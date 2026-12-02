import { describe, expect, it } from 'vitest';
import { cleanSelectedText, contains, locatorFor, mergeLines, type Rect } from './geometry';

describe('mergeLines', () => {
  it('joins pieces of the same line and keeps lines apart', () => {
    const rects: Rect[] = [
      [72, 700, 120, 712],
      [121, 700.5, 300, 711.5],
      [72, 686, 250, 698], // next line down
      [10, 10, 10.2, 10.1], // too small: dropped
    ];
    expect(mergeLines(rects)).toEqual([
      [72, 700, 300, 712],
      [72, 686, 250, 698],
    ]);
  });
  it('accepts rectangles given corner-first in any order', () => {
    expect(mergeLines([[300, 712, 72, 700]])).toEqual([[72, 700, 300, 712]]);
  });
});

describe('helpers', () => {
  it('contains, with a little tolerance', () => {
    expect(contains([0, 0, 10, 10], 10.5, 5)).toBe(true);
    expect(contains([0, 0, 10, 10], 12, 5)).toBe(false);
  });
  it('cleans selected text', () => {
    expect(cleanSelectedText('recipro-\ncidad   andina\n y')).toBe('reciprocidad andina y');
  });
  it('locator', () => {
    expect(locatorFor(5, 'xii')).toBe('p. xii');
    expect(locatorFor(5, null)).toBe('p. 5');
  });
});
