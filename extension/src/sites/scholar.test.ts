import { describe, expect, it } from 'vitest';
import { agrees, detailsOf } from '../hit';
import { hitOf, isScholarList, type RawHit } from './scholar';

const raw = (x: Partial<RawHit>): RawHit => ({ kinds: '', title: 'Machos que se la bancan', href: 'https://www.scielo.org.mx/a', byline: 'HM Palermo\u00a0- Desacatos, 2015 - scielo.org.mx', ...x });
const read = (x: Partial<RawHit>) => hitOf(raw(x))!;

describe('a result of Google Scholar', () => {
  it('knows its lists in every country, and nothing else', () => {
    expect(isScholarList('https://scholar.google.com.ar/scholar?q=palermo')).toBe(true);
    expect(isScholarList('https://scholar.google.com/citations?user=x')).toBe(false);
    expect(isScholarList('https://scholar.google.com.evil.org/scholar')).toBe(false);
  });
  it('reads authors, journal and year', () => {
    expect(read({})).toMatchObject({ type: 'article-journal', authors: [{ family: 'Palermo', given: 'H. M.' }], container: 'Desacatos', year: 2015, cut: false });
    expect(read({ byline: 'M de la Cadena, N Radetich… - Current Anthropology, 2010 - journals.uchicago.edu' }).authors).toEqual([{ family: 'de la Cadena', given: 'M.' }, { family: 'Radetich', given: 'N.' }]);
  });
  it('reads a book, and what has only a year, only a site or nothing', () => {
    expect(read({ kinds: '[LIBRO][B]', byline: 'HM Palermo - 2012 - academia.edu' })).toMatchObject({ type: 'book', year: 2012, container: '' });
    expect(read({ byline: 'HM Palermo - academia.edu' })).toMatchObject({ year: null, container: '' });
    expect(read({ byline: 'HM Palermo - 1999' })).toMatchObject({ year: 1999, container: '' });
    expect(read({ byline: '' })).toMatchObject({ authors: [], year: null });
  });
  it('never keeps half a journal’s name', () => {
    expect(read({ byline: 'L Reygadas - Revista latinoamericana de …, 2020 - redalyc.org' })).toMatchObject({ container: '', year: 2020 });
    expect(read({ byline: 'L Reygadas - Alteridades - Nueva época, 2020 - redalyc.org' }).container).toBe('Alteridades - Nueva época');
  });
  it('knows a title cut short', () => {
    expect(read({ title: '[PDF] Trabajo mediado por tecnologías digitales …' })).toMatchObject({ title: 'Trabajo mediado por tecnologías digitales', cut: true });
  });
  it('knows where its PDF is', () => {
    expect(read({ side: { kind: '[PDF] scielo.org.mx', href: 'https://www.scielo.org.mx/a.pdf' } }).pdf).toBe('https://www.scielo.org.mx/a.pdf');
    expect(read({ side: { kind: '[HTML] scielo.org.mx', href: 'https://www.scielo.org.mx/a' } }).pdf).toBeUndefined();
    expect(read({ kinds: '[PDF]', href: 'https://core.ac.uk/x' }).pdf).toBe('https://core.ac.uk/x');
    expect(read({}).pdf).toBeUndefined();
  });
  it('tidies the addresses and reads what they say', () => {
    expect(read({ href: 'https://books.google.com/books?hl=es&lr=&id=AbC_1&oi=fnd&pg=PA1&ots=x&sig=y' })).toMatchObject({ url: 'https://books.google.com/books?id=AbC_1', googleBook: 'AbC_1' });
    expect(read({ href: 'https://www.tandfonline.com/doi/abs/10.1080/123.456' }).doi).toBe('10.1080/123.456');
    expect(read({ href: 'javascript:alert(1)' }).url).toBe('');
    expect(read({ href: 'https://scholar.google.com/scholar?cluster=1' }).url).toBe('');
  });
});

