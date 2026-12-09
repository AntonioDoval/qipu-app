import { describe, expect, it } from 'vitest';
import { annotationIdOf, citationFor, freeTitle, noteBody, noteBodyFromSources, noteTitles, notePartOf, plainTitle } from './noteFrom';

const mauss = { title: 'Essai sur le don', year: 1925, csl: { author: [{ family: 'Mauss', given: 'Marcel' }] } };

describe('notes from reading', () => {
  it('titles without punctuation, numbered when taken', () => {
    expect(plainTitle(citationFor(mauss, 'p. 17'))).toBe('Mauss 1925 p 17');
    expect(plainTitle(citationFor(mauss, 'pp. 17–20'))).toBe('Mauss 1925 pp 17–20');
    expect(plainTitle(citationFor(mauss, null))).toBe('Mauss 1925');
    expect(freeTitle('Mauss 1925 p 17', ['Other'])).toBe('Mauss 1925 p 17');
    expect(freeTitle('Mauss 1925 p 17', ['mauss 1925 p 17', 'Mauss 1925 p 17 (1)'])).toBe('Mauss 1925 p 17 (2)');
  });

  it('never gives two notes the same title', () => {
    expect(freeTitle('Ayni', ['Feria'])).toBe('Ayni');
    expect(freeTitle(' Ayni ', ['Feria'])).toBe('Ayni');
    // Case and accents count as the same title, as they do for [[links]].
    expect(freeTitle('Nota sin título', ['nota sin titulo'])).toBe('Nota sin título (1)');
    expect(freeTitle('Nota sin título', ['Nota sin título', 'Nota sin título (1)'])).toBe('Nota sin título (2)');
    const items = [
      { id: 'n1', kind: 'note' as const, title: 'Ayni', deletedAt: null },
      { id: 'n2', kind: 'note' as const, title: 'Old', deletedAt: '2026-12-01' },
      { id: 'b1', kind: 'bibliography' as const, title: 'Essai sur le don', deletedAt: null },
    ];
    expect(noteTitles(items)).toEqual(['Ayni']);
    expect(noteTitles(items, 'n1')).toEqual([]);
  });

  it('starts with the item, then quotes, words and citations that link back', () => {
    const body = noteBody('Essai sur le don', [
      { kind: 'quote', text: 'The gift is\nnever free', citation: 'Mauss 1925, p. 17', annotationId: 'a1' },
      { kind: 'words', text: 'Compare with Malinowski', citation: 'Mauss 1925, p. 18', annotationId: 'a2' },
      { kind: 'cite', text: '', citation: 'Mauss 1925, p. 19', annotationId: 'a3' },
    ]);
    expect(body).toBe(
      '[[Essai sur le don]]\n\n' +
        '> The gift is never free ([Mauss 1925, p. 17](qipu:annotation/a1))\n\n' +
        'Compare with Malinowski ([Mauss 1925, p. 18](qipu:annotation/a2))\n\n' +
        '([Mauss 1925, p. 19](qipu:annotation/a3))\n\n',
    );
    expect(noteBody('Essai sur le don', [])).toBe('[[Essai sur le don]]\n\n');
    expect(annotationIdOf('qipu:annotation/a1')).toBe('a1');
    expect(annotationIdOf('https://example.com')).toBeNull();
  });
});

describe('a note from annotations in several sources', () => {
  it('links each source, then its annotations', () => {
    const rosa = { csl: { interviewer: [], author: [{ literal: 'Doña R.' }] }, year: 2026, title: 'Entrevista a Doña R.' };
    const body = noteBodyFromSources([
      { itemTitle: mauss.title, parts: [notePartOf({ id: 'a1', kind: 'highlight', text: 'Le don oblige', locator: 'p. 17' }, mauss)] },
      { itemTitle: rosa.title, parts: [notePartOf({ id: 'a2', kind: 'comment', text: 'Ver deudas', locator: '¶4' }, rosa), notePartOf({ id: 'a3', kind: 'square', text: null, locator: 'p. 2' }, rosa)] },
    ]);
    expect(body).toBe(
      '[[Essai sur le don]]\n\n> Le don oblige ([Mauss 1925, p. 17](qipu:annotation/a1))\n\n' +
        '[[Entrevista a Doña R.]]\n\nVer deudas ([Doña R. 2026, ¶4](qipu:annotation/a2))\n\n([Doña R. 2026, p. 2](qipu:annotation/a3))\n\n',
    );
  });
});
