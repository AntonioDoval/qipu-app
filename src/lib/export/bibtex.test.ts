import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import { parseBibtex } from '@/lib/import/bibtex';
import { toBibtex } from './bibtex';

const item = (over: Partial<Item>) => ({ id: '00000000-aaaa', kind: 'bibliography', type: 'book', title: 'T', citekey: null, csl: {}, metadata: {}, ...over }) as Item;

describe('toBibtex', () => {
  it('writes what the import reads back the same', () => {
    const items = [
      item({
        type: 'article-journal',
        title: 'Reciprocidad & intercambio en los Andes: 100% {andino}',
        citekey: 'alberti1974',
        csl: {
          author: [{ family: 'Alberti', given: 'Giorgio' }, { family: 'de la Cadena', given: 'Marisol' }, { literal: 'Instituto de Estudios Peruanos' }],
          issued: { 'date-parts': [[1974, 6]] },
          'container-title': 'Current Anthropology',
          volume: '15',
          page: '1–20',
          DOI: '10.1086/318444',
          keyword: 'reciprocidad, Andes',
          annote: 'Buenísima clasificación: 50% útil',
        },
      }),
      item({ type: 'chapter', title: 'Capítulo', citekey: 'pena2003', csl: { 'container-title': 'Economía andina', publisher: 'IEP' } }),
      item({ kind: 'note', title: 'a note' }),
    ];
    const text = toBibtex(items);
    expect(text).toContain('@article{alberti1974,');
    expect(text).not.toContain('a note');
    const back = parseBibtex(text);
    expect(back.problems).toEqual([]);
    expect(back.entries).toHaveLength(2);
    const [a, c] = back.entries;
    expect(a.title).toBe('Reciprocidad & intercambio en los Andes: 100% {andino}'.replace(/[{}]/g, ''));
    expect(a.csl).toMatchObject({
      author: [{ family: 'Alberti', given: 'Giorgio' }, { family: 'de la Cadena', given: 'Marisol' }, { literal: 'Instituto de Estudios Peruanos' }],
      issued: { 'date-parts': [[1974, 6]] },
      'container-title': 'Current Anthropology',
      annote: 'Buenísima clasificación: 50% útil',
      page: '1-20',
      DOI: '10.1086/318444',
      keyword: 'reciprocidad, Andes',
    });
    expect(c).toMatchObject({ type: 'chapter', csl: { 'container-title': 'Economía andina', publisher: 'IEP' } });
  });
});
