'use client';

// Notes as files (file over app): keeps a Markdown copy of every note in the Qipu folder in Drive
// ("Notas"/"Notes"; notes in Qipu's trash go to its "Papelera"/"Trash" subfolder, and back if
// restored). It runs once when Qipu opens (catching up on anything missed, e.g. while the Drive key
// had expired) and a few seconds after any change. Only copies that are missing or out of date are
// written. Qipu never deletes these files.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getData, StorageNotSetUpError, type Item, type NoteFile } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { backupPlan, noteDraft } from '@/lib/notesBackup';

const AFTER_CHANGE_MS = 4000;
/** After "Drive not connected", wait this long before asking the server again on its own. */
const RETRY_BLOCKED_MS = 5 * 60_000;

export type BackupPhase = 'waiting' | 'running' | 'done' | 'error' | 'noDrive' | 'noFolder';

export interface BackupStatus {
  phase: BackupPhase;
  /** Notes with a current copy, out of all notes. */
  copied: number;
  total: number;
  lastRun: Date | null;
  error: string | null;
}

interface BackupApi {
  status: BackupStatus;
  /** Check every note now (the "Sync now" button). */
  runNow: () => void;
  /** The Drive file holding this note's Markdown copy, once there is one. */
  fileOf: (noteId: string) => string | null;
}

const BackupContext = createContext<BackupApi | null>(null);

export function NotesBackupProvider({ children }: { children: React.ReactNode }) {
  const lib = useLibrary();
  const { storage } = useUploads();
  const t = useTranslations('backup');
  const [status, setStatus] = useState<BackupStatus>({ phase: 'waiting', copied: 0, total: 0, lastRun: null, error: null });

  // What Drive holds, by note (null until listed once this session).
  const files = useRef<Map<string, NoteFile> | null>(null);
  // The same, for screens (note id → Drive file id).
  const [copies, setCopies] = useState<ReadonlyMap<string, string>>(new Map());
  const publish = () => setCopies(new Map([...(files.current ?? new Map<string, NoteFile>()).values()].map((f) => [f.noteId, f.fileId])));
  const running = useRef(false);
  const again = useRef(false);
  const blockedAt = useRef(0);
  // The latest library and labels, read when a run starts.
  const latest = useRef({ lib, names: { notes: t('notesFolder'), trash: t('trashFolder') }, untitled: t('untitled') });
  useEffect(() => {
    latest.current = { lib, names: { notes: t('notesFolder'), trash: t('trashFolder') }, untitled: t('untitled') };
  });

  const run = async (manual: boolean) => {
    if (running.current) {
      again.current = true;
      return;
    }
    if (!manual && blockedAt.current && Date.now() - blockedAt.current < RETRY_BLOCKED_MS) return;
    running.current = true;
    const data = getData();
    try {
      const { lib: l, names, untitled } = latest.current;
      if (!files.current || manual) {
        files.current = new Map((await data.listNoteFiles()).map((f) => [f.noteId, f]));
        publish();
      }
      const trashed = (await data.listItems({ trash: true })).filter((i) => i.kind === 'note');
      const notes: Item[] = [...l.items.filter((i) => i.kind === 'note' && !i.deletedAt), ...trashed];
      const projectName = new Map(l.projects.map((p) => [p.id, p.name]));
      const drafts = notes.map((n) =>
        noteDraft(
          n,
          [...(l.facts.projectIdsByItem.get(n.id) ?? [])].map((id) => projectName.get(id)).filter((x): x is string => !!x),
          untitled,
        ),
      );
      const jobs = backupPlan(drafts, [...files.current.values()]);
      let copied = drafts.length - jobs.length;
      setStatus((s) => ({ ...s, phase: jobs.length ? 'running' : 'done', copied, total: drafts.length, error: null, lastRun: jobs.length ? s.lastRun : new Date() }));
      for (const { draft, existing } of jobs) {
        const written = await data.writeNoteFile(draft, existing, names);
        files.current.set(draft.noteId, written);
        if (!existing || existing.fileId !== written.fileId) publish();
        copied++;
        setStatus((s) => ({ ...s, copied }));
      }
      blockedAt.current = 0;
      setStatus((s) => ({ ...s, phase: 'done', lastRun: new Date() }));
    } catch (e) {
      const phase: BackupPhase = e instanceof StorageNotSetUpError ? 'noFolder' : e instanceof DriveNotConnectedError ? 'noDrive' : 'error';
      if (phase === 'noDrive') blockedAt.current = Date.now();
      // Next time, list Drive again (a file may have been removed there).
      files.current = null;
      setStatus((s) => ({ ...s, phase, error: phase === 'error' ? (e instanceof Error ? e.message : String(e)) : null }));
    } finally {
      running.current = false;
      if (again.current) {
        again.current = false;
        void run(false);
      }
    }
  };

  // A Qipu folder was chosen (or changed): copy everything there.
  const folderId = storage?.folderId;
  useEffect(() => {
    if (!folderId) return;
    files.current = null;
    const timer = setTimeout(() => void run(false), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reads the latest values through a ref
  }, [folderId]);

  // Once the library is loaded, and a few seconds after notes, titles, projects or the trash change.
  const ready = lib.status === 'ready';
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void run(false), AFTER_CHANGE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reads the latest values through a ref
  }, [ready, lib.items, lib.projects, lib.itemProjects]);

  return (
    <BackupContext.Provider value={{ status, runNow: () => void run(true), fileOf: (noteId) => copies.get(noteId) ?? null }}>
      {children}
    </BackupContext.Provider>
  );
}

export function useNotesBackup(): BackupApi {
  const ctx = useContext(BackupContext);
  if (!ctx) throw new Error('useNotesBackup must be used inside <NotesBackupProvider>');
  return ctx;
}
