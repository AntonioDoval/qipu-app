import { describe, expect, it } from 'vitest';
import { fileAddress, fromDspace, homeOf, scieloHome } from './homePage';
import { readPage } from './pageDetails';

describe('from a PDF to its article', () => {
  it.each([
    ['https://j.org/index.php/rio/article/download/254/223/1070', 'https://j.org/index.php/rio/article/view/254'],
    ['https://raco.cat/index.php/RIO/article/viewFile/342108/433174', 'https://raco.cat/index.php/RIO/article/view/342108'],
    ['https://r.edu.ar/bitstream/handle/11336/87266/CONICET_A.pdf?sequence=2&isAllowed=y', 'https://r.edu.ar/handle/11336/87266'],
    ['https://r.edu.ar/bitstream/CLACSO/10796/2/1_2.pdf', 'https://r.edu.ar/handle/CLACSO/10796'],
    ['https://r.edu.ar/server/api/core/bitstreams/e8d7eaee-ce73-454c-8b1f-6fd77676637d/content', 'https://r.edu.ar/server/api/core/bitstreams/e8d7eaee-ce73-454c-8b1f-6fd77676637d?embed=bundle/item'],
    ['https://www.redalyc.org/pdf/814/81445854006.pdf', 'https://www.redalyc.org/articulo.oa?id=81445854006'],
    ['https://dialnet.unirioja.es/descarga/articulo/7613348.pdf', 'https://dialnet.unirioja.es/servlet/articulo?codigo=7613348'],
    ['https://www.scielo.org.mx/j/na/a/Srr9/?format=pdf&lang=es', 'https://www.scielo.org.mx/j/na/a/Srr9/?lang=es'],
    ['https://x.wiley.com/doi/pdfdirect/10.1111/amet.13005', 'https://x.wiley.com/doi/10.1111/amet.13005'],
    ['https://www.scielo.org.mx/pdf/na/v29n85/0185-0636-na-29-85-00053.pdf', null],
    ['not an address', null],
  ])('%s', (pdf, home) => expect(homeOf(pdf)).toBe(home));

  it('finds a SciELO article through its journal’s issues', async () => {
    const site: Record<string, string> = {
      'https://www.scielo.org.mx/j/na/grid': '<a href="/j/na/i/2015.v28n83/">83</a><a href="/j/na/i/2016.v29n85/?ilang=es">85</a>',
      'https://www.scielo.org.mx/j/na/i/2016.v29n85/': '<!-- PID: S0185-06362016000200009 --><!-- PID: S0185-06362016000200053 -->',
    };
    const read = async (url: string) => site[url] ?? '';
    const pdf = 'https://www.scielo.org.mx/pdf/na/v29n85/0185-0636-na-29-85-00053.pdf';
    expect(await scieloHome(pdf, read)).toBe('https://www.scielo.org.mx/scielo.php?script=sci_arttext&pid=S0185-06362016000200053');
    expect(await scieloHome(pdf.replace('00053', '00099'), read)).toBeNull();
    expect(await scieloHome('https://j.org/pdf/na/v29n85/a.pdf', read)).toBeNull();
  });

  it('reads what DSpace’s catalogue says', () => {
    const v = (...values: string[]) => values.map((value) => ({ value }));
    const item = {
      handle: '11336/44926',
      metadata: {
        'dc.title': v('En demanda de lo justo'),
        'dc.contributor.author': v('Andújar, Andrea Norma'),
        'dc.date.issued': v('2014-11'),
        'dc.date.available': v('2018-05-11T17:17:21Z'),
        'dc.journal.title': v('Páginas'),
        'dc.journal.volume': v('6'),
        'dc.journal.number': v('12'),
        'dc.journal.pagination': v('41-67'),
        'dc.relation.alternativeid': v('info:eu-repo/semantics/altIdentifier/doi/10.1234%2Fx', 'info:eu-repo/semantics/altIdentifier/url/https://j.org/1'),
      },
    };
    const raw = fromDspace({ _embedded: { bundle: { _embedded: { item } } } }, 'https://r.edu.ar')!;
    const { found, doi, draft } = readPage(raw);
    expect([found, doi]).toEqual(['tags', '10.1234/x']);
    expect(draft).toMatchObject({ type: 'article-journal', title: 'En demanda de lo justo', date: '2014-11', authors: [{ family: 'Andújar', given: 'Andrea Norma' }] });
    expect(draft.fields).toMatchObject({ 'container-title': 'Páginas', volume: '6', issue: '12', page: '41-67', URL: 'https://r.edu.ar/handle/11336/44926' });
    expect(fromDspace({ status: 404 }, 'https://r.edu.ar')).toBeNull();
  });

  it('finds the PDF’s address inside a viewer’s', () => {
    expect(fileAddress('chrome-extension://abc/https://x.org/a.pdf')).toBe('https://x.org/a.pdf');
    expect(fileAddress('chrome-extension://abc/viewer.html?file=https%3A%2F%2Fx.org%2Fa.pdf&page=2')).toBe('https://x.org/a.pdf');
    expect(fileAddress('https://x.org/a?u=https://y.org')).toBe('https://x.org/a?u=https://y.org');
    expect(fileAddress('chrome://version')).toBe('chrome://version');
  });
});
