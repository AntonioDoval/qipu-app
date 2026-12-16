import { describe, expect, it } from 'vitest';
import type { Annotation, Item } from '@/data';
import { citationEdit, citeMatches, citeOpen, fullCitationEdit, quoteEdit, snippet } from './cite';

const item = (id: string, over: Partial<Item>): Item =>
  ({
    id,
    kind: 'bibliography',
    type: 'book',
    title: `Title ${id}`,
    citekey: null,
    csl: {},
    creatorsText: '',
    year: null,
    deletedAt: null,
    updatedAt: '2026-12-01T00:00:00Z',
    ...over,
  }) as Item;

const highlight = (id: string, itemId: string, text: string, page = 1): Annotation =>
  ({ id, itemId, kind: 'highlight', text, page, locator: `p. ${page}`, deletedAt: null }) as Annotation;

const items = [
  item('mauss', { title: 'Essai sur le don', citekey: 'mauss1925', creatorsText: 'Marcel Mauss', year: 1925 }),
  item('mali', { title: 'Argonauts of the Western Pacific', citekey: 'malinowski1922', creatorsText: 'Bronisław Malinowski', year: 1922 }),
  item('rosa', { kind: 'source', type: 'interview', title: 'Entrevista a Doña R.', citekey: 'donar2026', creatorsText: 'Doña R.', year: 2026 }),
  item('note', { kind: 'note', type: 'note', title: 'Mauss notes' }),
];
const annotations = [
  highlight('h1', 'mauss', 'Le hau est l’esprit de la chose donnée', 158),
  highlight('h2', 'mali', 'The Kula is a form of exchange', 81),
  highlight('h3', 'mauss', 'La prestation totale', 7),
];

describe('citeMatches', () => {
  it('finds references and sources by citekey, author, year or title, not notes', () => {
    expect(citeMatches('ma', items, annotations, 'self').refs.map((i) => i.id)).toEqual(['mauss', 'mali']);
    expect(citeMatches('doña', items, annotations, 'self').refs.map((i) => i.id)).toEqual(['rosa']);
    expect(citeMatches('mauss 1925', items, annotations, 'self').refs.map((i) => i.id)).toEqual(['mauss']);
    expect(citeMatches('', items, annotations, 'self').refs).toHaveLength(3);
  });

  it('finds highlights by their words, or the author and a word', () => {
    expect(citeMatches('hau', items, annotations, 'self').highlights.map((h) => h.annotation.id)).toEqual(['h1']);
    expect(citeMatches('mauss prestation', items, annotations, 'self').highlights.map((h) => h.annotation.id)).toEqual(['h3']);
    expect(citeMatches('mauss', items, annotations, 'self').highlights.map((h) => h.annotation.id)).toEqual(['h3', 'h1']); // same text: page order
    // Too short to look in highlights.
    expect(citeMatches('ha', items, annotations, 'self').highlights).toEqual([]);
  });
});

describe('citeOpen', () => {
  const keys = new Set(['mauss1925']);
  it('stays open while searching, closes after a finished citation and words that match nothing', () => {
    const found = citeMatches('mauss hau', items, annotations, 'self');
    expect(citeOpen('mauss hau', found, keys)).toBe(true);
    expect(citeOpen('mauss1925 dice', citeMatches('mauss1925 dice', items, annotations, 'self'), keys)).toBe(false);
    expect(citeOpen('nada que ver', citeMatches('nada que ver', items, annotations, 'self'), keys)).toBe(false);
    expect(citeOpen('zzz', citeMatches('zzz', items, annotations, 'self'), keys)).toBe(true); // shows the hint
  });
});

describe('citationEdit', () => {
  const at = (text: string, typed: string) => {
    const from = text.length;
    return { from, to: from + typed.length, line: text, lineStart: 0 };
  };

  it('writes [@key] in a sentence, with the page of a highlight', () => {
    expect(citationEdit(at('El don obliga ', '@mau'), 'mauss1925', null)).toEqual({
      from: 14,
      to: 18,
      insert: '[@mauss1925]',
      cursor: 26,
    });
    expect(citationEdit(at('El don obliga ', '@hau'), 'mauss1925', 'p. 158').insert).toBe('[@mauss1925, p. 158]');
  });

  it('joins a citation right after another one', () => {
    const line = 'Como dicen [@mauss1925, p. 3] ';
    const edit = citationEdit(at(line, '@mali'), 'malinowski1922', null);
    const result = line.slice(0, edit.from) + edit.insert;
    expect(result).toBe('Como dicen [@mauss1925, p. 3; @malinowski1922]');
    expect(edit.cursor).toBe(result.length);
  });

  it('inside brackets being typed, writes only @key', () => {
    expect(citationEdit(at('Ver [see ', '@ma'), 'mauss1925', 'p. 3').insert).toBe('@mauss1925, p. 3');
    expect(citationEdit(at('Ver [-', '@ma'), 'mauss1925', null).insert).toBe('@mauss1925');
  });
});

describe('fullCitationEdit', () => {
  const at = (text: string, typed: string) => {
    const from = text.length;
    return { from, to: from + typed.length, line: text, lineStart: 0 };
  };

  it('writes the full reference on its own, never joined to a citation before it', () => {
    expect(fullCitationEdit(at('- ', '@mau'), 'mauss1925').insert).toBe('[@mauss1925]{.full}');
    expect(fullCitationEdit(at('Ver [@boas1911] ', '@mau'), 'mauss1925').insert).toBe('[@mauss1925]{.full}');
  });

  it('inside brackets being written, only the key goes in', () => {
    expect(fullCitationEdit(at('[see ', '@mau'), 'mauss1925').insert).toBe('@mauss1925');
  });
});

describe('quoteEdit', () => {
  it('a block quote on an empty line, then a new paragraph', () => {
    const edit = quoteEdit({ from: 0, to: 4, line: '' }, 'Le hau  est\nl’esprit', 'mauss1925', 'p. 158');
    expect(edit).toEqual({ from: 0, to: 4, insert: '> Le hau est l’esprit [@mauss1925, p. 158]\n\n', cursor: 44 });
  });

  it('an inline quote inside a sentence', () => {
    const edit = quoteEdit({ from: 10, to: 14, line: 'Él dice: ' }, 'el hau', 'mauss1925', 'p. 158');
    expect(edit.insert).toBe('“el hau” [@mauss1925, p. 158]');
  });
});

describe('snippet', () => {
  it('shows the part around the typed word', () => {
    const text = `${'a '.repeat(100)}el hau es ${'b '.repeat(100)}`;
    const s = snippet(text, 'hau', 60);
    expect(s.startsWith('…')).toBe(true);
    expect(s).toContain('hau');
  });
});
