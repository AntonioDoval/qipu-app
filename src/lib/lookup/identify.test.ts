import { describe, expect, it } from 'vitest';
import { findSameReference, identify, isbn13, validIssn } from './identify';

describe('identify', () => {
  it('recognises DOIs, bare, with doi: or as a doi.org link', () => {
    expect(identify('10.1086/318444')).toEqual({ kind: 'doi', doi: '10.1086/318444' });
    expect(identify(' doi:10.1086/318444. ')).toEqual({ kind: 'doi', doi: '10.1086/318444' });
    expect(identify('DOI: 10.1111/j.1548-1425.2009.01148.x')).toEqual({ kind: 'doi', doi: '10.1111/j.1548-1425.2009.01148.x' });
    expect(identify('https://doi.org/10.1215/00141801-2009-001')).toEqual({ kind: 'doi', doi: '10.1215/00141801-2009-001' });
    expect(identify('http://dx.doi.org/10.1086/318444')).toEqual({ kind: 'doi', doi: '10.1086/318444' });
  });

  it('recognises ISBN-10 and ISBN-13 with hyphens or spaces, and checks the check digit', () => {
    expect(identify('978-0-520-07603-7')).toEqual({ kind: 'isbn', isbn: '9780520076037', valid: true });
    expect(identify('ISBN 978 84 9759 456 1')).toEqual({ kind: 'isbn', isbn: '9788497594561', valid: true });
    expect(identify('ISBN-10: 0-306-40615-2')).toEqual({ kind: 'isbn', isbn: '0306406152', valid: true });
    expect(identify('0-8044-2957-x')).toEqual({ kind: 'isbn', isbn: '080442957X', valid: true });
    expect(identify('978-0-520-07603-8')).toEqual({ kind: 'isbn', isbn: '9780520076038', valid: false });
  });

  it('recognises ISSNs and checks the check digit', () => {
    expect(identify('0094-0496')).toEqual({ kind: 'issn', issn: '0094-0496', valid: true });
    expect(identify('ISSN 2049-3630')).toEqual({ kind: 'issn', issn: '2049-3630', valid: true });
    expect(identify('2434-561x')).toEqual({ kind: 'issn', issn: '2434-561X', valid: true });
    expect(identify('0094-0497')).toEqual({ kind: 'issn', issn: '0094-0497', valid: false });
    expect(validIssn('0317-8471')).toBe(true);
  });

  it('finds a DOI or an ISBN inside a link', () => {
    expect(identify('https://www.journals.uchicago.edu/doi/full/10.1086/318444')).toMatchObject({ kind: 'url', doi: '10.1086/318444' });
    expect(identify('https://anthrosource.onlinelibrary.wiley.com/doi/10.1111/aman.12345/abstract')).toMatchObject({ kind: 'url', doi: '10.1111/aman.12345' });
    expect(identify('https://link.springer.com/article/10.1007/s10624-019-09555-2?utm=x#sec1')).toMatchObject({
      kind: 'url',
      doi: '10.1007/s10624-019-09555-2',
    });
    expect(identify('https://example.org/search?doi=10.1086%2F318444')).toMatchObject({ kind: 'url', doi: '10.1086/318444' });
    expect(identify('https://openlibrary.org/isbn/9780520076037')).toMatchObject({ kind: 'url', isbn: '9780520076037' });
    expect(identify('www.example.com/isbn=978-0-520-07603-8')).toEqual({ kind: 'url', url: 'https://www.example.com/isbn=978-0-520-07603-8' });
  });

  it('keeps a plain link as a link, and anything else as unknown', () => {
    expect(identify('https://www.lanacion.com.ar/cultura/nota')).toEqual({ kind: 'url', url: 'https://www.lanacion.com.ar/cultura/nota' });
    expect(identify('')).toEqual({ kind: 'empty' });
    expect(identify('   ')).toEqual({ kind: 'empty' });
    expect(identify('Mayer 2002 The articulated peasant')).toEqual({ kind: 'unknown' });
    expect(identify('12345')).toEqual({ kind: 'unknown' });
    expect(identify('10.2')).toEqual({ kind: 'unknown' });
    expect(identify('http://localhost')).toEqual({ kind: 'unknown' });
  });
});

describe('findSameReference', () => {
  const items = [
    { id: 'a', kind: 'bibliography', csl: { DOI: '10.1086/318444' } },
    { id: 'b', kind: 'bibliography', csl: { ISBN: '978-0-306-40615-7' } },
    { id: 'c', kind: 'source', csl: { DOI: '10.5555/source' } },
    { id: 'd', kind: 'bibliography', csl: { URL: 'https://www.example.org/page/' } },
  ];
  it('matches DOIs ignoring case, ISBN-10 against ISBN-13, and plain links', () => {
    expect(findSameReference(items, identify('https://doi.org/10.1086/318444'))?.id).toBe('a');
    expect(findSameReference(items, identify('0-306-40615-2'))?.id).toBe('b');
    expect(findSameReference(items, identify('http://example.org/page'))?.id).toBe('d');
    expect(findSameReference(items, identify('https://example.org/page?utm_source=newsletter&fbclid=x'))?.id).toBe('d');
    expect(findSameReference(items, identify('https://example.org/other'))).toBeUndefined();
    expect(findSameReference(items, identify('10.5555/SOURCE'))).toBeUndefined();
    expect(findSameReference(items, identify('0094-0496'))).toBeUndefined();
  });
  it('converts ISBN-10 to ISBN-13', () => {
    expect(isbn13('0306406152')).toBe('9780306406157');
    expect(isbn13('9780520076037')).toBe('9780520076037');
  });
});
