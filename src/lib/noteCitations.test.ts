import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import { citationMarkdown, findNoteCitations, readSelection, selectionCitation, type NoteCitation } from './noteCitations';

const item = (key: string, title: string, family: string[], year: number, extra: Partial<Item> = {}) =>
  ({ id: key, kind: 'bibliography', citekey: key, title, year, deletedAt: null, csl: { author: family.map((f) => ({ family: f })) }, ...extra }) as Item;

const mauss = item('mauss1925', 'Essai sur le don', ['Mauss'], 1925);
const geertz = item('geertz1973', 'The Interpretation of Cultures: Selected Essays', ['Geertz'], 1973);
const am = item('alberti1974', 'Reciprocidad e intercambio en los Andes', ['Alberti', 'Mayer'], 1974);
const a = item('strathern1988a', 'The Gender of the Gift', ['Strathern'], 1988);
const b = item('strathern1988b', 'Dealing with Inequality', ['Strathern'], 1988);
const lib = [mauss, geertz, am, a, b];

const run = (md: string) => findNoteCitations(md, lib);
const rewrite = (c: NoteCitation) => citationMarkdown(c, c.parts.map((p) => p.matches[0]));

describe('findNoteCitations', () => {
  it('reads citations in parentheses, with prefix, page and several works', () => {
    const [c] = run('The gift binds (see Mauss 1925: 12; Alberti & Mayer, 1974, pp. 3-5).');
    expect(rewrite(c)).toBe('[see @mauss1925, p. 12; @alberti1974, pp. 3-5]');
  });
  it('reads a citation in the sentence, leaving the words before the name', () => {
    const [c] = run('Según Mauss (1925: 12), el don obliga.');
    expect(c.text).toBe('Mauss (1925: 12)');
    expect(rewrite(c)).toBe('@mauss1925 [p. 12]');
    expect(rewrite(run('Como mostraron Alberti y Mayer (1974), …')[0])).toBe('@alberti1974');
  });
  it('turns a footnote or a list entry into the full reference or a citation with its page', () => {
    const [c] = run('[^1]: Geertz, Clifford, *The Interpretation of Cultures* (New York, 1973), 5.');
    expect(c.mode).toBe('full');
    expect(rewrite(c)).toBe('[@geertz1973, p. 5]{.full}');
    expect(run('- MAUSS, Marcel. Essai sur le don. Paris: PUF, 1925.')[0].parts[0].matches).toEqual([mauss]);
  });
  it('leaves a sentence that only names a title', () => {
    expect(run('This idea is central to The Interpretation of Cultures and much later work.')).toEqual([]);
  });
  it('offers several works of the same author and year, and reports the missing ones', () => {
    expect(run('(Strathern 1988)')[0].parts[0].matches).toEqual([a, b]);
    const [c] = run('(Graeber 2011)');
    expect(c.parts[0]).toMatchObject({ matches: [], work: { surname: 'Graeber', year: '2011' } });
  });
  it('keeps what is known of a missing reference, to add it', () => {
    const [c] = run('Graeber, David. 2011. Debt: The First 5,000 Years. New York. https://doi.org/10.1000/xyz123');
    expect(c.parts[0]).toMatchObject({ matches: [], work: { surname: 'Graeber', year: '2011', title: 'Debt: The First 5,000 Years', doi: '10.1000/xyz123' } });
  });
  it('does not touch Qipu citations, code, links or plain years', () => {
    expect(run('[@mauss1925, p. 2] and @geertz1973, `(Mauss 1925)`, [[Mauss (1925)]], in 1925 (about 1973).')).toEqual([]);
    expect(run('```\n(Mauss 1925)\n```')).toEqual([]);
  });
});

const years = (md: string) => run(md).map((c) => c.parts.map((p) => `${p.names} ${p.work.year} ${p.locator}`.trim()));

describe('harder citations', () => {
  it('reads several years of one author, never taking a year for a page', () => {
    expect(years('(Marins 2020, 2020b, 2025)')).toEqual([['Marins 2020', 'Marins 2020b', 'Marins 2025']]);
    const [c] = run('Marins (2020, 2025) sostiene…');
    expect(c).toMatchObject({ text: '(2020, 2025)', mode: 'paren' });
    expect(c.parts.map((p) => p.locator)).toEqual(['', '']);
  });
  it('reads works separated by commas, no date, original year, roman pages and particles', () => {
    expect(years('(Marins, 2020, Zelizer, 2011)')).toEqual([['Marins 2020', 'Zelizer 2011']]);
    expect(years('(Bourdieu s.f.) y (Marins en prensa)')).toEqual([['Bourdieu s.f.'], ['Marins en prensa']]);
    expect(years('(Mauss [1925] 2009) y (Mauss 1925, XII)')).toEqual([['Mauss 2009'], ['Mauss 1925 p. XII']]);
    expect(run('Van der Linden (2008)')[0].text).toBe('Van der Linden (2008)');
    expect(years('(CEPAL [Comisión Económica] 2019)')).toEqual([['CEPAL 2019']]);
  });
  it('keeps the words around a citation inside its parentheses', () => {
    const [c] = run('(véase Mauss 1925 para una discusión)');
    expect(rewrite(c)).toBe('[véase @mauss1925, para una discusión]');
  });
  it('asks about places and about "Ibid."', () => {
    expect(run('En Argentina (2006) hubo cambios.')[0].doubt).toBe('place');
    const [, back] = run('(Mauss 1925: 12). Luego (Ibíd., p. 4).');
    expect(back.doubt).toBe('back');
    expect(rewrite(back)).toBe('[@mauss1925, p. 4]');
    expect(run('[@geertz1973] dice. Ibid.')[0].parts[0].matches).toEqual([geertz]);
    expect(run('Ibid., p. 3')).toEqual([]);
  });
  it('does not read other parentheses', () => {
    expect(run('(published in 1925) (ver tabla 2) (1914-1918)')).toEqual([]);
  });
});

describe('text marked by hand', () => {
  it('guesses authors, year and page', () => {
    expect(readSelection('Alberti y Mayer 1974: 21')).toEqual({ names: 'Alberti y Mayer', year: '1974', locator: 'p. 21' });
  });
  it('takes the parentheses around it and refuses a Qipu citation or several lines', () => {
    const md = 'x (Mauss 1925) y [@geertz1973]\nz';
    expect(selectionCitation(md, 3, 13)).toMatchObject({ text: '(Mauss 1925)' });
    expect(selectionCitation(md, 17, 30)).toBeNull();
    expect(selectionCitation(md, 0, md.length)).toBeNull();
  });
});
