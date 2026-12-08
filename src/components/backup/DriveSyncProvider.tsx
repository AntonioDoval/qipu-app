'use client';

// Notes and pasted texts as files (file over app): keeps a Markdown copy of each in the Qipu folder
// in Drive.
//   Notes → the "Notas"/"Notes" subfolder; notes in Qipu's trash go to its "Papelera"/"Trash"
//     subfolder, and back if restored.
//   Pasted texts → the Qipu folder itself, next to the PDFs, named like a PDF would be. Like PDFs,
//     they stay where they are while in Qipu's trash. Read-only in Qipu (a library item, like a PDF).
// It runs once when Qipu opens (catching up on anything missed, e.g. while the Drive key had
// expired) and a few seconds after any change. Only copies that are missing or out of date are
// written. Qipu never deletes these files.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getData, StorageNotSetUpError, type Item, type MarkdownCopy, type MarkdownCopyKind } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { backupPlan, noteDraft, pastedTextDraft } from '@/lib/markdownCopies';

const AFTER_CHANGE_MS = 4000;
/** After "Drive not connected", wait this long before asking the server again on its own. */
const RETRY_BLOCKED_MS = 5 * 60_000;

export type BackupPhase = 'waiting' | 'running' | 'done' | 'error' | 'noDrive' | 'noFolder';

export interface CopyCount {
  copied: number;
  total: number;
}

export interface BackupStatus {
  phase: BackupPhase;
  /** Items with a current copy, out of all items that get one (notes and pasted texts). */
  copied: number;
  total: number;
  /** The same, by kind. */
  byKind: Record<MarkdownCopyKind, CopyCount>;
  lastRun: Date | null;
  error: string | null;
}

interface BackupApi {
  status: BackupStatus;
  /** Check every copy now (the "Sync now" button). */
  runNow: () => void;
  /** The Drive file holding this note's or pasted text's Markdown copy, once there is one. */
  fileOf: (itemId: string) => string | null;
}

const BackupContext = createContext<BackupApi | null>(null);

export function DriveSyncProvider({ children }: { children: React.ReactNode }) {
  const lib = useLibrary();
  const { storage } = useUploads();
  const t = useTranslations('backup');
  const tTypes = useTranslations('types');
  const [status, setStatus] = useState<BackupStatus>({
    phase: 'waiting',
    copied: 0,
    total: 0,
    byKind: { note: { copied: 0, total: 0 }, text: { copied: 0, total: 0 } },
    lastRun: null,
    error: null,
  });

  // What Drive holds, by item (null until listed once this session).
  const files = useRef<Map<string, MarkdownCopy> | null>(null);
  // The same, for screens (item id → Drive file id).
  const [copies, setCopies] = useState<ReadonlyMap<string, string>>(new Map());
  const publish = () => setCopies(new Map([...(files.current ?? new Map<string, MarkdownCopy>()).values()].map((f) => [f.itemId, f.fileId])));
  const running = useRef(false);
  const again = useRef(false);
  const blockedAt = useRef(0);
  // The latest library and labels, read when a run starts.
  const snapshot = () => ({
    lib,
    names: { notes: t('notesFolder'), trash: t('trashFolder') },
    untitled: t('untitled'),
    typeLabel: (type: string) => (tTypes.has(type) ? tTypes(type) : type),
  });
  const latest = useRef(snapshot());
  useEffect(() => {
    latest.current = snapshot();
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
      const { lib: l, names, untitled, typeLabel } = latest.current;
      if (!files.current || manual) {
        files.current = new Map((await data.listMarkdownCopies()).map((f) => [f.itemId, f]));
        publish();
      }
      const trashed = (await data.listItems({ trash: true })).filter((i) => i.kind === 'note');
      const notes: Item[] = [...l.items.filter((i) => i.kind === 'note' && !i.deletedAt), ...trashed];
      // Pasted texts in Qipu's trash keep their copy as it was (like PDFs).
      const texts = l.items.filter((i) => i.kind !== 'note' && i.contentSource === 'pasted' && !i.deletedAt);
      const projectName = new Map(l.projects.map((p) => [p.id, p.name]));
      const projectsOf = (id: string) =>
        [...(l.facts.projectIdsByItem.get(id) ?? [])].map((p) => projectName.get(p)).filter((x): x is string => !!x);
      const drafts = [
        ...notes.map((n) => noteDraft(n, projectsOf(n.id), untitled)),
        ...texts.map((i) =>
          pastedTextDraft(i, { typeLabel: typeLabel(i.type), tags: (l.facts.tagPathsByItem.get(i.id) ?? []).filter(Boolean), projects: projectsOf(i.id) }),
        ),
      ];
      const jobs = backupPlan(drafts, [...files.current.values()]);
      const byKind: Record<MarkdownCopyKind, CopyCount> = { note: { copied: 0, total: 0 }, text: { copied: 0, total: 0 } };
      for (const d of drafts) byKind[d.kind].total++;
      const pending = new Set(jobs.map((j) => j.draft.itemId));
      for (const d of drafts) if (!pending.has(d.itemId)) byKind[d.kind].copied++;
      let copied = drafts.length - jobs.length;
      const counts = () => ({ copied, byKind: { note: { ...byKind.note }, text: { ...byKind.text } } });
      setStatus((s) => ({ ...s, ...counts(), phase: jobs.length ? 'running' : 'done', total: drafts.length, error: null, lastRun: jobs.length ? s.lastRun : new Date() }));
      for (const { draft, existing } of jobs) {
        const written = await data.writeMarkdownCopy(draft, existing, names);
        files.current.set(draft.itemId, written);
        if (!existing || existing.fileId !== written.fileId) publish();
        copied++;
        byKind[draft.kind].copied++;
        setStatus((s) => ({ ...s, ...counts() }));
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

  // Once the library is loaded, and a few seconds after items, titles, tags, projects or the trash change.
  const ready = lib.status === 'ready';
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void run(false), AFTER_CHANGE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reads the latest values through a ref
  }, [ready, lib.items, lib.projects, lib.itemProjects, lib.itemTags, lib.tags]);

  return (
    <BackupContext.Provider value={{ status, runNow: () => void run(true), fileOf: (itemId) => copies.get(itemId) ?? null }}>
      {children}
    </BackupContext.Provider>
  );
}

export function useDriveSync(): BackupApi {
  const ctx = useContext(BackupContext);
  if (!ctx) throw new Error('useDriveSync must be used inside <DriveSyncProvider>');
  return ctx;
}
