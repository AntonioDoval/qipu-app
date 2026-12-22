import { beforeAll, describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Annotation, Item, Project } from '@/data/types';
import { DEFAULT_QUERY, type LibraryFacts } from '@/lib/libraryQuery';
import { noteMarkdown } from '@/lib/markdownCopies';
import {
  addSearchColumn,
  bothSearches,
  buildMatrix,
  columnLabel,
  EMPTY_MATRIX,
  EMPTY_SEARCH,
  matrixCells,
  matrixCsv,
  matrixFromQuery,
  matrixMarkdown,
  matrixRows,
  matrixSettings,
  matrixYaml,
  orphanComments,
  removeColumn,
  rowIsEmpty,
  searchFromQuery,
  suggestedTags,
  tagSearch,
  textColumns,
  type MatrixExportContext,
  type MatrixSettings,
} from './matrix';

let items: Item[];
let projects: Project[];
let annotations: Annotation[];
let tagPathsByItem: Map<string, string[]>;
let tagPathsByAnnotation: Map<string, string[]>;
const projectIdsByItem = new Map<string, Set<string>>();
let rosa: Item;
let malinowski: Item;

beforeAll(async () => {
  const data = createMemoryData();
  items = await data.listItems();
  rosa = items.find((i) => i.title.startsWith('Entrevista a Doña R.'))!;
  malinowski = items.find((i) => i.title.startsWith('Argonauts'))!;
  // Tag the sample annotations: Malinowski's two with family and work/market, Doña R.'s with family/debt.
  const own = await data.listAnnotations();
  const [kula, articles] = own.filter((a) => a.itemId === malinowski.id);
  const [fia] = own.filter((a) => a.itemId === rosa.id);
  await data.setAnnotationTags(kula.id, ['familia']);
  await data.setAnnotationTags(articles.id, ['trabajo/mercado', 'familia']);
  await data.setAnnotationTags(fia.id, ['familia/deuda']);
  annotations = await data.listAnnotations();
  projects = await data.listProjects();
  const pathById = new Map((await data.listTags()).map((t) => [t.id, t.path]));
  tagPathsByItem = new Map();
  for (const r of await data.listItemTags()) tagPathsByItem.set(r.itemId, [...(tagPathsByItem.get(r.itemId) ?? []), pathById.get(r.tagId)!]);
  tagPathsByAnnotation = new Map();
  for (const r of await data.listAnnotationTags()) tagPathsByAnnotation.set(r.annotationId, [...(tagPathsByAnnotation.get(r.annotationId) ?? []), pathById.get(r.tagId)!]);
  for (const r of await data.listItemProjects()) projectIdsByItem.set(r.itemId, new Set([...(projectIdsByItem.get(r.itemId) ?? []), r.projectId]));
});

const facts = (): LibraryFacts => {
  const annotationCount = new Map<string, number>();
  for (const a of annotations) if (!a.deletedAt) annotationCount.set(a.itemId, (annotationCount.get(a.itemId) ?? 0) + 1);
  return { tagPathsByItem, projectIdsByItem, projects, annotationCount, noteCount: new Map() };
};
const lib = () => ({ items, annotations, tagPathsByAnnotation, facts: facts() });
const ONLY_ADDED: Pick<MatrixSettings['rows'], 'hiddenKinds'> = { hiddenKinds: ['bibliography', 'source'] };
const settings = (patch: Partial<Omit<MatrixSettings, 'rows'>> & { rows?: Partial<MatrixSettings['rows']> }): MatrixSettings => ({
  ...EMPTY_MATRIX,
  ...patch,
  rows: { ...EMPTY_MATRIX.rows, ...(patch.rows ?? {}) },
});
/** Settings with a column per search, keyed c0, c1… */
const withColumns = (base: MatrixSettings, ...searches: MatrixSettings['searches'][string][]): MatrixSettings => ({
  ...base,
  columns: searches.map((_, i) => `c${i}`),
  searches: Object.fromEntries(searches.map((s, i) => [`c${i}`, s])),
});
const ctx: MatrixExportContext = {
  rowLabel: (i) => i.title,
  linkTarget: (i) => i.title,
  pageLabel: (_i, page) => `p. ${page}`,
  orphansLabel: 'Comments without a cell',
  sourceLabel: 'Source',
};
const texts = (cells: ReturnType<typeof matrixCells>, row: string, col: string) => cells.get(row)!.get(col)!.map((p) => p.annotation?.text ?? p.snippet);

