// One library on every device (docs/browser-data-plan.md): how changes travel between a person's
// devices. How they are recorded and combined is apart (./changes.ts), so that something other than
// Drive could carry them later.
//
// Each device writes only its own two files and reads everyone's:
//   library   everything it knows, up to some change;
//   changes   what it changed since then.
// When the changes get long, the library is written again, and the changes that follow start from it.
// The list of files says up to which change each one goes, and the database which changes it has seen,
// so there is nothing else to remember: any file may be missing, repeated, broken or read twice.

import type { DeviceFile } from '../drive';
import { CHANGES_VERSION, type Changes, type DeviceNames, type Merged, type SyncState } from './protocol';

/** Where the devices' files are (Drive; in tests, made up). */
export interface SyncFolder {
  list(): Promise<DeviceFile[]>;
  read(id: string): Promise<string>;
  /** `id`: the file to write over; null: a new one. Gives null when that file is gone. */
  write(id: string | null, file: Omit<DeviceFile, 'id'>, content: string): Promise<DeviceFile | null>;
  /** Put this file's name and time on it, without writing its content again. */
  label(file: DeviceFile): Promise<void>;
  /** To Drive's trash. */
  remove(id: string): Promise<void>;
}

/** This device's library. */
export interface SyncLibrary {
  state(): Promise<SyncState>;
  changes(since: number | null): Promise<Changes>;
  merge(changes: Changes, names: DeviceNames): Promise<Merged>;
  /** Take a new number, so the others read this library again. */
  step(): Promise<void>;
}

export interface SyncOptions {
  /** False: only send (the person is typing). */
  receive: boolean;
  /** False: only receive (the notes' files of what is new are still on their way to Drive). */
  send?: boolean;
  /** Before another device's changes enter this library, which has things in it, for the first time (a backup). */
  beforeJoining?: () => Promise<void>;
  /** Another device has something new, which is about to be read. `name`: what it is called ('' when unknown). */
  onFound?: (name: string) => void;
  /** Before each combination (what is being written gets saved). False: not now, the person is typing. */
  beforeMerging?: () => Promise<boolean>;
  /** After each combination: what is on screen may be old, even if something fails later. */
  onMerged?: (merged: Merged) => void;
}

export interface SyncResult {
  /** Something came from another device. */
  changed: boolean;
  /** Notes changed on two devices, and the copy that holds the other text. */
  copies: Merged['copies'];
  /** Another device has a newer Qipu: this one must be updated (reload) to read it. */
  tooNew: boolean;
  /** Another device has changes that this one has not read yet. */
  waiting: boolean;
  /** Something was written for the others. */
  sent: boolean;
  /** This device's last change that is in Drive for the others. */
  sentTo: number;
  /** All the devices that share the library, this one included. */
  devices: KnownDevice[];
}

export interface KnownDevice {
  id: string;
  /** '' when it has not said. */
  name: string;
  last: Date | null;
  /** The one asking. */
  here: boolean;
}

/** That device left something in Drive that this one could not read, so its files can't go. */
export class DeviceNotReadError extends Error {
  constructor() {
    super('What that device left in Drive has not been read here yet.');
    this.name = 'DeviceNotReadError';
  }
}

/** Longer than this (in characters), the changes start again from a new copy of the library. */
export const CHANGES_LIMIT = 400_000;

/** After this long, a file that Drive does not list is not there. */
const LISTED_AFTER_MS = 60_000;

/** How often a device that only looks says that it is still in use. */
const SEEN_EVERY_MS = 60 * 60_000;

export interface Syncer {
  run(options: SyncOptions): Promise<SyncResult>;
  /**
   * Take a device out: its files go to Drive's trash. First this one writes its whole library again,
   * with what that device did, for those that had not read it yet. If it is used again, it comes back.
   */
  remove(device: string): Promise<void>;
}

