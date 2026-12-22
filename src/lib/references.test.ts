import { describe, expect, it } from 'vitest';
import { findCitations, flattenPage, isbnsOf, locateTitles, targetOf, tidy, type CitationTarget } from './references';

const target = (t: Partial<CitationTarget> & { id: string; title: string }): CitationTarget => ({
  surname: null, year: null, doi: null, isbns: [], ...t,
});

const geertz = target({ id: 'geertz', title: 'The Interpretation of Cultures: Selected Essays', surname: 'Geertz', year: 1973 });
const graeber = target({ id: 'graeber', title: 'Debt: The First 5,000 Years', surname: 'Graeber', year: 2011 });
const viveiros = target({ id: 'viveiros', title: 'Métaphysiques cannibales', surname: 'Viveiros de Castro', year: 2009 });
const descola = target({ id: 'descola', title: 'Más allá de naturaleza y cultura', surname: 'Descola', year: 2012 });
const cunha = target({ id: 'cunha', title: 'Antropologia do Brasil: mito, história, etnicidade', surname: 'Cunha', year: 1986 });
const doiPaper = target({ id: 'doi', title: 'Some paper', surname: 'Roe', year: 2020, doi: '10.1086/318444' });
const book = target({ id: 'book', title: 'A book', surname: 'Poe', year: 2001, isbns: ['9780226285030'] });

const one = (pages: string[], targets: CitationTarget[], id?: string) => findCitations(pages, targets, id);

describe('tidy', () => {
  it('drops accents and case, joins hyphenated line breaks, one space for punctuation', () => {
    expect(tidy('Anthro-\npology, Métaphysiques!').text).toBe(' anthropology metaphysiques ');
  });
  it('maps back to the original text', () => {
    const t = tidy('  Hello, World');
    expect(t.from.length).toBe(t.text.length);
  });
});

describe('isbnsOf', () => {
  it('turns ISBN-10 and ISBN-13 into ISBN-13 and ignores invalid ones', () => {
    expect(isbnsOf('0-226-28503-0')).toEqual(['9780226285030']);
    expect(isbnsOf('978-0-226-28503-0')).toEqual(['9780226285030']);
    expect(isbnsOf('1234567890')).toEqual([]);
  });
});

describe('by DOI and ISBN (sure)', () => {
  it('finds a DOI written as a link, split by a line break', () => {
    const text = 'See Roe (2020) https://doi.org/10.1086/\n318444 for details.';
    const [c] = one(['x', text], [doiPaper]);
    expect(c).toMatchObject({ targetId: 'doi', page: 2, confidence: 'sure', via: 'doi' });
    expect(c.snippet).toContain('doi.org');
  });
  it('finds an ISBN written with hyphens, also the other ISBN of the same book', () => {
    const [c] = one(['Poe, A book. Chicago. ISBN 978-0-226-28503-0.'], [book]);
    expect(c).toMatchObject({ targetId: 'book', via: 'isbn', confidence: 'sure' });
    expect(one(['Poe, A book. Chicago. ISBN 0-226-28503-0.'], [book])).toHaveLength(1);
  });
});

