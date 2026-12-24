import { describe, expect, it } from 'vitest';
import { reflow, type PageItem } from './reflow';

/** One line of a page 300 points wide, starting at x = 50. */
const line = (y: number, str: string, o: { x?: number; right?: number; size?: number } = {}): PageItem => {
  const x = o.x ?? 50;
  return { str, hasEOL: true, transform: [10, 0, 0, 10, x, y], width: (o.right ?? 350) - x, height: o.size ?? 10 };
};
const texts = (items: PageItem[]) => reflow(items).map((p) => p.text);

describe('reflow', () => {
  it('joins the lines of a paragraph and starts another where a first line is set in', () => {
    expect(
      texts([
        line(500, 'The Kula is a form of exchange, of extensive,', { x: 62 }),
        line(488, 'inter-tribal character; it is carried on by'),
        line(476, 'communities inhabiting a wide ring of islands.'),
        line(464, 'On every island and in every village a limited', { x: 62 }),
        line(452, 'number of men take part in the Kula.', { right: 250 }),
      ]),
    ).toEqual([
      'The Kula is a form of exchange, of extensive, inter-tribal character; it is carried on by communities inhabiting a wide ring of islands.',
      'On every island and in every village a limited number of men take part in the Kula.',
    ]);
  });

  it('puts together a word cut at the end of a line, and keeps other hyphens', () => {
    expect(texts([line(500, 'the circu-'), line(488, 'lation of Franco-'), line(476, 'British goods')])).toEqual(['the circulation of Franco-British goods']);
  });

  it('starts a paragraph after a space between lines or a line that stopped halfway', () => {
    expect(texts([line(500, 'First one,'), line(488, 'still the first.'), line(460, 'second one'), line(448, 'ends here.', { right: 120 }), line(436, 'Third one')])).toEqual([
      'First one, still the first.',
      'second one ends here.',
      'Third one',
    ]);
  });

  it('keeps each entry of a bibliography together', () => {
    expect(
      texts([
        line(500, 'Mauss, M. 1925. Essai sur le don. Forme et raison'),
        line(488, 'de l’échange dans les sociétés archaïques.', { x: 70 }),
        line(476, 'Mayer, E. 2002. The Articulated Peasant: Household'),
        line(464, 'Economies in the Andes. Boulder: Westview.', { x: 70 }),
      ]),
    ).toEqual([
      'Mauss, M. 1925. Essai sur le don. Forme et raison de l’échange dans les sociétés archaïques.',
      'Mayer, E. 2002. The Articulated Peasant: Household Economies in the Andes. Boulder: Westview.',
    ]);
  });

  it('leaves out the page number and the running title', () => {
    const body = [line(500, 'Every movement of the articles is fixed and'), line(488, 'regulated by a set of traditional rules.')];
    const words = ['Every movement of the articles is fixed and regulated by a set of traditional rules.'];
    expect(texts([line(560, 'THE ESSENTIALS OF THE KULA 81'), ...body, line(476, 'and customs of the islands.')])[0]).toMatch(/^Every/);
    expect(texts([...body, line(440, '81', { x: 195, right: 205 })])).toEqual(words);
    // A year at the end of the page's last line is part of the text.
    expect(texts([line(512, 'He came back to the islands and wrote it all'), line(500, 'down in the book that he published in 1922')])).toEqual([
      'He came back to the islands and wrote it all down in the book that he published in 1922',
    ]);
  });

  it('tells titles and footnotes from the text, and keeps a raised number in its line', () => {
    expect(
      reflow([
        line(560, 'The Essentials of the Kula', { size: 16, right: 220 }),
        { ...line(520, 'The first kind are necklaces', { right: 200 }) },
        { str: '3', hasEOL: true, transform: [6, 0, 0, 6, 200, 524], width: 4, height: 6 },
        line(520, 'of red shell, and the second', { x: 208 }),
        line(508, 'kind are bracelets of white shell.'),
        line(470, '3 See Map V, at the end of the book.', { size: 8 }),
      ]).map(({ text, kind }) => ({ text, kind })),
    ).toEqual([
      { text: 'The Essentials of the Kula', kind: 'heading' },
      { text: 'The first kind are necklaces3 of red shell, and the second kind are bracelets of white shell.', kind: 'body' },
      { text: '3 See Map V, at the end of the book.', kind: 'small' },
    ]);
  });

  it('knows where every letter comes from', () => {
    const items = [line(500, '  the  circu-'), line(488, 'lation of'), line(476, 'goods')];
    const [p] = reflow(items);
    expect(p.text).toBe('the circulation of goods');
    expect(p.from).toHaveLength(p.text.length);
    p.from.forEach((at, i) => expect(at ? items[at[0]].str![at[1]] : ' ').toBe(p.text[i]));
    // The space between two lines is not in the PDF.
    expect(p.from[p.text.indexOf(' goods')]).toBeNull();
  });

  it('gives nothing for a page without text', () => {
    expect(reflow([])).toEqual([]);
    expect(reflow([{ str: ' ', hasEOL: true, transform: [1, 0, 0, 1, 0, 0] }])).toEqual([]);
  });
});
