import { describe, expect, it } from 'vitest';
import { authorDate, boxFrom, distanceToSegment, drawingTop, hitsDrawing, simplifyPath, starPoints, cleanSelectedText, contains, continueHighlight, firstPrintedPage, fragmentsOf, locatorFor, locatorForPages, mergeLines, printedPage, type Rect } from './geometry';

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

describe('highlights in several pieces', () => {
  const a = { page: 8, position: { rects: [[1, 2, 3, 4]] as Rect[] }, quote: { exact: 'At the same time', prefix: '', suffix: '' }, text: 'At the same time' };
  const label = (n: number) => String(n);
  it('joins texts with (…) and keeps every piece', () => {
    const one = continueHighlight(a, [{ page: 8, rects: [[5, 6, 7, 8]], text: 'The unions' }], label);
    expect(one.text).toBe('At the same time (…) The unions');
    expect(one.locator).toBe('p. 8');
    const two = continueHighlight({ ...a, ...one }, [{ page: 9, rects: [[1, 1, 2, 2]], text: 'credit institutions' }], label);
    expect(two.text).toBe('At the same time (…) The unions (…) credit institutions');
    expect(two.locator).toBe('pp. 8–9');
    expect(fragmentsOf({ ...a, ...two }).map((f) => f.page)).toEqual([8, 8, 9]);
  });
  it('locators', () => {
    expect(locatorForPages([3], (n) => String(n + 16))).toBe('p. 19');
    expect(locatorForPages([4, 3], (n) => String(n + 16))).toBe('pp. 19–20');
  });
});


describe('shapes and pen', () => {
  it('box from any two corners; star inside it starting at the top', () => {
    expect(boxFrom([100, 50], [10, 200])).toEqual([10, 50, 100, 200]);
    const star = starPoints([0, 0, 100, 100]);
    expect(star).toHaveLength(10);
    expect(star[0][0]).toBeCloseTo(50);
    expect(star[0][1]).toBeCloseTo(100);
  });
  it('hits shapes on their outline, not inside', () => {
    expect(hitsDrawing('square', { box: [0, 0, 100, 100] }, [100, 50])).toBe(true);
    expect(hitsDrawing('square', { box: [0, 0, 100, 100] }, [50, 50])).toBe(false);
    expect(hitsDrawing('circle', { box: [0, 0, 100, 100] }, [50, 100])).toBe(true);
    expect(hitsDrawing('circle', { box: [0, 0, 100, 100] }, [50, 50])).toBe(false);
    expect(hitsDrawing('star', { box: [0, 0, 100, 100] }, [50, 99])).toBe(true);
  });
  it('hits pen strokes near their line', () => {
    const paths = [[[0, 0], [100, 0]]] as [number, number][][];
    expect(hitsDrawing('ink', { paths }, [50, 3])).toBe(true);
    expect(hitsDrawing('ink', { paths }, [50, 20])).toBe(false);
    expect(distanceToSegment([5, 5], [0, 0], [10, 0])).toBe(5);
  });
  it('simplifies strokes and finds the top', () => {
    expect(simplifyPath([[0, 0], [0.5, 0], [2, 0], [2.3, 0]])).toEqual([[0, 0], [2, 0], [2.3, 0]]);
    expect(drawingTop({ paths: [[[0, 3], [1, 9]]] })).toBe(9);
    expect(drawingTop({ box: [0, 0, 5, 7] })).toBe(7);
  });
});
