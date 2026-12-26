import { describe, expect, it } from 'vitest';
import { createTestBrowserData } from './browser/testing';
import { settleVersions, versionsWith, type Choice } from './otherVersion';
import { ConflictError } from './types';

type NewItem = Parameters<Awaited<ReturnType<typeof createTestBrowserData>>['createItem']>[0];

async function start(type = 'note') {
  const data = await createTestBrowserData();
  const made = (text: string) => (type === 'canvas' ? { canvas: { nodes: [{ id: 'n', text }], edges: [] } } : {});
  const create = (title: string, body: string, metadata = {}) => data.createItem({ kind: 'note', type, title, body, metadata: { ...made(body), ...metadata } } as NewItem);
  const note = await create('Hau', 'from the computer');
  const copy = await create('Hau (iPhone)', 'from the phone', { otherVersionOf: note.id, otherVersionFrom: 'iPhone' });
  const all = async () => {
    const text = (i: { title: string; body?: string | null; metadata: Record<string, unknown> }) => [i.title, i.body, (i.metadata.canvas as { nodes: { text: string }[] } | undefined)?.nodes[0].text].filter(Boolean).join(' | ');
    return { library: (await data.listItems()).map(text).sort(), trash: (await data.listItems({ trash: true })).map(text) };
  };
  const choose = async (choice: Choice) => settleVersions(data, { note: (await data.getItem(note.id))!, copy: (await data.getItem(copy.id))! }, choice, await data.listItems());
  return { data, note, copy, all, choose, pending: async () => versionsWith(note, await data.listItems()).length };
}

describe('choosing between two versions', () => {
  it('finds them from the note and from the copy, while both are there', async () => {
    const { data, note, copy } = await start();
    const items = await data.listItems();
    for (const x of [note, copy]) expect(versionsWith(x, items).map((v) => [v.note.id, v.copy.id])).toEqual([[note.id, copy.id]]);
    await data.trashItems([note.id]);
    expect(versionsWith(copy, await data.listItems())).toEqual([]);
  });

  it.each([
    ['this', { library: ['Hau | from the computer'], trash: ['Hau (iPhone) | from the phone'] }],
    ['other', { library: ['Hau | from the phone'], trash: ['Hau (1) | from the computer'] }],
    ['both', { library: ['Hau (iPhone) | from the phone', 'Hau | from the computer'], trash: [] }],
    [{ body: 'both\ntogether' }, { library: ['Hau | both\ntogether'], trash: ['Hau (iPhone) | from the phone'] }],
  ] as [Choice, object][])('%j: nothing is lost, there is nothing left to decide, and it can be undone', async (choice, expected) => {
    const { all, choose, pending } = await start();
    const before = await all();
    const undo = await choose(choice);
    expect(await all()).toEqual(expected);
    expect(await pending()).toBe(0);
    await undo();
    expect(await all()).toEqual(before);
    expect(await pending()).toBe(1);
  });

  it('a canvas goes whole, with its board', async () => {
    const { all, choose } = await start('canvas');
    const undo = await choose('other');
    expect(await all()).toEqual({ library: ['Hau | from the phone | from the phone'], trash: ['Hau (1) | from the computer | from the computer'] });
    await undo();
    expect((await all()).library).toEqual(['Hau (iPhone) | from the phone | from the phone', 'Hau | from the computer | from the computer']);
  });

  it('does not undo over what was written afterwards', async () => {
    const { data, note, choose } = await start();
    const undo = await choose('other');
    await data.saveNote(note.id, { title: 'Hau', body: 'and more' }, (await data.getItem(note.id))!.revision);
    await expect(undo()).rejects.toBeInstanceOf(ConflictError);
    expect((await data.getItem(note.id))!.body).toBe('and more');
  });
});
