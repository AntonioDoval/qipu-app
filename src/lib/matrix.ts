// Matrices (spec §7C): a note whose rows are sources, whose columns are tags or searches, and whose
// cells hold the annotations from that source with that tag (or that match that search). Dynamic: computed from the library each time.
// Its settings are kept in the note's metadata; its text (body) is the table in Markdown, so the
// copy in Drive/Qipu/Notes is a plain .md file any app can open (file over app).

import type { Annotation, ColorSlot, Item, ItemKind } from '@/data';
import { annotationGroup, projectAndDescendants, typeKey, type AnnotationGroup, type LibraryFacts, type LibraryQuery } from '@/lib/libraryQuery';
import { isTagUnder, tagLabel } from '@/lib/tags';
import { authorsShort, foldText } from '@/lib/format';
import { citationFor } from '@/lib/noteFrom';
import { matchesSearch, parseSearch } from '@/lib/searchWords';

export const MATRIX_TYPE = 'matrix';

export interface MatrixComment {
  /** The row's item id and the column (a tag path, or a search column's key). */
  row: string;
  column: string;
  text: string;
}

export interface MatrixSettings {
  rows: {
    /** Kinds whose items become rows (bibliography, source); none = only the ones added by hand. */
    kinds: Exclude<ItemKind, 'note'>[];
    /** Only these types (`typeKey`); none = every type of those kinds. */
    types: string[];
    projectId: string | null;
    /** Sources with any of these tags (a tag includes its child tags); none = any. */
    sourceTags: string[];
    /** Added and taken out by hand (item ids). */
    added: string[];
    excluded: string[];
    hideEmpty: boolean;
    sort: 'author' | 'year' | 'title';
  };
  /**
   * The columns, in order: tag paths (a tag includes its child tags) and search columns' keys
   * ("#search-…", which no tag path can be; see `searches`).
   */
  columns: string[];
  /** Search columns by key. Kept after their column is removed while a comment still refers to them. */
  searches: Record<string, MatrixSearch>;
  /** Which annotations go in the cells (from the search the matrix was made from). */
  cells: { colors: ColorSlot[]; hiddenGroups: AnnotationGroup[]; text: string };
  showComments: boolean;
  comments: MatrixComment[];
}

/** A column made from a search: words (see searchWords.ts) and, optionally, annotation tags (any of them), colors and types. */
export interface MatrixSearch {
  name: string;
  text: string;
  tags: string[];
  colors: ColorSlot[];
  hiddenGroups: AnnotationGroup[];
}

export const EMPTY_SEARCH: MatrixSearch = { name: '', text: '', tags: [], colors: [], hiddenGroups: [] };
const SEARCH_KEY = '#search-';
export const isSearchColumn = (column: string) => column.startsWith(SEARCH_KEY);

/** A column's heading: the tag ("ayni"), or the search's name (its words or tags when unnamed). */
export function columnLabel(settings: MatrixSettings, column: string, unnamed = '…'): string {
  if (!isSearchColumn(column)) return tagLabel(column);
  const s = settings.searches[column];
  return s?.name.trim() || s?.text.trim() || s?.tags.map(tagLabel).join(', ') || unnamed;
}

/** Adds a search column at the end; returns the new settings and its key. */
export function addSearchColumn(settings: MatrixSettings, search: MatrixSearch): { settings: MatrixSettings; key: string } {
  const key = `${SEARCH_KEY}${crypto.randomUUID().slice(0, 8)}`;
  return { key, settings: { ...settings, columns: [...settings.columns, key], searches: { ...settings.searches, [key]: search } } };
}

/** Removes a column. A search's definition stays while a comment refers to it (so the comment keeps its heading). */
export function removeColumn(settings: MatrixSettings, column: string): MatrixSettings {
  const columns = settings.columns.filter((c) => c !== column);
  if (!isSearchColumn(column) || settings.comments.some((c) => c.column === column)) return { ...settings, columns };
  const searches = { ...settings.searches };
  delete searches[column];
  return { ...settings, columns, searches };
}

/** The library's Annotations search as a search column: its words, annotation tags, colors and types. */
export function searchFromQuery(q: Pick<LibraryQuery, 'text' | 'annotationTags' | 'colors' | 'hiddenAnnotationGroups'>): MatrixSearch {
  return { name: '', text: q.text.trim(), tags: [...q.annotationTags], colors: [...q.colors], hiddenGroups: [...q.hiddenAnnotationGroups] };
}

export const EMPTY_MATRIX: MatrixSettings = {
  rows: { kinds: [], types: [], projectId: null, sourceTags: [], added: [], excluded: [], hideEmpty: false, sort: 'author' },
  columns: [],
  searches: {},
  cells: { colors: [], hiddenGroups: [], text: '' },
  showComments: false,
  comments: [],
};

