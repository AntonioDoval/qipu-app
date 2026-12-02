import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import { DEFAULT_QUERY, filterItems, quickMatch } from './libraryQuery';
import { hasKeyword, itemKeywords, splitKeywords } from './keywords';

const item = (id: string, keyword?: string, auto?: string) =>
  ({ id, kind: 'bibliography', title: `T${id}`, creatorsText: '', citekey: null, csl: keyword ? { keyword } : {}, metadata: auto ? { keywords_auto: auto } : {} }) as unknown as Item;

describe('document keywords', () => {
  it('split, deduplicated without accents or case', () => {
    expect(splitKeywords('subjetividad; Plataformas, plataformas ,  empresario de sí')).toEqual(['subjetividad', 'Plataformas', 'empresario de sí']);
    expect(itemKeywords(item('1', 'a, b', 'b, c'))).toEqual(['a', 'b', 'c']);
    expect(hasKeyword(item('1', 'Empresario de sí'), 'empresario de si')).toBe(true);
  });

  it('quick search and the keyword filter use them', () => {
    const items = [item('1', 'subjetividad, plataformas'), item('2', 'gig economy')];
    expect(quickMatch(items[0], 'subjetiv')).toBe(true);
    const facts = { tagPathsByItem: new Map(), projectIdsByItem: new Map(), projects: [], annotationCount: new Map(), noteCount: new Map(), fullTextHits: null };
    expect(filterItems(items, { ...DEFAULT_QUERY, keyword: 'Gig Economy' }, facts).map((i) => i.id)).toEqual(['2']);
  });
});
