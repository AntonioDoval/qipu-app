import { describe, expect, it } from 'vitest';
import type { DocumentCitation } from '../citations';
import { htmlInlines, noteDocument, prepareNote, type DocInline } from './noteDocument';

const ids: Record<string, string> = { mauss1925: 'm', alberti1974: 'a' };
const idOf = (key: string) => ids[key] ?? null;
const cite = (html: string): DocumentCitation => ({ text: { text: html, markdown: html, html }, note: null });
const foot = (html: string, author?: string): DocumentCitation => ({
  text: author ? { text: author, markdown: author, html: author } : null,
  note: { text: html, markdown: html, html },
});
const labels = { references: 'Referencias' };

describe('a note as a document', () => {
  const md = [
    '# Ayni y don',
    '',
    'El don obliga [@mauss1925, p. 81]. Como muestran @alberti1974 [cap. 2], y ver [[Otra nota]] y [[Larga|esa nota]]. #Tesis_grado',
    '',
    'Falta [@nadie2000] y `[@mauss1925]` es código.',
  ].join('\n');

  it('finds the citations the style must format, and the works cited', () => {
    const p = prepareNote(md, idOf);
    expect(p.clusters).toEqual([
      { mode: 'paren', parts: [{ id: 'm', locator: 'p. 81', prefix: undefined, suppressAuthor: undefined }] },
      { mode: 'narrative', parts: [{ id: 'a', locator: 'cap. 2', prefix: undefined, suppressAuthor: undefined }] },
    ]);
    expect(p.citedIds).toEqual(['m', 'a']);
  });

  it('in-text styles: citations in the text, links as italic titles, tags as words, unknown keys as written', () => {
    const p = prepareNote(md, idOf);
    const doc = noteDocument('Ayni', p, [cite('(Mauss, 1925, p. 81)'), cite('Alberti y Mayer (1974, cap. 2)')], { entries: ['Mauss, M. (1925). <i>Essai</i>.'], hangingIndent: true }, labels);
    expect(doc.title).toBe('Ayni');
    expect(doc.blocks[0]).toEqual({ t: 'h', level: 1, c: [{ t: 'text', v: 'Ayni y don' }] });
    expect(doc.blocks[1]).toEqual({
      t: 'p',
      c: [
        { t: 'text', v: 'El don obliga (Mauss, 1925, p. 81). Como muestran Alberti y Mayer (1974, cap. 2), y ver ' },
        { t: 'em', c: [{ t: 'text', v: 'Otra nota' }] },
        { t: 'text', v: ' y ' },
        { t: 'em', c: [{ t: 'text', v: 'esa nota' }] },
        { t: 'text', v: '. Tesis grado' },
      ],
    });
    expect(doc.blocks[2]).toEqual({
      t: 'p',
      c: [{ t: 'text', v: 'Falta [@nadie2000] y ' }, { t: 'code', v: '[@mauss1925]' }, { t: 'text', v: ' es código.' }],
    });
    expect(doc.references).toEqual({
      heading: 'Referencias',
      entries: [[{ t: 'text', v: 'Mauss, M. (1925). ' }, { t: 'em', c: [{ t: 'text', v: 'Essai' }] }, { t: 'text', v: '.' }]],
      hangingIndent: true,
    });
  });

  it('note styles: a footnote right after the word, and the author in the sentence for @key', () => {
    const p = prepareNote('El don obliga [@mauss1925, p. 81]. Según @alberti1974 [p. 3].', idOf);
    const doc = noteDocument('x', p, [foot('Marcel Mauss, <i>Essai</i>, 81.'), foot('Alberti y Mayer, <i>Reciprocidad</i>, 3.', 'Alberti y Mayer')], null, labels);
    const note = (c: DocInline[]): DocInline => ({ t: 'note', c });
    expect(doc.blocks[0]).toEqual({
      t: 'p',
      c: [
        { t: 'text', v: 'El don obliga' },
        note([{ t: 'text', v: 'Marcel Mauss, ' }, { t: 'em', c: [{ t: 'text', v: 'Essai' }] }, { t: 'text', v: ', 81.' }]),
        { t: 'text', v: '. Según Alberti y Mayer' },
        note([{ t: 'text', v: 'Alberti y Mayer, ' }, { t: 'em', c: [{ t: 'text', v: 'Reciprocidad' }] }, { t: 'text', v: ', 3.' }]),
        { t: 'text', v: '.' },
      ],
    });
    expect(doc.references).toBeNull();
  });

  it('keeps quotes, lists and links to the web; old links inside Qipu keep only their words', () => {
    const p = prepareNote('> “Le don” [@mauss1925]\n\n- uno\n- [dos](https://ejemplo.org)\n- [tres](qipu:annotation/1)', idOf);
    const doc = noteDocument('x', p, [cite('(Mauss, 1925)')], null, labels);
    expect(doc.blocks[0]).toEqual({ t: 'quote', c: [{ t: 'p', c: [{ t: 'text', v: '“Le don” (Mauss, 1925)' }] }] });
    expect(doc.blocks[1]).toEqual({
      t: 'list',
      ordered: false,
      start: 1,
      items: [
        [{ t: 'p', c: [{ t: 'text', v: 'uno' }] }],
        [{ t: 'p', c: [{ t: 'link', href: 'https://ejemplo.org', c: [{ t: 'text', v: 'dos' }] }] }],
        [{ t: 'p', c: [{ t: 'text', v: 'tres' }] }],
      ],
    });
  });

  it('writes a citation the style could not make as it is in the note', () => {
    const p = prepareNote('Ver [@mauss1925].', idOf);
    expect(noteDocument('x', p, [{ text: null, note: null }], null, labels).blocks[0]).toEqual({ t: 'p', c: [{ t: 'text', v: 'Ver [@mauss1925].' }] });
  });

  it('reads citeproc HTML: italics, bold, entities and line breaks', () => {
    expect(htmlInlines('A &#38; B, <i>Título <b>x</b></i><br><span class="x">y</span>')).toEqual([
      { t: 'text', v: 'A & B, ' },
      { t: 'em', c: [{ t: 'text', v: 'Título ' }, { t: 'strong', c: [{ t: 'text', v: 'x' }] }] },
      { t: 'br' },
      { t: 'text', v: 'y' },
    ]);
  });
});