/** The settings kept in a matrix note (missing parts filled with defaults). */
export function matrixSettings(item: Pick<Item, 'metadata'>): MatrixSettings {
  const m = (item.metadata?.matrix ?? {}) as Partial<MatrixSettings>;
  return {
    ...EMPTY_MATRIX,
    ...m,
    rows: { ...EMPTY_MATRIX.rows, ...(m.rows ?? {}) },
    cells: { ...EMPTY_MATRIX.cells, ...(m.cells ?? {}) },
    columns: m.columns ?? [],
    searches: Object.fromEntries(Object.entries(m.searches ?? {}).map(([k, v]) => [k, { ...EMPTY_SEARCH, ...v }])),
    comments: m.comments ?? [],
  };
}

/** A row's label: "Mayer 2002", or the title for a source without authors (a fieldnote, a document). */
export const matrixRowLabel = (item: Item) => (authorsShort(item.csl) ? citationFor(item, null) : item.title);

export const isMatrix = (item: Pick<Item, 'kind' | 'type'>) => item.kind === 'note' && item.type === MATRIX_TYPE;

type RowFacts = Pick<LibraryFacts, 'tagPathsByItem' | 'projectIdsByItem' | 'projects'>;

/** Does this item match the matrix's source filter (kinds, types, project, source tags)? */
export function rowFilter(settings: MatrixSettings, facts: RowFacts): (item: Item) => boolean {
  const r = settings.rows;
  const inProject = r.projectId ? projectAndDescendants(facts.projects, r.projectId) : null;
  return (item: Item) => {
    if (item.kind === 'note' || !r.kinds.includes(item.kind)) return false;
    if (r.types.length && !r.types.includes(typeKey(item.kind, item.type))) return false;
    if (inProject && ![...(facts.projectIdsByItem.get(item.id) ?? [])].some((p) => inProject.has(p))) return false;
    const tags = facts.tagPathsByItem.get(item.id) ?? [];
    if (r.sourceTags.length && !tags.some((path) => r.sourceTags.some((t) => isTagUnder(path, t)))) return false;
    return true;
  };
}

/** The rows' items: those matching the row filter, plus added ones, minus excluded ones; sorted. */
export function matrixRows(settings: MatrixSettings, items: Item[], facts: RowFacts): Item[] {
  const r = settings.rows;
  const excluded = new Set(r.excluded);
  const added = new Set(r.added);
  const matches = rowFilter(settings, facts);
  const rows = items.filter((i) => !i.deletedAt && i.kind !== 'note' && !excluded.has(i.id) && (added.has(i.id) || matches(i)));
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

/** Does this annotation pass the matrix's cell filters (colors, types, text)? */
export function inCells(a: Annotation, settings: MatrixSettings): boolean {
  const c = settings.cells;
  if (a.deletedAt) return false;
  if (c.colors.length && !c.colors.includes(a.color)) return false;
  if (c.hiddenGroups.includes(annotationGroup(a.kind))) return false;
  return matchesSearch(a.text ?? '', parseSearch(c.text));
}

/** Which annotations a column takes: those with its tag (or a child tag), or those that match its search. */
export function columnTest(settings: MatrixSettings, column: string, tagsOf: (a: Annotation) => string[]): (a: Annotation) => boolean {
  if (!isSearchColumn(column)) return (a) => tagsOf(a).some((t) => isTagUnder(t, column));
  const s = settings.searches[column];
  if (!s) return () => false;
  const words = parseSearch(s.text);
  return (a) =>
    (!s.colors.length || s.colors.includes(a.color)) &&
    !s.hiddenGroups.includes(annotationGroup(a.kind)) &&
    (!s.tags.length || tagsOf(a).some((t) => s.tags.some((tag) => isTagUnder(t, tag)))) &&
    matchesSearch(a.text ?? '', words);
}

export type MatrixCells = Map<string, Map<string, Annotation[]>>;

/** row id → column → annotations (in page order). An annotation can be in several columns. */
export function matrixCells(settings: MatrixSettings, rows: Item[], annotations: Annotation[], tagPathsByAnnotation: Map<string, string[]>): MatrixCells {
  const rowIds = new Set(rows.map((r) => r.id));
  const out: MatrixCells = new Map(rows.map((r) => [r.id, new Map(settings.columns.map((c) => [c, [] as Annotation[]]))]));
  const sorted = annotations
    .filter((a) => rowIds.has(a.itemId) && inCells(a, settings))
    .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || a.createdAt.localeCompare(b.createdAt));
  const tagsOf = (a: Annotation) => tagPathsByAnnotation.get(a.id) ?? [];
  const tests = settings.columns.map((column) => [column, columnTest(settings, column, tagsOf)] as const);
  for (const a of sorted) for (const [column, takes] of tests) if (takes(a)) out.get(a.itemId)!.get(column)!.push(a);
  return out;
}

