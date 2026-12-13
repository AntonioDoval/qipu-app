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
    const q = { ...DEFAULT_QUERY, ...patch };
    const sources = sortItems(filterItems(all, q, facts), q.sort);
    return searchResults({ sources, annotations, tagPathsByAnnotation: byAnnotation, q, search: parseSearch(q.fullText ?? ''), pagePassages: pages.map((p) => ({ pageCount: 1, ...p })) });
  };
  return { all, kula, articles, rosa, argonauts, run };
}

describe('search results', () => {
  it('nothing to look for: just the sources', async () => {
    const { run } = await sample();
    expect(run({})).toBeNull();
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
    expect(passageHref(res.passages[1])).toBe(`/item/${argonauts.id}?q=Kula&p=90`);
    expect(passageHref(res.passages[0])).toBe(`/item/${argonauts.id}?a=${kula.id}`);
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

  it('passage filters: annotations only, tags any/all and excluded, colors', async () => {
    const { kula, articles, rosa, run } = await sample();
    const ids = (patch: Partial<LibraryQuery>) =>
      [...run(patch)!.values()].flatMap((r) => r.passages.map((p) => p.annotation?.id ?? 'text')).sort();
    expect(ids({ annotationTags: ['exchange'] })).toEqual([kula.id]);
    expect(ids({ annotationTags: ['exchange', 'debt'] })).toEqual([kula.id, rosa.id].sort());
    expect(ids({ annotationTags: ['exchange', 'debt'], annotationTagMode: 'all' })).toEqual([kula.id]);
    expect(ids({ annotationTags: ['debt'], excludedAnnotationTags: ['exchange'] })).toEqual([rosa.id]);
    expect(ids({ colors: [3] })).toEqual([articles.id, rosa.id].sort());
    expect(ids({ annotationTags: ['debt'], hiddenKinds: ['source'] })).toEqual([kula.id]);
    // Words with "only in annotations": no plain text, no items found by their details alone.
    expect(ids({ text: 'fia', fullText: 'fia', onlyAnnotations: true })).toEqual([rosa.id]);
    expect(run({ text: 'malinowski', fullText: 'malinowski', onlyAnnotations: true })!.size).toBe(0);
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
