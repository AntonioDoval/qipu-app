// The data layer with the library in this browser (the browser-data trial). It is the Supabase data
// layer, Drive included, talking to a database in the browser through a stand-in client, so both
// versions behave the same and a change to one reaches the other. Only the search in the text of
// PDFs is written apart: the query language differs, and passages are made here.

import type { QipuSupabaseClient } from '@/lib/supabase/client';
import { passagesOf } from '@/lib/searchWords';
import { accountOnboarding } from '../onboarding';
import type { QipuData } from '../repository';
import { StorageNotSetUpError } from '../types';
import { createSupabaseData } from '../supabase';
import { DataError } from '../types';
import { createBrowserClient, type Remote } from './client';
import { toFtsQuery } from './ftsQuery';
import { cleanDeviceName, createDriveFolder, deviceKind, firstDeviceName } from './driveFolder';
import type { Changes, EngineRequest, Merged, Row, Send, SyncState } from './protocol';
import { createSyncer } from './sync';

/** The trial keeps its backups apart, so the current app never counts or removes them. */
export const BROWSER_BACKUP_FOLDER = 'Backup (browser)';

/** What this device is called: each browser keeps its own. */
const NAME_KEY = 'qipu:deviceName';
/** `inDrive`: the name in its file there. Until it has one the others can't see it, and may take the same name. */
function deviceName(others: string[], inDrive: string | null): string {
  if (typeof localStorage === 'undefined') return '';
  const kept = localStorage.getItem(NAME_KEY);
  if (kept) return kept;
  const name = inDrive && !others.includes(inDrive) ? inDrive : firstDeviceName(deviceKind(navigator.userAgent, navigator.maxTouchPoints), others);
  if (inDrive) localStorage.setItem(NAME_KEY, name);
  return name;
}

export function createBrowserData(send: Send, options: { userId: string | (() => Promise<string>); remote: () => Remote; driveToken?: () => Promise<string> }): QipuData {
  const client = createBrowserClient(send, options.remote, options.userId) as unknown as QipuSupabaseClient;
  const api = createSupabaseData(client, { driveToken: options.driveToken, backupFolder: BROWSER_BACKUP_FOLDER });

  async function ask(request: EngineRequest): Promise<Row[]> {
    const { data, error } = await send(request);
    if (error) throw new DataError(`Could not search: ${error.message}`, error);
    return data as Row[];
  }

  const tell = async (request: EngineRequest) => {
    const { data, error } = await send(request);
    if (error) throw new DataError(error.message, error);
    return data;
  };

  // One library on every device: what this one gives the others, and takes from them, through Drive.
  const syncer = createSyncer(
    {
      state: async () => (await tell({ type: 'syncState' })) as SyncState,
      changes: async (since) => (await tell({ type: 'changes', since })) as Changes,
      merge: async (changes, names) => (await tell({ type: 'merge', changes, names })) as Merged,
      step: async () => void (await tell({ type: 'syncStep' })),
    },
    createDriveFolder({
      token: options.driveToken ?? (async () => (await import('@/lib/google/driveAuth')).getDriveAccessToken()),
      qipuFolder: async () => {
        const { storage } = await api.getProfile();
        if (!storage) throw new StorageNotSetUpError();
        return storage.folderId;
      },
    }),
    deviceName,
  );

  return Object.assign(api, {
    ...accountOnboarding(() => options.remote().auth),

    inBrowser: {
      async unsaved() {
        const [state] = (await tell({ type: 'unsaved' })) as { changes: number; since: string | null; mine: number }[];
        return state;
      },
      async markSaved(changes) {
        await tell({ type: 'markSaved', changes });
      },
      async erase() {
        await tell({ type: 'erase' });
      },
      syncDevices: (how) => syncer.run(how),
      removeDevice: (id) => syncer.remove(id),
      nameDevice(typed) {
        const name = cleanDeviceName(typed);
        if (name) localStorage.setItem(NAME_KEY, name);
        return !!name;
      },
    },

    async findPages(search, itemIds) {
      const query = toFtsQuery(search);
      if (!query || itemIds?.length === 0) return [];
      const rows = await ask({ type: 'findPages', query, itemIds: itemIds ?? null });
      return rows.map((r) => ({ itemId: r.item_id as string, page: r.page as number, pageCount: r.page_count as number }));
    },

    async pagePassages(search, pages) {
      if (!search.length || !pages.length) return [];
      const rows = await ask({ type: 'pageTexts', pages: pages.map(({ itemId, page }) => ({ itemId, page })) });
      return rows.flatMap((r) =>
        passagesOf(r.text as string, search)
          .slice(0, MAX_PASSAGES)
          .map((snippet) => ({ itemId: r.item_id as string, page: r.page as number, snippet })),
      );
    },
  } satisfies Partial<QipuData>);
}

/** Passages per page, as in Supabase (migration 013). */
const MAX_PASSAGES = 5;
