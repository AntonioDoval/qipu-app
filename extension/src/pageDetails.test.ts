import { describe, expect, it } from 'vitest';
import { draftToInput } from '@/components/details/detailsDraft';
import type { Candidate } from '@/lib/lookup';
import type { RawPage } from './grab';
import { complete, pageDate, readPage } from './pageDetails';

// Made-up pages, written the way each kind of site writes its tags.
const page = (metas: [string, string][], over: Partial<RawPage> = {}): RawPage => ({
  url: 'https://example.org/article/47',
  title: 'Site | A page',
  lang: 'es',
  contentType: 'text/html',
  canonical: '',
  metas,
  links: [],
  coins: '',
  empty: false,
  ...over,
});

describe('reading an article page', () => {
  it('SciELO: one tag per author, surname first', () => {
    const { draft, found } = readPage(
      page([
        ['citation_journal_title', 'Desacatos'],
        ['citation_title', 'Machos que se la bancan: masculinidad y disciplina fabril'],
        ['citation_author', 'Palermo, Hernán M.'],
        ['citation_publication_date', '04/2015'],
        ['citation_issue', '47'],
        ['citation_firstpage', '100'],
        ['citation_lastpage', '115'],
        ['citation_issn', '1607-050X'],
        ['citation_language', 'es'],
        ['citation_publisher', 'Centro de Investigaciones'],
      ]),
    );
    expect(found).toBe('tags');
    expect(draft).toMatchObject({ kind: 'bibliography', type: 'article-journal', title: 'Machos que se la bancan: masculinidad y disciplina fabril', authors: [{ family: 'Palermo', given: 'Hernán M.' }], date: '2015-04' });
    expect(draft.fields).toEqual({ 'container-title': 'Desacatos', issue: '47', page: '100-115', ISSN: '1607-050X', language: 'es', URL: 'https://example.org/article/47' });
  });

  it('says where the PDF is, only when it is a web address', () => {
    const pdf = (address: string) => readPage(page([['citation_title', 'T'], ['citation_pdf_url', address]])).pdfs[0];
    expect(pdf('/download/1')).toBe('https://example.org/download/1');
    expect(pdf('javascript:alert(1)')).toBeUndefined();
    expect(readPage(page([['citation_title', 'T']])).pdfs).toEqual([]);
  });

  it('knows the page where a journal shows its PDF, which has no tags', () => {
    const at = 'https://www.example.org/index.php/rio/article/';
    const { draft, found, doi, pdfs } = readPage(
      page([], {
        url: `${at}view/254/223`,
        title: 'Vista de Masculinidades en la industria del software en Argentina | RIO',
        links: [
          { href: `${at}download/254/223/1070`, text: 'Descargar', frame: false },
          { href: `https://www.example.org/pdf.js/web/viewer.html?file=${encodeURIComponent(`${at}download/254/223/1070`)}`, text: '', frame: true },
        ],
        coins:
          'ctx_ver=Z39.88-2004&rft_id=https%3A%2F%2Fwww.example.org%2Findex.php%2Frio%2Farticle%2Fview%2F254&rft.genre=article&rft.title=RIO&rft.jtitle=Revista+Internacional+de+Organizaciones&rft.atitle=Masculinidades+en+la+industria+del+software+en+Argentina&rft.volume=&rft.issue=20&rft.aulast=Palermo&rft.aufirst=Hern%C3%A1n+M.&rft.date=2018-07-10&rft_id=info%3Adoi%2F10.17345%2Frio20.103-121&rft.pages=103-121&rft.issn=2013-570X',
      }),
    );
    expect(found).toBe('tags');
    expect(doi).toBe('10.17345/rio20.103-121');
    expect(draft).toMatchObject({ type: 'article-journal', title: 'Masculinidades en la industria del software en Argentina', authors: [{ family: 'Palermo', given: 'Hernán M.' }], date: '2018-07-10' });
    expect(draft.fields).toMatchObject({ 'container-title': 'Revista Internacional de Organizaciones', issue: '20', page: '103-121', URL: `${at}view/254` });
    expect(pdfs).toEqual([`${at}download/254/223/1070`]);
  });

  it('OJS: Dublin Core and Highwire together, entities written twice', () => {
    const { draft, doi } = readPage(
      page([
        ['DC.Title', 'Trabajo &amp; tecnolog&#237;as'],
        ['DC.Creator.PersonalName', 'Hernán Palermo'],
        ['citation_title', 'Trabajo &amp; tecnolog&#237;as'],
        ['citation_author', 'Hernán Palermo'],
        ['citation_author', 'Natalia Radetich'],
        ['citation_date', '2020/01/01'],
        ['citation_doi', 'https://doi.org/10.1234/relet.v7i3'],
        ['citation_keywords', 'trabajo; tecnología'],
        ['citation_keywords', 'género'],
        ['citation_journal_title', 'Revista de Estudios'],
        ['citation_volume', '7'],
      ]),
    );
    expect(doi).toBe('10.1234/relet.v7i3');
    expect(draft).toMatchObject({ title: 'Trabajo & tecnologías', date: '2020', fields: { DOI: '10.1234/relet.v7i3', keyword: 'trabajo, tecnología, género', volume: '7' } });
    expect(draft.authors).toEqual([{ family: 'Palermo', given: 'Hernán' }, { family: 'Radetich', given: 'Natalia' }]);
  });

  it('a repository: a thesis in Dublin Core only', () => {
    const { draft, found } = readPage(page([['DC.title', 'Cadenas de oro negro'], ['DC.creator', 'Palermo, Hernán'], ['DC.type', 'doctoralThesis'], ['DCTERMS.issued', '2012-08-14T10:00:00Z'], ['DC.publisher', 'Universidad de Buenos Aires']]));
    expect(found).toBe('tags');
    expect(draft).toMatchObject({ type: 'thesis', date: '2012-08-14', fields: { publisher: 'Universidad de Buenos Aires' } });
  });

  it('a chapter keeps its book, a book its publisher', () => {
    expect(readPage(page([['citation_title', 'Ch'], ['citation_inbook_title', 'The book'], ['citation_isbn', '9780306406157']])).draft).toMatchObject({ type: 'chapter', fields: { 'container-title': 'The book' } });
    expect(readPage(page([['citation_title', 'B'], ['citation_isbn', '9780306406157'], ['citation_publisher', 'Press']])).draft).toMatchObject({ type: 'book', fields: { publisher: 'Press' } });
  });

  it('without citation tags: a DOI in the address, or only title and link', () => {
    expect(readPage(page([['og:title', 'An article']], { url: 'https://pub.example.com/doi/full/10.1086/318444?utm_source=x#s2' }))).toMatchObject({ found: 'identifier', doi: '10.1086/318444', draft: { title: 'An article' } });
    const none = readPage(page([['dc.title', 'Contacto'], ['viewport', 'x']]));
    expect(none).toMatchObject({ found: 'none', draft: { title: 'Site | A page', authors: [], fields: { URL: 'https://example.org/article/47' } } });
  });

  it('uses the canonical address only when it is of this page', () => {
    const url = (canonical: string) => readPage(page([], { canonical })).draft.fields.URL;
    expect(url('https://example.org/article/47-title')).toBe('https://example.org/article/47-title');
    expect(url('https://example.org/')).toBe('https://example.org/article/47');
    expect(url('https://other.org/article/47')).toBe('https://example.org/article/47');
    expect(url('javascript:alert(1)')).toBe('https://example.org/article/47');
  });

  it('reads dates as sites write them', () => {
    const cases: Record<string, string> = { '2015': '2015', '2015/03/01': '2015-03', '2015-03-14': '2015-03-14', '2015/1/1': '2015', '03/2015': '2015-03', 'March 2015': '2015-03', '14 de agosto de 2012': '2012-08', '2015-00-00': '2015', '': '', 'n.d.': '' };
    for (const [from, to] of Object.entries(cases)) expect([from, pageDate(from)]).toEqual([from, to]);
  });
});

