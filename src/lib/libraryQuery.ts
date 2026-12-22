// Which items the library list shows, and in what order. Pure functions (no screen, no
// database), so the rules are tested on their own (libraryQuery.test.ts).
//
// The filters choose where to look (the items; a matrix's rows). The search's SCOPE (spec §4,
// decided 2026-12-18) chooses what the words are looked for in: the items' details, their text
// (with the details), their annotations, or all of it. Tags reach what they are on: an item's tags
// its details and text, an annotation's tags that annotation (no inheritance either way). What a
// search finds inside the items is worked out in searchResults.ts.

import { itemComment, postText, type Item, type ItemKind, type Project } from '@/data/types';
import { foldText } from './format';
import { isTagUnder, tagLabel } from './tags';
import { isBy, type Author, type AuthorIndex } from './authors';
import { hasKeyword, itemKeywords } from './keywords';

export type HasFilter = 'pdf' | 'annotations';
/**
 * What the search looks in: an item's details (title, authors, citekey, keywords, comment), its
 * text with its details (PDF pages, notes and pasted texts), its annotations, or all of it.
 */
export type SearchScope = 'details' | 'text' | 'annotations' | 'all';
export const SEARCH_SCOPES: SearchScope[] = ['details', 'text', 'annotations', 'all'];
export const scopeHasText = (s: SearchScope) => s === 'text' || s === 'all';
export const scopeHasAnnotations = (s: SearchScope) => s === 'annotations' || s === 'all';
/** Several tags: any of them, or all of them at once (where codes overlap). */
export type TagMode = 'any' | 'all';
/** "With" or "without" (a PDF, annotations); not set = either. */
export type HasState = 'yes' | 'no';

/** A type within a kind, as kept in `hiddenTypes` ("bibliography:book"). */
export const typeKey = (kind: ItemKind, type: string) => `${kind}:${type}`;
export type SortKey = 'kind' | 'title' | 'authors' | 'year' | 'created' | 'modified';
export type SortDir = 'asc' | 'desc';

export interface LibraryQuery {
  /** What is typed in the search bar. */
  text: string;
  /** Set when Enter was pressed: the words searched (searchWords.ts syntax), in `scope`. */
  fullText: string | null;
  /** What the words are looked for in (not a filter: kept when the filters are cleared). */
  scope: SearchScope;
  /** Kinds turned off in the filter (all three are shown by default). */
  hiddenKinds: ItemKind[];
  /** Types turned off within a kind (`typeKey`); all are shown by default. */
  hiddenTypes: string[];
  projectId: string | null;
  /**
   * With these tags (a tag includes its child tags): items with them (Details, Text), annotations
   * with them (Annotations), or both (All).
   */
  tags: string[];
  tagMode: TagMode;
  /** Without these tags: items with one are left out (with their annotations), and so are annotations with one. */
  excludedTags: string[];
  /** A document keyword (the quiet layer under tags). */
  keyword: string | null;
  /** An author, by a name as written ("Mauss, Marcel"): what is by them under any of their names (authors.ts). */
  author: string | null;
  /** Year of publication, from and to (both included); items without a year are left out when set. */
  yearFrom: number | null;
  yearTo: number | null;
  has: Partial<Record<HasFilter, HasState>>;
  sort: { key: SortKey; dir: SortDir };
}

