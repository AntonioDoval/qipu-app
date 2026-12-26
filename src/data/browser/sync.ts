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
import { CHANGES_VERSION, type Changes, type Merged, type SyncState } from './protocol';

/** Where the devices' files are (Drive; in tests, made up). */
export interface SyncFolder {
  list(): Promise<DeviceFile[]>;
  read(id: string): Promise<string>;
  /** `id`: the file to write over; null: a new one. Gives null when that file is gone. */
  write(id: string | null, file: Omit<DeviceFile, 'id'>, content: string): Promise<DeviceFile | null>;
}

/** This device's library. */
export interface SyncLibrary {
  state(): Promise<SyncState>;
  changes(since: number | null): Promise<Changes>;
  merge(changes: Changes): Promise<Merged>;
}

export interface SyncOptions {
  /** False: only send (the person is typing). */
  receive: boolean;
  /** False: only receive (the notes' files of what is new are still on their way to Drive). */
  send?: boolean;
  /** Before another device's changes enter this library, which has things in it, for the first time (a backup). */
  beforeJoining?: () => Promise<void>;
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
}

/** Longer than this (in characters), the changes start again from a new copy of the library. */
export const CHANGES_LIMIT = 400_000;

/** After this long, a file that Drive does not list is not there. */
const LISTED_AFTER_MS = 60_000;

export interface Syncer {
  run(options: SyncOptions): Promise<SyncResult>;
}

export function createSyncer(library: SyncLibrary, folder: SyncFolder, limit = CHANGES_LIMIT): Syncer {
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
        const merged = await library.merge(changes);
        options.onMerged?.(merged);
        result.changed ||= merged.changed;
        result.copies.push(...merged.copies);
        return !merged.needsAll;
      };
      const seen = async () => (await library.state()).seen[device] ?? 0;
      const [whole, recent] = [last(device, 'library'), last(device, 'changes')];
      const at = await seen();
      if (Math.max(whole?.to ?? 0, recent?.to ?? 0) <= at) continue;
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

  async function send(files: DeviceFile[], result: SyncResult): Promise<void> {
    const { device, seen, empty } = await library.state();
    const own = (part: DeviceFile['part']) =>
      [...files.filter((f) => f.device === device && f.part === part), ...[...written].flatMap(([p, w]) => (p === part && Date.now() - w.at < LISTED_AFTER_MS ? [w.file] : []))].reduce<DeviceFile | null>((a, b) => (a && a.to >= b.to ? a : b), null);
    const put = async (part: DeviceFile['part'], changes: Changes, content: string): Promise<void> => {
      const file = { device, part, since: changes.from, to: changes.to };
      const there = own(part);
      const done = (there && (await folder.write(there.id, file, content))) ?? (await folder.write(null, file, content));
      if (done) written.set(part, { file: done, at: Date.now() });
      result.sent = true;
    };
    const [whole, recent] = [own('library'), own('changes')];
    // A library with nothing in it, and that never had anything, has nothing to tell.
    if (!whole && empty && Object.keys(seen).length === 1) return;
    if (whole && Math.max(whole.to, recent && recent.since <= whole.to ? recent.to : 0) >= seen[device]) return;
    if (whole) {
      const changes = await library.changes(whole.to);
      const content = JSON.stringify(changes);
      if (content.length <= limit) return put('changes', changes, content);
    }
    const all = await library.changes(null);
    await put('library', all, JSON.stringify(all));
  }

  return {
    async run(options) {
      const result: SyncResult = { changed: false, copies: [], tooNew: false, waiting: false, sent: false };
      const files = await folder.list();
      if (options.receive) await receive(files, options, result);
      if (options.send !== false) await send(files, result);
      return result;
    },
  };
}
