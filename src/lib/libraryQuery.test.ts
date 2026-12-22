import { buildAuthorIndex } from './authors';
import { beforeAll, describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Item, Project } from '@/data/types';
import {
  DEFAULT_QUERY,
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
  facts = { tagPathsByItem, projectIdsByItem, projects, annotationCount, noteCount };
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

  it('finds a post by the words of its text', () => {
    const argonauts = items.find((i) => i.title.startsWith('Argonauts'))!;
    const post = { ...argonauts, kind: 'source', type: 'post', metadata: { postText: 'Cambiamos papas por queso en la feria' } } as Item;
    expect(quickMatch(post, 'queso feria')).toBe(true);
    expect(quickMatch(argonauts, 'queso')).toBe(false);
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
    const exchange = titles(filterItems(items, query({ tags: ['exchange'] }), facts));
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
  it('filters by year range and leaves out tags', () => {
    const between = filterItems(items, query({ yearFrom: 1920, yearTo: 1930 }), facts);
    expect(between.length).toBeGreaterThan(0);
    expect(between.every((i) => i.year != null && i.year >= 1920 && i.year <= 1930)).toBe(true);
    expect(titles(filterItems(items, query({ yearFrom: 2000 }), facts))).not.toContain('Argonauts of the Western Pacific');
    const notExchange = titles(filterItems(items, query({ excludedTags: ['exchange'] }), facts));
    expect(notExchange).not.toContain('Argonauts of the Western Pacific'); // exchange/kula
    expect(notExchange).toContain('The Articulated Peasant');
  });
  it('after Enter, the words no longer filter here (searchResults does)', () => {
    expect(filterItems(items, query({ text: 'zzz', fullText: 'zzz' }), facts)).toHaveLength(items.length);
    expect(filterItems(items, query({ text: 'zzz' }), facts)).toHaveLength(0);
  });
  it('several tags: any of them, or all at once', () => {
    const tagged = [...facts.tagPathsByItem].filter(([, paths]) => paths.length > 0);
    const [id, paths] = tagged[0];
    const other = tagged.flatMap(([, p]) => p).find((p) => !paths.includes(p)) ?? 'zz-no-such-tag';
    const ids = (patch: Partial<LibraryQuery>) => filterItems(items, query(patch), facts).map((i) => i.id);
    expect(ids({ tags: [paths[0], other] })).toContain(id);
    expect(ids({ tags: [paths[0], other], tagMode: 'all' })).not.toContain(id);
  });
  it('searching in annotations: the tags choose annotations (searchResults), and typing does not filter', () => {
    expect(filterItems(items, query({ scope: 'annotations', tags: ['exchange'] }), facts)).toHaveLength(items.length);
    expect(filterItems(items, query({ scope: 'all', tags: ['exchange'] }), facts)).toHaveLength(items.length);
    expect(filterItems(items, query({ scope: 'annotations', text: 'zzz' }), facts)).toHaveLength(items.length);
    // "Without the tags" leaves out the items with them, whatever the scope.
    expect(titles(filterItems(items, query({ scope: 'annotations', excludedTags: ['exchange'] }), facts))).not.toContain('Argonauts of the Western Pacific');
  });
});

describe('sorting', () => {
  it('defaults to newest created first', () => {
    const sorted = sortItems(items, DEFAULT_QUERY.sort);
    expect(sorted[0].createdAt >= sorted[1].createdAt).toBe(true);
  });
  it('filters by an author under any of their names; without the author index, by the exact name', () => {
    const titles = (f: LibraryFacts, author: string) => filterItems(items, query({ author }), f).map((i) => i.title).sort();
    const both = ['Reciprocidad e intercambio en los Andes peruanos', 'The Articulated Peasant'];
    expect(titles(facts, 'Mayer, Enrique')).toEqual(both);
    expect(titles({ ...facts, authors: buildAuthorIndex(items, [{ a: 'Alberti, Giorgio', b: 'Mayer, Enrique', same: true }]) }, 'Alberti, Giorgio')).toEqual(both);
    expect(titles(facts, 'Mayer, Karl')).toEqual([]);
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
    const authors = [{ name: 'Ferreira, José', label: 'José Ferreira', forms: [], itemIds: new Set(['1']) }];
    expect(searchSuggestions('ferr', [], [], 4, authors)).toEqual([{ kind: 'author', name: 'Ferreira, José', label: 'José Ferreira', count: 1 }]);
    expect(searchSuggestions('  ', ['andes'], tree)).toEqual([]);
    expect(searchSuggestions('#and', ['andes'], [])).toEqual([{ kind: 'tag', path: 'andes', label: 'andes' }]);
  });
});
