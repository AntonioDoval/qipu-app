import { describe, expect, it } from 'vitest';
import { cleanSelectedText, contains, locatorFor, mergeLines, type Rect } from './geometry';

describe('mergeLines', () => {
  it('joins pieces of the same line and keeps lines apart', () => {
    const rects: Rect[] = [
      [72, 700, 120, 712],
      [121, 700.5, 300, 711.5],
      [72, 686, 250, 698], // next line down
      [10, 10, 10.2, 10.1], // too small: dropped
    ];
    expect(mergeLines(rects)).toEqual([
      [72, 700, 300, 712],
      [72, 686, 250, 698],
    ]);
  });
  it('accepts rectangles given corner-first in any order', () => {
    expect(mergeLines([[300, 712, 72, 700]])).toEqual([[72, 700, 300, 712]]);
  });
});

describe('helpers', () => {
  it('contains, with a little tolerance', () => {
    expect(contains([0, 0, 10, 10], 10.5, 5)).toBe(true);
    expect(contains([0, 0, 10, 10], 12, 5)).toBe(false);
  });
  it('cleans selected text', () => {
    expect(cleanSelectedText('recipro-\ncidad   andina\n y')).toBe('reciprocidad andina y');
  });
  it('locator', () => {
    expect(locatorFor(5, 'xii')).toBe('p. xii');
    expect(locatorFor(5, null)).toBe('p. 5');
  });
});

import { authorDate, firstPrintedPage, printedPage } from './geometry';

describe('printed page numbers', () => {
  const base = { pdfLabel: null, firstPage: null, pagesField: undefined, pageCount: null };
  it('reads "17-32"', () => {
    expect(firstPrintedPage('17-32')).toEqual({ start: 17, end: 32 });
    expect(firstPrintedPage('17–32')).toEqual({ start: 17, end: 32 });
    expect(firstPrintedPage('e1234')).toBeNull();
  });
  it('uses the pages of the details: PDF page 1 = 17', () => {
    expect(printedPage({ ...base, page: 1, pagesField: '17-32', pageCount: 16 })).toBe('17');
    expect(printedPage({ ...base, page: 3, pagesField: '17-32', pageCount: 16 })).toBe('19');
  });
  it('skips a cover sheet when the PDF has one page more', () => {
    expect(printedPage({ ...base, page: 2, pagesField: '17-32', pageCount: 17 })).toBe('17');
  });
  it('real PDF labels win over the details; the user\'s choice wins over all', () => {
    expect(printedPage({ ...base, page: 3, pdfLabel: 'xii', pagesField: '17-32' })).toBe('xii');
    expect(printedPage({ ...base, page: 3, pdfLabel: '3', pagesField: '17-32', pageCount: 16 })).toBe('19');
    expect(printedPage({ ...base, page: 3, pdfLabel: 'xii', firstPage: 101 })).toBe('103');
  });
  it('falls back on the PDF page', () => {
    expect(printedPage({ ...base, page: 4 })).toBe('4');
  });
  it('author and year', () => {
    expect(authorDate('Mauss', 1925, 'T')).toBe('Mauss 1925');
    expect(authorDate('', null, 'Informe')).toBe('Informe');
  });
});
