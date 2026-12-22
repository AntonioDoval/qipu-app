// Matrices (spec §7C): a note whose rows are sources and whose columns are searches; each cell
// holds what that column's search finds in that source: annotations first, then (with the
// matrix-wide "annotations + text" switch) passages of the text. Dynamic: computed from the library
// each time, with the same rules as the library search (searchResults.ts).
// Its settings are kept in the note's metadata; its text (body) is the table in Markdown, so the
// copy in Drive/Qipu/Notes is a plain .md file any app can open (file over app).
//
// Settings version 2 (2026-12-13): rows use the library's filters, every column is a search (a "tag
// column" is a search with that tag), and there are no matrix-wide cell filters. Older settings are
// converted when read (`matrixSettings`). Since 2026-12-18 rows can have several tags (`tags`, was
// `tag`), columns have no colors or types, and a column can show cells its own way (`cells`).

import type { Item, ItemKind, Annotation, PagePassage } from '@/data';
import { DEFAULT_QUERY, filterItems, scopeHasAnnotations, type LibraryFacts, type LibraryQuery, type TagMode } from '@/lib/libraryQuery';
import { tagLabel } from '@/lib/tags';
import { authorsShort, foldText } from '@/lib/format';
import { citationFor } from '@/lib/noteFrom';
import { parseSearch, toTsQuery } from '@/lib/searchWords';
import { searchResults, type SearchPassage } from '@/lib/searchResults';

export const MATRIX_TYPE = 'matrix';

export interface MatrixComment {
  /** The row's item id and the column's key. */
  row: string;
  column: string;
  text: string;
}

/** The library's filters, as a matrix keeps them for its rows (spec §4 Filter). */
export type MatrixSources = Pick<LibraryQuery, 'hiddenKinds' | 'hiddenTypes' | 'projectId' | 'tags' | 'tagMode' | 'excludedTags' | 'keyword' | 'author' | 'yearFrom' | 'yearTo' | 'has'>;

export interface MatrixSettings {
  version: 2;
  /** Rows: sources passing the filters (never notes), plus added, minus taken out (item ids). */
  rows: MatrixSources & {
    added: string[];
    excluded: string[];
    hideEmpty: boolean;
    sort: 'author' | 'year' | 'title';
  };
  /** The columns' keys, in order (each defined in `searches`). */
  columns: string[];
  /** Columns by key. Kept after their column is removed while a comment still refers to them. */
  searches: Record<string, MatrixSearch>;
  /** Cells: annotations only (false), or annotations and then passages of the text (true). */
  textToo: boolean;
  showComments: boolean;
  comments: MatrixComment[];
}

/** What a column's cells show: as the whole matrix says, or their own way. */
export type ColumnCells = 'matrix' | 'annotations' | 'text';

/** A column: words (searchWords.ts) and the tags of the annotations it takes. */
export interface MatrixSearch {
  /** Shown as the heading; else its words or tags. */
  name: string;
  text: string;
  /** Annotations with these tags (a tag includes its child tags); none = all. */
  annotationTags: string[];
  annotationTagMode: TagMode;
  /** Annotations without these tags. */
  excludedAnnotationTags: string[];
  cells: ColumnCells;
}

export const EMPTY_SEARCH: MatrixSearch = {
  name: '',
  text: '',
  annotationTags: [],
  annotationTagMode: 'any',
  excludedAnnotationTags: [],
  cells: 'matrix',
};
const SEARCH_KEY = '#search-';

/** A column for one tag (the annotations with it). */
export const tagSearch = (path: string): MatrixSearch => ({ ...EMPTY_SEARCH, annotationTags: [path] });

/** Does the search look for anything (words or tags)? */
export const searchIsEmpty = (s: MatrixSearch) => !parseSearch(s.text).length && !s.annotationTags.length && !s.excludedAnnotationTags.length;

/**
 * Do this column's cells show text too? When the column says so, or follows the matrix and it says
 * so; and only for words without tags (a column with tags keeps to annotations).
 */
export const columnTextToo = (settings: MatrixSettings, s: MatrixSearch) =>
  (s.cells === 'text' || (s.cells === 'matrix' && settings.textToo)) && !s.annotationTags.length && !s.excludedAnnotationTags.length && parseSearch(s.text).length > 0;

