// How changes travel between a person's devices, with a made-up Drive: whatever goes wrong on the
// way (interruptions, files removed or broken, old lists), all end with the same library.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceFile } from '../drive';
import { cleanDeviceName, deviceFileName, deviceKind, firstDeviceName } from './driveFolder';
import { CHANGES_VERSION, type Changes, type DeviceNames, type Merged, type SyncState } from './protocol';
import { createSyncer, type SyncFolder, type SyncOptions } from './sync';
import { createTestDevice, library } from './testing';

type Stored = DeviceFile & { content: string };

/** Drive, as Qipu uses it for this. `fail` decides which writes don't arrive; `late`: new files not listed yet. */
function drive() {
  const files = new Map<string, Stored>();
  const log: string[] = [];
  const late = new Set<string>();
  let n = 0;
  const d = {
    files,
    log,
    late,
    fail: (what: string): boolean => what === '',
    of: (device: string, part: DeviceFile['part']) => [...files.values()].find((f) => f.device === device && f.part === part),
  };
  const check = (what: string) => {
    if (d.fail(what)) throw new Error('offline');
    log.push(what);
  };
  const folder: SyncFolder = {
    async list() {
      check('list');
      return [...files.values()].filter((f) => !late.has(f.id)).map((f) => ({ ...f, content: undefined }));
    },
    async read(id) {
      check('read');
      return files.get(id)!.content;
    },
    async write(id, file, content) {
      if (id && !files.has(id)) return null;
      check(`write ${file.part}`);
      const stored = { ...file, id: id ?? `f${++n}`, content };
      files.set(stored.id, stored);
      if (d.fail('answer')) throw new Error('it was written, but the answer was lost');
      return { ...file, id: stored.id };
    },
    async label(file) {
      check('label');
      const there = files.get(file.id);
      if (there) files.set(file.id, { ...there, name: file.name, last: file.last });
    },
    async remove(id) {
      check('remove');
      files.delete(id);
    },
  };
  return Object.assign(d, { folder });
}

type Drive = ReturnType<typeof drive>;
async function device(d: Drive, limit?: number, called = '') {
  const it = await createTestDevice();
  const ask = <T,>(request: Parameters<typeof it.engine.run>[0]): T => {
    const { data, error } = it.engine.run(structuredClone(request));
    if (error) throw new Error(error.message);
    return structuredClone(data) as T;
  };
  const state = () => ask<SyncState>({ type: 'syncState' });
  const lib = {
    state: async () => state(),
    changes: async (since: number | null) => ask<Changes>({ type: 'changes', since }),
    merge: async (changes: Changes, names: DeviceNames) => ask<Merged>({ type: 'merge', changes, names }),
    step: async () => void ask({ type: 'syncStep' }),
  };
  const me = { called };
  const syncer = createSyncer(lib, d.folder, () => me.called, limit);
  return { ...it, name: state().device, state, sync: (options: Partial<SyncOptions> = {}) => syncer.run({ receive: true, ...options }), remove: (id: string) => syncer.remove(id), me };
}

const note = (title: string, body: string) => ({ kind: 'note', type: 'note', title, body }) as const;
type Device = Awaited<ReturnType<typeof device>>;
const write = (on: Device, title: string, body = 'text') => on.data.createItem(note(title, body));
const titles = async (on: Device) => (await on.data.listItems()).map((i) => i.title).sort();
const reads = (d: Drive) => d.log.filter((l) => l === 'read').length;

