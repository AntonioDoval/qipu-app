// One person's library on several devices: whatever each one does and in whatever order the changes
// travel, all end with the same library, and nothing written is lost.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restorePlan } from '@/lib/libraryBackup';
import type { AnnotationDraft, Item, QipuData } from '..';
import { linesWithin } from './changes';
import { createEngine } from './engine';
import type { Changes, Merged, Row } from './protocol';
import { createTestDevice, library, rows } from './testing';

type Device = Awaited<ReturnType<typeof createTestDevice>>;

const give = (d: Device, since: number | null = null) => structuredClone(d.engine.run({ type: 'changes', since }).data as Changes);
function take(d: Device, changes: Changes): Merged {
  const { data, error } = d.engine.run({ type: 'merge', changes: JSON.parse(JSON.stringify(changes)) });
  if (error) throw new Error(error.message);
  return data as Merged;
}
/** Everyone gives everything to everyone, twice: what one settles on the way reaches the rest. */
function meet(...devices: Device[]) {
  for (let round = 0; round < 3; round++) for (const from of devices) for (const to of devices) if (from !== to) take(to, give(from));
}

const book = (title: string, patch: object = {}) => ({ kind: 'bibliography', type: 'book', title, csl: { type: 'book', title, author: [{ family: 'Mauss', given: 'Marcel' }], issued: { 'date-parts': [[1925]] } }, ...patch }) as Parameters<QipuData['createItem']>[0];
const note = (title: string, body: string, anchorItemId: string | null = null) => ({ kind: 'note', type: 'note', title, body, anchorItemId }) as Parameters<QipuData['createItem']>[0];
const highlight = (itemId: string, text: string, patch: object = {}) => ({ itemId, kind: 'highlight', color: 1, page: 1, position: { rects: [] }, quote: { exact: text }, text, ...patch }) as unknown as AnnotationDraft;
const edit = async (d: Device, id: string, body: string) => {
  const n = (await d.data.getItem(id))!;
  return d.data.saveNote(id, { title: n.title, body }, n.revision);
};
const item = async (d: Device, id: string) => (await d.data.getItem(id)) as Item;

let clock = Date.parse('2027-01-01T10:00:00Z');
/** Later: each thing done takes some time. */
const tick = (ms = 1000) => vi.setSystemTime((clock += ms));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  tick();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function two(): Promise<[Device, Device]> {
  const computer = await createTestDevice();
  tick();
  return [computer, await createTestDevice()];
}

