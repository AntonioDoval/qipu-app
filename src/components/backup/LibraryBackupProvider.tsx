'use client';

// Library backups (file over app): once a day, the first time Qipu opens, the whole library goes to
// Drive/Qipu/Backup/<date and time>/ as qipu.json, library.json (CSL-JSON) and library.bib.
// The newest 14 are kept; older ones go to Drive's own trash (Google keeps them 30 days).
// "Back up now" in Settings → Sync makes one at any time. See lib/libraryBackup.ts.
//
// With the library in the browser (lib/libraryMode.ts), this backup is the copy that survives if the
// browser's data is lost, so today's one is also brought up to date every few minutes of work.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getData, StorageNotSetUpError, type BackupFolder, type LibrarySnapshot } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { leavingOnPurpose } from '@/lib/leaving';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { backupDue, backupFiles, backupFolderName, backupsToTrash, backupToUpdate } from '@/lib/libraryBackup';
import { useDeviceSync } from './DeviceSyncProvider';
import { useDriveSync } from './DriveSyncProvider';

/** Wait a little after opening, so the backup doesn't compete with loading the library. */
const AFTER_OPEN_MS = 15_000;
/** Browser library: how often today's backup is brought up to date, if something changed. */
const CHANGES_EVERY_MS = 3 * 60_000;
/** Browser library: how often the app asks whether something is not in Drive yet. */
const LOOK_EVERY_MS = 10_000;
/** Browser library: the last backup made by this browser (Drive folder id). */
const MADE_HERE_KEY = 'qipu:backupMadeHere';

export type LibraryBackupPhase = 'waiting' | 'running' | 'done' | 'error' | 'noDrive' | 'noFolder';

/** 'daily': if there is none from today. 'now': always a new one. 'changes', 'leaving' (signing out): today's one, up to date. */
type Why = 'daily' | 'now' | 'changes' | 'leaving';

/** Browser library: whether Drive has everything. */
export interface DriveState {
  /** When the first change that is only in this browser was made (null: Drive has everything). */
  since: string | null;
  /** Why Qipu cannot save it there now. */
  problem: 'noDrive' | 'noFolder' | 'error' | null;
}

interface LibraryBackupApi {
  phase: LibraryBackupPhase;
  /** The newest backup in Drive (null when there is none, or before Qipu has looked). */
  last: BackupFolder | null;
  error: string | null;
  backupNow: () => void;
  /** Null when the library is not in the browser, or before Qipu knows. */
  drive: DriveState | null;
  /** Save what is missing in Drive; false when it could not (see `drive.problem`). */
  saveToDrive: (why: 'changes' | 'leaving') => Promise<boolean>;
}

const LibraryBackupContext = createContext<LibraryBackupApi | null>(null);