let clock = Date.parse('2027-01-01T10:00:00Z');
const tick = (ms = 1000) => vi.setSystemTime((clock += ms));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  tick();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sending and receiving', () => {
  it('a new device takes the whole library; then only what is new travels, both ways', async () => {
    const d = drive();
    const computer = await device(d);
    await write(computer, 'Hau');
    expect(await computer.sync()).toMatchObject({ sent: true, changed: false });
    tick();
    const phone = await device(d);
    expect(await phone.sync()).toMatchObject({ changed: true });
    expect(library(phone)).toEqual(library(computer));
    await write(phone, 'Mana');
    await phone.sync();
    d.log.length = 0;
    expect(await computer.sync()).toMatchObject({ changed: true });
    tick();
    await write(computer, 'Kula');
    await computer.sync();
    await phone.sync();
    expect(await titles(phone)).toEqual(['Hau', 'Kula', 'Mana']);
    expect(library(phone)).toEqual(library(computer));
    // The computer's library was not sent again, only its changes.
    expect(d.log).not.toContain('write library');
    expect((JSON.parse(d.of(computer.name, 'changes')!.content) as Changes).rows.length).toBeLessThan(6);
  });

  it('with nothing new, one look at the list and nothing else, however many times', async () => {
    const d = drive();
    const [computer, phone] = [await device(d), await device(d)];
    await write(computer, 'Hau');
    for (let i = 0; i < 3; i++) for (const x of [computer, phone]) { tick(); await x.sync(); }
    d.log.length = 0;
    for (let i = 0; i < 3; i++) for (const x of [computer, phone]) { tick(); await x.sync(); }
    expect(d.log).toEqual(Array(6).fill('list'));
  });

  it('an empty new browser leaves nothing in Drive', async () => {
    const d = drive();
    await (await device(d)).sync();
    expect(d.files.size).toBe(0);
  });

  it('when the changes get long, the library is written again and the changes start from it', async () => {
    const d = drive();
    const [computer, phone] = [await device(d, 3000), await device(d, 3000)];
    await write(computer, 'Start');
    await computer.sync();
    await phone.sync();
    for (let i = 0; i < 12; i++) {
      tick();
      await write(computer, `Note ${i}`, 'x'.repeat(400));
      await computer.sync();
      if (i % 5 === 0) await phone.sync();
      expect(d.of(computer.name, 'changes')?.content.length ?? 0).toBeLessThan(3000);
    }
    expect(d.log.filter((l) => l === 'write library').length).toBeGreaterThan(1);
    await phone.sync();
    expect(library(phone)).toEqual(library(computer));
    // A device that arrives now, with an old changes file next to a newer library.
    const tablet = await device(d);
    await tablet.sync();
    expect(library(tablet)).toEqual(library(computer));
  });

  it('a backup is made before two libraries with something in them join, once, and nothing joins if it fails', async () => {
    const d = drive();
    const [computer, phone] = [await device(d), await device(d)];
    await write(computer, 'Hau');
    await write(phone, 'Mana');
    await computer.sync();
    const beforeJoining = vi.fn(async () => { throw new Error('offline'); });
    await expect(phone.sync({ beforeJoining })).rejects.toThrow('offline');
    expect(await titles(phone)).toEqual(['Mana']);
    beforeJoining.mockResolvedValue(undefined as never);
    await phone.sync({ beforeJoining });
    tick();
    await write(computer, 'Kula');
    await computer.sync();
    await phone.sync({ beforeJoining });
    expect(beforeJoining).toHaveBeenCalledTimes(2);
    expect(await titles(phone)).toEqual(['Hau', 'Kula', 'Mana']);
    // An empty library needs none.
    const empty = await device(d);
    const none = vi.fn();
    await empty.sync({ beforeJoining: none });
    expect(none).not.toHaveBeenCalled();
  });

  it('while the person types, it sends and leaves the rest for later', async () => {
    const d = drive();
    const [computer, phone] = [await device(d), await device(d)];
    await write(phone, 'Mana');
    await phone.sync();
    await write(computer, 'Hau');
    expect(await computer.sync({ beforeMerging: async () => false })).toMatchObject({ waiting: true, changed: false, sent: true });
    expect(await titles(computer)).toEqual(['Hau']);
    expect(await computer.sync({ receive: false })).toMatchObject({ changed: false });
    expect(await computer.sync({ beforeMerging: async () => true })).toMatchObject({ waiting: false, changed: true });
    expect(await titles(computer)).toEqual(['Hau', 'Mana']);
  });

  it('says which notes were changed on both', async () => {
    const d = drive();
    const [computer, phone] = [await device(d), await device(d)];
    const n = await write(computer, 'Hau', 'start');
    await computer.sync();
    await phone.sync();
    for (const [x, body] of [[computer, 'from the computer'], [phone, 'from the phone']] as const) {
      tick();
      await x.data.saveNote(n.id, { title: 'Hau', body }, (await x.data.getItem(n.id))!.revision);
    }
    await computer.sync();
    const { copies } = await phone.sync();
    expect(copies.map((c) => c.noteId)).toEqual([n.id]);
    await computer.sync();
    expect(await titles(computer)).toEqual(['Hau', 'Hau (2)']);
    expect(library(phone)).toEqual(library(computer));
  });
});