describe('combining two devices', () => {
  it('different things combine: a note there, a highlight with a tag here', async () => {
    const [computer, phone] = await two();
    const essai = await computer.data.createItem(book('Essai sur le don'));
    meet(computer, phone);
    expect((await item(phone, essai.id)).citekey).toBe(essai.citekey);
    const mark = await phone.data.createAnnotation(highlight(essai.id, 'le hau'));
    await phone.data.setAnnotationTags(mark.id, ['andes/ayni']);
    const n = await computer.data.createItem(note('Hau', 'See [@mauss1925] #exchange'));
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    expect((await computer.data.listAnnotations(essai.id)).map((a) => a.text)).toEqual(['le hau']);
    expect((await phone.data.listLinks()).map((l) => [l.fromItemId, l.toItemId])).toEqual([[n.id, essai.id]]);
  });

  it('a corrected year and a comment on the same text both stay; the same field keeps the later one', async () => {
    const [computer, phone] = await two();
    const a = await computer.data.createItem(book('A'));
    meet(computer, phone);
    tick();
    const [there, here] = [await item(phone, a.id), await item(computer, a.id)];
    await phone.data.updateItem(a.id, { csl: { ...there.csl, annote: 'Read again' } });
    await computer.data.updateItem(a.id, { csl: { ...here.csl, issued: { 'date-parts': [[1923]] } } });
    await phone.data.renameItem(a.id, 'From the phone');
    tick();
    await computer.data.renameItem(a.id, 'From the computer');
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    const now = await item(phone, a.id);
    expect([now.csl.annote, now.year, now.title]).toEqual(['Read again', 1923, 'From the computer']);
  });

  it('a note changed on both: the later text stays and the other is a copy, the same one everywhere', async () => {
    const [computer, phone] = await two();
    const n = await computer.data.createItem(note('Hau', 'One\nTwo'));
    meet(computer, phone);
    tick();
    await edit(computer, n.id, 'One, on the computer\nTwo');
    tick();
    await edit(phone, n.id, 'One, on the phone\nTwo #kula');
    const { copies } = take(computer, give(phone));
    expect(copies).toHaveLength(1);
    meet(phone, computer);
    expect(library(phone)).toEqual(library(computer));
    expect((await item(computer, n.id)).body).toBe('One, on the phone\nTwo #kula');
    const copy = await item(phone, copies[0].copyId);
    expect([copy.title, copy.body, copy.metadata.otherVersionOf]).toEqual(['Hau (2)', 'One, on the computer\nTwo', n.id]);
    expect((await phone.data.listItems()).length).toBe(2);
    // Going on writing makes no more copies.
    tick();
    await edit(computer, n.id, 'Three');
    meet(phone, computer);
    expect((await phone.data.listItems()).length).toBe(2);
    expect((await item(phone, n.id)).body).toBe('Three');
  });

  it('a canvas changed on both: each board is kept whole; its text, made from it, never makes a copy', async () => {
    const [computer, phone] = await two();
    const board = (text: string) => ({ canvas: { nodes: [{ id: 'n1', text }], edges: [] } });
    const c = await computer.data.createItem({ kind: 'note', type: 'canvas', title: 'Board', body: 'start', metadata: board('start') } as Parameters<QipuData['createItem']>[0]);
    meet(computer, phone);
    tick();
    await edit(computer, c.id, 'text made on the computer');
    tick();
    await edit(phone, c.id, 'text made on the phone');
    meet(computer, phone);
    expect((await phone.data.listItems()).length).toBe(1);
    await computer.data.updateItem(c.id, { metadata: board('computer') });
    await edit(computer, c.id, 'computer');
    tick();
    await phone.data.updateItem(c.id, { metadata: board('phone') });
    await edit(phone, c.id, 'phone');
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    const boards = (await computer.data.listItems()).map((i) => [i.title, i.body, (i.metadata.canvas as { nodes: { text: string }[] }).nodes[0].text]).sort();
    expect(boards).toEqual([['Board (2)', 'computer', 'computer'], ['Board', 'phone', 'phone']]);
  });

  it('no copy when the text that stays has all the lines of the other', async () => {
    const [computer, phone] = await two();
    const n = await computer.data.createItem(note('Hau', 'One\nTwo'));
    meet(computer, phone);
    await edit(phone, n.id, 'One\nTwo ');
    tick();
    await edit(computer, n.id, 'One\nTwo\nThree');
    meet(computer, phone);
    expect((await phone.data.listItems()).map((i) => i.body)).toEqual(['One\nTwo\nThree']);
    expect([linesWithin('a\n\nc', 'a\nb\nc'), linesWithin('c\na', 'a\nb\nc'), linesWithin('a\na', 'a')]).toEqual([true, false, false]);
  });

  it('what is deleted for good does not come back, unless the other device worked on it without knowing', async () => {
    const [computer, phone] = await two();
    const [gone, worked] = [await computer.data.createItem(book('Gone')), await computer.data.createItem(book('Worked on', { citekey: 'worked' }))];
    const old = await computer.data.createAnnotation(highlight(worked.id, 'old'));
    await computer.data.setItemTags(gone.id, ['x']);
    meet(computer, phone);
    tick();
    await phone.data.createAnnotation(highlight(worked.id, 'new'));
    await computer.data.trashItems([gone.id, worked.id]);
    await computer.data.emptyTrash();
    expect(await computer.data.listItems()).toEqual([]);
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    expect((await computer.data.listItems()).map((i) => i.title)).toEqual(['Worked on']);
    expect((await computer.data.listAnnotations()).map((a) => a.text).sort()).toEqual(['new', old.text]);
    // Now that both know, deleting it is final.
    await phone.data.trashItems([worked.id]);
    await phone.data.emptyTrash();
    meet(computer, phone);
    expect(rows(computer, 'items')).toEqual([]);
  });

  it('a tag or a project deleted on one stays if the other used it without knowing', async () => {
    const [computer, phone] = await two();
    const [a, b] = [await computer.data.createItem(book('A')), await computer.data.createItem(book('B'))];
    await computer.data.setItemTags(a.id, ['used', 'unused']);
    const [p, q] = [await computer.data.createProject({ name: 'P' }), await computer.data.createProject({ name: 'Q' })];
    const inside = await computer.data.createProject({ name: 'Inside Q', parentId: q.id });
    meet(computer, phone);
    tick();
    await phone.data.setItemTags(b.id, ['used']);
    await phone.data.setItemProjects(b.id, [p.id]);
    for (const tag of ['used', 'unused']) await computer.data.deleteTag(tag);
    for (const project of [p, q]) await computer.data.deleteProject(project.id);
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    expect((await computer.data.listTags()).map((t) => t.path)).toEqual(['used']);
    expect((await computer.data.listItemTags()).map((t) => t.itemId).sort()).toEqual([a.id, b.id].sort());
    expect((await phone.data.listProjects()).map((x) => [x.id, x.parentId]).sort()).toEqual([[p.id, null], [inside.id, null]].sort());
  });

  it('the same tag, and the same Drive file, added on both become one', async () => {
    const [computer, phone] = await two();
    const drive = { fileId: 'file-1', fileName: 'mauss.pdf', size: 10, sha256: null };
    const [a, b] = [await computer.data.createItem(book('A', { contentSource: 'drive_pdf', drive })), await phone.data.createItem(book('B', { contentSource: 'drive_pdf', drive }))];
    await computer.data.setItemTags(a.id, ['Andes']);
    await phone.data.setItemTags(b.id, ['andes', 'kula']);
    await phone.data.createAnnotation(highlight(b.id, 'from the phone', { pdfRef: 'r1' }));
    await computer.data.createAnnotation(highlight(a.id, 'from the PDF', { pdfRef: 'r1' }));
    await computer.data.createAnnotation(highlight(a.id, 'from the computer'));
    const n = await phone.data.createItem(note('Board', `{"card":"${b.id}"}`));
    const canvas = await phone.data.createItem({ kind: 'note', type: 'canvas', title: 'Canvas', body: '', metadata: { canvas: { nodes: [{ itemId: b.id }] } } } as Parameters<QipuData['createItem']>[0]);
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    const [one, ...rest] = (await phone.data.listItems()).filter((i) => i.kind !== 'note');
    expect(rest).toEqual([]);
    expect((await phone.data.listTags()).map((t) => t.path.toLowerCase()).sort()).toEqual(['andes', 'kula']);
    expect((await phone.data.listItemTags()).length).toBe(2);
    expect((await phone.data.listAnnotations(one.id)).length).toBe(2);
    expect((await item(computer, n.id)).body).toBe(`{"card":"${one.id}"}`);
    expect((await item(computer, canvas.id)).metadata.canvas).toEqual({ nodes: [{ itemId: one.id }] });
  });

  it('a citekey used twice: the first keeps it, and the notes follow the other', async () => {
    const [computer, phone] = await two();
    const a = await computer.data.createItem(book('Essai sur le don'));
    tick();
    const b = await phone.data.createItem(book('Sociologie et anthropologie'));
    const [na, nb] = [await computer.data.createItem(note('NA', 'As in [@mauss1925]')), await phone.data.createItem(note('NB', 'As in [@mauss1925, p. 3]'))];
    expect(a.citekey).toBe(b.citekey);
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    expect([(await item(phone, a.id)).citekey, (await item(phone, b.id)).citekey]).toEqual(['mauss1925', 'mauss1925b']);
    expect([(await item(phone, na.id)).body, (await item(computer, nb.id)).body]).toEqual(['As in [@mauss1925]', 'As in [@mauss1925b, p. 3]']);
    expect((await phone.data.listItems()).length).toBe(4); // no copies
  });

  it('two tags that swapped names, and projects moved one inside the other', async () => {
    const [computer, phone] = await two();
    const n = await computer.data.createItem(book('A'));
    await computer.data.setItemTags(n.id, ['one', 'two']);
    const [p, q] = [await computer.data.createProject({ name: 'P' }), await computer.data.createProject({ name: 'Q' })];
    meet(computer, phone);
    for (const [from, to] of [['one', 'x'], ['two', 'one'], ['x', 'two']]) await computer.data.renameTag(from, to);
    await computer.data.updateProject(p.id, { parentId: q.id });
    tick();
    await phone.data.updateProject(q.id, { parentId: p.id });
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    expect((await phone.data.listTags()).map((t) => t.path)).toEqual(['one', 'two']);
    const parents = Object.fromEntries((await phone.data.listProjects()).map((x) => [x.name, x.parentId]));
    expect(parents).toEqual({ P: q.id, Q: null }); // the later move is undone
  });

  it('settings: chosen colors win over the usual ones, and kinds of sources add up', async () => {
    const [computer, phone] = await two();
    await computer.data.addSourceType('Song');
    await phone.data.addSourceType('Letter');
    await computer.data.setCitationStyle('chicago-author-date');
    meet(computer, phone);
    for (const d of [computer, phone]) {
      const p = await d.data.getProfile();
      expect([p.sourceTypes, p.citationStyle]).toEqual([['Letter', 'Song'], 'chicago-author-date']);
    }
  });

  it('a backup restored on the phone does not undo what the computer changed since', async () => {
    const [computer, phone] = await two();
    const [a, n] = [await computer.data.createItem(book('Old title')), await computer.data.createItem(note('N', 'One'))];
    const backup = await computer.data.librarySnapshot();
    tick();
    await computer.data.renameItem(a.id, 'New title');
    await edit(computer, n.id, 'One\nTwo');
    tick();
    await phone.data.restoreRecords(restorePlan(backup, await phone.data.librarySnapshot()).records);
    meet(computer, phone);
    expect(library(phone)).toEqual(library(computer));
    expect((await phone.data.listItems()).map((i) => i.title).sort()).toEqual(['N', 'New title']);
    expect((await item(phone, n.id)).body).toBe('One\nTwo');
  });
});