describe('completing with a catalogue', () => {
  const found = (over: Partial<Candidate> = {}): Candidate => ({
    title: 'Culturas híbridas',
    type: 'article-journal',
    csl: { author: [{ family: 'García Canclini', given: 'Néstor' }], issued: { 'date-parts': [[1990]] }, volume: '3', page: '1-9', DOI: '10.1/x' },
    source: 'crossref',
    confidence: 'high',
    ...over,
  });
  const read = readPage(page([['citation_title', 'Culturas híbridas'], ['citation_author', 'Néstor García Canclini'], ['citation_volume', '4'], ['citation_journal_title', 'J']]));

  it('the page goes first; the catalogue fills the gaps and divides the names', () => {
    const d = complete(read, found());
    expect(d.fields).toMatchObject({ volume: '4', page: '1-9', DOI: '10.1/x', 'container-title': 'J' });
    expect(d.authors).toEqual([{ family: 'García Canclini', given: 'Néstor' }]);
    expect(draftToInput(d, { csl: {} }).csl.issued).toEqual({ 'date-parts': [[1990]] });
  });

  it('ignores another work', () => {
    expect(complete(read, found({ title: 'Something else entirely' }))).toEqual(read.draft);
  });

  it('says it all when the page says nothing', () => {
    const d = complete(readPage(page([], { url: 'https://doi.org/10.1234/x' })), found());
    expect(d).toMatchObject({ title: 'Culturas híbridas', date: '1990', fields: { volume: '3' } });
    expect(d.fields.URL).toBe('https://doi.org/10.1234/x');
  });
});