/** A column's heading: its name, else its words, else its tags. */
export function columnLabel(settings: MatrixSettings, column: string, unnamed = '…'): string {
  const s = settings.searches[column];
  return s?.name.trim() || s?.text.trim() || s?.annotationTags.map(tagLabel).join(s.annotationTagMode === 'all' ? ' + ' : ', ') || unnamed;
}

/** Adds a column at the end; returns the new settings and its key. */
export function addSearchColumn(settings: MatrixSettings, search: MatrixSearch): { settings: MatrixSettings; key: string } {
  const key = `${SEARCH_KEY}${crypto.randomUUID().slice(0, 8)}`;
  return { key, settings: { ...settings, columns: [...settings.columns, key], searches: { ...settings.searches, [key]: search } } };
}

/** Removes a column. Its definition stays while a comment refers to it (so the comment keeps its heading). */
export function removeColumn(settings: MatrixSettings, column: string): MatrixSettings {
  const columns = settings.columns.filter((c) => c !== column);
  if (settings.comments.some((c) => c.column === column)) return { ...settings, columns };
  const searches = { ...settings.searches };
  delete searches[column];
  return { ...settings, columns, searches };
}

/** Moves a column one place left (-1) or right (+1). */
export function moveColumn(settings: MatrixSettings, column: string, by: -1 | 1): MatrixSettings {
  const columns = [...settings.columns];
  const i = columns.indexOf(column);
  const j = i + by;
  if (i < 0 || j < 0 || j >= columns.length) return settings;
  [columns[i], columns[j]] = [columns[j], columns[i]];
  return { ...settings, columns };
}

/**
 * The library's search (words after Enter, else typed) as a column. When the search looks in
 * annotations, its tags are the annotations' (the column's); otherwise they choose the rows.
 */
export function searchFromQuery(q: LibraryQuery): MatrixSearch {
  const annotationTags = scopeHasAnnotations(q.scope);
  return {
    ...EMPTY_SEARCH,
    text: (q.fullText ?? q.text).trim(),
    annotationTags: annotationTags ? [...q.tags] : [],
    annotationTagMode: q.tagMode,
    excludedAnnotationTags: annotationTags ? [...q.excludedTags] : [],
  };
}

export const EMPTY_MATRIX: MatrixSettings = {
  version: 2,
  rows: {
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
    added: [],
    excluded: [],
    hideEmpty: false,
    sort: 'author',
  },
  columns: [],
  searches: {},
  textToo: false,
  showComments: false,
  comments: [],
};

/** A new empty matrix: every source a row, no columns yet. */
export const NEW_MATRIX = EMPTY_MATRIX;

// ── Reading settings (and converting version 1, of 2026-12-10) ──────────────

/** Version 1 search words used commas for "or": now semicolons (commas inside quotes stay). */
const commasToSemicolons = (text: string) => {
  let quoted = false;
  return [...text].map((ch) => (ch === '"' ? ((quoted = !quoted), ch) : ch === ',' && !quoted ? ';' : ch)).join('');
};

/** The alternatives of a search text (split at semicolons outside quotes). */
function alternatives(text: string): string[] {
  const out: string[] = [];
  let quoted = false;
  let part = '';
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (ch === ';' && !quoted) {
      out.push(part.trim());
      part = '';
    } else part += ch;
  }
  out.push(part.trim());
  return out.filter(Boolean);
}

/** Both searches at once: (a1; a2) and (b1; b2) → a1 b1; a1 b2; a2 b1; a2 b2. */
export function bothSearches(a: string, b: string): string {
  const as = alternatives(a);
  const bs = alternatives(b);
  if (!as.length) return bs.join('; ');
  if (!bs.length) return as.join('; ');
  return as.flatMap((x) => bs.map((y) => `${x} ${y}`)).join('; ');
}

interface V1 {
  rows?: { kinds?: ItemKind[]; types?: string[]; projectId?: string | null; sourceTags?: string[]; added?: string[]; excluded?: string[]; hideEmpty?: boolean; sort?: MatrixSettings['rows']['sort'] };
  columns?: string[];
  searches?: Record<string, { name?: string; text?: string; tags?: string[] }>;
  cells?: { text?: string };
  showComments?: boolean;
  comments?: MatrixComment[];
}

