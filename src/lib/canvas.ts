// A canvas (spec §7D): a note shown as a board of cards joined by arrows. Its board is kept in the
// note's metadata exactly as JSON Canvas 1.0 (https://jsoncanvas.org, the open format Obsidian
// uses), so the .canvas copy in Drive is the same data, and other apps open it. Its text (what the
// library search finds) is the text of its cards, top to bottom.
//
// Step 1 built text cards and arrows; step 2 cards for items and highlights:
// - an item card (a reference, source or note) is a JSON Canvas "file" card pointing to the item's
//   file in the Qipu folder (its @citekey.md reference file, or the note's own file), so Obsidian
//   shows that file; `qipu-id` keeps which item it is;
// - a highlight card is a "text" card holding the quote and its citation ("> … [@mayer2002, p. 12]"),
//   colored like the highlight; `qipu-annotation` keeps which highlight it is. Qipu shows the
//   highlight as it is now, and writes it again into the card whenever the canvas is saved.
// Cards and arrows of other kinds (group; a link card or file card from another app) are kept as
// they are, never dropped. A link card from Obsidian is shown as a text card with its link, and
// becomes one if written in.

import type { Annotation, Item } from '@/data/types';
import { CANVAS_COLORS } from './tokens';
import { citeAt, linkableTitle, notePartOf } from './noteFrom';
import { noteFileName } from './markdownCopies';

export const CANVAS_TYPE = 'canvas';
export const isCanvas = (item: Pick<Item, 'kind' | 'type'>) => item.kind === 'note' && item.type === CANVAS_TYPE;

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left';
export const CANVAS_SIDES: readonly CanvasSide[] = ['top', 'right', 'bottom', 'left'];
export type CanvasEnd = 'none' | 'arrow';

/** A card. Text cards have `text`; other kinds keep their own fields (file, url, label…). */
export interface CanvasNode {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** A preset ("1"–"6") or a hex color. */
  color?: string;
  text?: string;
  [field: string]: unknown;
}

export interface CanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: CanvasSide;
  fromEnd?: CanvasEnd;
  toNode: string;
  toSide?: CanvasSide;
  /** JSON Canvas's default is an arrow at the end. */
  toEnd?: CanvasEnd;
  color?: string;
  label?: string;
  [field: string]: unknown;
}

