// The graph view's data (spec §11): which items are dots and which lines join them.
// Pure logic, no screen code. The library's `links` joins [[links]], @citations, images shown in a
// note and canvas cards without saying which is which, so the kind of each line is worked out here.

import type { Item, ItemKind, ItemLink, ItemProject, ItemReference, ItemTag, Project, Tag } from '@/data';
import { isCanvas } from './canvas';
import { authorsShort } from './format';
import { citedKeys } from './pandocCite';

/** The kinds of line a person can turn on or off. */
export type LineKind = 'link' | 'cite' | 'canvas' | 'ref';
/** 'tag' and 'project' lines join an item to its tag or project dot (they exist only when those dots are on). */
export type EdgeType = LineKind | 'tag' | 'project';
export type NodeKind = ItemKind | 'tag' | 'project';

export interface GraphNode {
  /** An item's id; "tag:<id>" or "project:<id>" for the optional dots. */
  id: string;
  kind: NodeKind;
  title: string;
  /** What the dot shows: "Malinowski, 1922" for a reference, the title for the rest. */
  label: string;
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
  lines?: Partial<Record<LineKind, boolean>>;
  /** Citations found between items (an arrow from the item that cites to the one cited). */
  references?: ItemReference[];
  /** Show tags as dots, joined to the items that have them. */
  tags?: { tags: Tag[]; itemTags: ItemTag[] };
  /** Show projects as dots, joined to the items in them. */
  projects?: { projects: Project[]; itemProjects: ItemProject[] };
  /** Leave out the item dots that have no line. */
  hideOrphans?: boolean;
  /** Annotations per item, to size the dots. */
  annotationCount?: Map<string, number>;
}

export const DEFAULT_LINES: Record<LineKind, boolean> = { link: true, cite: true, canvas: false, ref: true };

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
    const type: LineKind = isCanvas(from) ? 'canvas' : to.citekey && citedBy(from).has(to.citekey) ? 'cite' : 'link';
    if (!lines[type]) continue;
    // One line per pair and kind (a [[link]] and a citation to the same item are two lines).
    const key = `${type}|${from.id}|${to.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ source: from.id, target: to.id, type });
  }

  // Citations between items: sure ones and the ones the person confirmed; never rejected ones.
  if (lines.ref) {
    for (const r of options.references ?? []) {
      if (!r.citedItemId || r.status === 'rejected' || (r.status === 'auto' && r.confidence !== 'sure')) continue;
      if (!byId.has(r.citingItemId) || !byId.has(r.citedItemId) || r.citingItemId === r.citedItemId) continue;
      const key = `ref|${r.citingItemId}|${r.citedItemId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ source: r.citingItemId, target: r.citedItemId, type: 'ref' });
    }
  }

  // Optional dots: a tag or project that has at least one of the items shown.
  const extra: GraphNode[] = [];
  const addGroup = (kind: 'tag' | 'project', groups: { id: string; title: string }[], members: { itemId: string; groupId: string }[]) => {
    const names = new Map(groups.map((g) => [g.id, g.title]));
    const used = new Set<string>();
    for (const m of members) {
      if (!byId.has(m.itemId) || !names.has(m.groupId)) continue;
      used.add(m.groupId);
      edges.push({ source: m.itemId, target: `${kind}:${m.groupId}`, type: kind });
    }
    for (const id of used) extra.push({ id: `${kind}:${id}`, kind, title: names.get(id) ?? '', label: names.get(id) ?? '', weight: 0 });
  };
  if (options.tags) {
    addGroup('tag', options.tags.tags.map((t) => ({ id: t.id, title: t.path })), options.tags.itemTags.map((r) => ({ itemId: r.itemId, groupId: r.tagId })));
  }
  if (options.projects) {
    addGroup('project', options.projects.projects.map((p) => ({ id: p.id, title: p.name })), options.projects.itemProjects.map((r) => ({ itemId: r.itemId, groupId: r.projectId })));
  }

  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  const nodes: GraphNode[] = [...byId.values()]
    .filter((i) => !options.hideOrphans || degree.has(i.id))
    .map((i) => ({
      id: i.id,
      kind: i.kind,
      title: i.title,
      label: dotLabel(i),
      weight: (degree.get(i.id) ?? 0) + (options.annotationCount?.get(i.id) ?? 0),
    }));
  for (const g of extra) nodes.push({ ...g, weight: degree.get(g.id) ?? 0 });
  return { nodes, edges };
}

/** "Malinowski, 1922" for a reference (surname, year); the title for everything else. */
export function dotLabel(item: Pick<Item, 'kind' | 'title' | 'csl' | 'year'>): string {
  if (item.kind !== 'bibliography') return item.title;
  const authors = authorsShort(item.csl ?? {});
  if (!authors) return item.title;
  return item.year != null ? `${authors}, ${item.year}` : authors;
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