describe('the devices', () => {
  it('each has its name and when it last synced; one that only looks says so once an hour', async () => {
    const d = drive();
    const [computer, phone] = [await device(d, undefined, 'Mac'), await device(d, undefined, 'iPhone')];
    await write(computer, 'Hau');
    await computer.sync();
    tick();
    await phone.sync();
    const at = clock;
    tick(60_000);
    await computer.sync();
    d.log.length = 0;
    const { devices } = await computer.sync();
    expect(devices.map((x) => [x.name, x.here, x.last?.getTime()])).toEqual([['Mac', true, clock], ['iPhone', false, at]]);
    expect(d.log).toEqual(['list']);
    tick(2 * 3600_000);
    await computer.sync();
    await computer.sync();
    expect(d.log).toEqual(['list', 'list', 'label', 'list']);
    // A new name: on its files, whose content stays.
    computer.me.called = 'Office';
    await computer.sync();
    expect((await phone.sync()).devices.map((x) => x.name)).toEqual(['iPhone', 'Office']);
    expect(d.log).not.toContain('write library');
  });

  it('the other text of a note takes the name of the device it was written on, the same everywhere', async () => {
    const d = drive();
    const [computer, phone, tablet] = [await device(d, undefined, 'Mac'), await device(d, undefined, 'iPhone'), await device(d)];
    const n = await write(computer, 'Hau', 'start');
    await computer.sync();
    await phone.sync();
    const edit = async (x: Device, body: string) => {
      tick();
      await x.data.saveNote(n.id, { title: 'Hau', body }, (await x.data.getItem(n.id))!.revision);
    };
    await edit(phone, 'from the phone');
    await edit(computer, 'from the computer');
    const found = vi.fn();
    await phone.sync();
    await computer.sync({ onFound: found });
    expect(found).toHaveBeenCalledWith('iPhone');
    for (const x of [phone, tablet, computer]) await x.sync();
    expect(await titles(phone)).toEqual(['Hau', 'Hau (iPhone)']);
    const copy = (await tablet.data.listItems()).find((i) => i.title === 'Hau (iPhone)')!;
    expect([copy.body, copy.metadata.otherVersionOf, copy.metadata.otherVersionFrom]).toEqual(['from the phone', n.id, 'iPhone']);
    for (const x of [phone, tablet]) expect(library(x)).toEqual(library(computer));
  });

  it('removing one: what it did stays, also for a device that had not read it; if it is used again, it is back', async () => {
    const d = drive();
    const [computer, phone, old] = [await device(d, undefined, 'Mac'), await device(d, undefined, 'iPhone'), await device(d, undefined, 'Old')];
    await write(computer, 'Hau');
    for (const x of [computer, phone, old]) await x.sync();
    tick();
    await write(old, 'Mana');
    await old.sync();
    await expect(computer.remove(old.name)).rejects.toThrow('has not been read');
    expect(d.of(old.name, 'library')).toBeDefined();
    await computer.sync();
    tick();
    await computer.remove(old.name);
    expect([...d.files.values()].some((f) => f.device === old.name)).toBe(false);
    expect(await titles(phone)).toEqual(['Hau']);
    await phone.sync();
    expect(await titles(phone)).toEqual(['Hau', 'Mana']);
    expect((await phone.sync()).devices.map((x) => x.name).sort()).toEqual(['Mac', 'iPhone']);
    // Still open somewhere, under another name: it doesn't touch what was thrown away.
    old.me.called = 'Attic';
    d.log.length = 0;
    await old.sync();
    expect(d.log.filter((l) => !/list|read/.test(String(l)))).toEqual([]);
    // Used again a week later, with something new in it.
    tick(7 * 24 * 3600_000);
    await write(old, 'Kula');
    for (const x of [old, computer, phone, old]) await x.sync();
    expect((await phone.sync()).devices).toHaveLength(3);
    for (const x of [phone, old]) expect(library(x)).toEqual(library(computer));
    expect(await titles(old)).toEqual(['Hau', 'Kula', 'Mana']);
  });

  it('says up to where Drive has what was done here', async () => {
    const d = drive();
    const computer = await device(d);
    await write(computer, 'Hau');
    const mine = () => computer.state().seen[computer.name];
    expect((await computer.sync({ send: false })).sentTo).toBeLessThan(mine());
    expect((await computer.sync()).sentTo).toBe(mine());
    tick();
    await write(computer, 'Mana');
    expect((await computer.sync()).sentTo).toBe(mine());
    expect((await computer.sync()).sentTo).toBe(mine());
  });

  it('names fit in a Drive label and in a link to the note', () => {
    expect(cleanDeviceName('  Mi [compu] | (casa)\n #1 ')).toBe('Mi compu casa 1');
    expect(new TextEncoder().encode(cleanDeviceName('é'.repeat(200))).length).toBeLessThanOrEqual(60);
    expect(cleanDeviceName(' [] ')).toBe('');
    expect([firstDeviceName('Mac', []), firstDeviceName('Mac', ['Mac', 'Mac 2'])]).toEqual(['Mac', 'Mac 3']);
  });
});