/** `called`: this device’s name, given the names of the others, and the one in its files, if it left any. */
export function createSyncer(library: SyncLibrary, folder: SyncFolder, called: (others: string[], inFolder: string | null) => string = () => '', limit = CHANGES_LIMIT): Syncer {
  /** Files that could not be used as they are now (not read again until they change). */
  const unusable = new Map<string, 'broken' | 'tooNew'>();
  /** This device's files as just written: Drive may take a moment to list them. */
  const written = new Map<DeviceFile['part'], { file: DeviceFile; at: number }>();

  async function read(file: DeviceFile): Promise<Changes | 'broken' | 'tooNew'> {
    const mark = `${file.id}|${file.to}`;
    const known = unusable.get(mark);
    if (known) return known;
    const refuse = (why: 'broken' | 'tooNew') => {
      unusable.set(mark, why);
      return why;
    };
    const text = await folder.read(file.id);
    let c: Partial<Changes> | null;
    try {
      c = JSON.parse(text) as Partial<Changes> | null;
    } catch {
      return refuse('broken');
    }
    if (c?.format !== 'qipu-changes' || typeof c.version !== 'number') return refuse('broken');
    if (c.version > CHANGES_VERSION) return refuse('tooNew');
    if (!Array.isArray(c.rows) || c.device !== file.device || typeof c.to !== 'number' || typeof c.from !== 'number' || !c.seen) return refuse('broken');
    return c as Changes;
  }

  async function receive(files: DeviceFile[], options: SyncOptions, result: SyncResult): Promise<void> {
    const state = await library.state();
    const names = namesOf(files, state.device);
    let joined = state.empty || Object.keys(state.seen).length > 1;
    const devices = [...new Set(files.map((f) => f.device))].filter((d) => d !== state.device);
    const last = (device: string, part: DeviceFile['part']) =>
      files.filter((f) => f.device === device && f.part === part).reduce<DeviceFile | null>((a, b) => (a && a.to >= b.to ? a : b), null);

    for (const device of devices) {
      /** Combine one file; false when it could not be used. */
      const take = async (file: DeviceFile): Promise<boolean> => {
        const changes = await read(file);
        if (typeof changes === 'string') {
          if (changes === 'tooNew') result.tooNew = true;
          return false;
        }
        if (!joined) {
          await options.beforeJoining?.();
          joined = true;
        }
        if (options.beforeMerging && !(await options.beforeMerging())) {
          result.waiting = true;
          return false;
        }
        const merged = await library.merge(changes, names);
        options.onMerged?.(merged);
        result.changed ||= merged.changed;
        result.copies.push(...merged.copies);
        return !merged.needsAll;
      };
      const seen = async () => (await library.state()).seen[device] ?? 0;
      const [whole, recent] = [last(device, 'library'), last(device, 'changes')];
      const at = await seen();
      if (Math.max(whole?.to ?? 0, recent?.to ?? 0) <= at) continue;
      options.onFound?.(names[device] ?? '');
      // The recent changes are enough when they begin where this device had read to.
      const enough = recent && recent.since <= at && recent.to >= (whole?.to ?? 0);
      if (enough && (await take(recent))) continue;
      if (result.waiting) return;
      if (whole && whole.to > at) await take(whole);
      if (result.waiting) return;
      if (recent && recent.to > (await seen())) await take(recent);
      if (result.waiting) return;
    }
  }

  /** What each device is called: its newest file says it. */
  function namesOf(files: DeviceFile[], me: string): DeviceNames {
    const names: DeviceNames = {};
    for (const f of [...files].sort((a, b) => (a.last ?? 0) - (b.last ?? 0))) if (f.device !== me && f.name) names[f.device] = f.name;
    const mine = called(Object.values(names), files.find((f) => f.device === me && f.name)?.name ?? null);
    if (mine) names[me] = mine;
    return names;
  }

  /** This device's files: the ones listed, and the ones just written. */
  function ownFiles(files: DeviceFile[], device: string, part: DeviceFile['part']): DeviceFile | null {
    const w = written.get(part);
    const recent = w && Date.now() - w.at < LISTED_AFTER_MS ? [w.file] : [];
    return [...files.filter((f) => f.device === device && f.part === part), ...recent].reduce<DeviceFile | null>((a, b) => (a && a.to >= b.to ? a : b), null);
  }

  async function put(files: DeviceFile[], part: DeviceFile['part'], changes: Changes, content: string): Promise<void> {
    const { device } = changes;
    const file = { device, part, since: changes.from, to: changes.to, name: namesOf(files, device)[device], last: Date.now() };
    const there = ownFiles(files, device, part);
    const done = (there && (await folder.write(there.id, file, content))) ?? (await folder.write(null, file, content));
    if (done) written.set(part, { file: { ...file, id: done.id }, at: Date.now() });
  }

  async function putLibrary(files: DeviceFile[]): Promise<number> {
    const all = await library.changes(null);
    await put(files, 'library', all, JSON.stringify(all));
    return all.to;
  }

  /** Gives up to which change of this device Drive has everything. */
  async function send(files: DeviceFile[], result: SyncResult): Promise<number> {
    const { device, seen, empty } = await library.state();
    const [whole, recent] = [ownFiles(files, device, 'library'), ownFiles(files, device, 'changes')];
    // A library with nothing in it, and that never had anything, has nothing to tell.
    if (!whole && empty && Object.keys(seen).length === 1) return seen[device];
    const there = whole ? Math.max(whole.to, recent && recent.since <= whole.to ? recent.to : 0) : 0;
    if (whole && there >= seen[device]) return there;
    result.sent = true;
    if (whole) {
      const changes = await library.changes(whole.to);
      const content = JSON.stringify(changes);
      if (content.length <= limit) {
        await put(files, 'changes', changes, content);
        return changes.to;
      }
    }
    return putLibrary(files);
  }

  /** Its files keep this device's name, and more or less when it was last used. */
  async function label(files: DeviceFile[], device: string): Promise<void> {
    const name = namesOf(files, device)[device];
    // Only the ones in the folder now: this device may have been taken out from another one.
    const own = (['library', 'changes'] as const).flatMap((part) => ownFiles(files, device, part) ?? []).filter((f) => files.some((x) => x.id === f.id));
    const old = Date.now() - Math.max(0, ...own.map((f) => f.last ?? 0)) > SEEN_EVERY_MS;
    for (const file of own) {
      if (!(name && file.name !== name) && !(old && file.part === 'library')) continue;
      const labelled = { ...file, name, last: Date.now() };
      await folder.label(labelled);
      written.set(file.part, { file: labelled, at: Date.now() });
    }
  }

  function known(files: DeviceFile[], me: string): KnownDevice[] {
    const names = namesOf(files, me);
    return [...new Set([me, ...files.map((f) => f.device)])]
      .map((id) => {
        const last = Math.max(0, ...files.filter((f) => f.device === id).map((f) => f.last ?? 0));
        return { id, name: names[id] ?? '', last: id === me ? new Date() : last ? new Date(last) : null, here: id === me };
      })
      .sort((a, b) => Number(b.here) - Number(a.here) || Number(b.last ?? 0) - Number(a.last ?? 0));
  }

  return {
    async run(options) {
      const files = await folder.list();
      const { device } = await library.state();
      const result: SyncResult = { changed: false, copies: [], tooNew: false, waiting: false, sent: false, sentTo: 0, devices: known(files, device) };
      if (options.receive) await receive(files, options, result);
      if (options.send !== false) {
        result.sentTo = await send(files, result);
        await label(files, device);
      }
      return result;
    },

    async remove(gone) {
      const files = await folder.list();
      const { device, seen } = await library.state();
      const theirs = files.filter((f) => f.device === gone);
      if (gone === device || !theirs.length) return;
      if (theirs.some((f) => f.to > (seen[gone] ?? 0))) throw new DeviceNotReadError();
      await library.step();
      await putLibrary(files);
      for (const f of theirs) await folder.remove(f.id);
    },
  };
}