describe('matrices', () => {
  it('rows: the library’s source filters, plus added, minus excluded; never notes; sorted by author', () => {
    const all = matrixRows(EMPTY_MATRIX, items, facts());
    expect(all.some((i) => i.kind === 'note')).toBe(false);
    expect(all.length).toBe(items.filter((i) => i.kind !== 'note' && !i.deletedAt).length);
    const authors = all.map((i) => i.sortCreator).filter(Boolean);
    expect(authors).toEqual([...authors].sort((a, b) => a.localeCompare(b)));

    const byHand = matrixRows(settings({ rows: { ...ONLY_ADDED, added: [rosa.id, malinowski.id] } }), items, facts());
    expect(byHand.map((i) => i.id).sort()).toEqual([rosa.id, malinowski.id].sort());
    const without = matrixRows(settings({ rows: { hiddenKinds: ['bibliography'], excluded: [rosa.id] } }), items, facts());
    expect(without.some((i) => i.id === rosa.id)).toBe(false);
    expect(without.every((i) => i.kind === 'source')).toBe(true);
    // Years and "has annotations", as in the library.
    const old = matrixRows(settings({ rows: { yearFrom: 1900, yearTo: 1930 } }), items, facts());
    expect(old.length).toBeGreaterThan(0);
    expect(old.every((i) => i.year != null && i.year <= 1930)).toBe(true);
    const annotated = matrixRows(settings({ rows: { has: { annotations: 'yes' } } }), items, facts());
    expect(annotated.map((i) => i.id)).toContain(rosa.id);
    expect(annotated.map((i) => i.id)).toContain(malinowski.id);
  });

  it('cells: a tag column has the annotations with that tag or its child tags; one annotation can be in two cells', () => {
    const s = withColumns(settings({ rows: { ...ONLY_ADDED, added: [rosa.id, malinowski.id] } }), tagSearch('familia'), tagSearch('trabajo'));
    const rows = matrixRows(s, items, facts());
    const cells = matrixCells(s, rows, lib());
    expect(cells.get(malinowski.id)!.get('c0')).toHaveLength(2);
    expect(cells.get(malinowski.id)!.get('c1')).toHaveLength(1);
    expect(texts(cells, rosa.id, 'c0')).toEqual(['Acá nadie fía, dicen, pero todos deben.']);
    expect(cells.get(rosa.id)!.get('c1')).toEqual([]);
    expect(columnLabel(s, 'c0')).toBe('familia');
    // Tags "all" are the column's own.
    const both = withColumns(s, { ...EMPTY_SEARCH, annotationTags: ['familia', 'trabajo'], annotationTagMode: 'all' });
    expect(matrixCells(both, rows, lib()).get(malinowski.id)!.get('c0')).toHaveLength(1);
    expect(columnLabel(both, 'c0')).toBe('familia + trabajo');
  });

  it('cells: words (semicolon = or) in annotations only, or annotations and then the text', () => {
    const base = settings({ rows: { ...ONLY_ADDED, added: [rosa.id, malinowski.id], sort: 'title' } });
    const s = withColumns(base, { ...EMPTY_SEARCH, name: 'Deuda o kula', text: 'deben; kula' });
    const rows = matrixRows(s, items, facts());
    const onlyNotes = matrixCells(s, rows, lib());
    expect(texts(onlyNotes, rosa.id, 'c0')).toEqual(['Acá nadie fía, dicen, pero todos deben.']);
    expect(onlyNotes.get(malinowski.id)!.get('c0')).toHaveLength(1);
    expect(textColumns(s)).toEqual([]);

    // With text too: the pasted interview's annotated passage is not repeated as text,
    // and the PDF's passages come from the database (here given by hand), after its annotations.
    const t = { ...s, textToo: true };
    expect(textColumns(t)).toEqual([{ key: 'c0', tsq: "('deben') | ('kula')", text: 'deben; kula' }]);
    const pages = new Map([['c0', [{ itemId: malinowski.id, page: 92, snippet: 'the ⟦Kula⟧ exchange', pageCount: 1 }]]]);
    const cells = matrixCells(t, rows, lib(), pages);
    const rosaCell = cells.get(rosa.id)!.get('c0')!;
    expect(rosaCell[0].annotation).not.toBeNull();
    expect(rosaCell.slice(1).every((p) => !p.annotation)).toBe(true);
    expect(cells.get(malinowski.id)!.get('c0')!.map((p) => p.page)).toEqual([81, 92]);
    // A passage filter keeps the column to annotations.
    const tagged = withColumns(t, { ...EMPTY_SEARCH, text: 'kula', annotationTags: ['familia'] });
    expect(textColumns(tagged)).toEqual([]);
    expect(matrixCells(tagged, rows, lib(), pages).get(malinowski.id)!.get('c0')).toHaveLength(1);
    const wrongTag = withColumns(t, { ...EMPTY_SEARCH, text: 'kula', annotationTags: ['trabajo'] });
    expect(matrixCells(wrongTag, rows, lib(), pages).get(malinowski.id)!.get('c0')).toHaveLength(0);
    // A column can show its cells its own way: annotations only in a matrix with text, or text in one without.
    expect(textColumns(withColumns(t, { ...EMPTY_SEARCH, text: 'kula', cells: 'annotations' }))).toEqual([]);
    expect(textColumns(withColumns(base, { ...EMPTY_SEARCH, text: 'kula', cells: 'text' })).map((c) => c.key)).toEqual(['c0']);
    expect(matrixCells(withColumns(base, { ...EMPTY_SEARCH, text: 'kula', cells: 'text' }), rows, lib(), pages).get(malinowski.id)!.get('c0')!.map((p) => p.page)).toEqual([81, 92]);
    // A row with nothing in any column.
    expect(rowIsEmpty(matrixCells(withColumns(base, { ...EMPTY_SEARCH, text: 'zzz' }), rows, lib()), rosa.id)).toBe(true);
  });

  it('suggests tags from the rows’ annotations, most used first', () => {
    const s = settings({ rows: { ...ONLY_ADDED, added: [rosa.id, malinowski.id] } });
    expect(suggestedTags(matrixRows(s, items, facts()), annotations, tagPathsByAnnotation)[0]).toEqual(['familia', 2]);
  });

  it('writes Markdown and CSV, keeps comments whose cell is gone', () => {
    const s = settings({
      rows: { ...ONLY_ADDED, added: [rosa.id, malinowski.id], sort: 'title' },
      columns: ['#search-a'],
      searches: { '#search-a': tagSearch('familia'), '#search-b': { ...tagSearch('trabajo'), name: 'Trabajo' } },
      comments: [
        { row: rosa.id, column: '#search-a', text: 'Debt as kinship' },
        { row: rosa.id, column: '#search-b', text: 'Old column' },
      ],
    });
    const { rows, cells } = buildMatrix(s, lib());
    const md = matrixMarkdown(s, rows, cells, ctx);
    expect(md).toContain('| Source | familia |');
    expect(md).toContain(`| [[${rosa.title}]] | "Acá nadie fía, dicen, pero todos deben." (¶4)<br>*Debt as kinship* |`);
    expect(md).toContain('## Comments without a cell\n\n- *Old column* (Trabajo)');
    expect(orphanComments(s, rows)).toHaveLength(1);
    // Quoted #words and [[…]] are escaped, so the matrix does not get tags or links from them.
    const odd = { ...annotations.find((a) => a.itemId === rosa.id)!, text: 'see #feria and [[Mauss]]' };
    const oddCells = matrixCells(s, rows, { annotations: [odd], tagPathsByAnnotation });
    expect(matrixMarkdown(s, rows, oddCells, ctx)).toContain('"see \\#feria and \\[\\[Mauss\\]\\]"');
    expect(matrixCsv(s, rows, oddCells, ctx)).toContain('""see #feria and [[Mauss]]""');
    const csv = matrixCsv(s, rows, cells, ctx);
    expect(csv.split('\r\n')[0]).toBe('"Source","familia"');
    expect(csv).toContain('"Acá nadie fía, dicen, pero todos deben."" (¶4)\n[Debt as kinship]"');
    // Text passages: the words in bold in Markdown, plain in CSV, with their page.
    const t = withColumns({ ...s, textToo: true, comments: [] }, { ...EMPTY_SEARCH, text: 'kula' });
    const pages = new Map([['c0', [{ itemId: malinowski.id, page: 92, snippet: 'the ⟦Kula⟧ #exchange', pageCount: 1 }]]]);
    const tc = matrixCells(t, rows, lib(), pages);
    expect(matrixMarkdown(t, rows, tc, ctx)).toContain('the **Kula** \\#exchange (p. 92)');
    expect(matrixCsv(t, rows, tc, ctx)).toContain('the Kula #exchange (p. 92)');
  });

  it('reads settings from a note, filling what is missing', () => {
    expect(matrixSettings({ metadata: {} })).toEqual(EMPTY_MATRIX);
    const m = matrixSettings({ metadata: { matrix: { version: 2, columns: ['#search-a'], searches: { '#search-a': { text: 'x' } } } } });
    expect(m).toMatchObject({ columns: ['#search-a'], rows: { hiddenKinds: [], hideEmpty: false }, comments: [], textToo: false });
    expect(m.searches['#search-a']).toEqual({ ...EMPTY_SEARCH, text: 'x' });
    // Before 2026-12-18: one row tag, and columns with colors and types (left out now).
    const old = matrixSettings({ metadata: { matrix: { version: 2, rows: { tag: 'feria' }, columns: ['#search-a'], searches: { '#search-a': { text: 'x', colors: [2], hiddenAnnotationGroups: ['shape'] } } } } });
    expect(old.rows.tags).toEqual(['feria']);
    expect(old.rows).not.toHaveProperty('tag');
    expect(old.searches['#search-a']).toEqual({ ...EMPTY_SEARCH, text: 'x' });
  });

  it('converts a matrix of the first version: tag columns become searches, the cells’ words go into every column', () => {
    const v1 = {
      rows: { kinds: ['source'], types: ['source:interview'], projectId: 'p1', sourceTags: ['feria'], added: ['x'], excluded: [], hideEmpty: true, sort: 'year' },
      columns: ['familia', '#search-1'],
      searches: { '#search-1': { name: 'Deuda', text: 'deuda, "fiar, prestar"', tags: ['trabajo'], colors: [], hiddenGroups: ['shape'] } },
      cells: { colors: [2], hiddenGroups: ['comment'], text: 'mamá' },
      showComments: true,
      comments: [{ row: 'r1', column: 'familia', text: 'ver' }],
    };
    const keys = new Map([['source' as const, ['source:interview', 'source:document']]]);
    const m = matrixSettings({ metadata: { matrix: v1 } }, keys);
    expect(m.version).toBe(2);
    expect(m.rows).toMatchObject({ hiddenKinds: ['bibliography'], hiddenTypes: ['source:document'], projectId: 'p1', tags: ['feria'], added: ['x'], hideEmpty: true, sort: 'year' });
    expect(m.columns).toEqual(['#search-tag-familia', '#search-1']);
    expect(m.searches['#search-tag-familia']).toEqual({ ...EMPTY_SEARCH, text: 'mamá', annotationTags: ['familia'] });
    expect(m.searches['#search-1']).toEqual({
      ...EMPTY_SEARCH,
      name: 'Deuda',
      text: 'deuda mamá; "fiar, prestar" mamá',
      annotationTags: ['trabajo'],
    });
    expect(m.comments).toEqual([{ row: 'r1', column: '#search-tag-familia', text: 'ver' }]);
    expect(m.textToo).toBe(false);
    // An old matrix with only rows added by hand stays that way.
    expect(matrixSettings({ metadata: { matrix: { rows: { kinds: [], added: ['x'] } } } }).rows.hiddenKinds).toEqual(['bibliography', 'source']);
  });

  it('combines two searches', () => {
    expect(bothSearches('a; b', 'c')).toBe('a c; b c');
    expect(bothSearches('a', '')).toBe('a');
    expect(bothSearches('', 'x; y')).toBe('x; y');
  });

  it('is made from a search: the filters become rows, the search the first column', () => {
    const fromTags = matrixFromQuery({ ...DEFAULT_QUERY, scope: 'annotations', hiddenKinds: ['bibliography'], hiddenTypes: ['source:document'], yearFrom: 1990, tags: ['familia'] }, lib());
    expect(fromTags.rows).toMatchObject({ hiddenKinds: ['bibliography'], hiddenTypes: ['source:document'], yearFrom: 1990, tags: [] });
    expect(fromTags.columns).toHaveLength(1);
    expect(fromTags.searches[fromTags.columns[0]]).toEqual({ ...EMPTY_SEARCH, annotationTags: ['familia'] });
    expect(fromTags.textToo).toBe(false);
    // Searching items (Details, Text), the tags choose the rows instead.
    expect(matrixFromQuery({ ...DEFAULT_QUERY, scope: 'text', tags: ['feria'], text: 'deuda', fullText: 'deuda' }, lib()).rows.tags).toEqual(['feria']);
    // Several tags ("any") and no words: a column each.
    const twoTags = matrixFromQuery({ ...DEFAULT_QUERY, scope: 'annotations', tags: ['familia', 'trabajo'] }, lib());
    expect(twoTags.columns.map((c) => columnLabel(twoTags, c))).toEqual(['familia', 'trabajo']);
    // Words after Enter, nothing else: one column, and cells show the text too when the search looked in it.
    const fromWords = matrixFromQuery({ ...DEFAULT_QUERY, scope: 'all', text: 'deuda', fullText: ' deuda ' }, lib());
    expect(fromWords.searches[fromWords.columns[0]].text).toBe('deuda');
    expect(fromWords.textToo).toBe(true);
    expect(matrixFromQuery({ ...DEFAULT_QUERY, scope: 'text', text: 'deuda', fullText: 'deuda' }, lib()).textToo).toBe(true);
    expect(matrixFromQuery({ ...DEFAULT_QUERY, scope: 'annotations', text: 'deuda', fullText: 'deuda' }, lib()).textToo).toBe(false);
    // Nothing: the most used tags.
    expect(matrixFromQuery({ ...DEFAULT_QUERY, author: 'Mayer, Enrique' }, lib()).rows.author).toBe('Mayer, Enrique');
    const none = matrixFromQuery(DEFAULT_QUERY, lib());
    expect(columnLabel(none, none.columns[0])).toBe('familia');
  });

  it('is made from ticked items: they are the rows, added by hand; the suggested tags are theirs', () => {
    const ticked = matrixFromQuery({ ...DEFAULT_QUERY, scope: 'details', text: 'kula', fullText: 'kula' }, lib(), [rosa.id]);
    expect(matrixRows(ticked, items, facts()).map((i) => i.id)).toEqual([rosa.id]);
    expect(ticked.searches[ticked.columns[0]].text).toBe('kula');
    // Nothing searched: the tags most used in the ticked rows (Doña R.'s only annotation is familia/deuda).
    const none = matrixFromQuery(DEFAULT_QUERY, lib(), [rosa.id]);
    expect(none.columns.map((c) => columnLabel(none, c))).toEqual(['familia/deuda']);
  });

  it('writes its settings into the .md copy, with the table as text', () => {
    const s = withColumns(settings({ rows: { hiddenKinds: ['bibliography'], projectId: 'p1' }, textToo: true }), { ...tagSearch('familia'), name: 'Familia' });
    const note = { id: 'm1', kind: 'note' as const, type: 'matrix', body: 'old', createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-10T10:00:00Z', metadata: { matrix: s } };
    const md = noteMarkdown(note, [], { table: () => '| Fuente | Familia |\n', projectName: () => 'Tesis' });
    expect(md).toContain('qipu-type: matrix\nrows:\n  kinds: ["source"]');
    expect(md).toContain('  project: "Tesis"');
    expect(md).toContain('cells: annotations and text');
    expect(md).toContain('columns: ["c0"]');
    expect(md).toContain('searches:\n  "c0":\n    name: "Familia"\n    text: ""\n    tags: ["familia"]');
    expect(md.endsWith('---\n\n| Fuente | Familia |\n')).toBe(true);
    // Without a computed table (not opened yet), the note's own text.
    expect(noteMarkdown(note, [], { table: () => null, projectName: () => null })).toMatch(/---\n\nold\n?$/);
    // A text note is unchanged.
    expect(noteMarkdown({ ...note, type: 'note' }, [], { table: () => 'x', projectName: () => null })).not.toContain('qipu-type');
  });

  it('adds, removes and keeps columns', () => {
    const { settings: s, key } = addSearchColumn(EMPTY_MATRIX, { ...EMPTY_SEARCH, name: 'Deuda o kula', text: 'deben; kula' });
    expect(key.startsWith('#search-')).toBe(true);
    expect(s.columns).toEqual([key]);
    expect(matrixYaml(s, null).join('\n')).toContain(`searches:\n  "${key}":\n    name: "Deuda o kula"\n    text: "deben; kula"`);
    // Removing it keeps its definition while a comment refers to it, so the comment keeps its heading.
    const commented = { ...s, comments: [{ row: 'r', column: key, text: 'ver' }] };
    expect(removeColumn(commented, key).searches[key]).toBeDefined();
    expect(removeColumn(s, key).searches[key]).toBeUndefined();
  });

  it('turns the library search into a column', () => {
    expect(searchFromQuery({ ...DEFAULT_QUERY, scope: 'annotations', text: ' fiar ', tags: ['familia'], tagMode: 'all', excludedTags: ['x'] })).toEqual({
      ...EMPTY_SEARCH,
      text: 'fiar',
      annotationTags: ['familia'],
      annotationTagMode: 'all',
      excludedAnnotationTags: ['x'],
    });
    // Searching items, the tags stay with the rows.
    expect(searchFromQuery({ ...DEFAULT_QUERY, scope: 'details', text: 'fiar', tags: ['familia'] }).annotationTags).toEqual([]);
  });
});
