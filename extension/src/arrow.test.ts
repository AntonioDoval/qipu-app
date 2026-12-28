import { describe, expect, it } from 'vitest';
import { ADDRESSES } from './arrow';

const arrow = (url: string) => ADDRESSES.some((s) => new RegExp(s).test(url));

describe('the green arrow, by the address', () => {
  it.each([
    'https://www.scielo.org.mx/pdf/na/v29n85/0185-0636-na-29-85-00053.pdf',
    'https://x.org/files/Paper.PDF?download=1',
    'https://ri.conicet.gov.ar/server/api/core/bitstreams/e8d7eaee-ce73-454c-8b1f-6fd77676637d/content',
    'https://www.scielo.org.mx/j/na/a/Srr9JGjzyKzrQLfFYfj7qmb/?lang=es',
    'http://www.scielo.org.ar/scielo.php?script=sci_arttext&pid=S1851-16942015000100002',
    'https://www.revista-rio.org/index.php/revista_rio/article/view/254',
    'https://www.revista-rio.org/index.php/revista_rio/article/view/254/223',
    'https://j.org/index.php/x/article/download/254/223/1070',
    'https://www.journals.uchicago.edu/doi/pdf/10.1086/318444',
  ])('has it: %s', (url) => expect(arrow(url)).toBe(true));

  it.each([
    'https://www.scielo.org.mx/j/na/i/2016.v29n85/',
    'https://www.scielo.org.mx/scielo.php?script=sci_issuetoc&pid=0185-063620160002',
    'https://www.revista-rio.org/index.php/revista_rio/issue/view/37',
    'https://scholar.google.com/scholar?q=a.pdf',
    'https://www.google.com/search?q=x.pdf',
    'https://example.org/about?file=a.pdfx',
    'https://example.org/',
    'file:///Users/me/a.pdf',
  ])('does not: %s', (url) => expect(arrow(url)).toBe(false));
});
