'use client';

// Keeps the Qipu folder in Drive in step with Qipu (file over app):
//   Notes → a Markdown copy each, in the "Notas"/"Notes" subfolder.
//   Pasted texts → a Markdown copy each, in the Qipu folder itself, next to the PDFs, named like a
//     PDF would be. Read-only in Qipu (a library item, like a PDF).
//   References and sources with highlights, a comment or citing notes → @citekey.md each, in the
//     "Referencias"/"References" subfolder (kept up to date once made).
//   The library → library.json (CSL-JSON) in the Qipu folder.
//   Labels → each PDF and .txt copy carries an invisible label with its item (see data/drive.ts).
//   Trash → items in Qipu's trash have their files (Markdown copy, or PDF and its .txt copy) in the
//     "Papelera"/"Trash" subfolder of the Qipu folder, and get them back where they were when restored.
// It runs once when Qipu opens (catching up on anything missed, e.g. while the Drive key had
// expired) and a few seconds after any change. Only copies that are missing or out of date are
// written. Qipu never deletes these files.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getData, itemComment, storedFileIds, StorageNotSetUpError, type Annotation, type Item, type MarkdownCopy, type MarkdownCopyDraft } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { backupPlan, copyKey, libraryDraft, noteDraft, noteFileName, pastedTextDraft, referenceDraft } from '@/lib/markdownCopies';
import { useCitations } from '@/components/citation/CitationProvider';
import { usePalette } from '@/components/reader/usePalette';
import { useCanvasFiles } from '@/components/canvas/useCanvasFiles';
import { useMatrixFiles } from '@/components/matrix/useMatrixFiles';
import { onLibraryChanged } from '@/lib/libraryChanged';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { useDeviceSync } from './DeviceSyncProvider';

const AFTER_CHANGE_MS = 4000;

