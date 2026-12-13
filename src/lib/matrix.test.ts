import { beforeAll, describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Annotation, Item, Project } from '@/data/types';
import { DEFAULT_QUERY } from '@/lib/libraryQuery';
import { noteMarkdown } from '@/lib/markdownCopies';
import { addSearchColumn, EMPTY_SEARCH, matrixYaml, removeColumn, searchFromQuery, EMPTY_MATRIX, matrixFromAnnotations, matrixFromQuery, matrixCells, matrixCsv, matrixMarkdown, matrixRows, matrixSettings, orphanComments, suggestedColumns, type MatrixSettings } from './matrix';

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

const facts = () => ({ tagPathsByItem, projectIdsByItem, projects });
const settings = (patch: Partial<Omit<MatrixSettings, 'rows'>> & { rows?: Partial<MatrixSettings['rows']> }): MatrixSettings => ({
  ...EMPTY_MATRIX,
  ...patch,
  rows: { ...EMPTY_MATRIX.rows, ...(patch.rows ?? {}) },
});

describe('matrices', () => {
  it('rows: the filter, plus added, minus excluded; never notes; sorted by author', () => {
    const all = matrixRows(settings({ rows: { kinds: ['source', 'bibliography'] } }), items, facts());
    expect(all.some((i) => i.kind === 'note')).toBe(false);
    expect(all.length).toBe(items.filter((i) => i.kind !== 'note').length);
    const authors = all.map((i) => i.sortCreator).filter(Boolean);
    expect(authors).toEqual([...authors].sort((a, b) => a.localeCompare(b)));

    const byHand = matrixRows(settings({ rows: { added: [rosa.id, malinowski.id] } }), items, facts());
    expect(byHand.map((i) => i.id).sort()).toEqual([rosa.id, malinowski.id].sort());
    const without = matrixRows(settings({ rows: { kinds: ['source'], excluded: [rosa.id] } }), items, facts());
    expect(without.some((i) => i.id === rosa.id)).toBe(false);
  });

  it('cells: annotations with the column tag or its child tags; one annotation can be in two cells', () => {
    const s = settings({ rows: { added: [rosa.id, malinowski.id] }, columns: ['familia', 'trabajo'] });
    const rows = matrixRows(s, items, facts());
    const cells = matrixCells(s, rows, annotations, tagPathsByAnnotation);
    expect(cells.get(malinowski.id)!.get('familia')).toHaveLength(2);
    expect(cells.get(malinowski.id)!.get('trabajo')).toHaveLength(1);
    expect(cells.get(rosa.id)!.get('familia')!.map((a) => a.text)).toEqual(['Acá nadie fía, dicen, pero todos deben.']);
    expect(cells.get(rosa.id)!.get('trabajo')).toEqual([]);
    // Cell filters: only color 1.
    const yellow = matrixCells({ ...s, cells: { ...s.cells, colors: [1] } }, rows, annotations, tagPathsByAnnotation);
    expect(yellow.get(malinowski.id)!.get('familia')).toHaveLength(1);
  });

  it('suggests columns from the rows’ annotations, most used first', () => {
    const s = settings({ rows: { added: [rosa.id, malinowski.id] } });
    expect(suggestedColumns(matrixRows(s, items, facts()), annotations, tagPathsByAnnotation, s)[0]).toEqual(['familia', 2]);
  });

  it('writes Markdown and CSV, keeps comments whose cell is gone', () => {
    const s = settings({
      rows: { added: [rosa.id, malinowski.id], sort: 'title' },
      columns: ['familia'],
      comments: [
        { row: rosa.id, column: 'familia', text: 'Debt as kinship' },
        { row: rosa.id, column: 'trabajo', text: 'Old column' },
      ],
    });
    const rows = matrixRows(s, items, facts());
    const cells = matrixCells(s, rows, annotations, tagPathsByAnnotation);
    const ctx = { rowLabel: (i: Item) => i.title, linkTarget: (i: Item) => i.title, orphansLabel: 'Comments without a cell', sourceLabel: 'Source' };
    const md = matrixMarkdown(s, rows, cells, ctx);
    expect(md).toContain('| Source | familia |');
    expect(md).toContain(`| [[${rosa.title}]] | "Acá nadie fía, dicen, pero todos deben." (¶4)<br>*Debt as kinship* |`);
    expect(md).toContain('## Comments without a cell\n\n- *Old column* (trabajo)');
    expect(orphanComments(s, rows)).toHaveLength(1);
    // Quoted #words and [[…]] are escaped, so the matrix does not get tags or links from them.
    const odd = { ...annotations.find((a) => a.itemId === rosa.id)!, text: 'see #feria and [[Mauss]]' };
    const oddCells = matrixCells(s, rows, [odd], tagPathsByAnnotation);
    expect(matrixMarkdown(s, rows, oddCells, ctx)).toContain('"see \\#feria and \\[\\[Mauss\\]\\]"');
    expect(matrixCsv(s, rows, oddCells, ctx)).toContain('""see #feria and [[Mauss]]""');
    const csv = matrixCsv(s, rows, cells, ctx);
    expect(csv.split('\r\n')[0]).toBe('"Source","familia"');
    expect(csv).toContain('"Acá nadie fía, dicen, pero todos deben."" (¶4)\n[Debt as kinship]"');
  });

  it('reads settings from a note, filling what is missing', () => {
    expect(matrixSettings({ metadata: { matrix: { columns: ['a'] } } })).toMatchObject({ columns: ['a'], rows: { kinds: [], hideEmpty: false }, comments: [] });
  });

  it('is made from a search: its filters become rows, columns and cell filters', () => {
    const lib = { items, annotations, tagPathsByAnnotation, facts: facts() };
    const keys = new Map([['source' as const, ['source:interview', 'source:document']]]);
    const fromTags = matrixFromQuery({ ...DEFAULT_QUERY, hiddenKinds: ['bibliography'], hiddenTypes: ['source:document'], annotationTags: ['familia'], colors: [2] }, keys, lib);
    expect(fromTags.rows).toMatchObject({ kinds: ['source'], types: ['source:interview'] });
    expect(fromTags.columns).toEqual(['familia']);
    expect(fromTags.cells).toEqual({ colors: [2], hiddenGroups: [], text: '' });
    // Words: the search is the first column, with its tags and colors.
    const fromWords = matrixFromQuery({ ...DEFAULT_QUERY, annotationTags: ['familia'], colors: [2], text: ' deuda ' }, keys, lib);
    expect(fromWords.columns).toHaveLength(1);
    expect(fromWords.searches[fromWords.columns[0]]).toEqual({ name: '', text: 'deuda', tags: ['familia'], colors: [2], hiddenGroups: [] });
    expect(fromWords.cells.text).toBe('');
    // Without annotation tags, the most used tags in the results.
    expect(matrixFromQuery(DEFAULT_QUERY, keys, lib).columns[0]).toBe('familia');
  });

  it('is made from chosen annotations: their sources as rows, their tags as columns', () => {
    const chosen = annotations.filter((a) => a.itemId === malinowski.id);
    const m = matrixFromAnnotations(chosen, tagPathsByAnnotation);
    expect(m.rows.added).toEqual([malinowski.id]);
    expect(m.rows.kinds).toEqual([]);
    expect(m.columns).toEqual(['familia', 'trabajo/mercado']);
  });

  it('writes its settings into the .md copy, with the table as text', () => {
    const note = { id: 'm1', kind: 'note' as const, type: 'matrix', body: 'old', createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-10T10:00:00Z', metadata: { matrix: { columns: ['familia'], rows: { kinds: ['source'], projectId: 'p1' } } } };
    const md = noteMarkdown(note, [], { table: () => '| Fuente | familia |\n', projectName: () => 'Tesis' });
    expect(md).toContain('qipu-type: matrix\nrows:\n  kinds: ["source"]');
    expect(md).toContain('  project: "Tesis"');
    expect(md).toContain('columns: ["familia"]');
    expect(md.endsWith('---\n\n| Fuente | familia |\n')).toBe(true);
    // A text note is unchanged.
    expect(noteMarkdown({ ...note, type: 'note' }, [], { table: () => 'x', projectName: () => null })).not.toContain('qipu-type');
  });

  it('has search columns: words (semicolon = or), tags, colors; next to tag columns', () => {
    const base = settings({ rows: { added: [rosa.id, malinowski.id], sort: 'title' }, columns: ['trabajo'] });
    const { settings: s, key } = addSearchColumn(base, { ...EMPTY_SEARCH, name: 'Deuda o kula', text: 'deben; kula' });
    expect(key.startsWith('#search-')).toBe(true);
    expect(s.columns).toEqual(['trabajo', key]);
    const rows = matrixRows(s, items, facts());
    const cells = matrixCells(s, rows, annotations, tagPathsByAnnotation);
    expect(cells.get(rosa.id)!.get(key)!.map((a) => a.text)).toEqual(['Acá nadie fía, dicen, pero todos deben.']);
    expect(cells.get(malinowski.id)!.get(key)).toHaveLength(1);
    // Words and a tag together: the annotation must have both.
    const narrow = { ...s, searches: { [key]: { ...EMPTY_SEARCH, text: 'kula', tags: ['familia'] } } };
    expect(matrixCells(narrow, rows, annotations, tagPathsByAnnotation).get(malinowski.id)!.get(key)).toHaveLength(1);
    const wrongTag = { ...s, searches: { [key]: { ...EMPTY_SEARCH, text: 'kula', tags: ['trabajo'] } } };
    expect(matrixCells(wrongTag, rows, annotations, tagPathsByAnnotation).get(malinowski.id)!.get(key)).toHaveLength(0);
    const none = { ...s, searches: { [key]: { ...EMPTY_SEARCH, text: 'kula', colors: [5 as const] } } };
    expect(matrixCells(none, rows, annotations, tagPathsByAnnotation).get(malinowski.id)!.get(key)).toHaveLength(0);
    // Files: its name as heading, its definition in the properties.
    const ctx = { rowLabel: (i: Item) => i.title, linkTarget: (i: Item) => i.title, orphansLabel: 'Orphans', sourceLabel: 'Source' };
    expect(matrixMarkdown(s, rows, cells, ctx)).toContain('| Source | trabajo | Deuda o kula |');
    expect(matrixYaml(s, null).join('\n')).toContain(`searches:\n  "${key}":\n    name: "Deuda o kula"\n    text: "deben; kula"`);
    // Removing it keeps its definition while a comment refers to it, so the comment keeps its heading.
    const commented = { ...s, comments: [{ row: rosa.id, column: key, text: 'ver' }] };
    expect(removeColumn(commented, key).searches[key]).toBeDefined();
    expect(matrixMarkdown(removeColumn(commented, key), rows, cells, ctx)).toContain('- *ver* (Deuda o kula)');
    expect(removeColumn(s, key).searches[key]).toBeUndefined();
  });

  it('turns the library search into a search column', () => {
    expect(searchFromQuery({ ...DEFAULT_QUERY, text: ' fiar ', annotationTags: ['familia'], colors: [1], hiddenAnnotationGroups: ['shape'] })).toEqual({
      name: '',
      text: 'fiar',
      tags: ['familia'],
      colors: [1],
      hiddenGroups: ['shape'],
    });
  });
});
