import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CITATION_STYLES, readCustomStyle } from './citationStyles';
import { htmlToMarkdown, makeCiter, parseLocator, withoutOuterParens } from './citations';

const csl = (file: string) => readFileSync(join(process.cwd(), 'public/csl', file), 'utf8');
const locales = { 'es-ES': csl('locales-es-ES.xml'), 'en-US': csl('locales-en-US.xml'), 'pt-BR': csl('locales-pt-BR.xml') };
const citer = (id: string, lang = 'es-ES') => makeCiter(csl(`${id}.csl`), locales, lang);

const mauss = {
  id: 'm',
  kind: 'bibliography' as const,
  type: 'article-journal',
  title: 'Essai sur le don',
  csl: { author: [{ family: 'Mauss', given: 'Marcel' }], issued: { 'date-parts': [[1925]] }, 'container-title': "L'Année sociologique", language: 'fr' },
};
const alberti = {
  id: 'a',
  kind: 'bibliography' as const,
  type: 'book',
  title: 'Reciprocidad e intercambio en los Andes peruanos',
  csl: { author: [{ family: 'Alberti', given: 'Giorgio' }, { family: 'Mayer', given: 'Enrique' }], issued: { 'date-parts': [[1974]] }, publisher: 'IEP' },
};
const rosa = { id: 'r', kind: 'source' as const, type: 'interview', title: 'Entrevista a Doña R.', csl: { author: [{ literal: 'Doña R.' }], issued: { 'date-parts': [[2026, 3, 14]] } } };

