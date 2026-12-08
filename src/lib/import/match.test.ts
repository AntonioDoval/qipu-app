import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import type { BibEntry } from './bibtex';
import { findDuplicates, matchByContent, matchByName, type ImportFile } from './match';

const entry = (key: string, title: string, family: string, year: number, extra: Partial<BibEntry> = {}): BibEntry => ({
  key,
  type: 'book',
  title,
  csl: { author: [{ family }], issued: { 'date-parts': [[year]] } },
  tags: [],
  files: [],
  ...extra,
});

const entries = [
  entry('a', 'Reciprocidad e intercambio en los Andes peruanos', 'Alberti', 1974),
  entry('b', 'The Articulated Peasant: Household Economies in the Andes', 'Mayer', 2002),
  entry('c', 'The Rules of the Game', 'Mayer', 1974, { files: ['All Papers/M/whatever.pdf'] }),
  entry('d', 'Earth Beings: Ecologies of Practice across Andean Worlds', 'de la Cadena', 2015),
  entry('e', 'Earth Beings: Ecologies of Practice across Andean Worlds', 'de la Cadena', 2015),
];

const files: ImportFile[] = [
  { id: '1', name: 'Alberti and Mayer 1974 - Reciprocidad e intercambio en los Andes.pdf' },
  { id: '2', name: 'Mayer 2002 - The articulated peasant - household economies in.pdf' },
  { id: '3', name: 'whatever.pdf' },
  { id: '4', name: 'scan0001.pdf' },
  { id: '5', name: 'de la Cadena 2015 - Earth beings.pdf' },
];

describe('matchByName', () => {
  const m = matchByName(entries, files);
  it('path first, then Paperpile-style names', () => {
    expect(m.get(2)).toMatchObject({ fileId: '3', reason: 'path', level: 'sure' });
    expect(m.get(0)).toMatchObject({ fileId: '1', reason: 'name', level: 'sure' });
    expect(m.get(1)).toMatchObject({ fileId: '2', level: 'sure' });
  });
  it('one file per reference; equal references make it unsure', () => {
    const cadena = [m.get(3), m.get(4)].filter(Boolean);
    expect(cadena).toHaveLength(1);
    expect(cadena[0]).toMatchObject({ fileId: '5', level: 'unsure' });
  });
  it('a meaningless name is left for the content check', () => {
    expect([...m.values()].some((x) => x.fileId === '4')).toBe(false);
  });
});

describe('matchByContent', () => {
  it('DOI wins; otherwise title and author on the first pages', () => {
    const withDoi = [entry('x', 'Some title here', 'Smith', 2000, { csl: { DOI: '10.1/ABC', author: [{ family: 'Smith' }] } })];
    expect(matchByContent(withDoi, [0], { dois: ['10.1/abc'], frontText: '' })).toMatchObject({ entry: 0, reason: 'doi', level: 'sure' });
    expect(matchByContent(entries, [0, 1, 3], { dois: [], frontText: 'MARISOL DE LA CADENA\nEarth Beings\nEcologies of practice across Andean worlds' })).toMatchObject({
      entry: 3,
      level: 'sure',
    });
    expect(matchByContent(entries, [0, 1], { dois: [], frontText: 'Informe municipal 2019' })).toBeNull();
  });
});

describe('findDuplicates', () => {
  it('already imported, same DOI, same title + year, repeated in the export', () => {
    const library = [
      { id: 'i1', kind: 'bibliography', deletedAt: null, title: 'Reciprocidad e intercambio en los Andes peruanos', year: 1974, csl: {}, metadata: {} },
      { id: 'i2', kind: 'bibliography', deletedAt: null, title: 'Other', year: 1990, csl: { DOI: '10.1/X' }, metadata: { importKey: 'b' } },
    ] as unknown as Item[];
    const d = findDuplicates([...entries, entry('f', 'New', 'Z', 1990, { csl: { DOI: '10.1/x' } })], library);
    expect(d.get(0)).toEqual({ itemId: 'i1', why: 'title', inTrash: false });
    expect(d.get(1)).toEqual({ itemId: 'i2', why: 'imported', inTrash: false });
    expect(d.get(4)).toEqual({ itemId: null, why: 'repeated', inTrash: false });
    expect(d.get(5)).toEqual({ itemId: 'i2', why: 'doi', inTrash: false });
    expect(d.has(2)).toBe(false);
  });

  it('finds references in the Trash, preferring a copy outside it', () => {
    const library = [
      { id: 'live', kind: 'bibliography', deletedAt: null, title: 'Other', year: 1990, csl: {}, metadata: { importKey: 'b' } },
      { id: 'gone', kind: 'bibliography', deletedAt: '2026-12-01T00:00:00Z', title: 'Other', year: 1990, csl: {}, metadata: { importKey: 'b' } },
      { id: 'gone2', kind: 'bibliography', deletedAt: '2026-12-01T00:00:00Z', title: 'Reciprocidad e intercambio en los Andes peruanos', year: 1974, csl: {}, metadata: {} },
    ] as unknown as Item[];
    const d = findDuplicates(entries, library);
    expect(d.get(0)).toEqual({ itemId: 'gone2', why: 'title', inTrash: true });
    expect(d.get(1)).toEqual({ itemId: 'live', why: 'imported', inTrash: false });
  });
});

describe('matching by Drive id (Paperpile JSON)', () => {
  it('is certain and comes first, whatever the file is called', () => {
    const e = [entry('a', 'Tecnofeudalismo', 'Varoufakis', 2025, { driveIds: ['drv1'] })];
    const m = matchByName(e, [{ id: 'other', name: 'Varoufakis 2025 - Tecnofeudalismo.pdf' }, { id: 'drv1', name: 'whatever.pdf' }]);
    expect(m.get(0)).toMatchObject({ fileId: 'drv1', reason: 'drive', level: 'sure' });
  });
});