/** Version 1 → 2: tag columns become searches with that tag; the cells' words go into every column (colors and types are gone). */
function fromV1(m: V1, typeKeysByKind?: Map<ItemKind, string[]>): MatrixSettings {
  const r = m.rows ?? {};
  const kinds = (r.kinds ?? []).filter((k) => k !== 'note');
  const types = r.types ?? [];
  const cellsText = commasToSemicolons(m.cells?.text ?? '');
  const withCells = (s: MatrixSearch): MatrixSearch => ({ ...s, text: bothSearches(s.text, cellsText) });
  const keyOf = (column: string) => (column.startsWith(SEARCH_KEY) ? column : `${SEARCH_KEY}tag-${column}`);
  const searches: Record<string, MatrixSearch> = {};
  for (const [key, s] of Object.entries(m.searches ?? {})) {
    searches[key] = withCells({
      ...EMPTY_SEARCH,
      name: s.name ?? '',
      text: commasToSemicolons(s.text ?? ''),
      annotationTags: s.tags ?? [],
    });
  }
  const columns = (m.columns ?? []).map(keyOf);
  for (const column of [...(m.columns ?? []), ...(m.comments ?? []).map((c) => c.column)]) {
    if (!column.startsWith(SEARCH_KEY) && !searches[keyOf(column)]) searches[keyOf(column)] = withCells(tagSearch(column));
  }
  return {
    ...EMPTY_MATRIX,
    rows: {
      ...EMPTY_MATRIX.rows,
      hiddenKinds: (['bibliography', 'source'] as const).filter((k) => !kinds.includes(k)),
      hiddenTypes: types.length && typeKeysByKind ? kinds.flatMap((k) => (typeKeysByKind.get(k) ?? []).filter((t) => !types.includes(t))) : [],
      projectId: r.projectId ?? null,
      tags: r.sourceTags?.slice(0, 1) ?? [],
      added: r.added ?? [],
      excluded: r.excluded ?? [],
      hideEmpty: r.hideEmpty ?? false,
      sort: r.sort ?? 'author',
    },
    columns,
    searches,
    showComments: m.showComments ?? false,
    comments: (m.comments ?? []).map((c) => ({ ...c, column: keyOf(c.column) })),
  };
}

/**
 * The settings kept in a matrix note (missing parts filled with defaults; older matrices converted).
 * `typeKeysByKind` (each kind's types in the library) lets an old matrix's chosen types carry over.
 */
export function matrixSettings(item: Pick<Item, 'metadata'>, typeKeysByKind?: Map<ItemKind, string[]>): MatrixSettings {
  if (!item.metadata?.matrix) return EMPTY_MATRIX;
  const raw = item.metadata.matrix as Partial<MatrixSettings> & { version?: number };
  if (raw.version !== 2) return fromV1(raw as V1, typeKeysByKind);
  // Before 2026-12-18 rows had one tag (`tag`), and columns colors and types (now left out).
  const { tag, ...rows } = (raw.rows ?? {}) as Partial<MatrixSettings['rows']> & { tag?: string | null };
  const search = (v: Partial<MatrixSearch>): MatrixSearch => ({
    name: v.name ?? '',
    text: v.text ?? '',
    annotationTags: v.annotationTags ?? [],
    annotationTagMode: v.annotationTagMode ?? 'any',
    excludedAnnotationTags: v.excludedAnnotationTags ?? [],
    cells: v.cells ?? 'matrix',
  });
  return {
    ...EMPTY_MATRIX,
    ...raw,
    version: 2,
    rows: { ...EMPTY_MATRIX.rows, ...(tag ? { tags: [tag] } : {}), ...rows },
    columns: raw.columns ?? [],
    searches: Object.fromEntries(Object.entries(raw.searches ?? {}).map(([k, v]) => [k, search(v)])),
    comments: raw.comments ?? [],
  };
}

/** Each kind's types in the library (`typeKey`s), to convert old matrices. */
export function typeKeysOf(items: Item[]): Map<ItemKind, string[]> {
  const out = new Map<ItemKind, string[]>();
  for (const i of items) {
    const key = `${i.kind}:${i.type}`;
    const list = out.get(i.kind) ?? [];
    if (!list.includes(key)) out.set(i.kind, [...list, key]);
  }
  return out;
}

