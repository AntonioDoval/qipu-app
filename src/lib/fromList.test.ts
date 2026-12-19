import { beforeAll, describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Annotation, Item } from '@/data/types';
import { cardAnnotationId, cardItemId, HIGHLIGHT_CARD, ITEM_CARD } from './canvas';
import { canvasCardCount, canvasFromHighlights, canvasFromList, noteFromList, passagePart, type ListEntry } from './fromList';
import type { SearchPassage } from './searchResults';

let malinowski: Item;
let rosa: Item;
let note: Item;
let highlight: Annotation;

beforeAll(async () => {
  const data = createMemoryData();
  const items = await data.listItems();
  malinowski = items.find((i) => i.citekey === 'malinowski1922')!;
  rosa = items.find((i) => i.citekey === 'donar2026')!;
  note = items.find((i) => i.kind === 'note')!;
  highlight = { ...(await data.listAnnotations()).find((a) => a.itemId === malinowski.id)!, kind: 'highlight', text: 'The Kula is a form of exchange', locator: 'p. 81' };
});

const pageLabel = (_item: Item, page: number) => `p. ${page}`;
const textPassage = (item: Item, page: number | null, snippet: string): SearchPassage => ({ key: `t${page}`, itemId: item.id, page, snippet, annotation: null });
const annotationPassage = (a: Annotation): SearchPassage => ({ key: a.id, itemId: a.itemId, page: null, snippet: a.text ?? '', annotation: a });

describe('making things from the list', () => {
  it('a passage of the text is a quote at its page, without the marks around the words found', () => {
    expect(passagePart(textPassage(malinowski, 12, '…the ⟦kula⟧  ring…'), (p) => `p. ${p}`)).toEqual({ kind: 'quote', text: '…the kula ring…', locator: 'p. 12', annotationId: '' });
    expect(passagePart(textPassage(note, null, 'x'), (p) => `p. ${p}`).locator).toBeNull();
    // A note's own tags and links, quoted, stay words.
    expect(passagePart(textPassage(note, null, 'see [[Gift]] #⟦kula⟧'), (p) => `p. ${p}`).text).toBe('see \\[\\[Gift\\]\\] \\#kula');
  });

  it('a note: each item’s citation, then its passages; the annotations it is made from', () => {
    const entries: ListEntry[] = [
      { item: malinowski, passages: [annotationPassage(highlight), textPassage(malinowski, 12, 'the ⟦kula⟧ ring')] },
      { item: rosa, passages: [] },
      { item: note, passages: [] },
    ];
    const { body, annotationIds } = noteFromList(entries, pageLabel);
    expect(body).toBe(
      [
        '@malinowski1922',
        '> The Kula is a form of exchange [@malinowski1922, p. 81]',
        '> the kula ring [@malinowski1922, p. 12]',
        '@donar2026',
        `[[${note.title}]]`,
      ].join('\n\n') + '\n\n',
    );
    expect(annotationIds).toEqual([highlight.id]);
  });

  it('a canvas: item cards in rows of four, each with its passages stacked under it', () => {
    const entries: ListEntry[] = [
      { item: malinowski, passages: [annotationPassage(highlight), textPassage(malinowski, 12, 'the ⟦kula⟧ ring')] },
      ...[rosa, note, rosa, note].map((item) => ({ item, passages: [] })),
    ];
    expect(canvasCardCount(entries)).toBe(7);
    const board = canvasFromList(entries, { folders: { notes: 'Notes', references: 'References' }, untitled: 'Untitled', color: () => '#F0E442', pageLabel });
    expect(board.nodes).toHaveLength(7);
    expect(new Set(board.nodes.map((n) => n.id)).size).toBe(7);
    const [first, quote, text, second, , , fifth] = board.nodes;
    expect(cardItemId(first)).toBe(malinowski.id);
    expect(cardAnnotationId(quote)).toBe(highlight.id);
    expect(quote).toMatchObject({ x: 0, y: ITEM_CARD.height + 24, color: '#F0E442' });
    expect(text).toMatchObject({ type: 'text', x: 0, text: '> the kula ring\n\n[@malinowski1922, p. 12]' });
    expect(text.y).toBeGreaterThan(quote.y + HIGHLIGHT_CARD.height - 1);
    expect(second).toMatchObject({ y: 0 });
    expect(second.x).toBeGreaterThanOrEqual(HIGHLIGHT_CARD.width);
    // The fifth item starts a new row, under the tallest column of the first.
    expect(fifth).toMatchObject({ x: 0 });
    expect(fifth.y).toBeGreaterThan(text.y + HIGHLIGHT_CARD.height);
    expect(board.edges).toEqual([]);
  });

  it('a canvas from one text’s highlights: its card on top, the highlights below in rows of four', () => {
    const marks = [1, 2, 3, 4, 5].map((n) => ({ ...highlight, id: `${highlight.id}-${n}`, text: `quote ${n}` }));
    const board = canvasFromHighlights(malinowski, marks, { folders: { notes: 'Notes', references: 'References' }, untitled: 'Untitled', color: () => '#F0E442' });
    expect(board.nodes).toHaveLength(6);
    expect(new Set(board.nodes.map((n) => n.id)).size).toBe(6);
    const [card, first, second, , fourth, fifth] = board.nodes;
    expect(cardItemId(card)).toBe(malinowski.id);
    expect(card).toMatchObject({ x: 0, y: 0 });
    expect(board.nodes.slice(1).map(cardAnnotationId)).toEqual(marks.map((m) => m.id));
    expect(first).toMatchObject({ x: 0, color: '#F0E442' });
    expect(first.y).toBeGreaterThan(ITEM_CARD.height);
    expect(second.y).toBe(first.y);
    expect(second.x).toBeGreaterThanOrEqual(HIGHLIGHT_CARD.width);
    expect(fourth.y).toBe(first.y);
    // The fifth starts a new row.
    expect(fifth).toMatchObject({ x: 0 });
    expect(fifth.y).toBeGreaterThanOrEqual(first.y + HIGHLIGHT_CARD.height);
    expect(board.edges).toEqual([]);
  });
});