describe('the details of a result', () => {
  const work = (x: object = {}) => ({ DOI: '10.29340/47.1', type: 'journal-article', title: ['Machos que se la bancan'], author: [{ given: 'Hernán M.', family: 'Palermo' }], issued: { 'date-parts': [[2015, 4]] }, 'container-title': ['Desacatos'], ...x });
  const web = (answer: (url: string) => unknown) => (async (url: string) => {
    const body = answer(url);
    return { ok: !!body, json: async () => body };
  }) as unknown as typeof fetch;
  const byTitle = (...items: object[]) => web((u) => (u.includes('query.bibliographic') ? { message: { items } } : null));

  it('come from the catalogue when title, author and year agree', async () => {
    expect(await detailsOf(read({}), undefined, byTitle(work({ author: [{ family: 'Otra', given: 'A.' }] }), work()))).toMatchObject({
      check: false,
      title: 'Machos que se la bancan',
      csl: { DOI: '10.29340/47.1', author: [{ given: 'Hernán M.', family: 'Palermo' }], URL: 'https://www.scielo.org.mx/a' },
    });
  });
  it('come from the list, to be checked, when they don’t, or offline', async () => {
    for (const f of [byTitle(work({ issued: { 'date-parts': [[2009]] } })), byTitle(work({ type: 'book' })), byTitle(), web(() => null)])
      expect(await detailsOf(read({}), undefined, f)).toMatchObject({ check: true, csl: { author: [{ family: 'Palermo', given: 'H. M.' }], 'container-title': 'Desacatos', issued: { 'date-parts': [[2015]] } } });
  });
  it('take the DOI of the address, unless it is of another work', async () => {
    const hit = read({ href: 'https://doi.org/10.29340/47.1' });
    expect(await detailsOf(hit, undefined, web((u) => (u.includes('/works/10.29340') ? { message: work() } : null)))).toMatchObject({ check: false });
    expect(await detailsOf(hit, undefined, web((u) => (u.includes('/works/10.29340') ? { message: work({ title: ['Something else entirely'] }) } : null)))).toMatchObject({ check: true, csl: { DOI: '10.29340/47.1' } });
  });
  it('come first from the article’s own page, when the browser lets it be read', async () => {
    const page = (title: string, over: [string, string][] = []) => async (url: string) => ({
      url, title: '', lang: 'es', contentType: 'text/html', canonical: '', links: [], coins: '', empty: false,
      metas: [['citation_title', title], ['citation_author', 'Palermo, Hernán M.'], ['citation_journal_title', 'Desacatos'], ['citation_date', '2015'], ['citation_volume', '47'], ...over] as [string, string][],
    });
    const found = await detailsOf(read({}), page('Machos que se la bancan: masculinidad y disciplina fabril', [['citation_pdf_url', '/pdf/a.pdf']]), byTitle());
    expect(found).toMatchObject({ check: false, csl: { author: [{ family: 'Palermo', given: 'Hernán M.' }], volume: '47' }, pdfs: ['https://www.scielo.org.mx/pdf/a.pdf'] });
    // A page about something else (a sign-in, the whole issue), or none at all.
    expect(await detailsOf(read({}), page('Número completo'), byTitle())).toMatchObject({ check: true });
    expect(await detailsOf(read({}), async () => null, byTitle(work()))).toMatchObject({ check: false });
    // Its own address: the title may be in another language.
    expect(await detailsOf({ ...read({}), own: true }, page('Tough guys who can take it'), byTitle())).toMatchObject({ check: false, title: 'Tough guys who can take it' });
  });
  it('take a book from Google Books, by its number there', async () => {
    const hit = read({ kinds: '[LIBRO]', title: 'Cadenas de oro negro', byline: 'HM Palermo - 2012 - books.google.com', href: 'https://books.google.com/books?id=AbC' });
    const volume = { title: 'Cadenas de oro negro', subtitle: 'en el esplendor y ocaso de YPF', authors: ['Hernán M. Palermo'], publisher: 'Antropofagia', publishedDate: '2012-05', industryIdentifiers: [{ type: 'ISBN_13', identifier: '9789871238910' }] };
    expect(await detailsOf(hit, undefined, web((u) => (u.endsWith('/volumes/AbC') ? { volumeInfo: volume } : null)))).toMatchObject({ check: false, type: 'book', title: 'Cadenas de oro negro: en el esplendor y ocaso de YPF', csl: { publisher: 'Antropofagia', ISBN: '9789871238910' } });
  });
  it('know a compound surname that the list shortens', () => {
    const c = { title: 'Culturas híbridas', type: 'book', csl: { author: [{ family: 'García Canclini', given: 'Néstor' }], issued: { 'date-parts': [[1990]] } }, source: 'crossref', confidence: 'medium' } as const;
    expect(agrees(read({ kinds: '[LIBRO]', title: 'Culturas híbridas', byline: 'NG Canclini - 1990 - x.org' }), { ...c, csl: { ...c.csl, author: [...c.csl.author], issued: { 'date-parts': [[1990]] } } })).toBe(true);
  });
});
