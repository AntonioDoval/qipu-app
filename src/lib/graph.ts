// The graph view's data (spec §11): which items are dots and which lines join them.
// Pure logic, no screen code. The library's `links` joins [[links]], @citations, images shown in a
// note and canvas cards without saying which is which, so the kind of each line is worked out here.

import type { Item, ItemKind, ItemLink } from '@/data';
import { isCanvas } from './canvas';
import { citedKeys } from './pandocCite';

export type EdgeType = 'link' | 'cite' | 'canvas';

export interface GraphNode {
  id: string;
  kind: ItemKind;
  title: string;
  /** Lines at this dot plus its annotations: sets the dot's size. */
  weight: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: EdgeType;
}

export interface GraphOptions {
  /** Which kinds of line to draw. Default: [[links]] and citations. */
  lines?: Partial<Record<EdgeType, boolean>>;
  /** Annotations per item, to size the dots. */
  annotationCount?: Map<string, number>;
}

export const DEFAULT_LINES: Record<EdgeType, boolean> = { link: true, cite: true, canvas: false };

export function buildGraph(items: Item[], links: ItemLink[], options: GraphOptions = {}): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const lines = { ...DEFAULT_LINES, ...options.lines };
  const byId = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const cited = new Map<string, Set<string>>();
  const citedBy = (note: Item) => {
    let keys = cited.get(note.id);
    if (!keys) cited.set(note.id, (keys = new Set(citedKeys(note.body ?? ''))));
    return keys;
  };

  const seen = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const l of links) {
    const from = byId.get(l.fromItemId);
    const to = byId.get(l.toItemId);
    if (!from || !to || from.id === to.id) continue;
    const type: EdgeType = isCanvas(from) ? 'canvas' : to.citekey && citedBy(from).has(to.citekey) ? 'cite' : 'link';
    if (!lines[type]) continue;
    // One line per pair and kind (a [[link]] and a citation to the same item are two lines).
    const key = `${type}|${from.id}|${to.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ source: from.id, target: to.id, type });
  }

  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  const nodes: GraphNode[] = [...byId.values()].map((i) => ({
    id: i.id,
    kind: i.kind,
    title: i.title,
    weight: (degree.get(i.id) ?? 0) + (options.annotationCount?.get(i.id) ?? 0),
  }));
  return { nodes, edges };
}

/** Dot radius in pixels from its weight: grows slowly, so a hub is clear but never huge. */
export function nodeRadius(weight: number): number {
  return 3.5 + Math.min(9, Math.sqrt(Math.max(0, weight)) * 1.6);
}

/** The dot and its direct neighbours (for hover). */
export function neighbours(edges: GraphEdge[], id: string): Set<string> {
  const set = new Set<string>([id]);
  for (const e of edges) {
    if (e.source === id) set.add(e.target);
    else if (e.target === id) set.add(e.source);
  }
  return set;
}