export const DEFAULT_QUERY: LibraryQuery = {
  text: '',
  fullText: null,
  scope: 'details',
  hiddenKinds: [],
  hiddenTypes: [],
  projectId: null,
  tags: [],
  tagMode: 'any',
  excludedTags: [],
  keyword: null,
  author: null,
  yearFrom: null,
  yearTo: null,
  has: {},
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
  /** Who the names are; without it, an author is only that exact name. */
  authors?: AuthorIndex;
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

/** Instant search: title, authors, citekey, keywords, comment and a post's text, without accents, every word must appear. */
export function quickMatch(item: Item, text: string): boolean {
  const words = foldText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldText(`${item.title} ${item.creatorsText} ${item.citekey ?? ''} ${itemKeywords(item).join(' ')} ${itemComment(item)} ${postText(item)}`);
  return words.every((w) => haystack.includes(w));
}

/** Do these tag paths (an item's or an annotation's) have the wanted tags (any or all of them)? */
export function hasTags(paths: string[], wanted: string[], mode: TagMode): boolean {
  if (!wanted.length) return true;
  const has = (t: string) => paths.some((path) => isTagUnder(path, t));
  return mode === 'all' ? wanted.every(has) : wanted.some(has);
}

/** Do these tag paths have one of the unwanted tags? */
export const hasAnyTag = (paths: string[], unwanted: string[]) => unwanted.some((t) => paths.some((path) => isTagUnder(path, t)));

/**
 * The items that pass the filters. The wanted tags choose items only when the search looks in
 * items alone (Details, Text); with Annotations or All, searchResults.ts applies them. While typing
 * (before Enter) the words also filter titles, authors and the like (`quickMatch`), except when the
 * search looks in annotations only; after Enter, searchResults.ts decides what the words find.
 */
export function filterItems(items: Item[], q: LibraryQuery, facts: LibraryFacts): Item[] {
  const inProject = q.projectId ? projectAndDescendants(facts.projects, q.projectId) : null;
  const itemTags = !scopeHasAnnotations(q.scope);
  return items.filter((item) => {
    if (q.hiddenKinds.includes(item.kind)) return false;
    if (inProject && ![...(facts.projectIdsByItem.get(item.id) ?? [])].some((p) => inProject.has(p))) return false;
    const tags = facts.tagPathsByItem.get(item.id) ?? [];
    if (itemTags && !hasTags(tags, q.tags, q.tagMode)) return false;
    if (hasAnyTag(tags, q.excludedTags)) return false;
    if (q.yearFrom != null && (item.year == null || item.year < q.yearFrom)) return false;
    if (q.yearTo != null && (item.year == null || item.year > q.yearTo)) return false;
    if (q.author && !isBy(item, q.author, facts.authors)) return false;
    if (q.keyword && !hasKeyword(item, q.keyword)) return false;
    if (q.hiddenTypes.length && q.hiddenTypes.includes(typeKey(item.kind, item.type))) return false;
    if (q.has.pdf && (item.contentSource === 'drive_pdf') !== (q.has.pdf === 'yes')) return false;
    if (q.has.annotations && !!facts.annotationCount.get(item.id) !== (q.has.annotations === 'yes')) return false;
    if (q.fullText || q.scope === 'annotations') return true;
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

/** An author, tag or project offered under the search bar, to use as a filter. */
export type Suggestion =
  | { kind: 'author'; name: string; label: string; count: number }
  | { kind: 'tag'; path: string; label: string }
  | { kind: 'project'; id: string; label: string };

/**
 * Authors, tags and projects whose name matches what is typed (accents and case ignored): names that start
 * with it first. A project shows its place ("Thesis / Ch. 2"). At most `max` of each.
 */
export function searchSuggestions(text: string, tagPaths: string[], projects: Project[], max = 4, authors: Author[] = []): Suggestion[] {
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
  const people = best(authors.map((a): Suggestion & { kind: 'author' } => ({ kind: 'author', name: a.name, label: a.label, count: a.itemIds.size })));
  return [...people, ...tags, ...projs];
}

/** The filters in use (besides the words and the scope). */
export function sourceFilterCount(q: LibraryQuery): number {
  return (
    q.hiddenKinds.length +
    q.hiddenTypes.length +
    (q.projectId ? 1 : 0) +
    q.tags.length +
    q.excludedTags.length +
    (q.keyword ? 1 : 0) +
    (q.author ? 1 : 0) +
    (q.yearFrom != null || q.yearTo != null ? 1 : 0) +
    Object.keys(q.has).length
  );
}
