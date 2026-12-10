// Matrices (spec §7C): a note whose rows are sources, whose columns are tags, and whose cells hold
// the annotations from that source with that tag. Dynamic: computed from the library each time.
// Its settings are kept in the note's metadata; its text (body) is the table in Markdown, so the
// copy in Drive/Qipu/Notes is a plain .md file any app can open (file over app).

import type { Annotation, ColorSlot, Item, ItemKind } from '@/data';
import { annotationGroup, projectAndDescendants, typeKey, type AnnotationGroup, type LibraryFacts, type LibraryQuery } from '@/lib/libraryQuery';
import { isTagUnder, tagLabel } from '@/lib/tags';
import { authorsShort, foldText } from '@/lib/format';
import { citationFor } from '@/lib/noteFrom';

export const MATRIX_TYPE = 'matrix';

export interface MatrixComment {
  /** The row's item id and the column's tag path. */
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
  /** Tag paths, in order. A column includes the tag's child tags. */
  columns: string[];
  /** Which annotations go in the cells (from the search the matrix was made from). */
  cells: { colors: ColorSlot[]; hiddenGroups: AnnotationGroup[]; text: string };
  showComments: boolean;
  comments: MatrixComment[];
}

export const EMPTY_MATRIX: MatrixSettings = {
  rows: { kinds: [], types: [], projectId: null, sourceTags: [], added: [], excluded: [], hideEmpty: false, sort: 'author' },
  columns: [],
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
  const words = foldText(c.text).split(/\s+/).filter(Boolean);
  return !words.length || words.every((w) => foldText(a.text ?? '').includes(w));
}

export type MatrixCells = Map<string, Map<string, Annotation[]>>;

/** row id → column tag → annotations (in page order). An annotation with two column tags is in both. */
export function matrixCells(settings: MatrixSettings, rows: Item[], annotations: Annotation[], tagPathsByAnnotation: Map<string, string[]>): MatrixCells {
  const rowIds = new Set(rows.map((r) => r.id));
  const out: MatrixCells = new Map(rows.map((r) => [r.id, new Map(settings.columns.map((c) => [c, [] as Annotation[]]))]));
  const sorted = annotations
    .filter((a) => rowIds.has(a.itemId) && inCells(a, settings))
    .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || a.createdAt.localeCompare(b.createdAt));
  for (const a of sorted) {
    const tags = tagPathsByAnnotation.get(a.id) ?? [];
    for (const column of settings.columns) if (tags.some((t) => isTagUnder(t, column))) out.get(a.itemId)!.get(column)!.push(a);
  }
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
export function matrixFromQuery(q: LibraryQuery, typeKeysByKind: Map<ItemKind, string[]>, lib: MatrixLibrary): MatrixSettings {
  const kinds = (['bibliography', 'source'] as const).filter((k) => !q.hiddenKinds.includes(k));
  const anyTypeHidden = kinds.some((k) => (typeKeysByKind.get(k) ?? []).some((t) => q.hiddenTypes.includes(t)));
  const types = anyTypeHidden ? kinds.flatMap((k) => (typeKeysByKind.get(k) ?? []).filter((t) => !q.hiddenTypes.includes(t))) : [];
  const base: MatrixSettings = {
    ...EMPTY_MATRIX,
    rows: { ...EMPTY_MATRIX.rows, kinds, types, projectId: q.projectId, sourceTags: q.tag ? [q.tag] : [] },
    cells: { colors: [...q.colors], hiddenGroups: [...q.hiddenAnnotationGroups], text: q.text.trim() },
  };
  if (q.annotationTags.length) return { ...base, columns: [...q.annotationTags] };
  const { rows } = buildMatrix(base, lib);
  return { ...base, columns: suggestedColumns(rows, lib.annotations, lib.tagPathsByAnnotation, base).slice(0, 4).map(([t]) => t) };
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
  const head = `| ${[ctx.sourceLabel, ...settings.columns.map(tagLabel)].map(pipeSafe).join(' | ')} |`;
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
  const tail = orphans.length ? `\n\n## ${ctx.orphansLabel}\n\n${orphans.map((c) => `- *${c.text.trim()}* (${tagLabel(c.column)})`).join('\n')}` : '';
  return settings.columns.length ? `${[head, rule, ...lines].join('\n')}${tail}\n` : tail.trim() ? `${tail.trim()}\n` : '';
}

/** The table as CSV (one cell per source and tag; annotations on separate lines inside the cell). */
export function matrixCsv(settings: MatrixSettings, rows: Item[], cells: MatrixCells, ctx: Pick<MatrixExportContext, 'rowLabel' | 'sourceLabel'>): string {
  const visible = settings.rows.hideEmpty ? rows.filter((r) => !rowIsEmpty(cells, r.id)) : rows;
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const comment = (row: string, column: string) => settings.comments.find((c) => c.row === row && c.column === column && c.text.trim())?.text.trim();
  const out = [[ctx.sourceLabel, ...settings.columns.map(tagLabel)].map(q).join(',')];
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
    'cells:',
    `  colors: ${list(settings.cells.colors.map(String))}`,
    `  text: ${JSON.stringify(settings.cells.text)}`,
  ];
}