describe('a library from before', () => {
  /** As if it had been made with the version before this one. */
  const forgetAll = (d: Device) => {
    d.db.exec('delete from sync_device; delete from sync_rows;');
    return createEngine(d.db, 'test-user');
  };

  it('combines what each device already had, by the date it was written', async () => {
    const [computer, phone] = await two();
    const [a, n] = [await computer.data.createItem(book('Old title')), await computer.data.createItem(note('N', 'One'))];
    await computer.data.setItemTags(a.id, ['x']);
    const backup = await computer.data.librarySnapshot();
    await phone.data.restoreRecords(restorePlan(backup, await phone.data.librarySnapshot()).records);
    tick();
    await computer.data.renameItem(a.id, 'New title');
    await phone.data.createAnnotation(highlight(a.id, 'hau'));
    tick();
    await edit(phone, n.id, 'One\nTwo');
    tick();
    const [c, p] = [{ ...computer, engine: forgetAll(computer) }, { ...phone, engine: forgetAll(phone) }];
    meet(c, p);
    expect(library(p)).toEqual(library(c));
    expect(rows(c, 'items').map((r) => [r.title, r.body]).sort()).toEqual([['N', 'One\nTwo'], ['New title', null]]);
    expect([rows(c, 'annotations').length, rows(c, 'item_tags').length]).toEqual([1, 1]);
  });
});

