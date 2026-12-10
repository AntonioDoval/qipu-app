import { describe, expect, it } from 'vitest';
import { matchesSearch, parseSearch } from './searchWords';

describe('search words', () => {
  it('reads words, commas as "or", and "exact phrases"', () => {
    expect(parseSearch('Fiar  deuda, deber')).toEqual([['fiar', 'deuda'], ['deber']]);
    expect(parseSearch('"todos  deben", fía')).toEqual([['todos deben'], ['fia']]);
    expect(parseSearch('"a, b" c')).toEqual([['a, b', 'c']]);
    expect(parseSearch(' , ')).toEqual([]);
  });
  it('matches without accents or capitals', () => {
    const text = 'Acá nadie fía, dicen, pero todos\ndeben.';
    expect(matchesSearch(text, parseSearch('nadie fia'))).toBe(true);
    expect(matchesSearch(text, parseSearch('nadie kula'))).toBe(false);
    expect(matchesSearch(text, parseSearch('kula, deben'))).toBe(true);
    expect(matchesSearch(text, parseSearch('"todos deben"'))).toBe(true);
    expect(matchesSearch(text, parseSearch('"deben todos"'))).toBe(false);
    expect(matchesSearch(text, parseSearch(''))).toBe(true);
  });
});
