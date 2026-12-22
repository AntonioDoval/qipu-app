import { parseSearch } from '@/lib/searchWords';
import { describe, expect, it } from 'vitest';
import { backupFiles, parseBackup, restorePlan } from '@/lib/libraryBackup';
import { createMemoryData } from './memory';
import { ConflictError, StorageNotSetUpError, WrongPasswordError } from './types';

// The in-memory data layer follows the same contract as the Supabase one.
describe('memory data layer', () => {
  it('loads the sample library with citekeys and derived fields', async () => {
    const data = createMemoryData();
    const items = await data.listItems();
    const argonauts = items.find((i) => i.title === 'Argonauts of the Western Pacific')!;
    expect(argonauts.citekey).toBe('malinowski1922');
    expect(argonauts.year).toBe(1922);
    expect(items.filter((i) => i.kind === 'note')).toHaveLength(2);
  });

  it('replaces and forgets answers about author names', async () => {
    const data = createMemoryData();
    const pair = { a: 'Mauss, M.', b: 'Mauss, Marcel' };
    await data.saveAuthorMatches([{ ...pair, same: true }], []);
    await data.saveAuthorMatches([{ ...pair, same: false }], []);
    expect(await data.listAuthorMatches()).toEqual([{ ...pair, same: false }]);
    await data.saveAuthorMatches([], [pair]);
    expect(await data.listAuthorMatches()).toEqual([]);
  });

  it('keeps note tags and links in sync with the text, and detects conflicts', async () => {
    const data = createMemoryData();
    const note = await data.createItem({ kind: 'note', type: 'note', title: 'Draft', body: 'About [[Essai sur le don]] #feria' });
    const tags = await data.listTags();
    const itemTags = await data.listItemTags();
    const feria = tags.find((t) => t.path === 'feria')!;
    expect(itemTags.some((r) => r.itemId === note.id && r.tagId === feria.id)).toBe(true);
    expect((await data.listLinks()).some((l) => l.fromItemId === note.id && l.origin === 'text')).toBe(true);

    const saved = await data.saveNote(note.id, { title: 'Draft', body: 'Nothing linked now' }, note.revision);
    expect((await data.listLinks()).some((l) => l.fromItemId === note.id)).toBe(false);
    await expect(data.saveNote(note.id, { title: 'Draft', body: 'x' }, note.revision)).rejects.toBeInstanceOf(ConflictError);
    expect(saved.revision).toBe(note.revision + 1);
  });

  it('takes a tag off items and items out of a project, undoing a drop', async () => {
    const data = createMemoryData();
    const book = (await data.listItems()).find((i) => i.kind !== 'note')!;
    const note = await data.createItem({ kind: 'note', type: 'note', title: 'Draft', body: 'Some text.' });
    await data.addTagToItems([book.id, note.id], 'dragged');
    const tag = (await data.listTags()).find((t) => t.path === 'dragged')!;
    expect((await data.listItemTags()).filter((r) => r.tagId === tag.id)).toHaveLength(2);
    await data.removeTagFromItems([book.id, note.id], 'dragged');
    expect((await data.listItemTags()).filter((r) => r.tagId === tag.id)).toHaveLength(0);
    expect((await data.getItem(note.id))!.body).toBe('Some text.');

    const project = await data.createProject({ name: 'Thesis' });
    await data.addItemsToProject([book.id, note.id], project.id);
    await data.removeItemsFromProject([book.id], project.id);
    expect((await data.listItemProjects()).filter((r) => r.projectId === project.id).map((r) => r.itemId)).toEqual([note.id]);
  });

  it('rewrites links when an item is renamed', async () => {
    const data = createMemoryData();
    const mauss = (await data.listItems()).find((i) => i.title === 'Essai sur le don')!;
    await data.renameItem(mauss.id, 'The Gift');
    const ayni = (await data.listItems()).find((i) => i.title === 'Ayni vs. the Maussian gift')!;
    expect(ayni.body).toContain('[[The Gift]]');
  });

  it('gives sources citekeys, links cited items and follows a new citekey', async () => {
    const data = createMemoryData();
    // The sample interview already has "donar2026"; a second one with the same alias and year gets "b".
    expect((await data.listItems()).some((i) => i.kind === 'source' && i.citekey === 'donar2026')).toBe(true);
    const source = await data.createItem({
      kind: 'source',
      type: 'interview',
      title: 'Entrevista con Doña R.',
      csl: { author: [{ literal: 'Doña R.' }], issued: { 'date-parts': [[2026, 4, 2]] } },
    });
    expect(source.citekey).toBe('donar2026b');
    const mauss = (await data.listItems()).find((i) => i.title === 'Essai sur le don')!;
    const note = await data.createItem({
      kind: 'note',
      type: 'note',
      title: 'Citas',
      body: `Ver [@${mauss.citekey}, p. 81] y @donar2026b [¶4]. Sin dueño: [@nadie1900]`,
    });
    const linked = (await data.listLinks()).filter((l) => l.fromItemId === note.id).map((l) => l.toItemId);
    expect(linked.sort()).toEqual([mauss.id, source.id].sort());

    await data.updateItem(source.id, { citekey: 'rosa2026' });
    expect((await data.getItem(note.id))!.body).toBe(`Ver [@${mauss.citekey}, p. 81] y @rosa2026 [¶4]. Sin dueño: [@nadie1900]`);
    expect((await data.listLinks()).some((l) => l.fromItemId === note.id && l.toItemId === source.id)).toBe(true);
  });

  it('searches without accents and moves items to the trash and back', async () => {
    const data = createMemoryData();
    const [first] = await data.listItems();
    await data.savePageTexts(first.id, ['Nada.', 'La reciprocidad y el ayni; otra vez reciprocidad.']);
    const found = await data.searchPages(parseSearch('reciprocidád'));
    expect(found).toEqual([{ itemId: first.id, page: 2, snippet: 'La ⟦reciprocidad⟧ y el ayni; otra vez ⟦reciprocidad⟧.', pageCount: 1 }]);
    expect(await data.searchPages(parseSearch('ayni'), ['other'])).toEqual([]);
    // The two steps on their own: which pages, then their passages.
    expect(await data.findPages(parseSearch('ayni'), [first.id])).toEqual([{ itemId: first.id, page: 2, pageCount: 1 }]);
    expect(await data.pagePassages(parseSearch('ayni'), [{ itemId: first.id, page: 2 }, { itemId: first.id, page: 1 }])).toEqual([
      { itemId: first.id, page: 2, snippet: 'La reciprocidad y el ⟦ayni⟧; otra vez reciprocidad.' },
    ]);
    await data.trashItems([first.id]);
    expect((await data.listItems({ trash: true })).map((i) => i.id)).toEqual([first.id]);
    await data.restoreItems([first.id]);
    expect(await data.listItems({ trash: true })).toHaveLength(0);
  });

  it('empties the trash for good, leaving everything else', async () => {
    const data = createMemoryData();
    expect(await data.emptyTrash()).toEqual({ removed: 0, filesLeft: 0 });
    const items = await data.listItems();
    const mauss = items.find((i) => i.title === 'Essai sur le don')!;
    const ayni = items.find((i) => i.title === 'Ayni vs. the Maussian gift')!;
    await data.trashItems([mauss.id]);
    expect(await data.emptyTrash()).toEqual({ removed: 1, filesLeft: 0 });
    expect(await data.listItems({ trash: true })).toHaveLength(0);
    expect(await data.getItem(mauss.id)).toBeNull();
    expect(await data.getItem(ayni.id)).not.toBeNull();
    expect((await data.listLinks()).some((l) => l.toItemId === mauss.id)).toBe(false);
    expect((await data.listItems()).length).toBe(items.length - 1);
  });

  it('stores files only after a folder was chosen, and reads them back', async () => {
    const data = createMemoryData();
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    await expect(data.storeFile(pdf, 'x.pdf')).rejects.toBeInstanceOf(StorageNotSetUpError);
    const location = await data.createStorageFolder('Qipu (tesis)', null);
    expect(location.folderName).toBe('Qipu (tesis)');
    expect((await data.getProfile()).storage).toEqual(location);
    const stored = await data.storeFile(pdf, 'x.pdf');
    expect(await (await data.readFile(stored)).text()).toBe('%PDF-1.7');
  });

  it('backs up the whole library and restores it into an empty one', async () => {
    const data = createMemoryData();
    const [first] = await data.listItems();
    await data.trashItems([first.id]);
    await data.createStorageFolder('Qipu', null);
    const snapshot = await data.librarySnapshot();
    expect(snapshot.items.some((i) => i.deletedAt)).toBe(true);
    expect(snapshot.annotations.length).toBeGreaterThan(0);
    const folder = await data.writeBackup('2026-12-14 10.00', backupFiles(snapshot, new Date()));
    expect((await data.listBackups()).map((b) => b.name)).toEqual(['2026-12-14 10.00']);
    const backup = parseBackup((await data.readBackupFile(folder.folderId, 'qipu.json'))!);

    const empty = createMemoryData({ sample: false });
    const plan = restorePlan(backup.library, await empty.librarySnapshot());
    await empty.restoreRecords(plan.records);
    const back = await empty.librarySnapshot();
    expect(back.items.map((i) => i.id).sort()).toEqual(snapshot.items.map((i) => i.id).sort());
    expect(back.annotations.map((a) => a.id).sort()).toEqual(snapshot.annotations.map((a) => a.id).sort());
    expect(back.itemTags.length).toBe(snapshot.itemTags.length);
    expect(back.links.length).toBe(snapshot.links.length);
    expect((await empty.listItems({ trash: true })).map((i) => i.id)).toEqual([first.id]);

    await data.trashBackup(folder.folderId);
    expect(await data.listBackups()).toEqual([]);
  });

  it('keeps comments and suggestions for the admin page', async () => {
    const data = createMemoryData({ sample: false });
    await data.sendFeedback({ message: '  First  ', name: '  ', email: 'x@example.com' });
    await data.sendFeedback({ message: 'Second' });
    await expect(data.sendFeedback({ message: '   ' })).rejects.toThrow();
    await expect(data.listFeedback('')).rejects.toBeInstanceOf(WrongPasswordError);
    const list = await data.listFeedback('any');
    expect(list.map((f) => f.message)).toEqual(['Second', 'First']);
    expect(list[1]).toMatchObject({ name: null, email: 'x@example.com' });
    await data.deleteFeedback('any', list[0].id);
    expect((await data.listFeedback('any')).map((f) => f.message)).toEqual(['First']);
  });

  it('keeps citations between items: replaces automatic ones, keeps decisions, forgets them with the item', async () => {
    const data = createMemoryData();
    const [a, b, c] = (await data.listItems()).filter((i) => i.kind !== 'note');
    const found = (citedItemId: string, page = 2) => ({ citedItemId, page, confidence: 'sure' as const, via: 'title' as const, doi: null, isbn: null, snippet: 'x' });

    await data.saveReferences(a.id, [found(b.id), found(c.id)], 'done');
    let refs = await data.listReferences();
    expect(refs.map((r) => r.citedItemId).sort()).toEqual([b.id, c.id].sort());
    expect((await data.listReferenceChecks()).map((x) => [x.itemId, x.state])).toEqual([[a.id, 'done']]);

    // The person rejects one; a new pass replaces the automatic ones but keeps the decision.
    await data.setReferenceStatus(refs.find((r) => r.citedItemId === b.id)!.id, 'rejected');
    await data.saveReferences(a.id, [found(b.id), found(c.id, 5)], 'done');
    refs = await data.listReferences();
    expect(refs).toHaveLength(2);
    expect(refs.find((r) => r.citedItemId === b.id)!.status).toBe('rejected');
    expect(refs.find((r) => r.citedItemId === c.id)).toMatchObject({ page: 5, status: 'auto' });

    await data.clearReferenceChecks([a.id]);
    expect(await data.listReferenceChecks()).toEqual([]);
    await data.savePageTexts(a.id, ['one', 'two']);
    expect(await data.loadPageTexts(a.id)).toEqual(['one', 'two']);
    const fresh = await data.createItem({ kind: 'source', type: 'pdf', title: 'No text yet' });
    expect(await data.loadPageTexts(fresh.id)).toEqual([]);
  });
});
