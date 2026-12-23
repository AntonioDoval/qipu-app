// The real data layer (src/data/supabase.ts) against a real Postgres with all migrations,
// served by PostgREST (what Supabase uses to answer the app's requests).
// Runs in the GitHub check ("Data layer against a real database"); skipped elsewhere.
// Two users (A and B) prove that row-level security keeps their libraries apart.
// The same tests run everywhere on the database in the browser (./browser), which must answer alike.

import { parseSearch } from '@/lib/searchWords';
import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { QipuSupabaseClient } from '@/lib/supabase/client';
import type { Database } from '@/types/database';
import type { QipuData } from './repository';
import { createSupabaseData } from './supabase';
import { ConflictError, WrongPasswordError, type Annotation, type Item, type LibrarySnapshot } from './types';
import { createTestBrowserData } from './browser/testing';
import { BACKUP_FILE, backupFiles, emptySnapshot, nothingToRestore, parseBackup, restorePlan } from '@/lib/libraryBackup';

const URL_ = process.env.QIPU_PGRST_URL;
const SECRET = process.env.QIPU_JWT_SECRET ?? '';
// Created by the workflow before the tests run (see .github/workflows/check.yml).
const USER_A = '00000000-0000-0000-0000-00000000c0a1';
const USER_B = '00000000-0000-0000-0000-00000000c0b2';

const b64 = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
function jwtFor(sub: string): string {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ sub, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 });
  const sig = createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