describe('citations', () => {
  it('reads locators', () => {
    expect(parseLocator('p. 81')).toEqual({ label: 'page', locator: '81' });
    expect(parseLocator('pp. 8–9')).toEqual({ label: 'page', locator: '8–9' });
    expect(parseLocator('¶4')).toEqual({ label: 'paragraph', locator: '4' });
    expect(parseLocator('12')).toEqual({ label: 'page', locator: '12' });
    expect(parseLocator('Caja 14')).toBeNull();
    expect(parseLocator(null)).toBeNull();
  });

  it('cites in every bundled style without the outer parentheses', () => {
    for (const s of CITATION_STYLES) {
      for (const lang of ['es-ES', 'en-US', 'pt-BR']) {
        const c = citer(s.id, lang).cite(mauss, 'p. 81');
        expect(c?.text, `${s.id} ${lang}`).toContain('Mauss');
        expect(c?.text.startsWith('(')).toBe(false);
      }
    }
  }, 60_000);

  it('follows each style', () => {
    expect(citer('apa').cite(mauss, 'p. 81')?.text).toBe('Mauss, 1925, p. 81');
    expect(citer('apa').cite(alberti, 'pp. 12–13')?.text).toBe('Alberti & Mayer, 1974, pp. 12–13');
    expect(citer('american-anthropological-association').cite(alberti, 'p. 12')?.text).toBe('Alberti y Mayer 1974:12');
    expect(citer('american-anthropological-association', 'en-US').cite(alberti, 'p. 12')?.text).toBe('Alberti and Mayer 1974:12');
    expect(citer('american-anthropological-association', 'pt-BR').cite(alberti, 'p. 12')?.text).toBe('Alberti e Mayer 1974:12');
    expect(citer('apa', 'pt-BR').cite(rosa, '¶4')?.text).toBe('Doña R., comunicação pessoal, 14 de março de 2026, par. 4');
    expect(citer('modern-language-association').cite(mauss, 'p. 81')?.text).toBe('Mauss 81');
    expect(citer('apa').cite(rosa, '¶4')?.text).toBe('Doña R., comunicación personal, 14 de marzo de 2026, párr. 4');
    expect(citer('apa').cite(mauss, null)?.text).toBe('Mauss, 1925');
  });

  it('gives the short note in note styles, with italics in Markdown and HTML', () => {
    const chicago = citer('chicago-notes-bibliography');
    expect(chicago.noteStyle).toBe(true);
    const c = chicago.cite(alberti, 'p. 12');
    expect(c?.markdown).toBe('Alberti y Mayer, *Reciprocidad e intercambio en los Andes peruanos*, 12');
    expect(c?.html).toBe('Alberti y Mayer, <i>Reciprocidad e intercambio en los Andes peruanos</i>, 12');
    expect(citer('apa').noteStyle).toBe(false);
  });

  it('adds a locator styles do not know as it is', () => {
    expect(citer('apa').cite(mauss, 'Caja 14')?.text).toBe('Mauss, 1925, Caja 14');
  });

  it('cleans up citeproc output', () => {
    expect(withoutOuterParens('(Mauss, 1925)')).toBe('Mauss, 1925');
    expect(withoutOuterParens('(a) (b)')).toBe('(a) (b)');
    expect(withoutOuterParens('Mauss (1925)')).toBe('Mauss (1925)');
    expect(htmlToMarkdown('A &#38; B, <i>Título</i>')).toBe('A & B, *Título*');
  });

  it('accepts independent .csl files only', () => {
    expect(readCustomStyle(csl('apa.csl'))).toMatchObject({ noteStyle: false });
    expect(readCustomStyle(csl('apa.csl'))).toMatchObject({ title: 'APA Style 7th edition' });
    expect(readCustomStyle(csl('chicago-notes-bibliography.csl'))).toMatchObject({ noteStyle: true });
    const dependent = '<?xml version="1.0"?><style xmlns="http://purl.org/net/xbiblio/csl" class="in-text" version="1.0"><info><title>X</title><link href="http://www.zotero.org/styles/apa" rel="independent-parent"/></info></style>';
    expect(readCustomStyle(dependent)).toEqual({ problem: 'dependent' });
    expect(readCustomStyle('hello')).toEqual({ problem: 'notXml' });
    expect(readCustomStyle('<html></html>')).toEqual({ problem: 'notStyle' });
  });

  it('makes a reference list, sorted by the style, with italics and hanging indent', () => {
    const apa = citer('apa').bibliography([mauss, alberti]);
    expect(apa?.count).toBe(2);
    expect(apa?.text).toBe(
      'Alberti, G., & Mayer, E. (1974). Reciprocidad e intercambio en los Andes peruanos. IEP.\nMauss, M. (1925). Essai sur le don. L’Année sociologique.',
    );
    expect(apa?.markdown.split('\n\n')[0]).toBe('Alberti, G., & Mayer, E. (1974). *Reciprocidad e intercambio en los Andes peruanos*. IEP.');
    expect(apa?.html).toContain('<p style="margin:0 0 0 0.5in;text-indent:-0.5in">Alberti, G., &#38; Mayer, E. (1974). <i>Reciprocidad');
    // AAA: the authors on a line of their own, then the year and the rest.
    const aaa = citer('american-anthropological-association').bibliography([alberti]);
    expect(aaa?.text).toBe('Alberti, Giorgio, y Enrique Mayer\n1974 Reciprocidad e intercambio en los Andes peruanos. IEP.');
  });

  it('writes a note’s citations as they read in the text', () => {
    const mauss2 = { ...mauss, id: 'm2', title: 'Sociologie et anthropologie' };
    const apa = citer('apa');
    const [paren, narrative, noAuthor, several, prefixed, unknown] = apa.clusters(
      [mauss, mauss2, alberti],
      [
        { mode: 'paren', parts: [{ id: 'm', locator: 'p. 81' }] },
        { mode: 'narrative', parts: [{ id: 'm', locator: 'p. 81' }] },
        { mode: 'paren', parts: [{ id: 'm', locator: null, suppressAuthor: true }] },
        { mode: 'paren', parts: [{ id: 'a', locator: null }, { id: 'm2', locator: 'cap. 2' }] },
        { mode: 'paren', parts: [{ id: 'a', locator: 'fol. 3', prefix: 'véase' }] },
        { mode: 'paren', parts: [{ id: 'nope', locator: null }] },
      ],
    );
    // Two works by Mauss from 1925 in the same note: 1925a and 1925b.
    expect(paren?.text).toBe('(Mauss, 1925a, p. 81)');
    expect(narrative?.text).toBe('Mauss (1925a, p. 81)');
    expect(noAuthor?.text).toBe('(1925a)');
    expect(several?.text).toBe('(Alberti & Mayer, 1974; Mauss, 1925b, Capítulo 2)');
    expect(prefixed?.text).toBe('(véase Alberti & Mayer, 1974, Folio 3)');
    expect(unknown).toBeNull();
    expect(paren?.html).toBe('(Mauss, 1925a, p. 81)');
  });

  it('a locator the style does not know is written as typed', () => {
    const [c] = citer('apa').clusters([rosa], [{ mode: 'paren', parts: [{ id: 'r', locator: 'min. 12' }] }]);
    expect(c?.text).toContain('min. 12');
  });

  it('shows a citation in full as its reference-list entry, with what was written around the key', () => {
    const [one, two] = citer('apa').clusters([mauss, alberti], [
      { mode: 'full', parts: [{ id: 'm', locator: 'pp. 30–60' }] },
      { mode: 'full', parts: [{ id: 'a', locator: null, prefix: 'Leer:' }] },
    ]);
    expect(one?.text).toBe('Mauss, M. (1925). Essai sur le don. L’Année sociologique. pp. 30–60');
    expect(one?.markdown).toBe('Mauss, M. (1925). Essai sur le don. *L’Année sociologique*. pp. 30–60');
    expect(two?.text).toBe('Leer: Alberti, G., & Mayer, E. (1974). Reciprocidad e intercambio en los Andes peruanos. IEP.');
    expect(citer('apa').clusters([mauss], [{ mode: 'full', parts: [{ id: 'nobody', locator: null }] }])).toEqual([null]);
  });

  it('note styles give their short note', () => {
    const [c] = citer('chicago-notes-bibliography').clusters([mauss], [{ mode: 'paren', parts: [{ id: 'm', locator: 'p. 81' }] }]);
    expect(c?.text).toBe('Mauss, «Essai sur le don», 81');
  });
});

