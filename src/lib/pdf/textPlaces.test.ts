import { describe, expect, it } from 'vitest';
import { reflow, type PageItem } from './reflow';
import { highlightFrom, markedParts, type Measure } from './textPlaces';

/** Every letter 5 points wide. */
const line = (y: number, str: string, x = 50): PageItem => ({ str, hasEOL: true, transform: [10, 0, 0, 10, x, y], width: str.length * 5, height: 10 });
const measure: Measure = (text) => text.length;

const items = [line(500, 'Hay que traer a un primer plano esas mora-'), line(488, 'das ocultas de las que el capitalismo se nu-'), line(476, 'tre todos los días, en todas partes.')];
const text = reflow(items);
const find = (words: string) => {
  const start = text[0].text.indexOf(words);
  return { paragraph: 0, start, end: start + words.length };
};

describe('highlightFrom', () => {
  it('finds the words of the running text on the page, over a word cut at the end of a line', () => {
    const made = highlightFrom(items, text, [find('moradas ocultas')], measure)!;
    expect(made.text).toBe('moradas ocultas');
    // "mora" at the end of the first line (without its hyphen), "das ocultas" at the start of the second.
    expect(made.rects).toEqual([
      [235, 498.1, 255, 508.1],
      [50, 486.1, 105, 496.1],
    ]);
    expect(made.quote).toEqual({
      exact: 'moradas ocultas',
      prefix: text[0].text.slice(0, find('moradas').start).slice(-40).trim(),
      suffix: text[0].text.slice(find('moradas ocultas').end).slice(0, 40).trim(),
      start: 37,
      end: 42 + 11,
    });
  });

  it('gives nothing when no words are chosen', () => {
    expect(highlightFrom(items, text, [{ paragraph: 0, start: 3, end: 3 }], measure)).toBeNull();
    expect(highlightFrom(items, text, [{ paragraph: 0, start: 3, end: 4 }], measure)).toBeNull();
  });
});

describe('markedParts', () => {
  it('shows a highlight in the running text where it was made', () => {
    const { rects } = highlightFrom(items, text, [find('moradas ocultas de las')], measure)!;
    const parts = markedParts(items, text, [{ id: 'a', rects }], measure)[0];
    expect(parts.filter((p) => p.id).map((p) => p.text)).toEqual(['moradas ocultas de las']);
    expect(parts.map((p) => p.text).join('')).toBe(text[0].text);
  });

  it('keeps the space between two lines inside a highlight, and shows the later of two that overlap', () => {
    const page = [line(500, 'one two three,'), line(488, 'four five six')];
    const words = reflow(page);
    const at = (w: string) => ({ paragraph: 0, start: words[0].text.indexOf(w), end: words[0].text.indexOf(w) + w.length });
    const marks = ['two three, four', 'four five'].map((w, i) => ({ id: String(i), rects: highlightFrom(page, words, [at(w)], measure)!.rects }));
    expect(markedParts(page, words, marks, measure)[0]).toEqual([
      { text: 'one ', id: null },
      { text: 'two three,', id: '0' },
      { text: ' ', id: null },
      { text: 'four five', id: '1' },
      { text: ' six', id: null },
    ]);
    expect(markedParts(page, words, marks.slice(0, 1), measure)[0][1]).toEqual({ text: 'two three, four', id: '0' });
  });

  it('leaves the text whole without highlights', () => {
    expect(markedParts(items, text, [], measure)).toEqual([[{ text: text[0].text, id: null }]]);
  });
});