function supabaseDataFor(userId: string): QipuData {
  // PostgREST answers at the root; Supabase serves it under /rest/v1.
  const rewrite: typeof fetch = (input, init) => fetch(String(input).replace('/rest/v1', ''), init);
  const client = createClient<Database>(URL_!, 'test-anon-key', {
    global: { headers: { Authorization: `Bearer ${jwtFor(userId)}` }, fetch: rewrite },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return createSupabaseData(client as unknown as QipuSupabaseClient, { userId });
}

const LAYERS = [
  ...(URL_ ? [{ name: 'Supabase data layer against a real database', dataFor: async (id: string) => supabaseDataFor(id), remote: true }] : []),
  { name: 'Data layer with the library in the browser', dataFor: createTestBrowserData, remote: false },
];

describe.each(LAYERS)('$name', ({ dataFor, remote }) => {
  let a: QipuData;
  let b: QipuData;

  beforeAll(async () => {
    a = await dataFor(USER_A);
    b = await dataFor(USER_B);
  });

  it('creates bibliography items with automatic, unique citekeys', async () => {
    const csl = { author: [{ family: 'Mauss', given: 'Marcel' }], issued: { 'date-parts': [[1925]] } };
    const first = await a.createItem({ kind: 'bibliography', type: 'article-journal', title: 'Essai sur le don', csl });
    const second = await a.createItem({ kind: 'bibliography', type: 'book', title: 'Sociologie et anthropologie', csl });
    expect(first.citekey).toBe('mauss1925');
    expect(second.citekey).toBe('mauss1925b');
    expect(first.year).toBe(1925);
    expect(first.creatorsText).toBe('Marcel Mauss');
  });

  it('keeps a note’s #tags and [[links]] in sync with its text', async () => {
    const note = await a.createItem({ kind: 'note', type: 'note', title: 'Don y ayni', body: 'Ver [[Essai sur le don]] #andes/ayni #feria' });
    const [tags, itemTags, links, items] = await Promise.all([a.listTags(), a.listItemTags(), a.listLinks(), a.listItems()]);
    const paths = itemTags.filter((r) => r.itemId === note.id).map((r) => tags.find((t) => t.id === r.tagId)!.path).sort();
    expect(paths).toEqual(['andes/ayni', 'feria']);
    const essai = items.find((i) => i.title === 'Essai sur le don')!;
    expect(links).toContainEqual({ fromItemId: note.id, toItemId: essai.id, origin: 'text' });

    const saved = await a.saveNote(note.id, { title: 'Don y ayni', body: 'Sin enlaces ahora #feria' }, note.revision);
    expect(saved.revision).toBe(note.revision + 1);
    expect((await a.listLinks()).some((l) => l.fromItemId === note.id)).toBe(false);
  });

  it('keeps the answers about author names, one per pair, for their owner only', async () => {
    const pair = { a: 'Mauss, M.', b: 'Mauss, Marcel' };
    await a.saveAuthorMatches([{ ...pair, same: true }], []);
    await a.saveAuthorMatches([{ ...pair, same: false }], []);
    expect(await a.listAuthorMatches()).toEqual([{ ...pair, same: false }]);
    expect(await b.listAuthorMatches()).toEqual([]);
    await a.saveAuthorMatches([], [pair]);
    expect(await a.listAuthorMatches()).toEqual([]);
  });

  it('refuses to overwrite a note changed elsewhere (two tabs)', async () => {
    const note = await a.createItem({ kind: 'note', type: 'note', title: 'Two tabs', body: 'v1' });
    await a.saveNote(note.id, { title: 'Two tabs', body: 'from tab 1' }, note.revision);
    await expect(a.saveNote(note.id, { title: 'Two tabs', body: 'from tab 2' }, note.revision)).rejects.toBeInstanceOf(ConflictError);
    expect((await a.getItem(note.id))!.body).toBe('from tab 1');
    expect((await a.listNoteVersions(note.id)).length).toBeGreaterThanOrEqual(1);
  });

  it('rewrites [[links]] when an item is renamed, and #tags when a tag is renamed', async () => {
    const target = await a.createItem({ kind: 'bibliography', type: 'book', title: 'Old title', csl: {} });
    const note = await a.createItem({ kind: 'note', type: 'note', title: 'Links here', body: 'See [[Old title|this]] #mercado/papa' });
    await a.renameItem(target.id, 'New title');
    expect((await a.getItem(note.id))!.body).toContain('[[New title|this]]');

    await a.renameTag('mercado', 'feria-dominical');
    const after = await a.getItem(note.id);
    expect(after!.body).toContain('#feria-dominical/papa');
    expect((await a.listTags()).map((t) => t.path)).toContain('feria-dominical/papa');
  });

  it('gives sources citekeys, links cited items and follows a new citekey', async () => {
    const source = await a.createItem({
      kind: 'source',
      type: 'interview',
      title: 'Entrevista con Doña R.',
      csl: { author: [{ literal: 'Doña R.' }], issued: { 'date-parts': [[2026, 3, 14]] } },
    });
    expect(source.citekey).toBe('donar2026');
    const note = await a.createItem({ kind: 'note', type: 'note', title: 'Citas', body: 'Ver [@mauss1925, p. 81] y @donar2026 [¶4].' });
    const mauss = (await a.listItems()).find((i) => i.citekey === 'mauss1925')!;
    const linked = (await a.listLinks()).filter((l) => l.fromItemId === note.id).map((l) => l.toItemId);
    expect(linked.sort()).toEqual([mauss.id, source.id].sort());

    await a.updateItem(source.id, { citekey: 'rosa2026' });
    expect((await a.getItem(note.id))!.body).toBe('Ver [@mauss1925, p. 81] y @rosa2026 [¶4].');
  });

  it('tags, projects (nested) and links on items', async () => {
    const item = await a.createItem({ kind: 'source', type: 'interview', title: 'Entrevista a Doña R.', csl: { issued: { 'date-parts': [[2026, 3]] } } });
    expect(item.datePrecision).toBe('month');
    await a.setItemTags(item.id, ['andes/feria', 'method']);
    await a.addTagToItems([item.id], 'to-revisit');
    const tags = await a.listTags();
    const own = (await a.listItemTags()).filter((r) => r.itemId === item.id).map((r) => tags.find((t) => t.id === r.tagId)!.path).sort();
    expect(own).toEqual(['andes/feria', 'method', 'to-revisit']);
    // Undoing a drop: the tag comes off again, from the item and from the end of a note.
    const draft = await a.createItem({ kind: 'note', type: 'note', title: 'Borrador', body: 'Texto.' });
    await a.addTagToItems([item.id, draft.id], 'dragged');
    await a.removeTagFromItems([item.id, draft.id], 'dragged');
    const dragged = (await a.listTags()).find((t) => t.path === 'dragged')!;
    expect((await a.listItemTags()).filter((r) => r.tagId === dragged.id)).toEqual([]);
    expect((await a.getItem(draft.id))!.body).toBe('Texto.');

    const thesis = await a.createProject({ name: 'Thesis' });
    const ch2 = await a.createProject({ name: 'Ch. 2', parentId: thesis.id });
    await a.setItemProjects(item.id, [ch2.id]);
    expect((await a.listItemProjects()).filter((r) => r.itemId === item.id)).toEqual([{ itemId: item.id, projectId: ch2.id }]);
    await a.addItemsToProject([item.id, draft.id], thesis.id);
    await a.removeItemsFromProject([draft.id], thesis.id);
    expect((await a.listItemProjects()).filter((r) => r.projectId === thesis.id).map((r) => r.itemId)).toEqual([item.id]);
    await a.deleteProject(thesis.id);
    expect((await a.listProjects()).find((p) => p.id === ch2.id)!.parentId).toBeNull();
  });

  it('annotations have only their own tags (no inheritance from the item)', async () => {
    const item = await a.createItem({ kind: 'bibliography', type: 'book', title: 'Argonauts', csl: {} });
    await a.setItemTags(item.id, ['exchange/kula']);
    const hl = await a.createAnnotation({
      itemId: item.id, kind: 'highlight', color: 1, page: 81,
      quote: { exact: 'The Kula is a form of exchange', prefix: '', suffix: '' }, text: 'The Kula is a form of exchange', locator: 'p. 81',
    });
    await a.setAnnotationTags(hl.id, ['circulation']);
    const tags = await a.listTags();
    const effective = (await a.listAnnotationTags()).filter((r) => r.annotationId === hl.id)
      .map((r) => tags.find((t) => t.id === r.tagId)!.path).sort();
    expect(effective).toEqual(['circulation']);
    await a.deleteAnnotation(hl.id);
    expect((await a.listAnnotations(item.id))).toHaveLength(0);
    await a.restoreAnnotation(hl.id);
    expect((await a.listAnnotations(item.id))).toHaveLength(1);
  });

  it('stores PDF text per page and finds it without accents', async () => {
    const pdf = await a.createItem({
      kind: 'bibliography', type: 'book', title: 'Reciprocidad e intercambio', csl: {},
      contentSource: 'drive_pdf', drive: { fileId: 'drive-test-1', fileName: 'x.pdf', fileSize: 1, sha256: null }, pageCount: 2,
    });
    await a.savePageTexts(pdf.id, ['Primera página', 'El ayni y la minga en Huancayo\u0000']);
    const hits = await a.searchPages(parseSearch('MINGA'));
    expect(hits).toContainEqual(expect.objectContaining({ itemId: pdf.id, page: 2 }));
    expect(hits.find((h) => h.itemId === pdf.id)!.snippet).toContain('⟦minga⟧');
    expect(hits.find((h) => h.itemId === pdf.id)!.pageCount).toBe(1);
    expect((await a.searchPages(parseSearch('"ayni y la" -kula'), [pdf.id])).map((h) => h.page)).toEqual([2]);
    expect(await a.searchPages(parseSearch('primer*'), [])).toEqual([]);
    expect((await a.searchPages(parseSearch('primer*; zzz'))).map((h) => h.page)).toEqual([1]);
    // The two steps on their own (migration 013).
    expect(await a.findPages(parseSearch('minga'), [pdf.id])).toEqual([{ itemId: pdf.id, page: 2, pageCount: 1 }]);
    const passages = await a.pagePassages(parseSearch('minga'), [{ itemId: pdf.id, page: 2 }, { itemId: pdf.id, page: 1 }]);
    expect(passages.map((p) => p.page)).toEqual([2]);
    expect(passages[0].snippet).toContain('⟦minga⟧');
  });

  it('trash, recently opened, profile and palette', async () => {
    const item = await a.createItem({ kind: 'note', type: 'note', title: 'To the trash', body: '' });
    await a.trashItems([item.id]);
    expect((await a.listItems()).some((i) => i.id === item.id)).toBe(false);
    expect((await a.listItems({ trash: true })).some((i) => i.id === item.id)).toBe(true);
    await a.restoreItems([item.id]);
    expect((await a.listItems()).some((i) => i.id === item.id)).toBe(true);

    await a.markOpened(item.id);
    expect((await a.listRecent(1))[0].itemId).toBe(item.id);

    const profile = await a.getProfile();
    expect(profile.palette).toHaveLength(5);
    await a.updatePalette(profile.palette.map((p, k) => ({ ...p, name: k === 0 ? 'Key argument' : p.name })));
    await a.addSourceType('Price list');
    const updated = await a.getProfile();
    expect(updated.palette[0].name).toBe('Key argument');
    expect(updated.sourceTypes).toContain('Price list');

    expect(profile.citationStyle).toBe('apa');
    await a.setCitationStyle('custom', '<style xmlns="http://purl.org/net/xbiblio/csl"/>');
    await a.setCitationStyle('modern-language-association');
    expect((await a.getProfile()).citationStyle).toBe('modern-language-association');
    expect(await a.getCustomStyle()).toContain('<style');
    await expect(a.setCitationStyle('Not a style!')).rejects.toThrow();
  });

  it.runIf(remote)('sends a comment, which only the admin password reads', async () => {
    await a.sendFeedback({ message: '  Love the reader  ', name: ' ', email: 'a@example.com' });
    // no password is set in the test database, so every password is wrong
    await expect(a.listFeedback('anything-at-all')).rejects.toBeInstanceOf(WrongPasswordError);
    await expect(b.deleteFeedback('anything-at-all', crypto.randomUUID())).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('user B sees and reaches nothing of user A', async () => {
    const aItems = await a.listItems();
    expect(aItems.length).toBeGreaterThan(0);
    expect(await b.listItems()).toHaveLength(0);
    expect(await b.getItem(aItems[0].id)).toBeNull();
    expect(await b.searchPages(parseSearch('minga'))).toHaveLength(0);
    expect(await b.listAnnotations()).toHaveLength(0);
    await expect(b.addLink(aItems[0].id, aItems[1].id)).rejects.toThrow();
    await b.trashItems([aItems[0].id]); // matches nothing under row-level security
    expect((await a.getItem(aItems[0].id))!.deletedAt).toBeNull();
  });

  it('backs up the whole library and restores what is missing, keeping ids', async () => {
    const snapshot = await a.librarySnapshot();
    expect(snapshot.items.length).toBeGreaterThan(3);
    const book = snapshot.items.find((i) => i.kind === 'bibliography')!;
    const noteLike = snapshot.items.find((i) => i.kind === 'note')!;
    const [bookId, noteId, annotationId, tagId, parentId, projectId] = Array.from({ length: 6 }, () => crypto.randomUUID());
    const at = '2026-01-02T03:04:05.000Z';
    const items: Item[] = [
      { ...book, id: bookId, title: 'Restored book', citekey: book.citekey, contentSource: 'none', drive: null, pageCount: null, hasTextLayer: null, deletedAt: null, createdAt: at, updatedAt: at },
      { ...noteLike, id: noteId, title: 'Restored note', body: 'Restored text', anchorItemId: bookId, deletedAt: null, createdAt: at, updatedAt: at },
    ];
    const annotation: Annotation = {
      id: annotationId, itemId: bookId, kind: 'highlight', color: 2, page: 3, position: null, quote: { exact: 'restored words', prefix: '', suffix: '' }, text: 'restored words',
      locator: 'p. 3', originalColor: null, pdfRef: null, deletedAt: null, createdAt: at, updatedAt: at,
    };
    const backup: LibrarySnapshot = {
      ...emptySnapshot(),
      items,
      annotations: [annotation],
      tags: [{ id: tagId, path: 'restored/tag', color: null }],
      itemTags: [{ itemId: bookId, tagId }],
      annotationTags: [{ annotationId, tagId }],
      projects: [
        { id: projectId, parentId, name: 'Restored chapter', description: null, color: '#a89b85', archived: false, createdAt: at, updatedAt: at },
        { id: parentId, parentId: null, name: 'Restored thesis', description: null, color: '#a89b85', archived: false, createdAt: at, updatedAt: at },
      ],
      itemProjects: [{ itemId: bookId, projectId }],
      links: [{ fromItemId: noteId, toItemId: bookId, origin: 'manual' }],
      noteAnnotations: [{ noteId, annotationId }],
    };
    const plan = restorePlan(backup, snapshot);
    expect(plan.records.items.map((i) => i.id)).toEqual([bookId, noteId]);
    expect(plan.records.items[0].citekey).not.toBe(book.citekey); // taken: a new one
    await a.restoreRecords(plan.records);

    const restored = (await a.getItem(bookId))!;
    expect(restored).toMatchObject({ title: 'Restored book', citekey: plan.records.items[0].citekey });
    expect(new Date(restored.createdAt).toISOString()).toBe(at); // its own date, not today
    expect((await a.getItem(noteId))!.anchorItemId).toBe(bookId);
    expect((await a.listAnnotations(bookId)).map((x) => x.text)).toEqual(['restored words']);
    expect(await a.listNoteAnnotations(noteId)).toEqual([annotationId]);
    expect(await a.listItemTags()).toContainEqual({ itemId: bookId, tagId });
    expect(await a.listAnnotationTags()).toContainEqual({ annotationId, tagId });
    expect((await a.listProjects()).find((p) => p.id === projectId)!.parentId).toBe(parentId);
    expect(await a.listLinks()).toContainEqual({ fromItemId: noteId, toItemId: bookId, origin: 'manual' });

    // Again: nothing to add. And the other user sees none of it.
    expect(nothingToRestore(restorePlan(backup, await a.librarySnapshot()))).toBe(true);
    expect(await b.getItem(bookId)).toBeNull();
  });

  // The way back if the browser-data trial fails (docs/browser-data-plan.md): its backup, restored here.
  it('restores a backup made with the library in the browser', async () => {
    const trial = await createTestBrowserData(USER_B);
    const work = await trial.createItem({ kind: 'bibliography', type: 'book', title: 'Trial: Marking time', csl: { author: [{ family: 'Rabinow' }], issued: { 'date-parts': [[2007]] } } });
    const note = await trial.createItem({ kind: 'note', type: 'note', title: 'Trial: nota', body: 'Ver [[Trial: Marking time]] #trial/ayni' });
    const project = await trial.createProject({ name: 'Trial project' });
    await trial.addItemsToProject([work.id], project.id);
    await trial.setItemTags(work.id, ['trial/teoría']);
    const file = backupFiles(await trial.librarySnapshot(), new Date()).find((f) => f.name === BACKUP_FILE.qipu)!;

    const plan = restorePlan(parseBackup(file.content as string).library, await b.librarySnapshot());
    await b.restoreRecords(plan.records);
    const back = await b.librarySnapshot();
    expect(back.items.find((i) => i.id === work.id)).toMatchObject({ title: 'Trial: Marking time', citekey: work.citekey, year: 2007, creatorsText: 'Rabinow' });
    const noteBack = back.items.find((i) => i.id === note.id)!;
    expect(noteBack.body).toBe(note.body);
    expect(Date.parse(noteBack.createdAt)).toBe(Date.parse(note.createdAt)); // the same moment (…Z or …+00:00)
    expect(back.itemProjects).toContainEqual({ itemId: work.id, projectId: project.id });
    expect(back.links).toContainEqual({ fromItemId: note.id, toItemId: work.id, origin: 'text' });
    const tagged = (id: string) => back.itemTags.filter((r) => r.itemId === id).map((r) => back.tags.find((t) => t.id === r.tagId)?.path);
    expect([tagged(work.id), tagged(note.id)]).toEqual([['trial/teoría'], ['trial/ayni']]);
  });
});
