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

  it('starts with the item’s citation, then quotes, words and citations', () => {
    const essai = { title: 'Essai sur le don', citekey: 'mauss1925' };
    const body = noteBody(essai, [
      { kind: 'quote', text: 'The gift is\nnever free', locator: 'p. 17', annotationId: 'a1' },
      { kind: 'words', text: 'Compare with Malinowski', locator: 'p. 18', annotationId: 'a2' },
      { kind: 'cite', text: '', locator: 'p. 19', annotationId: 'a3' },
    ]);
    expect(body).toBe('@mauss1925\n\n> The gift is never free [@mauss1925, p. 17]\n\nCompare with Malinowski [@mauss1925, p. 18]\n\n[@mauss1925, p. 19]\n\n');
    expect(noteBody(essai, [])).toBe('@mauss1925\n\n');
    // Without a citekey: a [[link]] and the title.
    expect(noteBody({ title: 'Essai [sur] le don', citekey: null }, [{ kind: 'cite', text: '', locator: null, annotationId: 'a' }])).toBe(
      '[[Essai sur le don]]\n\n(Essai sur le don)\n\n',
    );
    // Older notes' links back to a passage are still read.
    expect(annotationIdOf('qipu:annotation/a1')).toBe('a1');
    expect(annotationIdOf('https://example.com')).toBeNull();
  });
});

describe('a note from annotations in several sources', () => {
  it('cites each source, then its annotations', () => {
    const body = noteBodyFromSources([
      { source: { title: mauss.title, citekey: 'mauss1925' }, parts: [notePartOf({ id: 'a1', kind: 'highlight', text: 'Le don oblige', locator: 'p. 17' })] },
      {
        source: { title: 'Entrevista a Doña R.', citekey: 'donar2026' },
        parts: [notePartOf({ id: 'a2', kind: 'comment', text: 'Ver deudas', locator: '¶4' }), notePartOf({ id: 'a3', kind: 'square', text: null, locator: 'p. 2' })],
      },
    ]);
    expect(body).toBe(
      '@mauss1925\n\n> Le don oblige [@mauss1925, p. 17]\n\n' + '@donar2026\n\nVer deudas [@donar2026, ¶4]\n\n[@donar2026, p. 2]\n\n',
    );
  });
});