describe('by title and author', () => {
  it('a footnote: author and title close together is sure (English)', () => {
    const page = '12. Clifford Geertz, The Interpretation of Cultures (New York: Basic Books, 1973), 5.';
    expect(one([page], [geertz])[0]).toMatchObject({ confidence: 'sure', via: 'title', page: 1 });
  });
  it('a bibliography entry with the subtitle left out is sure', () => {
    const page = 'Geertz, Clifford. 1973. The Interpretation of Cultures. New York: Basic Books.';
    expect(one([page], [geertz])[0]).toMatchObject({ confidence: 'sure' });
  });
  it('Spanish, with accents and a hyphenated line break', () => {
    const page = 'Descola, Philippe (2012). Más allá de natura-\nleza y cultura. Buenos Aires: Amorrortu.';
    expect(one([page], [descola])[0]).toMatchObject({ confidence: 'sure', via: 'title' });
  });
  it('Portuguese: a three-word main title is short, so author and year make it probable', () => {
    const page = 'CUNHA, Manuela Carneiro da. Antropologia do Brasil. São Paulo: Brasiliense, 1986.';
    expect(one([page], [cunha])[0]).toMatchObject({ confidence: 'probable', via: 'short-title' });
    const full = 'CUNHA, M. C. Antropologia do Brasil: mito, história, etnicidade. São Paulo, 1986.';
    expect(one([full], [cunha])[0]).toMatchObject({ confidence: 'sure', via: 'title' });
  });
  it('French, a two-word title is short: author and year make it probable', () => {
    const page = 'Viveiros de Castro, E. 2009. Métaphysiques cannibales. Paris: PUF.';
    expect(one([page], [viveiros])[0]).toMatchObject({ confidence: 'probable', via: 'short-title' });
  });
  it('a short title with no matching year, or only the title, is not saved', () => {
    expect(one(['Viveiros de Castro, Métaphysiques cannibales. Paris, 2015.'], [viveiros])).toEqual([]);
    expect(one(['Les métaphysiques cannibales sont un livre.'], [viveiros])).toEqual([]);
  });
  it('a different year next to the title is another edition: probable', () => {
    const page = 'Geertz, The Interpretation of Cultures (London: Fontana, 1993), 20.';
    expect(one([page], [geertz])[0]).toMatchObject({ confidence: 'probable', via: 'edition' });
  });
  it('a long title with no author near is probable; a short one is not saved', () => {
    const long = target({ ...geertz, title: 'The Interpretation of Cultures in the Modern World Order' });
    const far = 'See also The Interpretation of Cultures in the Modern World Order.' + ' lorem'.repeat(120) + ' Geertz.';
    expect(one([far], [long])[0]).toMatchObject({ confidence: 'probable', via: 'title-only' });
    expect(one(['Debt is a common word. Graeber is not mentioned near it.'], [graeber])).toEqual([]);
  });
  it('only the start of a long title (cut by a page break) is probable', () => {
    const page = 'Geertz, The Interpretation of Cultures in the';
    const [c] = one([page], [target({ ...geertz, title: 'The Interpretation of Cultures in the Modern World Order' })]);
    expect(c).toMatchObject({ confidence: 'probable', via: 'title-start' });
  });
  it('an author and a year alone are not a citation', () => {
    expect(one(['As Geertz (1973) argued, culture is public. Graeber 2011.'], [geertz, graeber])).toEqual([]);
  });
});

describe('one result per item', () => {
  it('keeps the surest match and the first page; never cites itself', () => {
    const pages = [
      'Geertz, The Interpretation of Cultures, 1993 edition.',
      'Geertz, The Interpretation of Cultures (1973).',
      'Geertz, The Interpretation of Cultures (1973).',
    ];
    const found = one(pages, [geertz, graeber]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ page: 2, confidence: 'sure' });
    expect(one(pages, [geertz], 'geertz')).toEqual([]);
  });
  it('tells works of the same author and year apart by their titles', () => {
    const a = target({ id: 'a', title: 'The Politics of Ritual Exchange', surname: 'Smith', year: 2019 });
    const b = target({ id: 'b', title: 'Kinship and the Making of Households', surname: 'Smith', year: 2019 });
    const found = one(['Smith 2019b. Kinship and the Making of Households. Oxford.'], [a, b]);
    expect(found.map((f) => f.targetId)).toEqual(['b']);
  });
  it('skips empty pages (a scanned PDF)', () => {
    expect(one(['', '  '], [geertz])).toEqual([]);
  });
});

describe('targetOf', () => {
  it('takes author, year, DOI and ISBNs from an item; notes give nothing', () => {
    const item = {
      id: 'i', kind: 'bibliography' as const, title: 'T', year: 2001,
      csl: { author: [{ family: 'Poe', given: 'E' }], DOI: 'https://doi.org/10.1086/318444', ISBN: '978-0-226-28503-0' },
    };
    expect(targetOf(item)).toMatchObject({ surname: 'Poe', year: 2001, doi: '10.1086/318444', isbns: ['9780226285030'] });
    expect(targetOf({ ...item, kind: 'note' as const })).toBeNull();
  });
});

describe('citations by author and year', () => {
  const by = (id: string, family: string[], year: number, title = `Work ${id} long enough title here`): CitationTarget => ({ id, title, surname: family[0], people: family, year, doi: null, isbns: [] });
  it('counts one only when a single item fits, as probable', () => {
    const found = findCitations(['as shown (Mauss\n1925: 12) and (Strathern 1988).'], [by('m', ['Mauss'], 1925), by('a', ['Strathern'], 1988), by('b', ['Strathern'], 1988)]);
    expect(found.map((c) => [c.targetId, c.confidence, c.via])).toEqual([['m', 'probable', 'author-year']]);
  });
  it('leaves a place name in doubt alone and locates titles in the flattened page', () => {
    expect(findCitations(['In Argentina (2006) it closed.'], [by('x', ['Geertz'], 2006)])).toEqual([]);
    const [o] = locateTitles(flattenPage('Geertz, The Inter-\npretation of Cultures'), [by('g', ['Geertz'], 1973, 'The Interpretation of Cultures')]);
    expect(flattenPage('Geertz, The Inter-\npretation of Cultures').slice(o.from, o.to)).toBe('The Interpretation of Cultures');
  });
});
