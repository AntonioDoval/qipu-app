'use client';

// Keeps the Qipu folder in Drive in step with Qipu (file over app):
//   Notes → a Markdown copy each, in the "Notas"/"Notes" subfolder.
//   Pasted texts → a Markdown copy each, in the Qipu folder itself, next to the PDFs, named like a
//     PDF would be. Read-only in Qipu (a library item, like a PDF).
//   Labels → each PDF and .txt copy carries an invisible label with its item (see data/drive.ts).
//   Trash → items in Qipu's trash have their files (Markdown copy, or PDF and its .txt copy) in the
//     "Papelera"/"Trash" subfolder of the Qipu folder, and get them back where they were when restored.
// It runs once when Qipu opens (catching up on anything missed, e.g. while the Drive key had
// expired) and a few seconds after any change. Only copies that are missing or out of date are
// written. Qipu never deletes these files.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getData, storedFileIds, StorageNotSetUpError, type Item, type MarkdownCopy } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { backupPlan, noteDraft, pastedTextDraft } from '@/lib/markdownCopies';
import { useMatrixFiles } from '@/components/matrix/useMatrixFiles';
import { isMatrix } from '@/lib/matrix';

const AFTER_CHANGE_MS = 4000;

/** A file that could not be moved: stop only when Drive itself is unreachable. */
const keepGoing = (e: unknown) => {
  if (e instanceof DriveNotConnectedError || e instanceof StorageNotSetUpError) throw e;
  console.warn('Qipu could not move a file in Drive:', e);
};
/** After "Drive not connected", wait this long before asking the server again on its own. */
const RETRY_BLOCKED_MS = 5 * 60_000;

export type BackupPhase = 'waiting' | 'running' | 'done' | 'error' | 'noDrive' | 'noFolder';

export interface BackupStatus {
  phase: BackupPhase;
  /** Files Qipu keeps in Drive for items not in the trash: PDFs and Markdown copies. */
  files: number;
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
  const [status, setStatus] = useState<BackupStatus>({ phase: 'waiting', files: 0, lastRun: null, error: null });

  // What Drive holds, by item (null until listed once this session).
  const files = useRef<Map<string, MarkdownCopy> | null>(null);
  // The same, for screens (item id → Drive file id).
  const [copies, setCopies] = useState<ReadonlyMap<string, string>>(new Map());
  const publish = () => setCopies(new Map([...(files.current ?? new Map<string, MarkdownCopy>()).values()].map((f) => [f.itemId, f.fileId])));
  const running = useRef(false);
  const again = useRef(false);
  const blockedAt = useRef(0);
  const matrixFiles = useMatrixFiles();
  // The latest library and labels, read when a run starts.
  const snapshot = () => ({
    lib,
    names: { notes: t('notesFolder'), trash: t('trashFolder') },
    untitled: t('untitled'),
    typeLabel: (type: string) => (tTypes.has(type) ? tTypes(type) : type),
    matrix: matrixFiles,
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
      const { lib: l, names, untitled, typeLabel, matrix } = latest.current;
      if (!files.current || manual) {
        files.current = new Map((await data.listMarkdownCopies()).map((f) => [f.itemId, f]));
        publish();
      }
      const trashed = await data.listItems({ trash: true });
      const live = l.items.filter((i) => !i.deletedAt);
      const isText = (i: Item) => i.kind !== 'note' && i.contentSource === 'pasted';
      const isPdf = (i: Item) => i.contentSource === 'drive_pdf' && !!i.drive?.fileId;
      const notes = [...live, ...trashed].filter((i) => i.kind === 'note');
      const texts = [...live, ...trashed].filter(isText);
      const projectName = new Map(l.projects.map((p) => [p.id, p.name]));
      const projectsOf = (id: string) =>
        [...(l.facts.projectIdsByItem.get(id) ?? [])].map((p) => projectName.get(p)).filter((x): x is string => !!x);
      const drafts = [
        ...notes.map((n) => noteDraft(n, projectsOf(n.id), untitled, matrix)),
        ...texts.map((i) =>
          pastedTextDraft(i, { typeLabel: typeLabel(i.type), tags: (l.facts.tagPathsByItem.get(i.id) ?? []).filter(Boolean), projects: projectsOf(i.id) }),
        ),
      ];
      // Files kept for items not in the trash: their PDF, or their Markdown copy once written.
      const pdfs = live.filter(isPdf).length;
      const countFiles = () => pdfs + drafts.filter((d) => !d.trashed && files.current?.has(d.itemId)).length;
      const jobs = backupPlan(drafts, [...files.current.values()]);
      setStatus((s) => ({ ...s, phase: 'running', files: countFiles(), error: null }));
      for (const { draft, existing } of jobs) {
        const written = await data.writeMarkdownCopy(draft, existing, names);
        files.current.set(draft.itemId, written);
        if (!existing || existing.fileId !== written.fileId) publish();
        setStatus((s) => ({ ...s, files: countFiles() }));
      }

      // PDFs, and their plain-text .txt copies, follow their item into Qipu's trash folder and back
      // out (the .txt back to its "textoplano" folder). One file that cannot be moved (e.g. it lives
      // in a folder Qipu cannot reach) does not stop the rest.
      const inTrash = new Map((await data.listTrashFolder()).map((f) => [f.fileId, f]));
      for (const fileId of trashed.flatMap(storedFileIds)) {
        if (!inTrash.has(fileId)) await data.moveStoredFileToTrash(fileId, names.trash).catch(keepGoing);
      }
      for (const fileId of live.flatMap(storedFileIds)) {
        const there = inTrash.get(fileId);
        if (there) await data.moveStoredFileOutOfTrash(there).catch(keepGoing);
      }

      // Every PDF and .txt copy carries a label with its item, so Qipu always knows whose file it is
      // (and never makes a second .txt, or adds the same PDF twice). Files from before get it here, once.
      const labelOf = new Map((await data.listLabelledFiles()).map((f) => [f.fileId, f.itemId]));
      for (const item of [...live, ...trashed]) {
        const pdf = item.contentSource === 'drive_pdf' ? item.drive?.fileId : null;
        const txt = (item.metadata.plainText as { fileId?: string } | undefined)?.fileId;
        if (pdf && labelOf.get(pdf) !== item.id) await data.labelStoredFile(pdf, 'pdf', item.id).catch(keepGoing);
        if (txt && labelOf.get(txt) !== item.id) await data.labelStoredFile(txt, 'plaintext', item.id).catch(keepGoing);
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

  // Once the library is loaded, and a few seconds after items, titles, tags, projects or the trash change
  // (and annotations or their tags, when there are matrices: their tables follow them).
  const ready = lib.status === 'ready';
  const hasMatrices = lib.items.some((i) => isMatrix(i) && !i.deletedAt);
  const matrixInputs = hasMatrices ? [lib.annotations, lib.annotationTags] : null;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void run(false), AFTER_CHANGE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reads the latest values through a ref
  }, [ready, lib.items, lib.projects, lib.itemProjects, lib.itemTags, lib.tags, matrixInputs?.[0], matrixInputs?.[1]]);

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