describe('what travels', () => {
  it('only what changed since, and only what others need', async () => {
    const [computer, phone] = await two();
    const a = await computer.data.createItem(book('A'));
    const first = give(computer);
    take(phone, first);
    tick();
    await computer.data.markOpened(a.id);
    await computer.data.updateItem(a.id, { pageCount: 9 });
    expect(give(computer, first.to).rows).toEqual([]);
    await computer.data.createAnnotation(highlight(a.id, 'hau'));
    const next = give(computer, first.to);
    expect(next.rows.map((r) => r.t)).toEqual(['items', 'annotations']);
    expect(take(phone, next)).toMatchObject({ needsAll: false, changed: true });
    expect(take(phone, next)).toMatchObject({ changed: false }); // the same again
    expect((await item(phone, a.id)).pageCount).toBeNull();
    expect((phone.engine.run({ type: 'unsaved' }).data as Row[])[0].since).toBeTruthy(); // its backup needs it
  });

  it('asks for the whole library when something in between is missing', async () => {
    const [computer, phone] = await two();
    await computer.data.createItem(book('A'));
    const { to } = give(computer);
    tick();
    await computer.data.createItem(book('B'));
    expect(take(phone, give(computer, to))).toMatchObject({ needsAll: true, changed: false });
    expect(await phone.data.listItems()).toEqual([]);
  });

  it('a tag on a text from a third device waits until that text arrives', async () => {
    const [computer, phone] = await two();
    const old = await createTestDevice();
    const a = await old.data.createItem(book('A'));
    take(computer, give(old));
    tick();
    await computer.data.setItemTags(a.id, ['x']);
    const tagged = give(computer);
    take(phone, { ...tagged, seen: { [tagged.device]: tagged.to }, rows: tagged.rows.filter((r) => r.t !== 'items') }); // its text got lost on the way
    expect(await phone.data.listItemTags()).toEqual([]);
    take(phone, give(old));
    expect((await phone.data.listItemTags()).length).toBe(1);
  });
});

