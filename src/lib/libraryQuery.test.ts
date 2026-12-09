import { beforeAll, describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Item, Project } from '@/data/types';
import {
  DEFAULT_QUERY,
  filterAnnotations,
  filterItems,
  nextSort,
  projectAndDescendants,
  quickMatch,
  searchSuggestions,
  sortItems,
  typeKey,
  type LibraryFacts,
  type LibraryQuery,
} from './libraryQuery';

let items: Item[];
let facts: LibraryFacts;
let projects: Project[];

beforeAll(async () => {
  const data = createMemoryData();
  items = await data.listItems();
  projects = await data.listProjects();
  const tags = await data.listTags();
  const pathById = new Map(tags.map((t) => [t.id, t.path]));
  const tagPathsByItem = new Map<string, string[]>();
  for (const r of await data.listItemTags()) tagPathsByItem.set(r.itemId, [...(tagPathsByItem.get(r.itemId) ?? []), pathById.get(r.tagId)!]);
  const projectIdsByItem = new Map<string, Set<string>>();
  for (const r of await data.listItemProjects()) projectIdsByItem.set(r.itemId, new Set([...(projectIdsByItem.get(r.itemId) ?? []), r.projectId]));
  const annotationCount = new Map<string, number>();
  for (const a of await data.listAnnotations()) annotationCount.set(a.itemId, (annotationCount.get(a.itemId) ?? 0) + 1);
  const noteCount = new Map<string, number>();
  for (const n of items) if (n.anchorItemId) noteCount.set(n.anchorItemId, (noteCount.get(n.anchorItemId) ?? 0) + 1);
  facts = { tagPathsByItem, projectIdsByItem, projects, annotationCount, noteCount, fullTextHits: null };
});

const titles = (list: Item[]) => list.map((i) => i.title);
const query = (patch: Partial<LibraryQuery>): LibraryQuery => ({ ...DEFAULT_QUERY, ...patch });

describe('quick search', () => {
  it('matches title, authors and citekey, without accents, all words', () => {
    const argonauts = items.find((i) => i.title.startsWith('Argonauts'))!;
    expect(quickMatch(argonauts, 'malinowski 1922')).toBe(true); // citekey
    expect(quickMatch(argonauts, 'bronislaw')).toBe(true); // author, no accent
    expect(quickMatch(argonauts, 'argonauts pacific')).toBe(true);
    expect(quickMatch(argonauts, 'argonauts gift')).toBe(false);
  });
});

describe('filters', () => {
  it('filters by kind (each kind turned off on its own)', () => {
    expect(filterItems(items, query({ hiddenKinds: ['bibliography', 'source'] }), facts).every((i) => i.kind === 'note')).toBe(true);
    expect(filterItems(items, query({ hiddenKinds: ['bibliography', 'note'] }), facts)).toHaveLength(3);
    expect(filterItems(items, query({ hiddenKinds: ['note'] }), facts).some((i) => i.kind === 'note')).toBe(false);
  });
  it('a project includes its subprojects', () => {
    const thesis = projects.find((p) => p.name === 'Thesis')!;
    expect(projectAndDescendants(projects, thesis.id).size).toBe(3);
    const inThesis = titles(filterItems(items, query({ projectId: thesis.id }), facts));
    expect(inThesis).toContain('Essai sur le don'); // in Ch. 1
    expect(inThesis).toContain('The Articulated Peasant'); // in Ch. 2
    expect(inThesis).not.toContain('The Mushroom at the End of the World'); // only in the seminar
  });
  it('a tag includes its child tags, and notes carry the tags written in them', () => {
    const exchange = titles(filterItems(items, query({ tag: 'exchange' }), facts));
    expect(exchange).toContain('Argonauts of the Western Pacific'); // exchange/kula
    expect(exchange).toContain('Kula as circulation, not exchange'); // note with #exchange/kula
    expect(exchange).not.toContain('The Articulated Peasant');
  });
  it('filters by what an item has', () => {
    expect(titles(filterItems(items, query({ has: { annotations: 'yes' } }), facts)).sort()).toEqual([
      'Argonauts of the Western Pacific',
      'Entrevista a Doña R., comerciante de papa',
    ]);
    expect(filterItems(items, query({ has: { pdf: 'yes' } }), facts).every((i) => i.contentSource === 'drive_pdf')).toBe(true);
  });
  it('filters by what an item lacks, to complete it', () => {
    const noPdf = filterItems(items, query({ has: { pdf: 'no' } }), facts);
    expect(noPdf.length).toBeGreaterThan(0);
    expect(noPdf.every((i) => i.contentSource !== 'drive_pdf')).toBe(true);
    const pdfsWithout = filterItems(items, query({ has: { pdf: 'yes', annotations: 'no' } }), facts);
    expect(titles(pdfsWithout)).not.toContain('Argonauts of the Western Pacific');
    expect(pdfsWithout.length + filterItems(items, query({ has: { pdf: 'yes', annotations: 'yes' } }), facts).length).toBe(
      filterItems(items, query({ has: { pdf: 'yes' } }), facts).length,
    );
  });
  it('hides types within a kind', () => {
    const noBooks = filterItems(items, query({ hiddenTypes: [typeKey('bibliography', 'book')] }), facts);
    expect(noBooks.some((i) => i.kind === 'bibliography' && i.type === 'book')).toBe(false);
    expect(noBooks.some((i) => i.kind === 'bibliography')).toBe(true); // the article is still there
    expect(noBooks.some((i) => i.kind === 'note')).toBe(true);
  });
  it('full-text mode shows only the items the search found', () => {
    const argonauts = items.find((i) => i.title.startsWith('Argonauts'))!;
    const hits = new Map([[argonauts.id, { itemId: argonauts.id, page: 81, rank: 1, snippet: 'The ⟦Kula⟧' }]]);
    expect(titles(filterItems(items, query({ fullText: 'kula' }), { ...facts, fullTextHits: hits }))).toEqual([argonauts.title]);
  });
});

