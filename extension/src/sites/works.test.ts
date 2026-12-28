import { describe, expect, it } from 'vitest';
import { isKnownList } from './known';
import { workOf } from './works';

describe('a work, by an address', () => {
  const mx = 'https://www.scielo.org.mx';
  const at = `${mx}/j/na/i/2016.v29n85/`;
  it('SciELO: the page, the summary and the PDF are one work', () => {
    expect(workOf('/j/na/a/Srr9/?lang=es&ilang=es', at)).toEqual({ key: 'Srr9', url: `${mx}/j/na/a/Srr9/?lang=es`, pdf: false });
    expect(workOf('/j/na/a/Srr9/abstract/?lang=en', at)).toMatchObject({ key: 'Srr9', pdf: false });
    expect(workOf('/j/na/a/Srr9/?format=pdf&lang=es', at)).toMatchObject({ key: 'Srr9', url: `${mx}/j/na/a/Srr9/?lang=es`, pdf: true });
    expect(workOf('/j/na/i/2015.v28n83/', at)).toBeNull();
  });
  it('SciELO’s older addresses, also from its search', () => {
    const old = 'http://www.scielo.org.ar/scielo.php?script=sci_arttext&pid=S1851-16942015000100002&lang=es';
    expect(workOf(old, 'https://search.scielo.org/?q=x')).toEqual({ key: 'S1851-16942015000100002', url: 'http://www.scielo.org.ar/scielo.php?script=sci_arttext&pid=S1851-16942015000100002', pdf: false });
    expect(workOf('http://www.scielo.org.ar/scielo.php?script=sci_issuetoc&pid=1851-169420150001', at)).toBeNull();
  });
  it('journals on Open Journal Systems', () => {
    const j = 'https://j.org/index.php/rio';
    expect(workOf(`${j}/article/view/254/223`, `${j}/issue/view/37`)).toEqual({ key: '/index.php/rio/article/254', url: `${j}/article/view/254`, pdf: false });
    expect(workOf(`${j}/article/download/254/223/1070`, `${j}/issue/view/37`)?.key).toBe('/index.php/rio/article/254');
    expect(workOf(`${j}/issue/view/36`, `${j}/issue/view/37`)).toBeNull();
    // Another site's: a list only has its own.
    expect(workOf(`${j}/article/view/254`, 'https://blog.org/')).toBeNull();
    expect(workOf(`${j}/article/view/254`, 'https://www.j.org/')).not.toBeNull();
  });
  it('repositories, and publishers with the DOI in the address', () => {
    expect(workOf('/items/4e61074c-5aaf-489d-8c4d-d75759b47b46/full', 'https://ri.org/search')?.url).toBe('https://ri.org/items/4e61074c-5aaf-489d-8c4d-d75759b47b46');
    const p = 'https://www.journals.uchicago.edu';
    expect(workOf('/doi/abs/10.1086/318444', `${p}/toc/ca/2001/42/1`)).toEqual({ key: '10.1086/318444', url: `${p}/doi/10.1086/318444`, pdf: false, doi: '10.1086/318444' });
    expect(workOf('/doi/pdf/10.1086/318444', `${p}/toc/ca/2001/42/1`)).toMatchObject({ key: '10.1086/318444', pdf: true });
  });
  it('Redalyc, Dialnet and JSTOR', () => {
    const r = 'https://www.redalyc.org';
    for (const x of ['/articulo.oa?id=13958534001', '/journal/139/13958534001/html/', '/pdf/139/13958534001.pdf']) expect(workOf(x, `${r}/busqueda`)).toMatchObject({ key: '13958534001', url: `${r}/articulo.oa?id=13958534001`, pdf: x.endsWith('.pdf') });
    expect(workOf('/revista.oa?id=139', r)).toBeNull();
    const d = 'https://dialnet.unirioja.es';
    expect(workOf('/servlet/articulo?codigo=7613348&orden=0', `${d}/buscar/documentos`)).toEqual({ key: 'articulo/7613348', url: `${d}/servlet/articulo?codigo=7613348`, pdf: false });
    expect(workOf('/descarga/articulo/7613348.pdf', `${d}/buscar/documentos`)).toMatchObject({ key: 'articulo/7613348', pdf: true });
    expect(workOf('/servlet/autor?codigo=123', `${d}/buscar/documentos`)).toBeNull();
    const j = 'https://www.jstor.org';
    expect(workOf('/stable/2803222?searchText=oil&seq=1', `${j}/action/doBasicSearch`)).toEqual({ key: '2803222', url: `${j}/stable/2803222`, pdf: false, doi: '10.2307/2803222' });
    expect(workOf('/stable/pdf/2803222.pdf?x=1', `${j}/action/doBasicSearch`)).toMatchObject({ key: '2803222', pdf: true });
    expect(workOf('/stable/10.1086/318444', j)).toMatchObject({ key: '10.1086/318444', doi: '10.1086/318444' });
    expect(workOf('/stable/i327638', j)).toBeNull();
  });
  it('nothing else', () => {
    for (const x of ['javascript:alert(1)', 'mailto:a@b.org', '/about', '#top', '']) expect(workOf(x, at)).toBeNull();
  });
});

it('the sites with buttons by themselves', () => {
  expect(isKnownList('https://search.scielo.org/?q=x')).toBe(true);
  expect(isKnownList('https://www.scielo.org.mx.evil.org/')).toBe(false);
  expect(isKnownList('https://j.org/issue/view/3')).toBe(false);
});
