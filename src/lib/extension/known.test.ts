import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import { findByKeys, findKnown, fingerprint, fingerprints, knownList, workKeys } from './known';

const item = (x: Partial<Item>): Item => ({ id: 'a', kind: 'bibliography', type: 'article-journal', title: 'Machos que se la bancan', csl: { issued: { 'date-parts': [[2015]] } }, contentSource: 'none', drive: null, ...x }) as Item;

describe('what tells one work from another', () => {
  it('uses the DOI, the link and the title with its year, written in any way', () => {
    expect(workKeys({ type: 'article-journal', title: ' MACHOS que se la bancán', csl: { DOI: 'https://doi.org/10.1234/ABC', URL: 'http://www.x.org/a/?utm_source=b', issued: { 'date-parts': [[2015, 4]] } } })).toEqual([
      'd:10.1234/abc',
      't:machos que se la bancan|2015',
      'l:x.org/a',
    ]);
  });
  it('uses the ISBN of a whole book, not of a chapter', () => {
    const csl = { ISBN: '0306406152' };
    expect(workKeys({ type: 'book', title: '', csl })).toEqual(['i:9780306406157']);
    expect(workKeys({ type: 'chapter', title: '', csl })).toEqual([]);
  });
  it('two works with different DOIs are two, even with the same title and link', () => {
    const list = [['d:10.1/a', 't:x|2015', 'l:x.org']];
    expect(findByKeys(list, (x) => x, ['d:10.1/b', 't:x|2015', 'l:x.org'])).toBeUndefined();
    expect(findByKeys(list, (x) => x, ['t:x|2015'])).toBe(list[0]);
  });
});

describe('the list the extension keeps', () => {
  it('has bibliography, web pages and posts, and no other source or note', () => {
    const list = knownList(
      [
        item({ id: 'b', contentSource: 'drive_pdf', drive: { fileId: 'f' } as Item['drive'] }),
        item({ id: 'interview', kind: 'source', type: 'interview', csl: { URL: 'https://x.org/interview' } }),
        item({ id: 'web', kind: 'source', type: 'webpage', title: 'A page', csl: { URL: 'https://x.org/web' } }),
        item({ id: 'note', kind: 'note', type: 'note' }),
      ],
      [item({ id: 'gone', title: 'Other' })],
    );
    expect(list.map((k) => [k.id, k.pdf, k.trash])).toEqual([
      ['b', true, false],
      ['web', false, false],
      ['gone', false, true],
    ]);
    // A page saved as a source counts by its link alone.
    expect(list[1].keys).toEqual([fingerprint('l:x.org/web')]);
  });
  it('holds no readable titles', () => {
    expect(JSON.stringify(knownList([item({})], []))).not.toMatch(/machos|2015/i);
  });
  it('prefers what is in the library to what is in the trash', () => {
    const list = knownList([item({ id: 'here' })], [item({ id: 'gone' })]);
    expect(findKnown([...list].reverse(), fingerprints(item({})))?.id).toBe('here');
  });
  it('gives different works different fingerprints', () => {
    const all = Array.from({ length: 50_000 }, (_, i) => fingerprint(`t:work number ${i}|${1900 + (i % 120)}`));
    expect(new Set(all).size).toBe(all.length);
  });
});