// ── Anything, in any order ───────────────────────────────────────────────────
function dice(seed: number) {
  let s = seed;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: <T,>(list: T[]): T => list[Math.floor(next() * list.length)] };
}

async function life(seed: number, steps: number, deleting: boolean, watch?: (devices: Device[], what: string) => void) {
  const { next, pick } = dice(seed);
  clock = Date.parse('2027-01-01T10:00:00Z');
  vi.setSystemTime(clock);
  // Ids from the same dice, so that a seed always tells the same story.
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(next() * 16).toString(16)).join('');
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`);
  const devices = [await createTestDevice(), await createTestDevice(), await createTestDevice()];
  const skew = devices.map(() => Math.floor((next() - 0.5) * 7200_000)); // clocks up to an hour off
  const words: string[] = [];
  const marks: string[] = [];
  const post = devices.map(() => [] as Changes[]);
  const upTo = devices.map(() => 0);
  /** The last whole library each one gave: after it, only its changes (as the two files in Drive will be). */
  const whole: (Changes | null)[] = devices.map(() => null);
  let word = 0;
  const log: string[] = [];

  const act = async (i: number) => {
    const { data } = devices[i];
    const items = await data.listItems();
    const texts = items.filter((x) => x.kind !== 'note');
    const notes = items.filter((x) => x.kind === 'note');
    const projects = await data.listProjects();
    const tags = await data.listTags();
    const say = () => { const w = `w${++word}x`; words.push(w); return w; };
    const what = pick(['book', 'note', 'canvas', 'board', 'board', 'edit', 'edit', 'edit', 'title', 'comment', 'mark', 'mark', 'tag', 'untag', 'project', 'move', 'in', 'trash', 'untrash', 'color', 'key', 'renameTag', 'link', ...(deleting ? ['empty', 'deleteTag', 'deleteProject', 'unmark'] : [])]);
    log.push(`${i} ${what}`);
    if (what === 'book') await data.createItem(book(pick(['Don', 'Kula', 'Hau']), next() < 0.4 ? { contentSource: 'drive_pdf', drive: { fileId: pick(['f1', 'f2', 'f3']), fileName: 'x.pdf', size: 1, sha256: null } } : {})).catch((e) => { if (e.cause?.code !== '23505' && !/UNIQUE/.test(e.message)) throw e; });
    if (what === 'note') await data.createItem(note(pick(['A', 'B', 'C']), `${say()} #${pick(['x', 'y', 'z'])}\nmiddle\n[@${pick(['mauss1925', 'mauss1925b'])}]`, texts.length && next() < 0.4 ? pick(texts).id : null));
    const boards = notes.filter((x) => x.type === 'canvas');
    if (what === 'canvas') await data.createItem({ ...note('Board', ''), type: 'canvas', metadata: { canvas: [say()] } } as Parameters<QipuData['createItem']>[0]);
    if (what === 'board' && boards.length) {
      const b = pick(boards);
      await data.updateItem(b.id, { metadata: { ...b.metadata, canvas: [...(b.metadata.canvas as string[]), say(), ...(texts.length ? [pick(texts).id] : [])] } });
    }
    const written = notes.filter((x) => x.type === 'note');
    if (what === 'edit' && written.length) {
      const n = pick(written);
      const lines = (n.body ?? '').split('\n');
      // Write above, below, or in the middle of a line; now and then the words of before are kept.
      const at = Math.floor(next() * lines.length);
      if (next() < 0.5) lines.splice(at, 0, say());
      else lines[at] = `${lines[at]} ${say()}`;
      await data.saveNote(n.id, { title: n.title, body: lines.join('\n') }, n.revision);
    }
    if (what === 'title' && items.length) await data.renameItem(pick(items).id, pick(['T1', 'T2', 'T3']));
    if (what === 'comment' && texts.length) { const t = pick(texts); await data.updateItem(t.id, { csl: { ...t.csl, annote: `c${++word}` } }); }
    if (what === 'key' && texts.length) await data.updateItem(pick(texts).id, { citekey: pick(['k1', 'k2']) }).catch((e) => { if (!/UNIQUE/.test(e.message + String(e.cause?.message))) throw e; });
    if (what === 'mark' && texts.length) marks.push((await data.createAnnotation(highlight(pick(texts).id, `m${++word}`))).id);
    if (what === 'unmark') { const list = await data.listAnnotations(); if (list.length) await data.deleteAnnotation(pick(list).id); }
    if (what === 'color') { const list = await data.listAnnotations(); if (list.length) await data.updateAnnotation(pick(list).id, { color: pick([1, 2, 3]) as 1 }); }
    if (what === 'tag' && texts.length) await data.setItemTags(pick(texts).id, [pick(['x', 'Y', 'z']), pick(['y', 'v'])]);
    if (what === 'untag' && texts.length) await data.setItemTags(pick(texts).id, []);
    if (what === 'renameTag' && tags.length) await data.renameTag(pick(tags).path, pick(['x', 'y', 'q'])).catch((e) => { if (!/already exists/.test(e.message)) throw e; });
    if (what === 'deleteTag' && tags.length) await data.deleteTag(pick(tags).path);
    if (what === 'project') await data.createProject({ name: `P${word}`, parentId: projects.length && next() < 0.5 ? pick(projects).id : null });
    if (what === 'move' && projects.length > 1) await data.updateProject(pick(projects).id, { parentId: pick(projects).id }).catch((e) => { if (!/inside itself/.test(e.message + String(e.cause?.message))) throw e; });
    if (what === 'deleteProject' && projects.length) await data.deleteProject(pick(projects).id);
    if (what === 'in' && projects.length && items.length) await data.setItemProjects(pick(items).id, [pick(projects).id]);
    if (what === 'link' && items.length > 1) { const [a, b] = [pick(items).id, pick(items).id]; if (a !== b) await data.addLink(a, b); }
    if (what === 'trash' && items.length && next() < 0.5) await data.trashItems([pick(items).id]);
    if (what === 'untrash') { const bin = await data.listItems({ trash: true }); if (bin.length) await data.restoreItems([pick(bin).id]); }
    if (what === 'empty') devices[i].engine.run({ type: 'table', table: 'items', op: 'delete', filters: [{ column: 'deleted_at', op: 'not-null' }], columns: null });
  };

  for (let step = 0; step < steps; step++) {
    const i = Math.floor(next() * devices.length);
    clock += 1000;
    vi.setSystemTime(clock + skew[i]);
    const dice1 = next();
    if (dice1 < 0.65) {
      await act(i);
      watch?.(devices, log.at(-1)!);
    }
    else if (dice1 < 0.8) {
      // Sends its changes since the last time, or everything.
      const all = next() < 0.3;
      const parcel = give(devices[i], all ? null : upTo[i]);
      if (next() < 0.5) upTo[i] = parcel.to;
      if (all) whole[i] = parcel;
      post.forEach((box, j) => j !== i && box.push(parcel));
      watch?.(devices, `${i} gives ${parcel.from}-${parcel.to} (${parcel.rows.length})`);
    } else if (post[i].length) {
      // Reads any of what arrived, in any order, sometimes twice.
      const parcel = pick(post[i]);
      if (next() < 0.7) post[i].splice(post[i].indexOf(parcel), 1);
      const got = take(devices[i], parcel);
      watch?.(devices, `${i} takes ${parcel.device} ${parcel.from}-${parcel.to} ${JSON.stringify(got)}`);
    }
  }
  const reads = (to: Device, i: number) => {
    const all = (whole[i] ??= give(devices[i]));
    const recent = give(devices[i], all.to);
    const first = take(to, recent);
    if (!first.needsAll) return first.changed;
    const a = take(to, all).changed;
    return take(to, recent).changed || a;
  };
  let rounds = 0;
  for (; rounds < 12; rounds++) {
    let changed = false;
    for (const [i, from] of devices.entries()) {
      for (const to of devices) {
        if (from === to) continue;
        clock += 1000;
        vi.setSystemTime(clock);
        changed = reads(to, i) || changed;
        watch?.(devices, `end: ${i} to ${devices.indexOf(to)}`);
      }
    }
    if (!changed) break;
  }
  return { devices, written: words, marks, rounds, log };
}