export const rowIsEmpty = (cells: MatrixCells, rowId: string) => [...(cells.get(rowId)?.values() ?? [])].every((list) => !list.length);

/** Comments whose row or column is no longer in the matrix: kept, listed under the table. */
export function orphanComments(settings: MatrixSettings, rows: Item[]): MatrixComment[] {
  const rowIds = new Set(rows.map((r) => r.id));
  return settings.comments.filter((c) => c.text.trim() && (!rowIds.has(c.row) || !settings.columns.includes(c.column)));
}

/** Tags of the annotations in these rows, with how many annotations have each (for suggesting columns). */
export function suggestedColumns(rows: Item[], annotations: Annotation[], tagPathsByAnnotation: Map<string, string[]>, settings: MatrixSettings) {
  const rowIds = new Set(rows.map((r) => r.id));
  const counts = new Map<string, number>();
  for (const a of annotations) {
    if (!rowIds.has(a.itemId) || !inCells(a, settings)) continue;
    for (const t of tagPathsByAnnotation.get(a.id) ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** What a matrix is computed from (the library as loaded). */
export interface MatrixLibrary {
  items: Item[];
  annotations: Annotation[];
  tagPathsByAnnotation: Map<string, string[]>;
  facts: RowFacts;
}

/** The rows and cells of a matrix, from its settings and the library. */
export function buildMatrix(settings: MatrixSettings, lib: MatrixLibrary) {
  const rows = matrixRows(settings, lib.items, lib.facts);
  const cells = matrixCells(settings, rows, lib.annotations, lib.tagPathsByAnnotation);
  return { rows, cells };
}

/**
 * A matrix from the library's search in Annotations mode: its source filters become the rows, its
 * annotation tags the columns (or, without any, the tags most used in the results), and its colors,
 * types and text the cell filters.
 */
/** The rows of a matrix from the library's source filters (kinds, types, project, source tag). */
export function rowsFromQuery(q: LibraryQuery, typeKeysByKind: Map<ItemKind, string[]>): MatrixSettings['rows'] {
  const kinds = (['bibliography', 'source'] as const).filter((k) => !q.hiddenKinds.includes(k));
  const anyTypeHidden = kinds.some((k) => (typeKeysByKind.get(k) ?? []).some((t) => q.hiddenTypes.includes(t)));
  const types = anyTypeHidden ? kinds.flatMap((k) => (typeKeysByKind.get(k) ?? []).filter((t) => !q.hiddenTypes.includes(t))) : [];
  return { ...EMPTY_MATRIX.rows, kinds, types, projectId: q.projectId, sourceTags: q.tag ? [q.tag] : [] };
}

export function matrixFromQuery(q: LibraryQuery, typeKeysByKind: Map<ItemKind, string[]>, lib: MatrixLibrary): MatrixSettings {
  const base: MatrixSettings = { ...EMPTY_MATRIX, rows: rowsFromQuery(q, typeKeysByKind) };
  // Words: the search itself (with its passage filters) is the first column.
  if (q.text.trim()) return addSearchColumn(base, searchFromQuery(q)).settings;
  const withCells = { ...base, cells: { colors: [...q.colors], hiddenGroups: [...q.hiddenAnnotationGroups], text: '' } };
  if (q.annotationTags.length) return { ...withCells, columns: [...q.annotationTags] };
  const { rows } = buildMatrix(withCells, lib);
  return { ...withCells, columns: suggestedColumns(rows, lib.annotations, lib.tagPathsByAnnotation, withCells).slice(0, 4).map(([t]) => t) };
}

/** A matrix from chosen annotations: their sources as rows (added by hand), their tags as columns. */
export function matrixFromAnnotations(chosen: Annotation[], tagPathsByAnnotation: Map<string, string[]>): MatrixSettings {
  const added = [...new Set(chosen.map((a) => a.itemId))];
  const columns = [...new Set(chosen.flatMap((a) => tagPathsByAnnotation.get(a.id) ?? []))].sort((a, b) => a.localeCompare(b));
  return { ...EMPTY_MATRIX, rows: { ...EMPTY_MATRIX.rows, added }, columns };
}

// ── Files ────────────────────────────────────────────────────────────────────

export interface MatrixExportContext {
  /** "Mayer 2002": the row's label (author and year, or its title when it has no authors). */
  rowLabel: (item: Item) => string;
  /** The row's [[link]] target (the item's title, as notes link to items). */
  linkTarget: (item: Item) => string;
  orphansLabel: string;
  sourceLabel: string;
}

/** Quoted words are not the matrix's own: a "#word" or "[[…]]" in them is escaped, so it is not read as a tag or link. */
const quoted = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/([#[\]])/g, '\\$1');
const cellText = (a: Annotation) => `"${quoted(a.text ?? '')}"${a.locator ? ` (${a.locator})` : ''}`;
const plainCell = (a: Annotation) => `"${(a.text ?? '').replace(/\s+/g, ' ').trim()}"${a.locator ? ` (${a.locator})` : ''}`;
const pipeSafe = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ');

/** The table as Markdown: sources as [[links]], annotations as "text" (p. N), comments in italics. */
export function matrixMarkdown(settings: MatrixSettings, rows: Item[], cells: MatrixCells, ctx: MatrixExportContext): string {
  const visible = settings.rows.hideEmpty ? rows.filter((r) => !rowIsEmpty(cells, r.id)) : rows;
  const comment = (row: string, column: string) => settings.comments.find((c) => c.row === row && c.column === column && c.text.trim())?.text.trim();
  const head = `| ${[ctx.sourceLabel, ...settings.columns.map((c) => columnLabel(settings, c))].map(pipeSafe).join(' | ')} |`;
  const rule = `| ${['---', ...settings.columns.map(() => '---')].join(' | ')} |`;
  const lines = visible.map((r) => {
    const parts = settings.columns.map((col) => {
      const list = (cells.get(r.id)?.get(col) ?? []).map(cellText);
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

/** The table as CSV (one cell per source and tag; annotations on separate lines inside the cell). */
export function matrixCsv(settings: MatrixSettings, rows: Item[], cells: MatrixCells, ctx: Pick<MatrixExportContext, 'rowLabel' | 'sourceLabel'>): string {
  const visible = settings.rows.hideEmpty ? rows.filter((r) => !rowIsEmpty(cells, r.id)) : rows;
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const comment = (row: string, column: string) => settings.comments.find((c) => c.row === row && c.column === column && c.text.trim())?.text.trim();
  const out = [[ctx.sourceLabel, ...settings.columns.map((c) => columnLabel(settings, c))].map(q).join(',')];
  for (const r of visible) {
    const parts = settings.columns.map((col) => {
      const list = (cells.get(r.id)?.get(col) ?? []).map(plainCell);
      const note = comment(r.id, col);
      if (note) list.push(`[${note}]`);
      return q(list.join('\n'));
    });
    out.push([q(ctx.rowLabel(r)), ...parts].join(','));
  }
  return out.join('\r\n') + '\r\n';
}

/** Search columns, under their keys (the ones in `columns`). */
function searchYaml(settings: MatrixSettings): string[] {
  const list = (xs: string[]) => `[${xs.map((x) => JSON.stringify(x)).join(', ')}]`;
  const used = settings.columns.filter(isSearchColumn).filter((k) => settings.searches[k]);
  if (!used.length) return [];
  return [
    'searches:',
    ...used.flatMap((k) => {
      const s = settings.searches[k];
      return [
        `  ${JSON.stringify(k)}:`,
        `    name: ${JSON.stringify(s.name)}`,
        `    text: ${JSON.stringify(s.text)}`,
        `    tags: ${list(s.tags)}`,
        `    colors: ${list(s.colors.map(String))}`,
        `    hidden-types: ${list(s.hiddenGroups)}`,
      ];
    }),
  ];
}

/** The matrix's settings as YAML lines for the .md copy's properties (spec §7C). */
export function matrixYaml(settings: MatrixSettings, projectName: string | null): string[] {
  // Rows added or taken out by hand are written as their Qipu ids (titles can change).
  const list = (xs: string[]) => `[${xs.map((x) => JSON.stringify(x)).join(', ')}]`;
  const r = settings.rows;
  return [
    'qipu-type: matrix',
    'rows:',
    `  kinds: ${list(r.kinds)}`,
    `  types: ${list(r.types)}`,
    `  project: ${projectName ? JSON.stringify(projectName) : '""'}`,
    `  source-tags: ${list(r.sourceTags)}`,
    `  added: ${list(r.added)}`,
    `  excluded: ${list(r.excluded)}`,
    `columns: ${list(settings.columns)}`,
    ...searchYaml(settings),
    'cells:',
    `  colors: ${list(settings.cells.colors.map(String))}`,
    `  text: ${JSON.stringify(settings.cells.text)}`,
  ];
}
