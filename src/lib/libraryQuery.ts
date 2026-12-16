// Which items the library list shows, and in what order. Pure functions (no screen, no
// database), so the rules are tested on their own (libraryQuery.test.ts).
//
// Two kinds of filters (spec §7): the SOURCE filters choose where to look (the items; a matrix's
// rows), the PASSAGE filters choose which passages to show under them (annotations and text; a
// matrix's cells). Annotations have only their own tags (no inheritance from their item). What a
// search finds inside the items is worked out in searchResults.ts.

import { itemComment, type Annotation, type AnnotationKind, type ColorSlot, type Item, type ItemKind, type Project } from '@/data/types';
import { foldText } from './format';
import { isTagUnder, tagLabel } from './tags';
import { hasKeyword, itemKeywords } from './keywords';

export type HasFilter = 'pdf' | 'annotations';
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
  /** Set when Enter was pressed: the words searched inside everything (searchWords.ts syntax). */
  fullText: string | null;
  /** Kinds turned off in the filter (all three are shown by default). */
  hiddenKinds: ItemKind[];
  /** Types turned off within a kind (`typeKey`); all are shown by default. */
  hiddenTypes: string[];
  projectId: string | null;
  tag: string | null;
  /** Sources without these tags (a tag includes its child tags). */
  excludedTags: string[];
  /** A document keyword (the quiet layer under tags). */
  keyword: string | null;
  /** Year of publication, from and to (both included); items without a year are left out when set. */
  yearFrom: number | null;
  yearTo: number | null;
  has: Partial<Record<HasFilter, HasState>>;
  /** Passages: only annotations, no plain text. */
  onlyAnnotations: boolean;
  /** Passages: annotations with these tags (a tag includes its child tags); none = all. */
  annotationTags: string[];
  /** Several annotation tags: any of them, or all of them (where codes overlap). */
  annotationTagMode: 'any' | 'all';
  /** Passages: annotations without these tags. */
  excludedAnnotationTags: string[];
  /** Passages: only these colors; none = all. */
  colors: ColorSlot[];
  /** Passages: annotation types turned off. */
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
  excludedTags: [],
  keyword: null,
  yearFrom: null,
  yearTo: null,
  has: {},
  onlyAnnotations: false,
  annotationTags: [],
  annotationTagMode: 'any',
  excludedAnnotationTags: [],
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

/**
 * The items that pass the source filters. While typing (before Enter) the words also filter titles,
 * authors and the like (`quickMatch`); after Enter, searchResults.ts decides what the words find.
 */
export function filterItems(items: Item[], q: LibraryQuery, facts: LibraryFacts): Item[] {
  const inProject = q.projectId ? projectAndDescendants(facts.projects, q.projectId) : null;
  return items.filter((item) => {
    if (q.hiddenKinds.includes(item.kind)) return false;
    if (inProject && ![...(facts.projectIdsByItem.get(item.id) ?? [])].some((p) => inProject.has(p))) return false;
    const tags = facts.tagPathsByItem.get(item.id) ?? [];
    if (q.tag && !tags.some((path) => isTagUnder(path, q.tag!))) return false;
    if (q.excludedTags.length && tags.some((path) => q.excludedTags.some((t) => isTagUnder(path, t)))) return false;
    if (q.yearFrom != null && (item.year == null || item.year < q.yearFrom)) return false;
    if (q.yearTo != null && (item.year == null || item.year > q.yearTo)) return false;
    if (q.keyword && !hasKeyword(item, q.keyword)) return false;
    if (q.hiddenTypes.length && q.hiddenTypes.includes(typeKey(item.kind, item.type))) return false;
    if (q.has.pdf && (item.contentSource === 'drive_pdf') !== (q.has.pdf === 'yes')) return false;
    if (q.has.annotations && !!facts.annotationCount.get(item.id) !== (q.has.annotations === 'yes')) return false;
    if (q.fullText) return true;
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

/** The passage filters in use (any of them limits the passages to annotations). */
export function annotationFiltersOn(q: LibraryQuery): boolean {
  return !!(q.onlyAnnotations || q.annotationTags.length || q.excludedAnnotationTags.length || q.colors.length || q.hiddenAnnotationGroups.length);
}

/** The source filters in use (besides the words). */
export function sourceFilterCount(q: LibraryQuery): number {
  return (
    q.hiddenKinds.length +
    q.hiddenTypes.length +
    (q.projectId ? 1 : 0) +
    (q.tag ? 1 : 0) +
    q.excludedTags.length +
    (q.keyword ? 1 : 0) +
    (q.yearFrom != null || q.yearTo != null ? 1 : 0) +
    Object.keys(q.has).length
  );
}

/** The passage filters in use. */
export function passageFilterCount(q: LibraryQuery): number {
  return (q.onlyAnnotations ? 1 : 0) + q.annotationTags.length + q.excludedAnnotationTags.length + q.colors.length + q.hiddenAnnotationGroups.length;
}

/** Does an annotation pass the passage filters (type, color, tags any/all, excluded tags)? */
export function annotationPasses(a: Annotation, q: LibraryQuery, tags: string[]): boolean {
  if (a.deletedAt) return false;
  if (q.hiddenAnnotationGroups.includes(annotationGroup(a.kind))) return false;
  if (q.colors.length && !q.colors.includes(a.color)) return false;
  const has = (t: string) => tags.some((path) => isTagUnder(path, t));
  if (q.annotationTags.length && !(q.annotationTagMode === 'all' ? q.annotationTags.every(has) : q.annotationTags.some(has))) return false;
  if (q.excludedAnnotationTags.some(has)) return false;
  return true;
}