describe('citations of a whole document (export)', () => {
  it('in-text styles keep the citation in the text, with no footnote', () => {
    const out = citer('apa').document([mauss, alberti], [
      { mode: 'paren', parts: [{ id: 'm', locator: 'p. 81' }] },
      { mode: 'narrative', parts: [{ id: 'a', locator: null }] },
    ]);
    expect(out.map((c) => [c.text?.text, c.note])).toEqual([
      ['(Mauss, 1925, p. 81)', null],
      ['Alberti & Mayer (1974)', null],
    ]);
  });

  it('note styles make footnotes: in full the first time, short after (the style decides about ibid.)', () => {
    const out = citer('chicago-notes-bibliography', 'en-US').document([mauss, alberti], [
      { mode: 'paren', parts: [{ id: 'm', locator: 'p. 81' }] },
      { mode: 'paren', parts: [{ id: 'a', locator: 'p. 12' }] },
      { mode: 'narrative', parts: [{ id: 'm', locator: 'p. 90' }] },
      { mode: 'paren', parts: [{ id: 'm', locator: 'p. 90' }] },
      { mode: 'paren', parts: [{ id: 'nobody', locator: null }] },
    ]);
    const notes = out.map((c) => c.note?.text ?? null);
    expect(notes[0]).toMatch(/^Marcel Mauss, “Essai sur le don,” L’Année sociologique, 1925, 81\.$/);
    expect(notes[1]).toMatch(/^Giorgio Alberti and Enrique Mayer, Reciprocidad e Intercambio En Los Andes Peruanos \(IEP, 1974\), 12\.$/);
    expect(notes[2]).toBe('Mauss, “Essai sur le don,” 90.');
    expect(notes[3]).toBe('Mauss, “Essai sur le don,” 90.');
    expect(notes[4]).toBeNull();
    expect(out[2].text?.text).toBe('Mauss');
    const once = citer('chicago-notes-bibliography', 'en-US').document([mauss], [{ mode: 'narrative', parts: [{ id: 'm', locator: null }] }]);
    expect(once[0].text?.text).toBe('Marcel Mauss');
    expect(out[0].text).toBeNull();
  });

  it('a citation in full is the reference-list entry, in the text and never a footnote', () => {
    const apa = citer('apa').document([mauss, alberti], [
      { mode: 'full', parts: [{ id: 'a', locator: null }] },
      { mode: 'paren', parts: [{ id: 'm', locator: 'p. 81' }] },
    ]);
    expect(apa[0]).toEqual({
      text: expect.objectContaining({ text: 'Alberti, G., & Mayer, E. (1974). Reciprocidad e intercambio en los Andes peruanos. IEP.' }),
      note: null,
    });
    const chicago = citer('chicago-notes-bibliography', 'en-US').document([mauss, alberti], [
      { mode: 'full', parts: [{ id: 'm', locator: null }] },
      { mode: 'paren', parts: [{ id: 'm', locator: 'p. 81' }] },
    ]);
    expect(chicago[0].note).toBeNull();
    expect(chicago[0].text?.text).toBe('Mauss, Marcel. “Essai sur le don.” L’Année sociologique, 1925.');
    // The first footnote is still the first time the work is cited in a note: in full.
    expect(chicago[1].note?.text).toMatch(/^Marcel Mauss, “Essai sur le don,”/);
  });

  it('gives each reference-list entry and the hanging indent', () => {
    const b = citer('apa').bibliography([mauss, alberti]);
    expect(b?.entries).toEqual([
      'Alberti, G., &#38; Mayer, E. (1974). <i>Reciprocidad e intercambio en los Andes peruanos</i>. IEP.',
      'Mauss, M. (1925). Essai sur le don. <i>L’Année sociologique</i>.',
    ]);
    expect(b?.hangingIndent).toBe(true);
  });

  it('puts a post’s handle after its author in the reference list, not in the text (APA)', () => {
    const post = {
      id: 'p',
      kind: 'source' as const,
      type: 'post',
      title: 'We need more vaccines for everyone',
      csl: { author: [{ family: 'Gates', given: 'Bill' }], issued: { 'date-parts': [[2020, 5, 3]] }, 'container-title': 'X', genre: 'Post', URL: 'https://x.com/BillGates/status/1' },
      metadata: { handle: 'BillGates' },
    };
    const apa = citer('apa', 'en-US');
    expect(apa.cite(post, null)?.text).toBe('Gates, 2020');
    const entry = apa.bibliography([post])?.text ?? '';
    expect(entry).toContain('Gates, B. [@BillGates]. (2020, May 3). We need more vaccines for everyone [Post]. X.');
    // With only a handle, the handle is the author.
    const anon = { ...post, id: 'q', csl: { ...post.csl, author: [] } };
    expect(apa.cite(anon, null)?.text).toBe('@BillGates, 2020');
  });
});
