// The devices' files in Drive: the "Sync" folder inside the Qipu folder (./sync.ts says what they hold).
// They are found by their label, wherever they are; the folder only matters for new ones.

import { createFolder, downloadFile, DriveError, findFolder, listDeviceFiles, writeDeviceFile, type DeviceFile } from '../drive';
import type { SyncFolder } from './sync';

export const SYNC_FOLDER = 'Sync';

/** "Mac 3f2a – library.json": what kind of device it is, to recognise it when looking in Drive. */
export const deviceFileName = (file: Pick<DeviceFile, 'device' | 'part'>, kind: string) => `${kind} ${file.device.slice(0, 4)} – ${file.part}.json`;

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

export function createDriveFolder(options: { token: () => Promise<string>; qipuFolder: () => Promise<string>; kind: string }): SyncFolder {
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
      const named = { ...file, name: deviceFileName(file, options.kind) };
      if (id) return writeDeviceFile(token, { id }, named, content);
      try {
        return await writeDeviceFile(token, { folderId: await place(token) }, named, content);
      } catch (e) {
        // The Sync folder was removed since it was found: look for it again.
        if (!(e instanceof DriveError) || e.status !== 404 || !known) throw e;
        known = null;
        return writeDeviceFile(token, { folderId: await place(token) }, named, content);
      }
    },
  };
}