describe('sorting', () => {
  it('defaults to newest created first', () => {
    const sorted = sortItems(items, DEFAULT_QUERY.sort);
    expect(sorted[0].createdAt >= sorted[1].createdAt).toBe(true);
  });
  it('sorts by first author surname, with items without authors last in both directions', () => {
    const asc = sortItems(items, { key: 'authors', dir: 'asc' });
    expect(asc[0].sortCreator).toBe('alberti');
    expect(asc.at(-1)!.sortCreator).toBe('');
    const desc = sortItems(items, { key: 'authors', dir: 'desc' });
    expect(desc.at(-1)!.sortCreator).toBe('');
  });
  it('clicking a header flips the direction, a new column starts sensibly', () => {
    expect(nextSort({ key: 'title', dir: 'asc' }, 'title')).toEqual({ key: 'title', dir: 'desc' });
    expect(nextSort({ key: 'title', dir: 'asc' }, 'modified')).toEqual({ key: 'modified', dir: 'desc' });
    expect(nextSort({ key: 'created', dir: 'desc' }, 'authors')).toEqual({ key: 'authors', dir: 'asc' });
  });
});

describe('searchSuggestions', () => {
  const tree = [
    { id: 'p1', name: 'Thesis', parentId: null, archived: false },
    { id: 'p2', name: 'Ch. 2 — La feria', parentId: 'p1', archived: false },
    { id: 'p3', name: 'Ferias viejas', parentId: null, archived: true },
  ] as unknown as Project[];

  it('offers matching tags first, then projects with their place; ignores accents and archived projects', () => {
    expect(searchSuggestions('fer', ['andes/feria', 'exchange', 'férias_2025'], tree)).toEqual([
      { kind: 'tag', path: 'férias_2025', label: 'férias 2025' },
      { kind: 'tag', path: 'andes/feria', label: 'andes/feria' },
      { kind: 'project', id: 'p2', label: 'Thesis / Ch. 2 — La feria' },
    ]);
    expect(searchSuggestions('  ', ['andes'], tree)).toEqual([]);
    expect(searchSuggestions('#and', ['andes'], [])).toEqual([{ kind: 'tag', path: 'andes', label: 'andes' }]);
  });
});

describe('annotations mode', () => {
  it('item filters choose the sources, annotation filters the annotations (own tags only)', async () => {
    const data = createMemoryData();
    const all = await data.listItems();
    const annotations = await data.listAnnotations();
    const kula = annotations.find((a) => a.text?.startsWith('The Kula'))!;
    const articles = annotations.find((a) => a.text?.startsWith('Each of these'))!;
    const rosa = annotations.find((a) => a.text?.startsWith('Acá nadie'))!;
    await data.setAnnotationTags(kula.id, ['exchange/kula']);
    await data.setAnnotationTags(rosa.id, ['debt']);
    const tags = await data.listTags();
    const pathById = new Map(tags.map((t) => [t.id, t.path]));
    const byAnnotation = new Map<string, string[]>();
    for (const r of await data.listAnnotationTags()) byAnnotation.set(r.annotationId, [...(byAnnotation.get(r.annotationId) ?? []), pathById.get(r.tagId)!]);
    // This sample has its own ids: its own lookups.
    const tagPathsByItem = new Map<string, string[]>();
    for (const r of await data.listItemTags()) tagPathsByItem.set(r.itemId, [...(tagPathsByItem.get(r.itemId) ?? []), pathById.get(r.tagId)!]);
    const own = { ...facts, tagPathsByItem, projectIdsByItem: new Map(), projects: [] };
    const run = (patch: Partial<LibraryQuery>) => {
      const q = query(patch);
      const sources = sortItems(filterItems(all, { ...q, text: '' }, own), q.sort);
      return filterAnnotations(annotations, sources, q, byAnnotation).map((a) => a.id);
    };

    // A parent tag includes its children; the source's own tags don't count (Argonauts is tagged exchange/kula).
    expect(run({ annotationTags: ['exchange'] })).toEqual([kula.id]);
    expect(run({ annotationTags: ['exchange', 'debt'] }).sort()).toEqual([kula.id, rosa.id].sort());
    // Sources: only bibliography → Rosa's interview (a source) is out.
    expect(run({ annotationTags: ['exchange', 'debt'], hiddenKinds: ['source'] })).toEqual([kula.id]);
    // Source tag (the item filter) + colors + text.
    expect(run({ tag: 'exchange' })).toContain(articles.id);
    expect(run({ colors: [3] }).sort()).toEqual([articles.id, rosa.id].sort());
    expect(run({ text: 'fia' })).toEqual([rosa.id]);
    expect(run({ text: 'malinowski' }).sort()).toEqual(annotations.filter((a) => a.itemId === kula.itemId).map((a) => a.id).sort());
    expect(run({ hiddenAnnotationGroups: ['highlight'] }).every((id) => annotations.find((a) => a.id === id)!.kind !== 'highlight')).toBe(true);
  });
});
