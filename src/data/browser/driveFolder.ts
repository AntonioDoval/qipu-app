// The devices' files in Drive: the "Sync" folder inside the Qipu folder (./sync.ts says what they hold).
// They are found by their label, wherever they are; the folder only matters for new ones.

import { createFolder, downloadFile, DriveError, findFolder, labelDeviceFile, listDeviceFiles, trashFile, writeDeviceFile, type DeviceFile } from '../drive';
import type { SyncFolder } from './sync';

export const SYNC_FOLDER = 'Sync';

/** "Mac 3f2a – library.json": what the person calls that device, to recognise it when looking in Drive. */
export const deviceFileName = (file: Pick<DeviceFile, 'device' | 'part' | 'name'>) => `${file.name || 'Device'} ${file.device.slice(0, 4)} – ${file.part}.json`;

/** What kind of device this browser runs on, from what the browser says of itself. */
export function deviceKind(agent: string, touch = 0): string {
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && touch > 1)) return 'iPad';
  if (/Android/.test(agent)) return 'Android';
  if (/Macintosh/.test(agent)) return 'Mac';
  if (/Windows/.test(agent)) return 'Windows';
  if (/CrOS/.test(agent)) return 'Chromebook';
  return /Linux/.test(agent) ? 'Linux' : 'Device';
}

/** A device's name as it can be kept: in a Drive label (124 bytes with its key) and in a title that [[…]] can link to. */
export function cleanDeviceName(typed: string): string {
  let name = '';
  for (const c of typed.replace(/[[\]|#^<>()\\/]/g, ' ').replace(/\s+/g, ' ').trim()) {
    if (new TextEncoder().encode(name + c).length > 60) break;
    name += c;
  }
  return name.trim();
}

/** Its first name: what it is, with a number if another device is called that already. */
export function firstDeviceName(kind: string, taken: string[]): string {
  for (let i = 1; ; i++) {
    const name = i > 1 ? `${kind} ${i}` : kind;
    if (!taken.includes(name)) return name;
  }
}

export function createDriveFolder(options: { token: () => Promise<string>; qipuFolder: () => Promise<string> }): SyncFolder {
  let known: { root: string; id: string } | null = null;
  async function place(token: string): Promise<string> {
    const root = await options.qipuFolder();
    if (known?.root !== root) known = { root, id: ((await findFolder(token, root, [SYNC_FOLDER])) ?? (await createFolder(token, SYNC_FOLDER, root))).id };
    return known.id;
  }
  return {
    async list() {
      await options.qipuFolder(); // no folder chosen yet: say so before asking Drive anything
      return listDeviceFiles(await options.token());
    },
    async read(id) {
      return (await downloadFile(await options.token(), id)).text();
    },
    async write(id, file, content) {
      const token = await options.token();
      const called = deviceFileName(file);
      if (id) return writeDeviceFile(token, { id }, file, called, content);
      try {
        return await writeDeviceFile(token, { folderId: await place(token) }, file, called, content);
      } catch (e) {
        // The Sync folder was removed since it was found: look for it again.
        if (!(e instanceof DriveError) || e.status !== 404 || !known) throw e;
        known = null;
        return writeDeviceFile(token, { folderId: await place(token) }, file, called, content);
      }
    },
    async label(file) {
      await labelDeviceFile(await options.token(), file.id, file, deviceFileName(file));
    },
    async remove(id) {
      await trashFile(await options.token(), id);
    },
  };
}