export interface CanvasData {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export const EMPTY_CANVAS: CanvasData = { nodes: [], edges: [] };

/** A new card's size: text, item, highlight. */
export const TEXT_CARD = { width: 260, height: 140 } as const;
/** Item and highlight cards have a fixed width; their height follows their text (this one is a first guess). */
export const ITEM_CARD = { width: 260, height: 76 } as const;
export const HIGHLIGHT_CARD = { width: 300, height: 150 } as const;
/** Free text: words on the board, without a card around them. */
export const FREE_TEXT = { width: 240, height: 60 } as const;
/** A text card made by pasting a web address: one line. */
export const LINK_TEXT = { width: 280, height: 56 } as const;
export const GROUP = { width: 480, height: 320, padding: 32, labelRoom: 28 } as const;

/** A card's or arrow's color as shown: a preset ("1"–"6") or a hex color; null without one. */
export function canvasColor(color: unknown): string | null {
  if (typeof color !== 'string') return null;
  if (color in CANVAS_COLORS) return CANVAS_COLORS[color as keyof typeof CANVAS_COLORS];
  return /^#[0-9a-f]{3,8}$/i.test(color) ? color : null;
}
export const CANVAS_COLOR_KEYS = Object.keys(CANVAS_COLORS) as (keyof typeof CANVAS_COLORS)[];

/** A web address that pasting turns into a link, and that opens (http or https only). */
export function webAddress(text: string): string | null {
  const t = text.trim();
  if (!/^https?:\/\/\S+$/i.test(t)) return null;
  try {
    return new URL(t).toString();
  } catch {
    return null;
  }
}

/**
 * A web address as a text card's Markdown: a link, shown clickable (`<https://…>`, which Obsidian,
 * Pandoc and any Markdown reader show as a link). Also how a JSON Canvas link card (from Obsidian)
 * is shown: there are no link cards in Qipu (decided 2026-12-18), only text cards with links.
 */
export function linkCardText(url: unknown): string {
  const safe = typeof url === 'string' ? webAddress(url) : null;
  return safe ? `<${safe}>` : typeof url === 'string' ? url : '';
}

/** A group around these cards (with room for its label above them), or null for none. */
export function groupAround(cards: Pick<CanvasNode, 'x' | 'y' | 'width' | 'height'>[]): { x: number; y: number; width: number; height: number } | null {
  if (!cards.length) return null;
  const left = Math.min(...cards.map((c) => c.x));
  const top = Math.min(...cards.map((c) => c.y));
  const right = Math.max(...cards.map((c) => c.x + c.width));
  const bottom = Math.max(...cards.map((c) => c.y + c.height));
  const { padding, labelRoom } = GROUP;
  return { x: left - padding, y: top - padding - labelRoom, width: right - left + 2 * padding, height: bottom - top + 2 * padding + labelRoom };
}

/** Is this card wholly inside that group? (What moves with a group when it is dragged.) */
export function insideGroup(card: Pick<CanvasNode, 'x' | 'y' | 'width' | 'height'>, group: Pick<CanvasNode, 'x' | 'y' | 'width' | 'height'>): boolean {
  return card.x >= group.x && card.y >= group.y && card.x + card.width <= group.x + group.width && card.y + card.height <= group.y + group.height;
}

/** The extra fields that tie a card to Qipu (other apps keep or ignore them). */
export const QIPU_ID = 'qipu-id';
export const QIPU_ANNOTATION = 'qipu-annotation';
/** A text card drawn as free text (other apps show it as a text card). */
export const QIPU_FREE = 'qipu-free';
/** A highlight card showing all of a long quote. */
export const QIPU_EXPANDED = 'qipu-expanded';

/** The item a card stands for, if it is an item card. */
export const cardItemId = (n: CanvasNode): string | null => (n.type === 'file' && typeof n[QIPU_ID] === 'string' ? (n[QIPU_ID] as string) : null);
/** The highlight a card stands for, if it is a highlight card. */
export const cardAnnotationId = (n: CanvasNode): string | null =>
  n.type === 'text' && typeof n[QIPU_ANNOTATION] === 'string' ? (n[QIPU_ANNOTATION] as string) : null;
const MIN_SIZE = 40;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback);
const side = (v: unknown): CanvasSide | undefined => (CANVAS_SIDES.includes(v as CanvasSide) ? (v as CanvasSide) : undefined);
const end = (v: unknown): CanvasEnd | undefined => (v === 'none' || v === 'arrow' ? v : undefined);
const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** Fields left out when they are empty, so the file stays small and as JSON Canvas writes it. */
function withoutEmpty<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;
}

/**
 * A board from anything (the note's metadata, or a .canvas file): cards without an id are left
 * out, sizes and places become whole numbers, arrows to cards that are not there are dropped.
 */
