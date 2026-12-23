'use client';

// Library backups (file over app): once a day, the first time Qipu opens, the whole library goes to
// Drive/Qipu/Backup/<date and time>/ as qipu.json, library.json (CSL-JSON) and library.bib.
// The newest 14 are kept; older ones go to Drive's own trash (Google keeps them 30 days).
// "Back up now" in Settings → Sync makes one at any time. See lib/libraryBackup.ts.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getData, StorageNotSetUpError, type BackupFolder } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { backupDue, backupFiles, backupFolderName, backupsToTrash } from '@/lib/libraryBackup';

/** Wait a little after opening, so the backup doesn't compete with loading the library. */
const AFTER_OPEN_MS = 15_000;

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

  const run = async (always: boolean) => {
    if (running.current) return;
    running.current = true;
    const data = getData();
    try {
      setPhase('running');
      setError(null);
      const existing = await data.listBackups();
      setLast(existing[0] ?? null);
      if (always || backupDue(existing[0])) {
        const now = new Date();
        const files = backupFiles(await data.librarySnapshot(), now);
        const made = await data.writeBackup(backupFolderName(now, existing.map((b) => b.name)), files);
        setLast(made);
        // Only the newest ones stay; one that cannot be moved to the trash doesn't stop the rest.
        for (const old of backupsToTrash([made, ...existing])) {
          await data.trashBackup(old.folderId).catch((e) => console.warn('Qipu could not move an old backup to the trash:', e));
        }
      }
      setPhase('done');
    } catch (e) {
      const next: LibraryBackupPhase = e instanceof StorageNotSetUpError ? 'noFolder' : e instanceof DriveNotConnectedError ? 'noDrive' : 'error';
      if (next === 'error') console.error(e);
      setPhase(next);
      setError(next === 'error' ? (e instanceof Error ? e.message : String(e)) : null);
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
    const timer = setTimeout(() => void run(false), AFTER_OPEN_MS);
    return () => clearTimeout(timer);
  }, [ready, folderId]);

  return (
    <LibraryBackupContext.Provider value={{ phase, last, error, backupNow: () => void run(true) }}>{children}</LibraryBackupContext.Provider>
  );
}

export function useLibraryBackup(): LibraryBackupApi {
  const ctx = useContext(LibraryBackupContext);
  if (!ctx) throw new Error('useLibraryBackup must be used inside <LibraryBackupProvider>');
  return ctx;
}