describe('when something goes wrong', () => {
  it('files of a newer Qipu, or broken, are left alone, read once, and do not stop the rest', async () => {
    const d = drive();
    const [computer, phone, tablet] = [await device(d), await device(d), await device(d)];
    for (const [x, t] of [[phone, 'Mana'], [tablet, 'Kula']] as const) { await write(x, t); await x.sync({ receive: false }); }
    const file = d.of(phone.name, 'library')!;
    const good = file.content;
    d.files.set(file.id, { ...file, content: JSON.stringify({ ...JSON.parse(good), version: CHANGES_VERSION + 1 }) });
    expect(await computer.sync()).toMatchObject({ tooNew: true, changed: true });
    expect(await titles(computer)).toEqual(['Kula']);
    const before = reads(d);
    expect(await computer.sync()).toMatchObject({ tooNew: true, changed: false });
    expect(reads(d)).toBe(before);
    for (const content of ['{"format":"qipu-cha', 'null', '{}', JSON.stringify({ ...JSON.parse(good), device: 'other' })]) {
      d.files.set(file.id, { ...file, to: file.to + 1, content });
      const other = await device(d);
      expect(await other.sync()).toMatchObject({ tooNew: false, changed: true });
      expect(await titles(other)).toEqual(['Kula']);
    }
    // Written again by its own device, everything arrives.
    d.files.delete(file.id);
    tick(120_000);
    await phone.sync({ receive: false });
    await computer.sync();
    expect(await titles(computer)).toEqual(['Kula', 'Mana']);
  });

  it('files removed from Drive are written again, whole', async () => {
    const d = drive();
    const computer = await device(d);
    await write(computer, 'Hau');
    await computer.sync();
    tick();
    await write(computer, 'Mana');
    await computer.sync();
    d.files.clear();
    tick(120_000);
    await computer.sync();
    const phone = await device(d);
    await phone.sync();
    expect(library(phone)).toEqual(library(computer));
    // Also right after writing them, when Qipu still counts on them.
    d.files.clear();
    tick();
    await write(computer, 'Kula');
    await computer.sync();
    tick(120_000);
    await computer.sync();
    const tablet = await device(d);
    await tablet.sync();
    expect(await titles(tablet)).toEqual(['Hau', 'Kula', 'Mana']);
  });

  it('a file that Drive does not list yet is not made twice', async () => {
    const d = drive();
    const computer = await device(d);
    await write(computer, 'Hau');
    await computer.sync();
    for (const id of d.files.keys()) d.late.add(id);
    tick();
    await write(computer, 'Mana');
    await computer.sync();
    expect([...d.files.values()].map((f) => f.part)).toEqual(['library', 'changes']);
  });

  it.each(Array.from({ length: Number(process.env.QIPU_SEEDS ?? 12) }, (_, i) => i + 1 + Number(process.env.QIPU_FROM ?? 0)))('any order, with interruptions and removed files: the same library everywhere (%i)', async (seed) => {
    let state = seed * 7919;
    const random = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const d = drive();
    const devices = [await device(d, 2500, 'Mac'), await device(d, 2500, 'iPhone'), await device(d, 2500)];
    let word = 0;
    const words: string[] = [];
    d.fail = () => random() < 0.15;
    for (let i = 0; i < 60; i++) {
      tick(Math.floor(random() * 40_000));
      const x = pick(devices);
      const what = pick(['write', 'edit', 'sync', 'sync', 'sync', 'lose'] as const);
      const said = `w${++word}x`;
      if (what === 'write') { words.push(said); await write(x, `Note ${word}`, said); }
      const notes = await x.data.listItems();
      if (what === 'edit' && notes.length) {
        const n = pick(notes);
        words.push(said);
        await x.data.saveNote(n.id, { title: n.title, body: `${n.body}\n${said}` }, n.revision);
      }
      if (what === 'sync') await x.sync({ receive: random() < 0.8 }).catch(() => undefined);
      if (what === 'lose' && random() < 0.3 && d.files.size) d.files.delete(pick([...d.files.keys()]));
    }
    d.fail = () => false;
    for (let round = 0; round < 5; round++) for (const x of devices) { tick(61_000); await x.sync(); }
    for (const x of devices) expect(library(x)).toEqual(library(devices[0]));
    const all = (await devices[0].data.listItems()).map((i) => i.body).join('\n');
    expect(words.filter((w) => !all.includes(w))).toEqual([]);
    // And then all is quiet.
    d.log.length = 0;
    for (const x of devices) await x.sync();
    expect(d.log).toEqual(['list', 'list', 'list']);
  });
});

it('names the files so that a person can tell the devices apart', () => {
  expect(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)')).toBe('iPhone');
  expect(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('iPad');
  expect(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Mac');
  expect(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows');
  expect(deviceKind('Mozilla/5.0 (Linux; Android 16; Pixel 9)')).toBe('Android');
  expect(deviceFileName({ device: '3f2a77aa-1', part: 'changes', name: 'Mac' })).toBe('Mac 3f2a – changes.json');
});