export function parseCanvas(raw: unknown): CanvasData {
  if (!isObject(raw)) return { nodes: [], edges: [] };
  const seen = new Set<string>();
  const nodes: CanvasNode[] = [];
  for (const n of Array.isArray(raw.nodes) ? raw.nodes : []) {
    if (!isObject(n) || typeof n.id !== 'string' || !n.id || seen.has(n.id)) continue;
    seen.add(n.id);
    const type = typeof n.type === 'string' && n.type ? n.type : 'text';
    nodes.push({
      ...withoutEmpty({
        ...n,
        id: n.id,
        type,
        x: num(n.x, 0),
        y: num(n.y, 0),
        width: Math.max(MIN_SIZE, num(n.width, TEXT_CARD.width)),
        height: Math.max(MIN_SIZE, num(n.height, TEXT_CARD.height)),
        color: text(n.color),
      }),
      // A text card always has its text, even when empty (JSON Canvas asks for it).
      ...(type === 'text' ? { text: text(n.text) ?? '' } : {}),
    });
  }
  const edges: CanvasEdge[] = [];
  const edgeIds = new Set<string>();
  for (const e of Array.isArray(raw.edges) ? raw.edges : []) {
    if (!isObject(e) || typeof e.id !== 'string' || !e.id || edgeIds.has(e.id)) continue;
    if (typeof e.fromNode !== 'string' || typeof e.toNode !== 'string' || !seen.has(e.fromNode) || !seen.has(e.toNode)) continue;
    edgeIds.add(e.id);
    edges.push(
      withoutEmpty({
        ...e,
        id: e.id,
        fromNode: e.fromNode,
        fromSide: side(e.fromSide),
        fromEnd: end(e.fromEnd),
        toNode: e.toNode,
        toSide: side(e.toSide),
        toEnd: end(e.toEnd),
        color: text(e.color),
        label: text(e.label),
      }),
    );
  }
  return { nodes, edges };
}

/** A canvas note's board (kept in `metadata.canvas`). */
export function canvasOf(item: Pick<Item, 'metadata'>): CanvasData {
  return parseCanvas((item.metadata ?? {}).canvas);
}

/** Cards in reading order: top to bottom, then left to right (cards on one row read left to right). */
export function readingOrder(nodes: CanvasNode[]): CanvasNode[] {
  return [...nodes].sort((a, b) => {
    const sameRow = Math.abs(a.y - b.y) < Math.min(a.height, b.height) / 2;
    return sameRow ? a.x - b.x || a.y - b.y : a.y - b.y;
  });
}

/**
 * The canvas's text: each card in reading order, separated by a blank line: a text or highlight
 * card's text, an item card's reference (@citekey, or [[Title]] for a note), a group's label, a
 * link's address. This is the note's
 * text, so the library search finds words on the board, and the items on it count as cited or
 * linked (their Info lists the canvas), as in a text note.
 */
export function canvasText(data: CanvasData, items?: (id: string) => Pick<Item, 'kind' | 'title' | 'citekey'> | undefined): string {
  return readingOrder(data.nodes)
    .map((n) => {
      if (n.type === 'text') return (n.text ?? '').trim();
      if (n.type === 'group') return typeof n.label === 'string' ? n.label.trim() : '';
      if (n.type === 'link') return typeof n.url === 'string' ? n.url : '';
      const id = cardItemId(n);
      const item = id ? items?.(id) : undefined;
      if (!item) return '';
      return item.kind !== 'note' && item.citekey ? `@${item.citekey}` : `[[${linkableTitle(item.title)}]]`;
    })
    .filter(Boolean)
    .join('\n\n');
}

/** The names of the Qipu folder's subfolders, as made in the person's language ("Notas", "Referencias"). */
export interface CanvasFolders {
  notes: string;
  references: string;
}

/**
 * Where an item's file is, from the Qipu folder (Obsidian's vault, when the folder is opened as
 * one): a note's own file in the notes folder; a reference or source's @citekey.md (written
 * because the canvas cites it); without a citekey, its PDF or text file by name.
 */
export function cardFilePath(item: Pick<Item, 'kind' | 'type' | 'title' | 'citekey' | 'drive'>, folders: CanvasFolders, untitled: string): string {
  if (item.kind === 'note') return `${folders.notes}/${noteFileName(item.title, untitled, isCanvas(item) ? 'canvas' : 'md')}`;
  if (item.citekey) return `${folders.references}/@${item.citekey}.md`;
  return item.drive?.fileName || noteFileName(item.title, untitled);
}