describe('three devices, anything in any order', () => {
  const STEPS = Number(process.env.QIPU_STEPS ?? 80);
  const seeds = Array.from({ length: Number(process.env.QIPU_SEEDS ?? 12) }, (_, i) => i + 1 + Number(process.env.QIPU_FROM ?? 0));

  it('without deleting: the same library, and every word and highlight is there', async () => {
    for (const seed of seeds) {
      const { devices, written, marks, rounds } = await life(seed, STEPS, false);
      const [a, b, c] = devices.map(library);
      expect(b, `seed ${seed}`).toEqual(a);
      expect(c, `seed ${seed}`).toEqual(a);
      expect(rounds, `seed ${seed}`).toBeLessThan(8);
      const all = rows(devices[0], 'items').map((r) => `${r.body} ${JSON.stringify(r.metadata)}`).join('\n');
      expect(written.filter((w) => !all.includes(w)), `seed ${seed}`).toEqual([]);
      const there = new Set(rows(devices[0], 'annotations').map((r) => r.id));
      expect(marks.filter((m) => !there.has(m)), `seed ${seed}`).toEqual([]);
    }
  }, 60_000);

  it('deleting too: the same library', async () => {
    for (const seed of seeds) {
      const { devices, rounds } = await life(seed + 1000, STEPS, true);
      const [a, b, c] = devices.map(library);
      expect(b, `seed ${seed}`).toEqual(a);
      expect(c, `seed ${seed}`).toEqual(a);
      expect(rounds, `seed ${seed}`).toBeLessThan(8);
      for (const d of devices) expect(rows(d, 'tags').every((t) => t.path_key === (t.path as string).toLowerCase())).toBe(true);
    }
  }, 60_000);
});