/** Browser library: the text of each copy that this device last saw as current (see backupPlan). */
const SETTLED_KEY = 'qipu:copiesSettled';
const readSettled = (): Map<string, string> => {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(SETTLED_KEY) ?? '{}') as Record<string, string>));
  } catch {
    return new Map();
  }
};
const keepSettled = (settled: Map<string, string>) => {
  try {
    localStorage.setItem(SETTLED_KEY, JSON.stringify(Object.fromEntries(settled)));
  } catch {
    // No room: the worst that happens is writing some copies again.
  }
};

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
  const { looked, filesBusy } = useDeviceSync();
  const t = useTranslations('backup');
  const tTypes = useTranslations('types');
  const [status, setStatus] = useState<BackupStatus>({ phase: 'waiting', files: 0, lastRun: null, error: null });

  // What Drive holds, by kind and item (see copyKey; null until listed once this session).
  const files = useRef<Map<string, MarkdownCopy> | null>(null);
  // The notes' and pasted texts' copies, for screens (item id → Drive file id).
  const [copies, setCopies] = useState<ReadonlyMap<string, string>>(new Map());
  const publish = () =>
    setCopies(
      new Map(
        [...(files.current ?? new Map<string, MarkdownCopy>()).values()].filter((f) => f.kind === 'note' || f.kind === 'text').map((f) => [f.itemId, f.fileId]),
      ),
    );
  const running = useRef(false);
  const scheduled = useRef(false);
  const again = useRef(false);
  const blockedAt = useRef(0);
  const matrixFiles = useMatrixFiles();
  const canvasFiles = useCanvasFiles();
  const citations = useCitations();
  const locale = useLocale();
  const { palette } = usePalette();
  // Formatted references, by style, language and item version (the style engine is quick, but not free).
  const formatted = useRef(new Map<string, string | null>());
  // The latest library and labels, read when a run starts.
  const snapshot = () => ({
    lib,
    names: { notes: t('notesFolder'), references: t('referencesFolder'), trash: t('trashFolder') },
    untitled: t('untitled'),
    typeLabel: (type: string) => (tTypes.has(type) ? tTypes(type) : type),
    matrix: { ...matrixFiles, canvas: canvasFiles },
    headings: { comment: t('refComment'), highlights: t('refHighlights'), notes: t('refNotes'), postText: t('refPostText') },
    colorName: (slot: number) => palette[slot - 1]?.name?.trim() || t('colorN', { n: slot }),
    // Until the style has loaded, reference files wait (a run follows once it has).
    reference: citations.ready
      ? async (item: Item) => {
          const key = `${citations.style}|${locale}|${item.id}|${item.updatedAt}`;
          if (!formatted.current.has(key)) formatted.current.set(key, (await citations.bibliography([item]))?.markdown ?? null);
          return formatted.current.get(key) ?? null;
        }
      : null,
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
      const { lib: l, names, untitled, typeLabel, matrix, headings, colorName, reference } = latest.current;
      if (!files.current || manual) {
        files.current = new Map((await data.listMarkdownCopies()).map((f) => [copyKey(f), f]));
        publish();
      }
      const held = files.current;
      const trashed = await data.listItems({ trash: true });
      const live = l.items.filter((i) => !i.deletedAt);
      const isText = (i: Item) => i.kind !== 'note' && i.contentSource === 'pasted';
      const isPdf = (i: Item) => i.contentSource === 'drive_pdf' && !!i.drive?.fileId;
      const notes = [...live, ...trashed].filter((i) => i.kind === 'note');
      const texts = [...live, ...trashed].filter(isText);
      const projectName = new Map(l.projects.map((p) => [p.id, p.name]));
      const projectsOf = (id: string) =>
        [...(l.facts.projectIdsByItem.get(id) ?? [])].map((p) => projectName.get(p)).filter((x): x is string => !!x);
      const tagsOf = (id: string) => (l.facts.tagPathsByItem.get(id) ?? []).filter(Boolean);
      const drafts: MarkdownCopyDraft[] = [
        ...notes.map((n) => noteDraft(n, projectsOf(n.id), untitled, matrix)),
        ...texts.map((i) => pastedTextDraft(i, { typeLabel: typeLabel(i.type), tags: tagsOf(i.id), projects: projectsOf(i.id) })),
      ];

      // A reference file for each work with highlights, a comment or citing notes; one made before
      // stays up to date, and follows its work into the trash folder unchanged.
      if (reference) {
        const marks = new Map<string, Annotation[]>();
        for (const a of l.annotations) if (!a.deletedAt && a.text?.trim()) marks.set(a.itemId, [...(marks.get(a.itemId) ?? []), a]);
        for (const item of [...live, ...trashed]) {
          if (item.kind === 'note' || !item.citekey) continue;
          const made = held.get(copyKey({ kind: 'reference', itemId: item.id }));
          if (item.deletedAt) {
            if (made) drafts.push({ kind: 'reference', itemId: item.id, name: made.name, content: '', hash: made.hash, trashed: true });
            continue;
          }
          const citing = l.notesAbout(item.id);
          if (!made && !marks.get(item.id)?.length && !itemComment(item) && !citing.length) continue;
          drafts.push(
            referenceDraft(
              { ...item, citekey: item.citekey },
              {
                typeLabel: typeLabel(item.type),
                tags: tagsOf(item.id),
                projects: projectsOf(item.id),
                reference: await reference(item),
                highlights: (marks.get(item.id) ?? []).map((a) => ({
                  annotation: a,
                  color: colorName(a.color),
                  tags: (l.tagPathsByAnnotation.get(a.id) ?? []).filter(Boolean),
                })),
                notes: citing.map((n) => noteFileName(n.title, untitled).slice(0, -3)),
                headings,
              },
            ),
          );
        }
      }
      if (live.some((i) => i.kind !== 'note')) drafts.push(libraryDraft(live));

      // Files kept for items not in the trash: their PDF, or their copies once written.
      const pdfs = live.filter(isPdf).length;
      const countFiles = () => pdfs + drafts.filter((d) => !d.trashed && held.has(copyKey(d))).length;
      const settled = BROWSER_LIBRARY ? readSettled() : undefined;
      const jobs = backupPlan(drafts, [...held.values()], settled);
      setStatus((s) => ({ ...s, phase: 'running', files: countFiles(), error: null }));
      for (const { draft, existing } of jobs) {
        const written = await data.writeMarkdownCopy(draft, existing, names);
        held.set(copyKey(draft), written);
        if (!existing || existing.fileId !== written.fileId) publish();
        setStatus((s) => ({ ...s, files: countFiles() }));
      }
      if (settled && drafts.some((d) => settled.get(copyKey(d)) !== d.hash)) keepSettled(new Map(drafts.map((d) => [copyKey(d), d.hash])));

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
        // An image file carries the same label as a PDF: "this item's own file".
        const pdf = item.contentSource === 'drive_pdf' || item.contentSource === 'drive_image' ? item.drive?.fileId : null;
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

  // Another device's changes arrived: it may have written their copies already, so look in Drive again.
  // And its changes wait for the others' look, so an old library never writes over newer copies (`looked`).
  useEffect(() => {
    filesBusy.current = () => running.current || scheduled.current;
    return onLibraryChanged(() => {
      files.current = null;
    });
  }, [filesBusy]);

  // A Qipu folder was chosen (or changed): copy everything there.
  const folderId = storage?.folderId;
  useEffect(() => {
    if (!folderId || !looked) return;
    files.current = null;
    const timer = setTimeout(() => void run(false), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reads the latest values through a ref
  }, [folderId, looked]);

  // Once the library is loaded, and a few seconds after items, titles, tags, projects, the trash,
  // annotations, links, the colors' names or the citation style change (reference files and
  // matrices' tables follow them).
  const ready = lib.status === 'ready';
  useEffect(() => {
    if (!ready || !looked) return;
    scheduled.current = true;
    const timer = setTimeout(() => {
      scheduled.current = false;
      void run(false);
    }, AFTER_CHANGE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reads the latest values through a ref
  }, [ready, looked, lib.items, lib.projects, lib.itemProjects, lib.itemTags, lib.tags, lib.annotations, lib.annotationTags, lib.links, palette, citations.ready, citations.style, locale]);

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