// ── Rows and cells ──────────────────────────────────────────────────────────

/** A row's label: "Mayer 2002", or the title for a source without authors (a fieldnote, a document). */
export const matrixRowLabel = (item: Item) => (authorsShort(item.csl) ? citationFor(item, null) : item.title);

export const isMatrix = (item: Pick<Item, 'kind' | 'type'>) => item.kind === 'note' && item.type === MATRIX_TYPE;

/** The rows' filters as a library query. */
export const sourcesQuery = ({ rows: r }: MatrixSettings): LibraryQuery => ({
  ...DEFAULT_QUERY,
  hiddenKinds: r.hiddenKinds,
  hiddenTypes: r.hiddenTypes,
  projectId: r.projectId,
  tags: r.tags,
  tagMode: r.tagMode,
  excludedTags: r.excludedTags,
  keyword: r.keyword,
  author: r.author,
  yearFrom: r.yearFrom,
  yearTo: r.yearTo,
  has: r.has,
});

/** Does this item pass the matrix's source filters? (Notes never do: rows are sources.) */
export function rowFilter(settings: MatrixSettings, facts: LibraryFacts): (item: Item) => boolean {
  const q = sourcesQuery(settings);
  return (item: Item) => item.kind !== 'note' && filterItems([item], q, facts).length > 0;
}

/** The rows' items: those passing the filters, plus added ones, minus excluded ones; sorted. */
export function matrixRows(settings: MatrixSettings, items: Item[], facts: LibraryFacts): Item[] {
  const r = settings.rows;
  const excluded = new Set(r.excluded);
  const added = new Set(r.added);
  const live = items.filter((i) => !i.deletedAt && i.kind !== 'note' && !excluded.has(i.id));
  const matching = new Set(filterItems(live, sourcesQuery(settings), facts).map((i) => i.id));
  const rows = live.filter((i) => added.has(i.id) || matching.has(i.id));
  const byTitle = (a: Item, b: Item) => foldText(a.title).localeCompare(foldText(b.title));
  const last = (s: string) => (s ? 0 : 1); // items without authors (or years) go last
  return rows.sort((a, b) =>
    r.sort === 'title'
      ? byTitle(a, b)
      : r.sort === 'year'
        ? (a.year ?? 9999) - (b.year ?? 9999) || byTitle(a, b)
        : last(a.sortCreator) - last(b.sortCreator) || a.sortCreator.localeCompare(b.sortCreator) || (a.year ?? 0) - (b.year ?? 0) || byTitle(a, b),
  );
}

/** A column's search as a library query: its words in the annotations (and the text, when its cells show text). */
export function columnQuery(settings: MatrixSettings, s: MatrixSearch): LibraryQuery {
  return {
    ...DEFAULT_QUERY,
    text: s.text,
    fullText: s.text.trim() || null,
    scope: columnTextToo(settings, s) ? 'all' : 'annotations',
    tags: s.annotationTags,
    tagMode: s.annotationTagMode,
    excludedTags: s.excludedAnnotationTags,
  };
}

/**
 * The columns that need the text of PDFs from the database: those whose cells show text
 * (`columnTextToo`). Each with its database query, to fetch and cache by.
 */
export function textColumns(settings: MatrixSettings): { key: string; tsq: string; text: string }[] {
  return settings.columns.flatMap((key) => {
    const s = settings.searches[key];
    if (!s || !columnTextToo(settings, s)) return [];
    const tsq = toTsQuery(parseSearch(s.text));
    return tsq ? [{ key, tsq, text: s.text }] : [];
  });
}

export type MatrixCells = Map<string, Map<string, SearchPassage[]>>;

/** What a matrix is computed from (the library as loaded). */
export interface MatrixLibrary {
  items: Item[];
  annotations: Annotation[];
  tagPathsByAnnotation: Map<string, string[]>;
  facts: LibraryFacts;
}

/**
 * row id → column → passages: annotations first (page order), then text passages. `pages` has each
 * text column's PDF passages (by column key); missing ones count as none.
 */
