import { describe, expect, it } from 'vitest';
import { firstMatch, markMatches, matchesSearch, parseSearch, passagesOf, toTsQuery } from './searchWords';

const w = (words: string[], extra: { prefix?: boolean; negate?: boolean } = {}) => ({ words, prefix: !!extra.prefix, negate: !!extra.negate });

describe('search words', () => {
  it('reads words, semicolons as "or", "phrases", -exclusions and prefixes*', () => {
    expect(parseSearch('Deuda  fiar; deber')).toEqual([[w(['deuda']), w(['fiar'])], [w(['deber'])]]);
    expect(parseSearch('"todos  deben"; fía')).toEqual([[w(['todos', 'deben'])], [w(['fia'])]]);
    expect(parseSearch('"a; b" c')).toEqual([[w(['a', 'b']), w(['c'])]]);
    expect(parseSearch('deud* -banco')).toEqual([[w(['deud'], { prefix: true }), w(['banco'], { negate: true })]]);
    expect(parseSearch('kula -"todos deben"')).toEqual([[w(['kula']), w(['todos', 'deben'], { negate: true })]]);
    // Only exclusions: nothing to look for.
    expect(parseSearch('-banco')).toEqual([]);
    expect(parseSearch(' ; ')).toEqual([]);
    // Punctuation is not a word; a hyphenated word is a phrase.
    expect(parseSearch('co-op!')).toEqual([[w(['co', 'op'])]]);
  });

  it('matches whole words, without accents or capitals', () => {
    const text = 'Acá nadie fía, dicen, pero todos\ndeben deudas.';
    const m = (q: string) => matchesSearch(text, parseSearch(q));
    expect(m('nadie fia')).toBe(true);
    expect(m('nadie kula')).toBe(false);
    expect(m('kula; deben')).toBe(true);
    expect(m('"todos deben"')).toBe(true);
    expect(m('"deben todos"')).toBe(false);
    expect(m('deuda')).toBe(false);
    expect(m('deud*')).toBe(true);
    expect(m('"deben deud*"')).toBe(true);
    expect(m('deben -nadie')).toBe(false);
    expect(m('deben -kula')).toBe(true);
    expect(m('')).toBe(true);
  });

  it('marks the matched words and cuts long text around the first one', () => {
    expect(markMatches('Acá nadie fía, pero todos deben.', parseSearch('fia; "todos deben"'))).toBe('Acá nadie ⟦fía⟧, pero ⟦todos⟧ ⟦deben⟧.');
    expect(markMatches('Acá nadie fía.', parseSearch('kula'))).toBeNull();
    const long = `${'palabra '.repeat(40)}la deuda ${'otra '.repeat(40)}`;
    const cut = markMatches(long, parseSearch('deuda'), 80)!;
    expect(cut.startsWith('…')).toBe(true);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).toContain('⟦deuda⟧');
    expect(cut.length).toBeLessThan(90);
    expect(firstMatch(cut)).toBe('deuda');
  });

  it('builds a safe Postgres text query', () => {
    expect(toTsQuery(parseSearch('deuda fiar; deber'))).toBe("('deuda' & 'fiar') | ('deber')");
    expect(toTsQuery(parseSearch('"todos deben" deud* -banco'))).toBe("(('todos' <-> 'deben') & 'deud':* & !'banco')");
    expect(toTsQuery(parseSearch("o'brien \\ ) & | !"))).toBe("(('o' <-> 'brien'))");
    expect(toTsQuery(parseSearch(''))).toBeNull();
  });
});

describe('passages', () => {
  it('gives one passage per place, nearby matches together', () => {
    const text = `La deuda une. ${'relleno '.repeat(60)}Otra deuda, y más deudas. ${'fin '.repeat(60)}`;
    const p = passagesOf(text, parseSearch('deud*'), 120);
    expect(p).toHaveLength(2);
    expect(p[0]).toContain('⟦deuda⟧ une');
    expect(p[1]).toContain('Otra ⟦deuda⟧, y más ⟦deudas⟧');
    expect(passagesOf(text, parseSearch('kula'))).toEqual([]);
    expect(passagesOf(text, parseSearch(''))).toEqual([]);
  });
});
