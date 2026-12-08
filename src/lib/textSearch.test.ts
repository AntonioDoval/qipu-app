import { describe, expect, it } from 'vitest';
import { findMatches } from './textSearch';

describe('search inside a note', () => {
  it('finds every match, ignoring case and accents, at the right positions', () => {
    const text = 'El Ayni y la reciprocidad.\n\n# Feria\n\nEl ayni en la feria; AYNÍ otra vez.';
    const found = findMatches(text, 'ayni');
    expect(found.map((m) => text.slice(m.from, m.to))).toEqual(['Ayni', 'ayni', 'AYNÍ']);
    expect(found.map((m) => m.heading)).toEqual(['', 'Feria', 'Feria']);
    expect(found[1].before).toBe('El ');
    expect(found[0].after).toBe(' y la reciprocidad.');
    expect(found[1].after).toBe(' en la feria; AYNÍ otra vez.');
  });

  it('keeps positions right after accented letters written as two characters', () => {
    // "é" as e + combining accent (two code units), then the word to find.
    const text = 'café don';
    const [m] = findMatches(text, 'DON');
    expect(text.slice(m.from, m.to)).toBe('don');
    expect(findMatches(text, 'café').map((x) => text.slice(x.from, x.to))).toEqual(['cafe\u0301']);
  });

  it('finds nothing for an empty query', () => {
    expect(findMatches('anything', '  ')).toEqual([]);
  });
});
