import { itemHref } from './itemHref';
import { describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import { DEFAULT_QUERY, filterItems, sortItems, type LibraryQuery } from './libraryQuery';
import { parseSearch } from './searchWords';
import { passageHref, searchResults } from './searchResults';

async function sample() {
  const data = createMemoryData();
  const all = await data.listItems();
  const annotations = await data.listAnnotations();
  const kula = annotations.find((a) => a.text?.startsWith('The Kula'))!;
  const articles = annotations.find((a) => a.text?.startsWith('Each of these'))!;
  const rosa = annotations.find((a) => a.text?.startsWith('Acá nadie'))!;
  await data.setAnnotationTags(kula.id, ['exchange/kula', 'debt']);
  await data.setAnnotationTags(rosa.id, ['debt']);
  const tags = await data.listTags();
  const pathById = new Map(tags.map((t) => [t.id, t.path]));
  const byAnnotation = new Map<string, string[]>();
  for (const r of await data.listAnnotationTags()) byAnnotation.set(r.annotationId, [...(byAnnotation.get(r.annotationId) ?? []), pathById.get(r.tagId)!]);
  const tagPathsByItem = new Map<string, string[]>();
  for (const r of await data.listItemTags()) tagPathsByItem.set(r.itemId, [...(tagPathsByItem.get(r.itemId) ?? []), pathById.get(r.tagId)!]);
  const facts = { tagPathsByItem, projectIdsByItem: new Map(), projects: [], annotationCount: new Map(), noteCount: new Map() };
  const argonauts = all.find((i) => i.id === kula.itemId)!;
  const run = (patch: Partial<LibraryQuery>, pages: { itemId: string; page: number; snippet: string; pageCount?: number; pending?: boolean }[] = []) => {
    // "All" unless the test says otherwise: it looks everywhere.
    const q: LibraryQuery = { ...DEFAULT_QUERY, scope: 'all', ...patch };
    const sources = sortItems(filterItems(all, q, facts), q.sort);
    return searchResults({ sources, annotations, tagPathsByAnnotation: byAnnotation, tagPathsByItem, q, search: parseSearch(q.fullText ?? ''), pagePassages: pages.map((p) => ({ pageCount: 1, ...p })) });
  };
  return { all, kula, articles, rosa, argonauts, tagPathsByItem, run };
}

describe('search results', () => {
  it('nothing to look for: just the items', async () => {
    const { run } = await sample();
    expect(run({})).toBeNull();
    expect(run({ scope: 'details' })).toBeNull();
    expect(run({ scope: 'text', tags: ['debt'] })).toBeNull();
  });

  it('annotations first, then page text, without repeating what an annotation already holds', async () => {
    const { kula, argonauts, run } = await sample();
    const pages = [
      { itemId: argonauts.id, page: 81, snippet: 'The ⟦Kula⟧ is a form of exchange' }, // inside the annotation
      { itemId: argonauts.id, page: 90, snippet: 'the ⟦Kula⟧ ring' },
    ];
    const r = run({ text: 'kula', fullText: 'kula' }, pages)!;
    const res = r.get(argonauts.id)!;
    expect(res.annotationCount).toBe(1);
    expect(res.passages.map((p) => p.annotation?.id ?? `p${p.page}`)).toEqual([kula.id, 'p90']);
    expect(res.passages[0].snippet).toContain('⟦Kula⟧');
    expect(passageHref(res.passages[1])).toBe(itemHref(argonauts.id, { word: 'Kula', page: 90 }));
    expect(passageHref(res.passages[0])).toBe(itemHref(argonauts.id, { annotation: kula.id }));
  });

  it('finds words in notes and pasted texts, and items by their details alone', async () => {
    const { all, run } = await sample();
    const r = run({ text: 'malinowski', fullText: 'malinowski' })!;
    const argonauts = all.find((i) => i.title.startsWith('Argonauts'))!;
    expect(r.get(argonauts.id)?.passages).toEqual([]); // author only
    const withBody = all.find((i) => i.kind === 'note' && /\w{4,}/.test(i.body ?? ''))!;
    const word = (withBody.body!.match(/[A-Za-z]{6,}/) ?? [])[0]!;
    const found = run({ text: word, fullText: word })!.get(withBody.id)!;
    expect(found.passages.some((p) => p.annotation == null && p.page == null)).toBe(true);
  });

  it('the scope: details, text (with details), annotations, all', async () => {
    const { kula, rosa, argonauts, run } = await sample();
    const pages = [{ itemId: argonauts.id, page: 81, snippet: 'The ⟦Kula⟧ is a form of exchange' }];
    const what = (patch: Partial<LibraryQuery>) =>
      (run({ text: 'kula', fullText: 'kula', ...patch }, pages)!.get(argonauts.id)?.passages ?? []).map((p) => p.annotation?.id ?? `p${p.page}`);
    expect(what({ scope: 'details' })).toEqual([]); // items only, no passages
    expect(what({ scope: 'text' })).toEqual(['p81']); // the page, now that no annotation holds it
    expect(what({ scope: 'annotations' })).toEqual([kula.id]);
    expect(what({ scope: 'all' })).toEqual([kula.id]); // the page is inside the annotation
    // Details: an item found by its author; Annotations: never by its details.
    expect(run({ scope: 'details', text: 'malinowski', fullText: 'malinowski' })!.get(argonauts.id)?.passages).toEqual([]);
    expect(run({ scope: 'annotations', text: 'malinowski', fullText: 'malinowski' })!.size).toBe(0);
    const fia = run({ scope: 'annotations', text: 'fia', fullText: 'fia' })!;
    expect([...fia.values()].flatMap((r) => r.passages.map((p) => p.annotation?.id))).toEqual([rosa.id]);
    // Text also finds the words in notes and pasted texts; Details and Annotations don't.
    const inNotes = (scope: LibraryQuery['scope']) => [...run({ scope, text: 'kula', fullText: 'kula' })!.values()].some((r) => r.passages.some((p) => !p.annotation && p.page == null));
    expect(inNotes('text')).toBe(true);
    expect(inNotes('details')).toBe(false);
    expect(inNotes('annotations')).toBe(false);
  });

  it('annotations without words: every annotation, or those with the tags (any or all; without some)', async () => {
    const { kula, articles, rosa, run } = await sample();
    const ids = (patch: Partial<LibraryQuery>) =>
      [...run({ scope: 'annotations', ...patch })!.values()].flatMap((r) => r.passages.map((p) => p.annotation?.id ?? 'text')).sort();
    expect(ids({})).toEqual(expect.arrayContaining([kula.id, articles.id, rosa.id]));
    expect(ids({ tags: ['exchange'] })).toEqual([kula.id]);
    expect(ids({ tags: ['exchange', 'debt'] })).toEqual([kula.id, rosa.id].sort());
    expect(ids({ tags: ['exchange', 'debt'], tagMode: 'all' })).toEqual([kula.id]);
    expect(ids({ tags: ['debt'], hiddenKinds: ['source'] })).toEqual([kula.id]);
    // The item's own tags don't choose its annotations: Argonauts is tagged exchange/kula, its other annotation is not.
    expect(ids({ tags: ['exchange'] })).not.toContain(articles.id);
  });

  it('All with tags: items with them, and annotations with them; an item’s text counts only when it has them', async () => {
    const { kula, articles, argonauts, tagPathsByItem, run } = await sample();
    expect(tagPathsByItem.get(argonauts.id)).toContain('exchange/kula');
    // No words: Argonauts (its tag) with just its annotation that has the tag.
    const tagged = run({ tags: ['exchange'] })!.get(argonauts.id)!;
    expect(tagged.passages.map((p) => p.annotation?.id)).toEqual([kula.id]);
    expect(tagged.passages.map((p) => p.annotation?.id)).not.toContain(articles.id);
    // "debt" is on the Kula annotation, not on Argonauts: the annotation shows, the page does not.
    const pages = [{ itemId: argonauts.id, page: 90, snippet: 'the ⟦Kula⟧ ring' }];
    const debt = run({ tags: ['debt'], text: 'kula', fullText: 'kula' }, pages)!.get(argonauts.id)!;
    expect(debt.passages.map((p) => p.annotation?.id ?? `p${p.page}`)).toEqual([kula.id]);
    const exchange = run({ tags: ['exchange'], text: 'kula', fullText: 'kula' }, pages)!.get(argonauts.id)!;
    expect(exchange.passages.map((p) => p.annotation?.id ?? `p${p.page}`)).toEqual([kula.id, 'p90']);
  });

  it('a large search: pages without passages count as other pages, and the item still shows', async () => {
    const { argonauts, run } = await sample();
    const pages = [
      { itemId: argonauts.id, page: 5, snippet: 'the ⟦zzword⟧ here', pageCount: 40 },
      { itemId: argonauts.id, page: 9, snippet: '', pageCount: 40 },
    ];
    const r = run({ text: 'zzword', fullText: 'zzword' }, pages)!.get(argonauts.id)!;
    expect(r.passages.map((p) => p.page)).toEqual([5]);
    expect(r.otherPages).toBe(39);
    const only = run({ text: 'zzword', fullText: 'zzword' }, [{ itemId: argonauts.id, page: 9, snippet: '', pageCount: 12 }])!.get(argonauts.id)!;
    expect(only.passages).toEqual([]);
    expect(only.otherPages).toBe(12);
  });

  it('pages whose passages are still loading show as pending, not as other pages', async () => {
    const { argonauts, run } = await sample();
    const pages = [
      { itemId: argonauts.id, page: 5, snippet: 'the ⟦zzword⟧ here', pageCount: 40 },
      { itemId: argonauts.id, page: 7, snippet: '', pageCount: 40, pending: true },
      { itemId: argonauts.id, page: 8, snippet: '', pageCount: 40, pending: true },
    ];
    const r = run({ text: 'zzword', fullText: 'zzword' }, pages)!.get(argonauts.id)!;
    expect(r.passages.map((p) => p.page)).toEqual([5]);
    expect(r.pendingPages).toBe(2);
    expect(r.otherPages).toBe(37);
    const waiting = run({ text: 'zzword', fullText: 'zzword' }, [{ itemId: argonauts.id, page: 2, snippet: '', pageCount: 1, pending: true }])!.get(argonauts.id)!;
    expect(waiting).toMatchObject({ passages: [], pendingPages: 1, otherPages: 0 });
  });
});