export function LibraryBackupProvider({ children }: { children: React.ReactNode }) {
  const lib = useLibrary();
  const { storage, refreshStorage } = useUploads();
  const [phase, setPhase] = useState<LibraryBackupPhase>('waiting');
  const [last, setLast] = useState<BackupFolder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  // Browser library: what is not in Drive yet, and why the last try could not save it.
  const sync = useDriveSync();
  const { status: devices } = useDeviceSync();
  const [unsaved, setUnsaved] = useState<{ since: string | null; mine: number } | null>(null);
  const [problem, setProblem] = useState<DriveState['problem']>(null);
  const look = useCallback(async () => {
    const now = await getData().inBrowser?.unsaved().catch(() => null);
    if (now) setUnsaved((was) => (was?.since === now.since && was.mine === now.mine ? was : { since: now.since, mine: now.mine }));
  }, []);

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

  const doRun = async (why: Why): Promise<boolean> => {
    const data = getData();
    const local = data.inBrowser;
    try {
      setPhase('running');
      setError(null);
      const existing = await data.listBackups();
      setLast(existing[0] ?? null);
      const now = new Date();
      const before = await local?.unsaved();
      const madeHere = local ? localStorage.getItem(MADE_HERE_KEY) : null;
      const needed =
        why === 'now' || !!before?.since || (why === 'daily' && backupDue(existing[0], now)) || (why === 'leaving' && !existing.some((b) => b.folderId === madeHere));
      if (needed) {
        const library = await data.librarySnapshot();
        // An empty browser library may mean that the browser's data was erased: nothing worth a backup.
        if (!local || why === 'now' || library.items.length > 0) {
          const update = why === 'now' ? null : backupToUpdate(existing, madeHere, now);
          if (update) await data.updateBackup(update.folderId, backupFiles(library, now));
          else await make(library, existing, now);
        }
        if (before) await local?.markSaved(before.changes);
      }
      setProblem(null);
      setPhase('done');
      return true;
    } catch (e) {
      const next = e instanceof StorageNotSetUpError ? 'noFolder' : e instanceof DriveNotConnectedError ? 'noDrive' : 'error';
      if (next === 'error') console.error(e);
      setPhase(next);
      setProblem(next);
      setError(next === 'error' ? (e instanceof Error ? e.message : String(e)) : null);
      return false;
    } finally {
      await look();
    }
  };

  /** One at a time, in this tab and (browser library) in all of them. 'leaving' waits for its turn; the rest don't. */
  const run = (why: Why): Promise<boolean> => {
    if (running.current && why !== 'leaving') return running.current;
    const turn = async () => (BROWSER_LIBRARY && navigator.locks ? navigator.locks.request('qipu-backup', () => doRun(why)) : doRun(why));
    const mine: Promise<boolean> = (running.current ?? Promise.resolve(true)).then(turn).finally(() => {
      if (running.current === mine) running.current = null;
    });
    running.current = mine;
    return mine;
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

  // Browser library only: is everything in Drive? Asked after each change, and now and then because
  // other tabs change the library too.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void look(), 200);
    return () => clearTimeout(timer);
  }, [ready, look, lib.items, lib.annotations, lib.tags, lib.itemTags, lib.annotationTags, lib.projects, lib.itemProjects, lib.links]);
  useEffect(() => {
    if (!BROWSER_LIBRARY || !ready) return;
    const timer = setInterval(() => void look(), LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [ready, look]);

  // What the other devices can read (the Sync folder) is in Drive, before today's backup has it too.
  const inDrive = !!unsaved && devices.sentTo >= unsaved.mine;
  // Until the first try of this session, the copies of notes (DriveSyncProvider) may know already that Drive is disconnected.
  const drive: DriveState | null = !BROWSER_LIBRARY || !ready || !unsaved
    ? null
    : { since: inDrive ? null : unsaved.since, problem: storage === null ? 'noFolder' : (problem ?? (phase === 'waiting' && sync.status.phase === 'noDrive' ? 'noDrive' : null)) };

  // Today's backup is brought up to date every few minutes while something is missing from it; with
  // a problem, also on coming back to this tab (Drive may have been connected in another).
  const pending = !!drive && (!!unsaved?.since || !!drive.problem);
  const broken = !!drive?.problem;
  useEffect(() => {
    if (!pending || !folderId) return;
    const timer = setInterval(() => void run('changes'), CHANGES_EVERY_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` only uses refs and setters
  }, [pending, folderId]);
  useEffect(() => {
    if (!broken || !folderId) return;
    const again = () => void run('changes');
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` only uses refs and setters
  }, [broken, folderId]);

  // Closing the tab: the browser asks, in its own words, only when work cannot reach Drive.
  const warnOnClose = broken && !!drive?.since;
  useEffect(() => {
    if (!warnOnClose) return;
    const ask = (e: BeforeUnloadEvent) => {
      if (!leavingOnPurpose()) e.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [warnOnClose]);

  return (
    <LibraryBackupContext.Provider value={{ phase, last, error, backupNow: () => void run('now'), drive, saveToDrive: run }}>
      {children}
    </LibraryBackupContext.Provider>
  );
}

export function useLibraryBackup(): LibraryBackupApi {
  const ctx = useContext(LibraryBackupContext);
  if (!ctx) throw new Error('useLibraryBackup must be used inside <LibraryBackupProvider>');
  return ctx;
}
