import { describe, expect, it } from 'vitest';
import { createTestBrowserData } from '@/data/browser/testing';
import { createMemoryData } from '@/data/memory';
import type { QipuData } from '@/data';
import { cleanCapture, cleanKeys, type Capture } from './protocol';
import { findSame, projectNames, receive, type Saved } from './receive';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const machos = (over: Partial<Capture> = {}): Capture => ({
  id: uuid(1),
  type: 'article-journal',
  title: 'Machos que se la bancan',
  csl: {
    author: [{ family: 'Palermo', given: 'Hernán M.' }],
    issued: { 'date-parts': [[2015]] },
    'container-title': 'Desacatos',
    DOI: '10.1234/desacatos.47',
    URL: 'https://example.org/desacatos/47/palermo',
  },
  projectIds: [],
  tags: [],
  anyway: false,
  ...over,
});
function savedList(): Saved {
  const map = new Map<string, string>();
  return { get: (c) => map.get(c), set: (c, i) => void map.set(c, i), has: (i) => [...map.values()].includes(i) };
}

// The two libraries a person may have in the browser: the real one and the sample one.
const layers: [string, () => Promise<QipuData>][] = [
  ['the library in the browser', () => createTestBrowserData()],
  ['the sample library', async () => createMemoryData()],
];

describe.each(layers)('saving what the extension hands over, in %s', (_, open) => {
  it('saves a reference with its citekey, project and tags', async () => {
    const data = await open();
    const project = await data.createProject({ name: 'Thesis' });
    const { outcome, item } = await receive(data, savedList(), machos({ projectIds: [project.id, uuid(99)], tags: ['oil work', '#gender'] }));
    expect(outcome).toMatchObject({ state: 'saved', title: 'Machos que se la bancan' });
    expect(item).toMatchObject({ kind: 'bibliography', citekey: 'palermo2015', year: 2015, contentSource: 'none' });
    expect((await data.listItemProjects()).filter((p) => p.itemId === item!.id).map((p) => p.projectId)).toEqual([project.id]);
    const paths = new Map((await data.listTags()).map((t) => [t.id, t.path]));
    expect((await data.listItemTags()).filter((t) => t.itemId === item!.id).map((t) => paths.get(t.tagId)).sort()).toEqual(['gender', 'oil_work']);
  });

  it('saves the same capture once, however often it arrives', async () => {
    const data = await open();
    const saved = savedList();
    const before = (await data.listItems()).length;
    const first = await receive(data, saved, machos());
    const again = await receive(data, saved, machos({ anyway: true }));
    expect(again.outcome).toEqual(first.outcome);
    expect(await data.listItems()).toHaveLength(before + 1);
  });

  it('says it is already there, also in the trash, and adds it anyway when asked', async () => {
    const data = await open();
    const { item } = await receive(data, savedList(), machos());
    expect((await receive(data, savedList(), machos({ id: uuid(2) }))).outcome).toEqual({ state: 'already', itemId: item!.id, title: item!.title, inTrash: false, hasPdf: false });
    await data.trashItems([item!.id]);
    expect((await receive(data, savedList(), machos({ id: uuid(3) }))).outcome).toMatchObject({ state: 'already', inTrash: true });
    expect((await receive(data, savedList(), machos({ id: uuid(4), anyway: true }))).outcome.state).toBe('saved');
  });
});

describe('the same work', () => {
  const library = async (...captures: Capture[]) => {
    const data = await createTestBrowserData();
    for (const c of captures) await receive(data, savedList(), { ...c, anyway: true });
    return data.listItems();
  };
  const same = (items: Awaited<ReturnType<typeof library>>, c: Capture) => findSame(items, [], c) !== null;

  it('is known by its DOI, link, or title and year', async () => {
    const items = await library(machos());
    expect(same(items, machos({ title: 'Other', csl: { DOI: 'https://doi.org/10.1234/DESACATOS.47' } }))).toBe(true);
    expect(same(items, machos({ title: 'Other', csl: { URL: 'http://www.example.org/desacatos/47/palermo/?utm_source=x' } }))).toBe(true);
    expect(same(items, machos({ title: 'MACHOS QUE SE LA BANCAN', csl: { issued: { 'date-parts': [[2015, 3]] } } }))).toBe(true);
    expect(same(items, machos({ csl: { issued: { 'date-parts': [[2016]] } } }))).toBe(false);
  });

  it('is not the same when both have a DOI and they differ', async () => {
    const items = await library(machos({ title: 'Editorial' }));
    expect(same(items, machos({ title: 'Editorial', csl: { DOI: '10.1234/other', issued: { 'date-parts': [[2015]] } } }))).toBe(false);
  });

  it('does not take a chapter for its book', async () => {
    const isbn = { ISBN: '978-0-306-40615-7' };
    const items = await library(machos({ type: 'book', title: 'The book', csl: isbn }));
    expect(same(items, machos({ type: 'book', title: 'The book, again', csl: { ISBN: '0306406152' } }))).toBe(true);
    expect(same(items, machos({ type: 'chapter', title: 'A chapter', csl: isbn }))).toBe(false);
  });
});

describe('what arrives from a page', () => {
  it('passes only the fields Qipu knows, as plain text', () => {
    const c = cleanCapture({
      ...machos(),
      title: '  Machos\u0000 que \n se la bancan ',
      extra: 'no',
      csl: { author: [{ family: 'Palermo', evil: 1 }, 'x', {}], issued: { 'date-parts': [['2015', 3]] }, URL: 'javascript:alert(1)', DOI: 7, note: 'x' },
      anyway: 'yes',
    });
    expect(c).toEqual({ ...machos(), csl: { author: [{ family: 'Palermo' }], issued: { 'date-parts': [[2015, 3]] } } });
  });

  it('refuses what is not a reference', () => {
    for (const x of [null, 'x', [], {}, { ...machos(), title: ' ' }, { ...machos(), id: '../../x' }]) expect(cleanCapture(x)).toBeNull();
    expect(cleanKeys({ type: 'virus', title: 'A' })).toMatchObject({ type: 'article-journal' });
  });
});

it('names a project with its parents, and leaves archived ones out', () => {
  const p = (id: string, name: string, parentId: string | null = null, archived = false) => ({ id, name, parentId, archived, description: null, color: '', createdAt: '', updatedAt: '' });
  expect(projectNames([p('b', 'Chapter 2', 'a'), p('a', 'Thesis'), p('c', 'Old', null, true)])).toEqual([
    { id: 'a', name: 'Thesis' },
    { id: 'b', name: 'Thesis / Chapter 2' },
  ]);
});
