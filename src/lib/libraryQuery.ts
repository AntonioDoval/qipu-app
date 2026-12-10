// Which items (or, in Annotations mode, which annotations) the library list shows, and in what
// order. Pure functions (no screen, no database), so the rules are tested on their own
// (libraryQuery.test.ts).
//
// Annotations mode (spec §7): the item filters choose the SOURCES (where to look; a matrix's rows),
// the annotation filters choose the ANNOTATIONS (what to show; a matrix's columns). Annotations
// have only their own tags (no inheritance from their item).

import { itemComment, type Annotation, type AnnotationKind, type ColorSlot, type Item, type ItemKind, type Project, type SearchHit } from '@/data/types';
import { foldText } from './format';
import { isTagUnder, tagLabel } from './tags';
import { hasKeyword, itemKeywords } from './keywords';
import { matchesSearch, parseSearch } from './searchWords';

export type HasFilter = 'pdf' | 'annotations';
/** What the library lists: items, or the annotations in them. */
export type LibraryMode = 'items' | 'annotations';
/** Annotation types as the filter groups them: highlights, comments, and shapes (square, circle, star, pen). */
export type AnnotationGroup = 'highlight' | 'comment' | 'shape';
export const ANNOTATION_GROUPS: AnnotationGroup[] = ['highlight', 'comment', 'shape'];
export const annotationGroup = (kind: AnnotationKind): AnnotationGroup => (kind === 'highlight' || kind === 'comment' ? kind : 'shape');
/** "With" or "without" (a PDF, annotations); not set = either. */
export type HasState = 'yes' | 'no';

/** A type within a kind, as kept in `hiddenTypes` ("bibliography:book"). */
export const typeKey = (kind: ItemKind, type: string) => `${kind}:${type}`;
export type SortKey = 'kind' | 'title' | 'authors' | 'year' | 'created' | 'modified';
export type SortDir = 'asc' | 'desc';

export interface LibraryQuery {
  /** What is typed in the search bar. */
  text: string;
  /** Set when Enter was pressed: the text searched in full text (titles, authors, notes, PDF pages). */
  fullText: string | null;
  /** Kinds turned off in the filter (all three are shown by default). */
  hiddenKinds: ItemKind[];
  /** Types turned off within a kind (`typeKey`); all are shown by default. */
  hiddenTypes: string[];
  projectId: string | null;
  tag: string | null;
  /** A document keyword (the quiet layer under tags). */
  keyword: string | null;
  has: Partial<Record<HasFilter, HasState>>;
  /** Annotations mode: annotations with any of these tags (a tag includes its child tags); none = all. */
  annotationTags: string[];
  /** Annotations mode: only these colors; none = all. */
  colors: ColorSlot[];
  /** Annotations mode: annotation types turned off. */
  hiddenAnnotationGroups: AnnotationGroup[];
  sort: { key: SortKey; dir: SortDir };
}

export const DEFAULT_QUERY: LibraryQuery = {
  text: '',
  fullText: null,
  hiddenKinds: [],
  hiddenTypes: [],
  projectId: null,
  tag: null,
  keyword: null,
  has: {},
  annotationTags: [],
  colors: [],
  hiddenAnnotationGroups: [],
  sort: { key: 'created', dir: 'desc' },
};

/** Everything the filters need besides the items themselves. */
export interface LibraryFacts {
  tagPathsByItem: Map<string, string[]>;
  projectIdsByItem: Map<string, Set<string>>;
  projects: Project[];
  annotationCount: Map<string, number>;
  /** Notes attached to each text (notes whose anchor is that item). */
  noteCount: Map<string, number>;
  /** Full-text results for `query.fullText`, best hit per item (null while not searching in full text). */
  fullTextHits: Map<string, SearchHit> | null;
}

