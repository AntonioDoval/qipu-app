import { describe, expect, it } from 'vitest';
import { annotationIdOf, citationFor, noteBody, plainTitle, uniqueTitle } from './noteFrom';

const mauss = { title: 'Essai sur le don', year: 1925, csl: { author: [{ family: 'Mauss', given: 'Marcel' }] } };

describe('notes from reading', () => {
  it('titles without punctuation, numbered when taken', () => {
    expect(plainTitle(citationFor(mauss, 'p. 17'))).toBe('Mauss 1925 p 17');
    expect(plainTitle(citationFor(mauss, 'pp. 17–20'))).toBe('Mauss 1925 pp 17–20');
    expect(plainTitle(citationFor(mauss, null))).toBe('Mauss 1925');
    expect(uniqueTitle('Mauss 1925 p 17', ['Other'])).toBe('Mauss 1925 p 17');
    expect(uniqueTitle('Mauss 1925 p 17', ['mauss 1925 p 17', 'Mauss 1925 p 17 - 2'])).toBe('Mauss 1925 p 17 - 3');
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