export function matrixCells(
  settings: MatrixSettings,
  rows: Item[],
  lib: Pick<MatrixLibrary, 'annotations' | 'tagPathsByAnnotation'>,
  pages?: Map<string, PagePassage[]>,
  topOf?: (a: Annotation) => number,
): MatrixCells {
  const out: MatrixCells = new Map(rows.map((r) => [r.id, new Map(settings.columns.map((c) => [c, [] as SearchPassage[]]))]));
  for (const column of settings.columns) {
    const s = settings.searches[column];
    if (!s || searchIsEmpty(s)) continue;
    const found = searchResults({
      sources: rows,
      annotations: lib.annotations,
      tagPathsByAnnotation: lib.tagPathsByAnnotation,
      q: columnQuery(settings, s),
      search: parseSearch(s.text),
      pagePassages: pages?.get(column) ?? [],
      topOf,
    });
    for (const [itemId, result] of found ?? []) out.get(itemId)?.set(column, result.passages);
  }
  return out;
}

export const rowIsEmpty = (cells: MatrixCells, rowId: string) => [...(cells.get(rowId)?.values() ?? [])].every((list) => !list.length);

/** Comments whose row or column is no longer in the matrix: kept, listed under the table. */
export function orphanComments(settings: MatrixSettings, rows: Item[]): MatrixComment[] {
  const rowIds = new Set(rows.map((r) => r.id));
  return settings.comments.filter((c) => c.text.trim() && (!rowIds.has(c.row) || !settings.columns.includes(c.column)));
}