/** A highlight as a card's text: the quote (or comment) and its citation, as a note from it would have them. */
export function highlightText(annotation: Pick<Annotation, 'id' | 'kind' | 'text' | 'locator'>, item: Pick<Item, 'title' | 'citekey'>): string {
  const part = notePartOf(annotation);
  const cite = citeAt(item, part.locator);
  const words = part.text.replace(/\s+/g, ' ').trim();
  if (part.kind === 'quote' && words) return `> ${words}\n\n${cite}`;
  if (part.kind === 'words' && words) return `${words}\n\n${cite}`;
  return cite;
}

export function itemCard(
  id: string,
  item: Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'citekey' | 'drive'>,
  at: { x: number; y: number },
  folders: CanvasFolders,
  untitled: string,
): CanvasNode {
  return { id, type: 'file', ...rounded(at), ...ITEM_CARD, file: cardFilePath(item, folders, untitled), [QIPU_ID]: item.id };
}

export function highlightCard(
  id: string,
  annotation: Pick<Annotation, 'id' | 'kind' | 'text' | 'locator'>,
  item: Pick<Item, 'title' | 'citekey'>,
  at: { x: number; y: number },
  color: string | null,
): CanvasNode {
  return {
    id,
    type: 'text',
    ...rounded(at),
    ...HIGHLIGHT_CARD,
    text: highlightText(annotation, item),
    ...(color ? { color } : {}),
    [QIPU_ANNOTATION]: annotation.id,
  };
}

const rounded = (at: { x: number; y: number }) => ({ x: Math.round(at.x), y: Math.round(at.y) });

/** What refreshing a canvas's cards needs: the items and highlights as they are now. */
export interface CanvasCopyContext {
  item: (id: string) => Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'citekey' | 'drive' | 'deletedAt'> | undefined;
  annotation: (id: string) => Pick<Annotation, 'id' | 'itemId' | 'kind' | 'text' | 'locator' | 'deletedAt'> | undefined;
  /** A highlight's color, as a hex value (the person's palette). */
  color: (annotation: Pick<Annotation, 'id' | 'itemId'>) => string | null;
  folders: CanvasFolders;
  untitled: string;
}

/**
 * The board with its item and highlight cards brought up to date: item cards point to the item's
 * file as it is named now; highlight cards hold the highlight's text and color as they are now. A
 * card whose item or highlight is gone keeps what it had.
 */
export function refreshCards(data: CanvasData, ctx: CanvasCopyContext): CanvasData {
  let changed = false;
  const nodes = data.nodes.map((n) => {
    const itemId = cardItemId(n);
    if (itemId) {
      const item = ctx.item(itemId);
      if (!item || item.deletedAt) return n;
      const file = cardFilePath(item, ctx.folders, ctx.untitled);
      if (file === n.file) return n;
      changed = true;
      return { ...n, file };
    }
    const annotationId = cardAnnotationId(n);
    if (annotationId) {
      const a = ctx.annotation(annotationId);
      const item = a && !a.deletedAt ? ctx.item(a.itemId) : undefined;
      if (!a || !item) return n;
      const text = highlightText(a, item);
      const color = ctx.color(a) ?? undefined;
      if (text === n.text && color === n.color) return n;
      changed = true;
      const next: CanvasNode = { ...n, text };
      if (color) next.color = color;
      else delete next.color;
      return next;
    }
    return n;
  });
  return changed ? { ...data, nodes } : data;
}

/** The .canvas file: JSON Canvas, indented with tabs as Obsidian writes it. */
export function canvasFile(data: CanvasData): string {
  return JSON.stringify({ nodes: data.nodes, edges: data.edges }, null, '\t') + '\n';
}

/** A short random id, as JSON Canvas files use (16 hex characters). */
export function newCanvasId(taken: Iterable<string> = []): string {
  const used = new Set(taken);
  for (;;) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const id = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!used.has(id)) return id;
  }
}
