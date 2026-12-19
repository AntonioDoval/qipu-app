// Making something from the library's list (spec §4, Selection bar: the pencil): a note, a canvas
// or a matrix from the ticked items, or (with none ticked) from every item the list shows, with the
// passages the search shows under each.
// - Note: for each item its citation (@citekey, or [[Title]]) and then its passages: an
//   annotation as a note made from it would have it; a passage of the text as a quote with its page.
// - Canvas: an item card for each item, in rows of four, with its passages stacked under it
//   (annotations as highlight cards, passages of the text as text cards).
// - Matrix: see matrixFromQuery (lib/matrix.ts); ticked items become its rows, added by hand.
// The reader's Annotations tab makes a canvas from one text's ticked highlights (canvasFromHighlights).
// A warning comes first above WARN_AT items (or cards); notes and canvases are refused above LIMIT,
// since they copy every item in (a matrix only keeps its filters, so it is only warned about).

import type { Item } from '@/data/types';
import type { SearchPassage } from './searchResults';
import { highlightCard, HIGHLIGHT_CARD, ITEM_CARD, itemCard, newCanvasId, type CanvasData, type CanvasFolders, type CanvasNode } from './canvas';
import { citeAt, notePartOf, noteBodyFromSources, type NotePart } from './noteFrom';

/** Above this many items (a note), cards (a canvas) or rows (a matrix), the menu asks first. */
export const WARN_AT = 50;
/** Above this many, a note or canvas is not made: narrow the search, or tick fewer. */
export const LIMIT = 300;

/** An item of the list with the passages shown under it (none without a search). */
export interface ListEntry {
  item: Item;
  passages: SearchPassage[];
}

/**
 * A passage of the text as quoted words: without the marks around the words found, and with "#" and
 * brackets escaped, so a tag or [[link]] in the passage (a note's own) does not tag or link the new one.
 */
const plain = (snippet: string) =>
  snippet
    .replace(/[⟦⟧]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([#[\]])/g, '\\$1');

/** What a passage brings into a note: an annotation as itself; text as a quote at its page. */
export function passagePart(p: SearchPassage, pageLabel: (page: number) => string): NotePart {
  if (p.annotation) return notePartOf(p.annotation);
  return { kind: 'quote', text: plain(p.snippet), locator: p.page != null ? pageLabel(p.page) : null, annotationId: '' };
}

/** A note's text from the list, and the annotations it is made from (to keep with the note). */
export function noteFromList(entries: ListEntry[], pageLabel: (item: Item, page: number) => string): { body: string; annotationIds: string[] } {
  const groups = entries.map(({ item, passages }) => ({ source: item, parts: passages.map((p) => passagePart(p, (page) => pageLabel(item, page))) }));
  const annotationIds = [...new Set(entries.flatMap((e) => e.passages.flatMap((p) => (p.annotation ? [p.annotation.id] : []))))];
  return { body: noteBodyFromSources(groups), annotationIds };
}

/** How many cards a canvas from the list has: one per item and one per passage. */
export const canvasCardCount = (entries: ListEntry[]) => entries.reduce((n, e) => n + 1 + e.passages.length, 0);

export interface CanvasFromList {
  folders: CanvasFolders;
  untitled: string;
  /** A highlight's color (hex), or null. */
  color: (a: NonNullable<SearchPassage['annotation']>) => string | null;
  pageLabel: (item: Item, page: number) => string;
}

/** Space between cards, and items per row. */
const GAP = 24;
const PER_ROW = 4;

/** A board with the list's items in rows of four, each with its passages stacked under it. */
export function canvasFromList(entries: ListEntry[], ctx: CanvasFromList): CanvasData {
  const nodes: CanvasNode[] = [];
  const taken: string[] = [];
  const id = () => {
    const next = newCanvasId(taken);
    taken.push(next);
    return next;
  };
  const column = Math.max(ITEM_CARD.width, HIGHLIGHT_CARD.width) + 2 * GAP;
  let top = 0;
  for (let start = 0; start < entries.length; start += PER_ROW) {
    let bottom = top;
    entries.slice(start, start + PER_ROW).forEach(({ item, passages }, i) => {
      const x = i * column;
      nodes.push(itemCard(id(), item, { x, y: top }, ctx.folders, ctx.untitled));
      let y = top + ITEM_CARD.height + GAP;
      for (const p of passages) {
        if (p.annotation) nodes.push(highlightCard(id(), p.annotation, item, { x, y }, ctx.color(p.annotation)));
        else {
          const cite = citeAt(item, p.page != null ? ctx.pageLabel(item, p.page) : null);
          nodes.push({ id: id(), type: 'text', x, y, ...HIGHLIGHT_CARD, text: `> ${plain(p.snippet)}\n\n${cite}` });
        }
        y += HIGHLIGHT_CARD.height + GAP;
      }
      bottom = Math.max(bottom, y);
    });
    top = bottom + 2 * GAP;
  }
  return { nodes, edges: [] };
}

/**
 * A board from one text's highlights (the reader's Annotations tab, ticked → Canvas): the text's
 * card at the top left, and its highlights below it in reading order, in rows of four, ready to be
 * moved around.
 */
export function canvasFromHighlights(
  item: Item,
  annotations: NonNullable<SearchPassage['annotation']>[],
  ctx: Pick<CanvasFromList, 'folders' | 'untitled' | 'color'>,
): CanvasData {
  const taken: string[] = [];
  const id = () => {
    const next = newCanvasId(taken);
    taken.push(next);
    return next;
  };
  const nodes: CanvasNode[] = [itemCard(id(), item, { x: 0, y: 0 }, ctx.folders, ctx.untitled)];
  const top = ITEM_CARD.height + 2 * GAP;
  annotations.forEach((a, n) => {
    const at = { x: (n % PER_ROW) * (HIGHLIGHT_CARD.width + GAP), y: top + Math.floor(n / PER_ROW) * (HIGHLIGHT_CARD.height + GAP) };
    nodes.push(highlightCard(id(), a, item, at, ctx.color(a)));
  });
  return { nodes, edges: [] };
}