/** The project and all projects nested inside it. */
export function projectAndDescendants(projects: Project[], projectId: string): Set<string> {
  const ids = new Set([projectId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of projects) {
      if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) {
        ids.add(p.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** Instant search: title, authors, citekey and keywords, without accents, every word must appear. */
export function quickMatch(item: Item, text: string): boolean {
  const words = foldText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldText(`${item.title} ${item.creatorsText} ${item.citekey ?? ''} ${itemKeywords(item).join(' ')} ${itemComment(item)}`);
  return words.every((w) => haystack.includes(w));
}

export function filterItems(items: Item[], q: LibraryQuery, facts: LibraryFacts): Item[] {
  const inProject = q.projectId ? projectAndDescendants(facts.projects, q.projectId) : null;
  return items.filter((item) => {
    if (q.hiddenKinds.includes(item.kind)) return false;
    if (inProject && ![...(facts.projectIdsByItem.get(item.id) ?? [])].some((p) => inProject.has(p))) return false;
    if (q.tag && !(facts.tagPathsByItem.get(item.id) ?? []).some((path) => isTagUnder(path, q.tag!))) return false;
    if (q.keyword && !hasKeyword(item, q.keyword)) return false;
    if (q.hiddenTypes.length && q.hiddenTypes.includes(typeKey(item.kind, item.type))) return false;
    if (q.has.pdf && (item.contentSource === 'drive_pdf') !== (q.has.pdf === 'yes')) return false;
    if (q.has.annotations && !!facts.annotationCount.get(item.id) !== (q.has.annotations === 'yes')) return false;
    if (q.fullText) return facts.fullTextHits?.has(item.id) ?? false;
    return quickMatch(item, q.text);
  });
}

const KIND_ORDER: Record<ItemKind, number> = { bibliography: 0, source: 1, note: 2 };

function compare(a: Item, b: Item, key: SortKey): number {
  switch (key) {
    case 'title':
      return foldText(a.title).localeCompare(foldText(b.title));
    case 'authors':
      // Items without authors go last whatever the direction is handled by sortItems.
      return a.sortCreator.localeCompare(b.sortCreator);
    case 'year':
      return (a.year ?? 0) - (b.year ?? 0);
    case 'created':
      return a.createdAt.localeCompare(b.createdAt);
    case 'modified':
      return a.updatedAt.localeCompare(b.updatedAt);
    case 'kind':
      return KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.type.localeCompare(b.type);
  }
}

/** Sort by one column; empty authors/years always go last; ties are broken by title. */
export function sortItems(items: Item[], sort: LibraryQuery['sort']): Item[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  const isEmpty = (i: Item) =>
    (sort.key === 'authors' && !i.sortCreator) || (sort.key === 'year' && i.year == null);
  return [...items].sort((a, b) => {
    const ea = isEmpty(a);
    const eb = isEmpty(b);
    if (ea !== eb) return ea ? 1 : -1;
    return sign * compare(a, b, sort.key) || foldText(a.title).localeCompare(foldText(b.title));
  });
}

/** Clicking a column header: same column flips the direction; a new column starts with its natural direction. */
export function nextSort(current: LibraryQuery['sort'], key: SortKey): LibraryQuery['sort'] {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  const newestFirst = key === 'created' || key === 'modified' || key === 'year';
  return { key, dir: newestFirst ? 'desc' : 'asc' };
}

/** A tag or project offered under the search bar, to use as a filter. */
export type Suggestion = { kind: 'tag'; path: string; label: string } | { kind: 'project'; id: string; label: string };

/**
 * Tags and projects whose name matches what is typed (accents and case ignored): names that start
 * with it first. A project shows its place ("Thesis / Ch. 2"). At most `max` of each.
 */
export function searchSuggestions(text: string, tagPaths: string[], projects: Project[], max = 4): Suggestion[] {
  const q = foldText(text.trim().replace(/^#/, ''));
  if (!q) return [];
  const rank = (label: string) => {
    const f = foldText(label);
    if (f.startsWith(q)) return 0;
    if (f.split(/[\s/_-]+/).some((w) => w.startsWith(q))) return 1;
    return f.includes(q) ? 2 : -1;
  };
  const best = <T extends Suggestion>(list: T[]) =>
    list
      .map((s) => ({ s, r: rank(s.label) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || a.s.label.localeCompare(b.s.label))
      .slice(0, max)
      .map((x) => x.s);
  const byId = new Map(projects.map((p) => [p.id, p]));
  const pathOf = (p: Project): string => {
    const names = [p.name];
    for (let up = p.parentId ? byId.get(p.parentId) : undefined; up && names.length < 10; up = up.parentId ? byId.get(up.parentId) : undefined) names.unshift(up.name);
    return names.join(' / ');
  };
  const tags = best(tagPaths.map((path): Suggestion & { kind: 'tag' } => ({ kind: 'tag', path, label: tagLabel(path) })));
  const projs = best(projects.filter((p) => !p.archived).map((p): Suggestion & { kind: 'project' } => ({ kind: 'project', id: p.id, label: pathOf(p) })));
  return [...tags, ...projs];
}

/** The annotation filters in use (Annotations mode). */
export function annotationFiltersOn(q: LibraryQuery): boolean {
  return !!(q.annotationTags.length || q.colors.length || q.hiddenAnnotationGroups.length);
}

/**
 * Annotations mode: the annotations in the sources the item filters choose, that pass the
 * annotation filters. Typing searches the annotation's text (a comment's words), page, tags and
 * its source's title and authors (commas for alternatives, "quotes" for phrases: searchWords.ts). In the order given by `sources` (sorted items), then page, then
 * place on the page (`topOf`: higher on the page first, PDF coordinates).
 */
export function filterAnnotations(
  annotations: Annotation[],
  sources: Item[],
  q: LibraryQuery,
  tagPathsByAnnotation: Map<string, string[]>,
  topOf: (a: Annotation) => number = () => 0,
): Annotation[] {
  const order = new Map(sources.map((s, i) => [s.id, i]));
  const byId = new Map(sources.map((s) => [s.id, s]));
  const words = parseSearch(q.text);
  return annotations
    .filter((a) => {
      const source = byId.get(a.itemId);
      if (!source || a.deletedAt) return false;
      if (q.hiddenAnnotationGroups.includes(annotationGroup(a.kind))) return false;
      if (q.colors.length && !q.colors.includes(a.color)) return false;
      const tags = tagPathsByAnnotation.get(a.id) ?? [];
      if (q.annotationTags.length && !tags.some((path) => q.annotationTags.some((t) => isTagUnder(path, t)))) return false;
      if (!words.length) return true;
      return matchesSearch(`${a.text ?? ''} ${a.locator ?? ''} ${tags.map(tagLabel).join(' ')} ${source.title} ${source.creatorsText}`, words);
    })
    .sort((a, b) => order.get(a.itemId)! - order.get(b.itemId)! || (a.page ?? 0) - (b.page ?? 0) || topOf(b) - topOf(a) || a.createdAt.localeCompare(b.createdAt));
}