/** Tags of the annotations in these rows, with how many annotations have each (to suggest columns). */
export function suggestedTags(rows: Item[], annotations: Annotation[], tagPathsByAnnotation: Map<string, string[]>): [string, number][] {
  const rowIds = new Set(rows.map((r) => r.id));
  const counts = new Map<string, number>();
  for (const a of annotations) {
    if (a.deletedAt || !rowIds.has(a.itemId)) continue;
    for (const t of tagPathsByAnnotation.get(a.id) ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** The tags that already have a column of their own (a search with just that tag). */
export const tagColumns = (settings: MatrixSettings) =>
  new Set(
    settings.columns.flatMap((c) => {
      const s = settings.searches[c];
      return s && !s.text.trim() && s.annotationTags.length === 1 ? [s.annotationTags[0]] : [];
    }),
  );

/** The rows and cells of a matrix, from its settings and the library. */
export function buildMatrix(settings: MatrixSettings, lib: MatrixLibrary, pages?: Map<string, PagePassage[]>, topOf?: (a: Annotation) => number) {
  const rows = matrixRows(settings, lib.items, lib.facts);
  const cells = matrixCells(settings, rows, lib, pages, topOf);
  return { rows, cells };
}

// ── Making matrices ─────────────────────────────────────────────────────────

/** The rows of a matrix from the library's filters (its tags, when the search looked in items alone). */
export function rowsFromQuery(q: LibraryQuery): MatrixSettings['rows'] {
  const itemTags = !scopeHasAnnotations(q.scope);
  return {
    ...EMPTY_MATRIX.rows,
    hiddenKinds: q.hiddenKinds.filter((k) => k !== 'note'),
    hiddenTypes: [...q.hiddenTypes],
    projectId: q.projectId,
    tags: itemTags ? [...q.tags] : [],
    tagMode: q.tagMode,
    excludedTags: [...q.excludedTags],
    keyword: q.keyword,
    author: q.author,
    yearFrom: q.yearFrom,
    yearTo: q.yearTo,
    has: { ...q.has },
  };
}

/** A matrix with no columns yet, from the library's search: its items as rows; text in the cells when the search looked in the text. */
export const newFromQuery = (q: LibraryQuery): MatrixSettings => ({
  ...EMPTY_MATRIX,
  rows: rowsFromQuery(q),
  textToo: !!searchFromQuery(q).text && (q.scope === 'text' || q.scope === 'all'),
});

/** Rows added by hand: these items (not notes), and no filter brings in others. */
export const withRowsByHand = (settings: MatrixSettings, ids: string[]): MatrixSettings => ({
  ...settings,
  rows: { ...EMPTY_MATRIX.rows, hiddenKinds: ['bibliography', 'source'], added: [...ids] },
});

/**
 * A matrix from the library's search (spec §7A): the filters become the rows; the search (words,
 * and the tags when it looked in annotations) the first column. Without words, several tags ("any")
 * become a column each; with nothing at all, the four tags most used in these sources.
 * Cells show text too when the search looked in the text. With `only` (the ticked items), those
 * items are the rows, added by hand, and the tags suggested are theirs.
 */
export function matrixFromQuery(q: LibraryQuery, lib: MatrixLibrary, only?: string[]): MatrixSettings {
  const search = searchFromQuery(q);
  const base = only ? withRowsByHand(newFromQuery(q), only) : newFromQuery(q);
  if (search.text) return addSearchColumn(base, search).settings;
  const one = (s: MatrixSettings, tag: string) => addSearchColumn(s, { ...search, annotationTags: [tag], annotationTagMode: 'any' }).settings;
  if (search.annotationTags.length > 1 && search.annotationTagMode === 'any') return search.annotationTags.reduce(one, base);
  if (!searchIsEmpty(search)) return addSearchColumn(base, search).settings;
  const rows = matrixRows(base, lib.items, lib.facts);
  return suggestedTags(rows, lib.annotations, lib.tagPathsByAnnotation)
    .slice(0, 4)
    .reduce((s, [tag]) => addSearchColumn(s, tagSearch(tag)).settings, base);
}

// ── Files ────────────────────────────────────────────────────────────────────

export interface MatrixExportContext {
  /** "Mayer 2002": the row's label (author and year, or its title when it has no authors). */
  rowLabel: (item: Item) => string;
  /** The row's [[link]] target (the item's title, as notes link to items). */
  linkTarget: (item: Item) => string;
  /** "p. 32": a text passage's page as printed (from the PDF page). */
  pageLabel: (item: Item, page: number) => string;
  orphansLabel: string;
  sourceLabel: string;
}

/** Quoted words are not the matrix's own: a "#word" or "[[…]]" in them is escaped, so it is not read as a tag or link. */
const quoted = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/([#[\]])/g, '\\$1');
const pipeSafe = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ');

/** A passage in a cell: an annotation as "its text" (p. 81); text as …words, **found**… (p. 32). */
function passageText(p: SearchPassage, row: Item, ctx: MatrixExportContext, markdown: boolean): string {
  const a = p.annotation;
  if (a) {
    const text = (a.text ?? '').replace(/\s+/g, ' ').trim();
    return `"${markdown ? quoted(text) : text}"${a.locator ? ` (${a.locator})` : ''}`;
  }
  const where = p.page != null ? ` (${ctx.pageLabel(row, p.page)})` : '';
  const plain = p.snippet.replace(/\s+/g, ' ').trim();
  return markdown ? `${quoted(plain).replace(/⟦([^⟧]*)⟧/g, '**$1**')}${where}` : `${plain.replace(/[⟦⟧]/g, '')}${where}`;
}

/** The table as Markdown: sources as [[links]], annotations as "text" (p. N), text passages with the words in bold, comments in italics. */
export function matrixMarkdown(settings: MatrixSettings, rows: Item[], cells: MatrixCells, ctx: MatrixExportContext): string {
  const visible = settings.rows.hideEmpty ? rows.filter((r) => !rowIsEmpty(cells, r.id)) : rows;
  const comment = (row: string, column: string) => settings.comments.find((c) => c.row === row && c.column === column && c.text.trim())?.text.trim();
  const head = `| ${[ctx.sourceLabel, ...settings.columns.map((c) => columnLabel(settings, c))].map(pipeSafe).join(' | ')} |`;
  const rule = `| ${['---', ...settings.columns.map(() => '---')].join(' | ')} |`;
  const lines = visible.map((r) => {
    const parts = settings.columns.map((col) => {
      const list = (cells.get(r.id)?.get(col) ?? []).map((p) => passageText(p, r, ctx, true));
      const note = comment(r.id, col);
      if (note) list.push(`*${note}*`);
      return pipeSafe(list.join('<br>'));
    });
    // "Mayer 2002" above the [[link]] to the source (just the link when the label is the title).
    const link = `[[${pipeSafe(ctx.linkTarget(r))}]]`;
    const label = ctx.rowLabel(r);
    return `| ${[label && label !== r.title ? `${pipeSafe(label)}<br>${link}` : link, ...parts].join(' | ')} |`;
  });
  const orphans = orphanComments(settings, rows);
  const tail = orphans.length ? `\n\n## ${ctx.orphansLabel}\n\n${orphans.map((c) => `- *${c.text.trim()}* (${pipeSafe(columnLabel(settings, c.column))})`).join('\n')}` : '';
  return settings.columns.length ? `${[head, rule, ...lines].join('\n')}${tail}\n` : tail.trim() ? `${tail.trim()}\n` : '';
}

/** The table as CSV (one cell per source and column; passages on separate lines inside the cell). */
export function matrixCsv(settings: MatrixSettings, rows: Item[], cells: MatrixCells, ctx: MatrixExportContext): string {
  const visible = settings.rows.hideEmpty ? rows.filter((r) => !rowIsEmpty(cells, r.id)) : rows;
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const comment = (row: string, column: string) => settings.comments.find((c) => c.row === row && c.column === column && c.text.trim())?.text.trim();
  const out = [[ctx.sourceLabel, ...settings.columns.map((c) => columnLabel(settings, c))].map(q).join(',')];
  for (const r of visible) {
    const parts = settings.columns.map((col) => {
      const list = (cells.get(r.id)?.get(col) ?? []).map((p) => passageText(p, r, ctx, false));
      const note = comment(r.id, col);
      if (note) list.push(`[${note}]`);
      return q(list.join('\n'));
    });
    out.push([q(ctx.rowLabel(r)), ...parts].join(','));
  }
  return out.join('\r\n') + '\r\n';
}

/** The matrix's settings as YAML lines for the .md copy's properties (spec §7C). */
export function matrixYaml(settings: MatrixSettings, projectName: string | null): string[] {
  // Rows added or taken out by hand are written as their Qipu ids (titles can change).
  const list = (xs: (string | number)[]) => `[${xs.map((x) => JSON.stringify(String(x))).join(', ')}]`;
  const r = settings.rows;
  const used = settings.columns.filter((k) => settings.searches[k]);
  return [
    'qipu-type: matrix',
    'rows:',
    `  kinds: ${list((['bibliography', 'source'] as const).filter((k) => !r.hiddenKinds.includes(k)))}`,
    `  hidden-types: ${list(r.hiddenTypes)}`,
    `  project: ${projectName ? JSON.stringify(projectName) : '""'}`,
    `  tags: ${list(r.tags)}`,
    ...(r.tags.length > 1 ? [`  tags-needed: ${r.tagMode}`] : []),
    `  without-tags: ${list(r.excludedTags)}`,
    ...(r.keyword ? [`  keyword: ${JSON.stringify(r.keyword)}`] : []),
    ...(r.author ? [`  author: ${JSON.stringify(r.author)}`] : []),
    ...(r.yearFrom != null || r.yearTo != null ? [`  years: ${list([r.yearFrom ?? '', r.yearTo ?? ''])}`] : []),
    ...(r.has.pdf ? [`  pdf: ${r.has.pdf === 'yes' ? 'with' : 'without'}`] : []),
    ...(r.has.annotations ? [`  annotations: ${r.has.annotations === 'yes' ? 'with' : 'without'}`] : []),
    `  added: ${list(r.added)}`,
    `  excluded: ${list(r.excluded)}`,
    `cells: ${settings.textToo ? 'annotations and text' : 'annotations'}`,
    `columns: ${list(settings.columns)}`,
    ...(used.length
      ? [
          'searches:',
          ...used.flatMap((k) => {
            const s = settings.searches[k];
            return [
              `  ${JSON.stringify(k)}:`,
              `    name: ${JSON.stringify(s.name)}`,
              `    text: ${JSON.stringify(s.text)}`,
              `    tags: ${list(s.annotationTags)}`,
              ...(s.annotationTags.length > 1 ? [`    tags-needed: ${s.annotationTagMode}`] : []),
              `    without-tags: ${list(s.excludedAnnotationTags)}`,
              ...(s.cells !== 'matrix' ? [`    cells: ${s.cells === 'text' ? 'annotations and text' : 'annotations'}`] : []),
            ];
          }),
        ]
      : []),
  ];
}
