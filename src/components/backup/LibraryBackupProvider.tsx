'use client';

// Library backups (file over app): once a day, the first time Qipu opens, the whole library goes to
// Drive/Qipu/Backup/<date and time>/ as qipu.json, library.json (CSL-JSON) and library.bib.
// The newest 14 are kept; older ones go to Drive's own trash (Google keeps them 30 days).
// "Back up now" in Settings → Sync makes one at any time. See lib/libraryBackup.ts.
//
// With the library in the browser (lib/libraryMode.ts), this backup is the copy that survives if the
// browser's data is lost, so today's one is also brought up to date every few minutes of work.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getData, StorageNotSetUpError, type BackupFolder, type LibrarySnapshot } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { backupDue, backupFiles, backupFolderName, backupsToTrash, backupToUpdate } from '@/lib/libraryBackup';

/** Wait a little after opening, so the backup doesn't compete with loading the library. */
const AFTER_OPEN_MS = 15_000;
/** Browser library: how often today's backup is brought up to date, if something changed. */
const CHANGES_EVERY_MS = 3 * 60_000;
/** Browser library: the last backup made by this browser (Drive folder id). */
const MADE_HERE_KEY = 'qipu:backupMadeHere';

export type LibraryBackupPhase = 'waiting' | 'running' | 'done' | 'error' | 'noDrive' | 'noFolder';

interface LibraryBackupApi {
  phase: LibraryBackupPhase;
  /** The newest backup in Drive (null when there is none, or before Qipu has looked). */
  last: BackupFolder | null;
  error: string | null;
  backupNow: () => void;
}

const LibraryBackupContext = createContext<LibraryBackupApi | null>(null);

export function LibraryBackupProvider({ children }: { children: React.ReactNode }) {
  const lib = useLibrary();
  const { storage, refreshStorage } = useUploads();
  const [phase, setPhase] = useState<LibraryBackupPhase>('waiting');
  const [last, setLast] = useState<BackupFolder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  // Browser library: something changed since today's backup was last brought up to date.
  const loaded = useRef(false);
  const changed = useRef(false);

  /** A new backup; the oldest ones go to the trash. */
  const make = async (library: LibrarySnapshot, existing: BackupFolder[], now: Date) => {
    const data = getData();
    const made = await data.writeBackup(backupFolderName(now, existing.map((b) => b.name)), backupFiles(library, now));
    setLast(made);
    if (BROWSER_LIBRARY) localStorage.setItem(MADE_HERE_KEY, made.folderId);
    // Only the newest ones stay; one that cannot be moved to the trash doesn't stop the rest.
    for (const old of backupsToTrash([made, ...existing])) {
      await data.trashBackup(old.folderId).catch((e) => console.warn('Qipu could not move an old backup to the trash:', e));
    }
  };

  /** 'daily': when there is none from today. 'now': always. 'changes': today's one, up to date (browser library). */
  const run = async (why: 'daily' | 'now' | 'changes') => {
    if (running.current) return;
    running.current = true;
    const data = getData();
    try {
      setPhase('running');
      setError(null);
      const existing = await data.listBackups();
      setLast(existing[0] ?? null);
      const now = new Date();
      if (why !== 'daily' || backupDue(existing[0], now)) {
        const library = await data.librarySnapshot();
        const update = why === 'changes' ? backupToUpdate(existing, localStorage.getItem(MADE_HERE_KEY), now) : null;
        // An empty browser library may mean that the browser's data was erased: nothing worth a backup.
        if (BROWSER_LIBRARY && why !== 'now' && library.items.length === 0) return setPhase('waiting');
        if (update) await data.updateBackup(update.folderId, backupFiles(library, now));
        else await make(library, existing, now);
      }
      setPhase('done');
    } catch (e) {
      const next: LibraryBackupPhase = e instanceof StorageNotSetUpError ? 'noFolder' : e instanceof DriveNotConnectedError ? 'noDrive' : 'error';
      if (next === 'error') console.error(e);
      setPhase(next);
      setError(next === 'error' ? (e instanceof Error ? e.message : String(e)) : null);
      if (why === 'changes') changed.current = true; // tried again with the next round
    } finally {
      running.current = false;
    }
  };

  // Once per opening, when the library is loaded and there is a Qipu folder. The folder is looked up
  // here: otherwise it is only known after adding a PDF or opening Settings.
  const ready = lib.status === 'ready';
  const folderId = storage?.folderId;
  useEffect(() => {
    if (ready && storage === undefined) void refreshStorage().catch(() => undefined);
  }, [ready, storage, refreshStorage]);
  useEffect(() => {
    if (!ready || !folderId) return;
    const timer = setTimeout(() => void run('daily'), AFTER_OPEN_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` only uses refs and setters
  }, [ready, folderId]);

  // Browser library only: every few minutes, if something changed, today's backup is brought up to date.
  useEffect(() => {
    if (!ready) return;
    if (loaded.current) changed.current = true;
    loaded.current = true;
  }, [ready, lib.items, lib.annotations, lib.tags, lib.itemTags, lib.annotationTags, lib.projects, lib.itemProjects, lib.links]);
  useEffect(() => {
    if (!BROWSER_LIBRARY || !ready || !folderId) return;
    const timer = setInterval(() => {
      if (!changed.current || running.current) return;
      changed.current = false;
      void run('changes');
    }, CHANGES_EVERY_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` only uses refs and setters
  }, [ready, folderId]);

  return (
    <LibraryBackupContext.Provider value={{ phase, last, error, backupNow: () => void run('now') }}>{children}</LibraryBackupContext.Provider>
  );
}

export function useLibraryBackup(): LibraryBackupApi {
  const ctx = useContext(LibraryBackupContext);
  if (!ctx) throw new Error('useLibraryBackup must be used inside <LibraryBackupProvider>');
  return ctx;
}
