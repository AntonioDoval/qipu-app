import { describe, expect, it } from 'vitest';
import { lookupDetails, lookupIdentifier, overlap, splitName, type Clues } from './index';

const clues = (over: Partial<Clues>): Clues => ({ dois: [], isbns: [], titleGuess: null, pdfTitle: null, pdfAuthor: null, ...over });

/** A fake network: answers by URL prefix, records what was asked. */
function fakeFetch(routes: Record<string, unknown>) {
  const asked: string[] = [];
  const f = (async (input: RequestInfo | URL) => {
    const url = String(input);
    asked.push(url);
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(routes[key]), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { f, asked };
}

const work = {
  DOI: '10.1086/318444',
  type: 'journal-article',
  title: ['Reciprocity and <i>Exchange</i>'],
  subtitle: ['in the Peruvian Andes'],
  author: [{ given: 'Giorgio', family: 'Alberti' }, { given: 'Enrique', family: 'Mayer' }],
  'container-title': ['Current Anthropology'],
  issued: { 'date-parts': [[1974, 6]] },
  volume: '15',
  issue: '2',
  page: '1-20',
  publisher: 'University of Chicago Press',
};

describe('lookupDetails', () => {
  it('DOI → CrossRef, checked against the first pages', async () => {
    const { f, asked } = fakeFetch({ 'https://api.crossref.org/works/10.1086': { message: work } });
    const [best, pdf] = await lookupDetails(
      clues({ dois: ['10.1086/318444'], frontText: 'Reciprocity and Exchange in the Peruvian Andes. Alberti and Mayer' }),
      f,
    );
    expect(asked[0]).toBe('https://api.crossref.org/works/10.1086%2F318444');
    expect(best).toMatchObject({
      source: 'crossref',
      confidence: 'high',
      type: 'article-journal',
      title: 'Reciprocity and Exchange: in the Peruvian Andes',
    });
    expect(best.csl).toMatchObject({
      author: [{ family: 'Alberti', given: 'Giorgio' }, { family: 'Mayer', given: 'Enrique' }],
      issued: { 'date-parts': [[1974, 6]] },
      'container-title': 'Current Anthropology',
      DOI: '10.1086/318444',
    });
    expect(pdf.source).toBe('pdf');
  });

  it('skips a DOI that belongs to a cited work when there are others', async () => {
    const { f } = fakeFetch({
      'https://api.crossref.org/works/10.1%2Fcited': { message: { ...work, title: ['Something else entirely'], subtitle: [] } },
      'https://api.crossref.org/works/10.1086': { message: work },
    });
    const [best] = await lookupDetails(clues({ dois: ['10.1/cited', '10.1086/318444'], frontText: 'Reciprocity and Exchange in the Peruvian Andes' }), f);
    expect(best.csl.DOI).toBe('10.1086/318444');
  });

  it('ISBN → OpenLibrary, then Google Books', async () => {
    const ol = fakeFetch({
      'https://openlibrary.org/api/books': {
        'ISBN:9780813342771': {
          title: 'The Articulated Peasant',
          authors: [{ name: 'Enrique Mayer' }],
          publishers: [{ name: 'Westview' }],
          publish_date: 'March 2002',
        },
      },
    });
    const [book] = await lookupDetails(clues({ isbns: ['978-0-8133-4277-1'] }), ol.f);
    expect(book).toMatchObject({ source: 'openlibrary', type: 'book', title: 'The Articulated Peasant' });
    expect(book.csl).toMatchObject({ author: [{ given: 'Enrique', family: 'Mayer' }], issued: { 'date-parts': [[2002]] }, publisher: 'Westview' });

    const gb = fakeFetch({
      'https://www.googleapis.com/books': { items: [{ volumeInfo: { title: 'Libro', authors: ['Marisol de la Cadena'], publishedDate: '2015-05-01' } }] },
    });
    const [g] = await lookupDetails(clues({ isbns: ['9780822359630'] }), gb.f);
    expect(g).toMatchObject({ source: 'googlebooks', title: 'Libro' });
    expect(g.csl.author).toEqual([{ given: 'Marisol', family: 'de la Cadena' }]);
  });

  it('title search when there is no identifier', async () => {
    const { f, asked } = fakeFetch({
      'https://api.crossref.org/works?': { message: { items: [{ ...work, title: ['Unrelated paper'], subtitle: [], score: 90 }, { ...work, score: 50 }] } },
    });
    const list = await lookupDetails(clues({ titleGuess: 'Reciprocity and Exchange in the Peruvian Andes' }), f);
    expect(asked[0]).toContain('query.bibliographic=Reciprocity');
    expect(list[0]).toMatchObject({ source: 'crossref', confidence: 'medium' });
    expect(list.at(-1)?.source).toBe('pdf');
    expect(list).toHaveLength(2); // the unrelated hit is dropped
  });

  it('offline: only the PDF’s own clues', async () => {
    const f = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const list = await lookupDetails(clues({ dois: ['10.1/x'], pdfTitle: 'Informe', pdfAuthor: 'Mayer, Enrique; Ana Pérez', fileName: 'x.pdf' }), f);
    expect(list).toEqual([
      { title: 'Informe', type: 'article-journal', csl: { author: [{ family: 'Mayer', given: 'Enrique' }, { given: 'Ana', family: 'Pérez' }] }, source: 'pdf', confidence: 'low' },
    ]);
  });
});

describe('helpers', () => {
  it('splitName', () => {
    expect(splitName('Mayer')).toEqual({ family: 'Mayer' });
    expect(splitName('Mayer, Enrique')).toEqual({ family: 'Mayer', given: 'Enrique' });
    expect(splitName('Pierre van den Berghe')).toEqual({ given: 'Pierre', family: 'van den Berghe' });
  });
  it('overlap ignores accents and case', () => {
    expect(overlap('Reciprocidad andina', 'RECIPROCIDAD ANDINA y otras cosas')).toBe(1);
  });
});

describe('lookupIdentifier', () => {
  it('a typed DOI → CrossRef, only the DOI is sent', async () => {
    const { f, asked } = fakeFetch({ 'https://api.crossref.org/works/10.1086': { message: work } });
    const found = await lookupIdentifier({ doi: '10.1086/318444' }, f);
    expect(asked).toEqual(['https://api.crossref.org/works/10.1086%2F318444']);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ title: 'Reciprocity and Exchange: in the Peruvian Andes', source: 'crossref', confidence: 'high' });
  });
  it('a typed ISBN → OpenLibrary, then Google Books', async () => {
    const { f, asked } = fakeFetch({
      'https://www.googleapis.com/books': { items: [{ volumeInfo: { title: 'The Articulated Peasant', authors: ['Enrique Mayer'], publishedDate: '2002' } }] },
    });
    const [book] = await lookupIdentifier({ isbn: '9780813339764' }, f);
    expect(asked[0]).toContain('openlibrary.org');
    expect(book).toMatchObject({ title: 'The Articulated Peasant', type: 'book', source: 'googlebooks' });
    expect(book.csl.ISBN).toBe('9780813339764');
  });
  it('nothing found, or offline: no suggestions', async () => {
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    expect(await lookupIdentifier({ doi: '10.9999/nothing' }, offline)).toEqual([]);
    expect(await lookupIdentifier({}, offline)).toEqual([]);
  });
});
