// A canvas (spec §7D): a note shown as a board of cards joined by arrows. Its board is kept in the
// note's metadata exactly as JSON Canvas 1.0 (https://jsoncanvas.org, the open format Obsidian
// uses), so the .canvas copy in Drive is the same data, and other apps open it. Its text (what the
// library search finds) is the text of its cards, top to bottom.
//
// Step 1 builds text cards and arrows. Cards and arrows of kinds Qipu does not show yet (file, link,
// group; from a later step or another app) are kept as they are, never dropped.

import type { Item } from '@/data/types';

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

/** A new text card's size. */
export const TEXT_CARD = { width: 260, height: 140 } as const;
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
function readingOrder(nodes: CanvasNode[]): CanvasNode[] {
  return [...nodes].sort((a, b) => {
    const sameRow = Math.abs(a.y - b.y) < Math.min(a.height, b.height) / 2;
    return sameRow ? a.x - b.x || a.y - b.y : a.y - b.y;
  });
}

/**
 * The canvas's text: each text card's text, in reading order, separated by a blank line. This is
 * the note's text, so the library search finds words on the board, and [[links]] and citations
 * written on cards count like those in a text note.
 */
export function canvasText(data: CanvasData): string {
  return readingOrder(data.nodes)
    .filter((n) => n.type === 'text')
    .map((n) => (n.text ?? '').trim())
    .filter(Boolean)
    .join('\n\n');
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
