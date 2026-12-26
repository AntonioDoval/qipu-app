'use client';

// Adding PDFs (step 4): pick files → (first time) choose the Qipu folder → say whether they are
// Bibliography or Sources (asked only when not chosen already in + Add) → each file is uploaded to Drive, becomes an item and is processed
// (text for search, plain-text copy, DOI/ISBN) → for Bibliography, details are looked up online →
// the upload dialog shows a form per file to check and save (which also renames the file in Drive).
// A PDF identical to one already in the library (same MD5 fingerprint as Drive's) is not added:
// Qipu says where it is (open it, or restore it from the Trash) and lets you add it anyway.
// Google Docs picked in Drive are turned into PDFs (Drive converts them); the item quietly keeps
// which Doc it came from (metadata.googleDoc), so the same Doc is recognised next time.
// PDFs can also be dropped anywhere on the screen.
// Attach PDF: a reference without a file gets its PDF the same way (stored, named from its details,
// labelled, read, its annotations offered), after checking it is not already another item and that
// its DOI / ISBN agree with the reference's.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { Check, Loader2, X } from '@/components/ui/icons';
import { useShell } from '@/components/shell/ShellProvider';
import { useLibrary } from '@/components/library/LibraryProvider';
import { md5File } from '@/lib/md5';
import { attachedImageName, attachedPdfName, attachStoredImage, attachStoredPdf, canAttachImage, canAttachPdf, getData, pdfMismatch, saveItemDetails, StorageNotSetUpError, type Item, type PdfMismatch, type StorageLocation } from '@/data';
import { connectDrive, DriveNotConnectedError } from '@/lib/google/driveAuth';
import { lookupDetails, type Candidate } from '@/lib/lookup';
import { bringText } from '@/lib/pdf/bringText';
import { isProcessed, processPdf } from '@/lib/pdf/process';
import { extractPdf, type PdfExtraction } from '@/lib/pdf/extract';
import type { FoundAnnotation } from '@/lib/pdf/pdfAnnotations';
import { defaultChoice, draftsFromPdf, type HighlightColorChoice } from '@/lib/pdfColors';
import { usePalette } from '@/components/reader/usePalette';
import { HighlightColorsDialog } from './HighlightColors';
import type { ToRead } from '@/lib/import/run';
import { applyCandidate, draftFromItem, draftToInput, type DetailsDraft } from '@/components/details/detailsDraft';
import type { LookupState } from '@/components/details/DetailsForm';
import { cluesFor } from '@/components/details/useDetails';
import { useToast } from '@/components/ui/Toaster';
import { GOOGLE_DOC_MIME } from '@/data/drive';
import { googleDocLink } from '@/lib/googleDocs';
import { PasteTextDialog } from './PasteTextDialog';
import { StorageSetupDialog } from './StorageSetupDialog';
import { AddFilesDialog } from './AddFilesDialog';
import dynamic from 'next/dynamic';
import { NewReferenceDialog } from '@/components/details/NewReferenceDialog';
import { UploadDialog } from './UploadDialog';
import { AttachConfirmDialog, AttachPdfDialog } from './AttachPdf';
import { imageExtension, imageSize } from '@/lib/images';
import { itemHref } from '@/lib/itemHref';
import { useScreen } from '@/components/shell/useScreen';

// Loaded when needed (and so no import loop: the import dialog itself uses this provider).
const ImportDialog = dynamic(() => import('@/components/import/ImportDialog').then((m) => m.ImportDialog), { ssr: false });

type UploadStatus = 'waiting' | 'uploading' | 'processing' | 'done' | 'error' | 'drive' | 'notPdf' | 'duplicate' | 'restored';
export type UploadKind = 'bibliography' | 'source';

export interface Upload {
  key: string;
  name: string;
  progress: number;
  status: UploadStatus;
  error?: string;
  itemId?: string;
  /** The same PDF is already in the library (or its Trash). */
  duplicateOf?: { itemId: string; title: string; inTrash: boolean };
  /** While processing: which page is being read. */
  pages?: { done: number; total: number } | null;
  /** A batch read in the background (after an import): how many PDFs are done, of how many. */
  batch?: { done: number; total: number; failed: number; annotations?: number };
  /** Annotations found in this PDF (made in other apps), waiting for the person to choose colors. */
  pdfAnnotations?: FoundAnnotation[];
  /** How many of them were brought in. */
  annotationsImported?: number;
  /** After processing. */
  result?: { pageCount: number; hasText: boolean; copyFailed: boolean } | { failed: string };
  // ── Review (upload dialog) ──
  item?: Item;
  /** Text of the first pages: only used here, to check that a found DOI belongs to this PDF. */
  frontText?: string;
  draft?: DetailsDraft;
  /** The user changed the form: suggestions no longer overwrite it. */
  dirty?: boolean;
  candidates?: Candidate[] | null;
  lookup?: LookupState;
  saving?: boolean;
  saved?: boolean;
  saveError?: string;
}

/** A file to add: from this computer, or one the user picked in their Google Drive (copied, not downloaded). */
export type Incoming = (
  | { from: 'device'; file: File; name: string }
  | { from: 'drive'; id: string; name: string }
  /** A Google Doc: Drive converts it into a PDF, which is stored like one from this computer. */
  | { from: 'doc'; id: string; name: string; title: string }
) & {
  /** Dropped onto a canvas or into a note: once its details are saved, the item is shown there. */
  onSaved?: (item: Item) => void;
};
/** A file picked in Drive (a PDF, or a Google Doc). */
export interface DrivePick {
  id: string;
  name: string;
  mimeType?: string;
}
const fromPick = (d: DrivePick): Incoming =>
  d.mimeType === GOOGLE_DOC_MIME ? { from: 'doc', id: d.id, name: `${d.name.replace(/[\\/:*?"<>|]/g, '-')}.pdf`, title: d.name } : { from: 'drive', id: d.id, name: d.name };
const fromDevice = (file: File, onSaved?: (item: Item) => void): Incoming => ({ from: 'device', file, name: file.name, ...(onSaved ? { onSaved } : {}) });

interface Review {
  files: Incoming[];
  kind: UploadKind | null;
  keys: string[];
  selected: string | null;
  open: boolean;
}

interface UploadApi {
  /** "+ Add → Source / Bibliography": from this computer or from Google Drive (sources: or pasted text). */
  addFiles: (kind?: UploadKind) => void;
  /** Paste a text as a source (asks for the Qipu folder first, if there is none yet). */
  pasteText: () => Promise<void>;
  /** A reference without a PDF: by hand, or from a DOI, ISBN or link. */
  addReference: () => void;
  /**
   * Start adding files from this computer (chooser or drag & drop); asks the kind when not given.
   * `onSaved` runs for each file once its details are saved (a canvas puts its card where it was
   * dropped, a note its citation): every item goes through the library first.
   */
  upload: (files: File[], kind?: UploadKind, onSaved?: (item: Item) => void) => Promise<void>;
  /** Start adding PDFs and Google Docs picked in Google Drive. */
  uploadFromDrive: (docs: DrivePick[], kind?: UploadKind) => Promise<void>;
  /** Choose or change the Qipu folder. */
  openStorageSetup: () => void;
  /** Where files go (undefined = not loaded yet). */
  storage: StorageLocation | null | undefined;
  refreshStorage: () => Promise<StorageLocation | null>;
  /** Process a PDF that is already in the library (the "Process" button). */
  process: (item: Item) => Promise<void>;
  /** Items being processed right now. */
  processing: ReadonlySet<string>;
  /** Read many PDFs' text in the background, a few at a time, shown as one row in the panel. */
  readInBackground: (jobs: ToRead[]) => void;
  /** "Import annotations from the PDF": asks for the colors, then reads these PDFs in the background. */
  importHighlights: (items: Item[]) => void;
  /** Attach PDF: give this reference without a file a PDF from this computer or from Google Drive. */
  attachPdf: (item: Item, file: File | DrivePick) => Promise<void>;
  /** Attach PDF…: open the dialog to choose the PDF (row menu, Info panel). */
  chooseAttach: (item: Item) => void;
  /** References whose PDF is being checked or attached right now. */
  attaching: ReadonlySet<string>;
}

/** A PDF waiting for the person to confirm before it is attached. */
interface AttachCheck {
  key: string;
  item: Item;
  incoming: Incoming;
  blob: Blob;
  extraction: PdfExtraction;
  duplicateOf?: { itemId: string; title: string; inTrash: boolean };
  mismatch?: PdfMismatch | null;
}

/** How many PDFs are read at the same time in the background (reading is heavy work for the browser). */
const READ_AT_ONCE = 3;

const UploadContext = createContext<UploadApi | null>(null);
const isPdf = (f: Incoming) => f.from === 'doc' || (f.from === 'device' && f.file.type === 'application/pdf') || /\.pdf$/i.test(f.name);
/** A JPG, PNG or WebP from this computer: an Image source (spec §11; HEIC left out for now). */
const isImage = (f: Incoming) => f.from === 'device' && !isPdf(f) && !!imageExtension({ name: f.name, type: f.file.type });
/** What an upload takes: PDFs (and Google Docs) and images. */
const canTake = (f: Incoming) => isPdf(f) || isImage(f);
/** A row still to check and save in the upload dialog (not failed, not a duplicate left out). */
const toCheck = (u: Upload) => u.status !== 'error' && u.status !== 'drive' && u.status !== 'duplicate' && u.status !== 'restored' && u.status !== 'notPdf';
const titleFromFile = (name: string) => name.replace(/\.(pdf|jpe?g|png|webp)$/i, '').replace(/[_]+/g, ' ').trim() || name;

export function UploadProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('upload');
  const tStorage = useTranslations('storage');
  const tDetails = useTranslations('details');
  const tAttach = useTranslations('attach');
  const lib = useLibrary();
  const { toast } = useToast();
  const screen = useScreen();
  const [queue, setQueue] = useState<Upload[]>([]);
  const queueRef = useRef<Upload[]>([]);
  const [storage, setStorage] = useState<StorageLocation | null | undefined>(undefined);
  const [setup, setSetup] = useState<{ pending: Incoming[]; kind?: UploadKind; paste?: boolean; attach?: { item: Item; file: File | DrivePick } } | null>(null);
  const [attachFor, setAttachFor] = useState<Item | null>(null);
  const [attachCheck, setAttachCheck] = useState<AttachCheck | null>(null);
  const [attaching, setAttaching] = useState<ReadonlySet<string>>(new Set());
  const markAttaching = useCallback((id: string, on: boolean) => {
    setAttaching((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const [adding, setAdding] = useState<{ kind: UploadKind | null } | null>(null);
  /** A new reference without a PDF: by hand, or from a DOI / ISBN / link. */
  const [newReference, setNewReference] = useState(false);
  /** Import a whole library, chosen in the Bibliography window (+ Add → Bibliography). */
  const [importingLibrary, setImportingLibrary] = useState(false);
  /** + Add → Source → A web page or post: the form for one saved from its link. */
  const [webLink, setWebLink] = useState(false);
  const [pasting, setPasting] = useState(false);
  /** Files dragged over the screen; `attachTo`: over a reference's row, which would take the PDF. */
  const [dropping, setDropping] = useState<false | { attachTo?: string }>(false);
  const [review, setReview] = useState<Review | null>(null);
  const [processing, setProcessing] = useState<ReadonlySet<string>>(new Set());
  // Choosing the colors of annotations found in PDFs: after one upload (`found`), or before reading several.
  const [colorsFor, setColorsFor] = useState<{ key?: string; item?: Item; found?: FoundAnnotation[]; items?: Item[] } | null>(null);
  const { palette } = usePalette();
  const tHighlights = useTranslations('pdfHighlights');
  const nav = useNavigation();
  // What each row was started with, to add it anyway after a duplicate warning.
  const jobsRef = useRef(new Map<string, { file: Incoming; kind: UploadKind }>());
  // Rows cancelled in the upload dialog while still uploading or reading: removed once they get there.
  const cancelledRef = useRef(new Set<string>());
  /** Remove these just-uploaded items for good (Cancel in the upload dialog); their files go to Drive's trash. */
  const discard = useCallback(
    async (ids: string[]) => {
      if (!ids.length) return;
      await getData().discardItems(ids);
      lib.dropItems(ids); // after: the Trash count is read again then, and must not see them
    },
    [lib],
  );
  const textFolderName = tStorage('textFolder');

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const patch = useCallback((key: string, change: Partial<Upload> | ((u: Upload) => Partial<Upload>)) => {
    setQueue((q) => q.map((u) => (u.key === key ? { ...u, ...(typeof change === 'function' ? change(u) : change) } : u)));
  }, []);

  const refreshStorage = useCallback(async () => {
    const profile = await getData().getProfile();
    setStorage(profile.storage);
    return profile.storage;
  }, []);

  /** Look up details online (Bibliography only). The best match fills the form unless it was edited. */
  const lookupFor = useCallback(
    async (key: string, item: Item, frontText?: string) => {
      patch(key, { lookup: 'searching' });
      const found = await lookupDetails(cluesFor(item, null, frontText));
      patch(key, (u) => ({
        lookup: 'done',
        candidates: found,
        draft:
          u.draft && !u.dirty && u.draft.kind === 'bibliography' && found[0] && found[0].confidence !== 'low'
            ? applyCandidate(u.draft, found[0])
            : u.draft,
      }));
    },
    [patch],
  );

  /** Annotations found in a PDF, minus those Qipu itself wrote that still exist. */
  const newFound = useCallback(
    (extraction: PdfExtraction) => {
      const existing = new Set(lib.annotations.map((a) => a.id));
      return extraction.annotations.filter((a) => !(a.qipuId && existing.has(a.qipuId)));
    },
    [lib.annotations],
  );

  /** Bring in a PDF's annotations with the chosen colors. Returns how many were added. */
  const bringIn = useCallback(
    async (item: Item, found: FoundAnnotation[], choice: HighlightColorChoice) => {
      if (!found.length) return 0;
      const existing = new Set(lib.annotations.map((a) => a.id));
      const current = (await getData().getProfile()).palette;
      const created = await getData().importAnnotations(item.id, draftsFromPdf(item.id, found, choice, current.length === 5 ? current : palette, existing));
      for (const a of created) lib.upsertAnnotation(a);
      return created.length;
    },
    [lib, palette],
  );

  /**
   * Read the text of one PDF item, showing progress in the panel row `key`. Annotations already in the
   * PDF are offered only when the PDF is being added (upload, Attach PDF), not on Process (decided
   * 2026-12-19): `offerHighlights` false leaves them out.
   */
  const processInto = useCallback(
    async (key: string, item: Item, file?: Blob, extraction?: PdfExtraction, offerHighlights = true): Promise<{ item: Item; frontText: string } | null> => {
      setProcessing((s) => new Set(s).add(item.id));
      patch(key, { status: 'processing', pages: null, itemId: item.id });
      try {
        // Read on another device: its text is in Drive already.
        const brought = !file && !extraction ? await bringText(item) : null;
        if (brought) {
          lib.upsertItem(brought);
          patch(key, { status: 'done', item: brought, result: { pageCount: brought.pageCount ?? 0, hasText: !!brought.hasTextLayer, copyFailed: false } });
          return { item: brought, frontText: '' };
        }
        const done = await processPdf(item, {
          file,
          extraction,
          textFolderName,
          onProgress: (stage, d, total) => patch(key, { pages: stage === 'reading' ? { done: d, total } : null }),
        });
        lib.upsertItem(done.item);
        const frontText = done.extraction.pages.slice(0, 2).join('\n').slice(0, 6000);
        const found = offerHighlights ? newFound(done.extraction) : [];
        patch(key, {
          status: 'done',
          item: done.item,
          frontText,
          pdfAnnotations: found.length ? found : undefined,
          result: { pageCount: done.extraction.pageCount, hasText: done.extraction.hasTextLayer, copyFailed: done.copyFailed },
        });
        return { item: done.item, frontText };
      } catch (e) {
        if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
        else patch(key, { status: 'done', result: { failed: e instanceof Error ? e.message : String(e) } });
        return null;
      } finally {
        setProcessing((s) => {
          const next = new Set(s);
          next.delete(item.id);
          return next;
        });
      }
    },
    [lib, patch, textFolderName, newFound],
  );

  const run = useCallback(
    async (jobs: { file: Incoming; key: string }[], kind: UploadKind, force = false) => {
      for (const job of jobs) jobsRef.current.set(job.key, { file: job.file, kind });
      // Fingerprints of the PDFs already in the library (labelled in Drive) → their item.
      const known = new Map<string, string>();
      if (!force) {
        try {
          for (const f of await getData().listLabelledFiles()) if (f.label === 'pdf' && f.md5) known.set(f.md5, f.itemId);
        } catch {
          // Cannot check now (e.g. Drive not connected): the upload below will say so.
        }
      }
      let trashed: Item[] | null = null;
      const trashedItems = async () => (trashed ??= await getData().listItems({ trash: true }).catch(() => []));
      const describe = async (itemId: string) => {
        const live = lib.itemById(itemId);
        if (live) return { itemId, title: live.title, inTrash: false };
        const gone = (await trashedItems()).find((i) => i.id === itemId);
        return gone ? { itemId, title: gone.title, inTrash: true } : null;
      };

      // One at a time: keeps the connection steady for large books.
      for (const { file: incoming, key } of jobs) {
        if (!canTake(incoming) || cancelledRef.current.has(key)) continue;
        let md5: string | null = null;
        if (!force && incoming.from === 'doc') {
          // A Doc's PDF is made anew each time, so it is recognised by the Doc it came from.
          const fromDoc = (i: Item) => googleDocLink(i)?.fileId === incoming.id;
          const same = lib.items.find(fromDoc) ?? (await trashedItems()).find(fromDoc);
          const dup = same ? await describe(same.id) : null;
          if (dup) {
            patch(key, { status: 'duplicate', duplicateOf: dup });
            continue;
          }
        } else if (!force) {
          md5 =
            incoming.from === 'device'
              ? await md5File(incoming.file).catch(() => null)
              : await getData().storedFileMd5(incoming.id).catch(() => null);
          const same = md5 ? known.get(md5) : undefined;
          const dup = same ? await describe(same) : null;
          if (dup) {
            patch(key, { status: 'duplicate', duplicateOf: dup });
            // Dropped onto a canvas or into a note: already in the library, so that item is shown there.
            const existing = dup.inTrash ? undefined : lib.itemById(dup.itemId);
            if (existing) incoming.onSaved?.(existing);
            continue;
          }
        }
        patch(key, { status: 'uploading', duplicateOf: undefined });
        try {
          // A Google Doc: Drive turns it into a PDF, which is then stored like one from this computer.
          let googleDoc: Record<string, string> | null = null;
          let local: File | undefined = incoming.from === 'device' ? incoming.file : undefined;
          if (incoming.from === 'doc') {
            const [pdf, info] = await Promise.all([getData().googleDocPdf(incoming.id), getData().googleDocInfo(incoming.id)]);
            local = new File([pdf], incoming.name, { type: 'application/pdf' });
            googleDoc = { fileId: incoming.id, importedAt: new Date().toISOString(), modifiedTime: info?.modifiedTime ?? new Date().toISOString() };
          }
          // From this computer: upload with progress. From Drive: a copy inside Drive (nothing downloaded).
          const drive = local
            ? await getData().storeFile(local, incoming.name, { onProgress: (p) => patch(key, { progress: p }) })
            : await getData().copyIntoStorage((incoming as { id: string }).id, incoming.name);
          const file = local;
          if (isImage(incoming) && local) {
            // An image stays an image: an Image source, its size noted, no text to read.
            const size = await imageSize(local);
            const image = await getData().createItem({
              kind: 'source',
              type: 'image',
              title: titleFromFile(incoming.name),
              contentSource: 'drive_image',
              drive,
              ...(size ? { metadata: { image: size } } : {}),
            });
            await getData().labelStoredFile(drive.fileId, 'pdf', image.id).catch(() => undefined);
            if (md5) known.set(md5, image.id);
            lib.upsertItem(image);
            patch(key, (u) => ({ progress: 1, item: image, itemId: image.id, draft: u.draft ?? draftFromItem(image), status: 'done', lookup: 'idle' }));
            if (cancelledRef.current.has(key)) await discard([image.id]).catch(() => undefined);
            continue;
          }
          const item = await getData().createItem({
            kind,
            type: kind === 'bibliography' ? 'article-journal' : 'document',
            title: incoming.from === 'doc' ? incoming.title : titleFromFile(incoming.name),
            contentSource: 'drive_pdf',
            drive,
            ...(googleDoc ? { metadata: { googleDoc } } : {}),
          });
          await getData().labelStoredFile(drive.fileId, 'pdf', item.id).catch(() => undefined);
          if (md5) known.set(md5, item.id); // the same file twice in one batch
          lib.upsertItem(item);
          patch(key, (u) => ({ progress: 1, item, itemId: item.id, draft: u.draft ?? draftFromItem(item) }));
          if (cancelledRef.current.has(key)) {
            await discard([item.id]).catch(() => undefined);
            continue;
          }
          const processed = await processInto(key, item, file);
          if (cancelledRef.current.has(key)) {
            // Cancelled while it was being read: remove it now that nothing more is written for it.
            await discard([item.id]).catch(() => undefined);
            continue;
          }
          // Only Bibliography is looked up online; the current choice in the form decides.
          const current = queueRef.current.find((u) => u.key === key);
          const wantsLookup = (current?.draft?.kind ?? kind) === 'bibliography';
          if (wantsLookup) void lookupFor(key, processed?.item ?? item, processed?.frontText);
          else if (processed) patch(key, { lookup: 'idle' });
        } catch (e) {
          if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
          else patch(key, { status: 'error', error: e instanceof Error ? e.message : String(e) });
          if (e instanceof DriveNotConnectedError || e instanceof StorageNotSetUpError) break;
        }
      }
    },
    [lib, patch, processInto, lookupFor, discard],
  );

  /** After a duplicate warning: add this file anyway. */
  const addAnyway = useCallback(
    (key: string) => {
      const job = jobsRef.current.get(key);
      if (job) void run([{ file: job.file, key }], job.kind, true);
    },
    [run],
  );

  /** After a duplicate warning: bring the item with this PDF back from the Trash. */
  const restoreDuplicate = useCallback(
    async (key: string) => {
      const dup = queueRef.current.find((u) => u.key === key)?.duplicateOf;
      if (!dup) return;
      try {
        await getData().restoreItems([dup.itemId]);
        await lib.reload();
        patch(key, { status: 'restored' });
      } catch (e) {
        patch(key, { status: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    },
    [lib, patch],
  );

  const openDuplicate = useCallback(
    (key: string) => {
      const dup = queueRef.current.find((u) => u.key === key)?.duplicateOf;
      if (!dup) return;
      setReview((r) => (r ? { ...r, open: false } : r));
      nav.go(itemHref(dup.itemId));
    },
    [nav],
  );

  /** Upload these files as this kind, and open the review. */
  const launch = useCallback(
    (files: Incoming[], kind: UploadKind) => {
      const jobs = files.map((file, k) => ({ file, key: `${Date.now()}-${k}-${file.name}` }));
      setQueue((q) => [
        ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'processing'),
        ...jobs.map(({ file, key }) => ({
          key,
          name: file.name,
          progress: 0,
          status: (canTake(file) ? 'waiting' : 'notPdf') as UploadStatus,
        })),
      ]);
      const keys = jobs.filter(({ file }) => canTake(file)).map((j) => j.key);
      setReview({ files: [], kind, keys, selected: keys[0] ?? null, open: true });
      void run(jobs, kind);
    },
    [run],
  );

  /** Start: unless + Add already said, ask Bibliography or Sources first (nothing is looked up online before that). */
  const begin = useCallback(
    (files: Incoming[], kind?: UploadKind) => {
      if (kind) launch(files, kind);
      // Images are always sources: with nothing else, no need to ask.
      else if (files.length && files.every(isImage)) launch(files, 'source');
      else setReview({ files, kind: null, keys: [], selected: null, open: true });
    },
    [launch],
  );

  const chooseKind = useCallback(
    (kind: UploadKind) => {
      if (review) launch(review.files, kind);
    },
    [review, launch],
  );

  const start = useCallback(
    async (files: Incoming[], kind?: UploadKind) => {
      if (files.length === 0) return;
      let location = storage;
      try {
        if (location === undefined) location = await refreshStorage();
      } catch (e) {
        setQueue([{ key: 'profile', name: '', progress: 0, status: 'error', error: e instanceof Error ? e.message : String(e) }]);
        return;
      }
      if (!location) {
        setSetup({ pending: files, kind }); // first time: ask where the Qipu folder goes, then continue
        return;
      }
      begin(files, kind);
    },
    [storage, refreshStorage, begin],
  );
  const upload = useCallback(
    (files: File[], kind?: UploadKind, onSaved?: (item: Item) => void) => start(files.map((f) => fromDevice(f, onSaved)), kind),
    [start],
  );
  const uploadFromDrive = useCallback((docs: DrivePick[], kind?: UploadKind) => start(docs.map(fromPick), kind), [start]);

  // Files dropped anywhere on the screen (not on a dialog's own drop area): add them, asking the kind.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDropping((d) => d || {});
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDropping(false);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // allows the drop
      // Over an Attach PDF area (a reference's page or row) the PDF goes there, not to a new item.
      const target = e.target instanceof Element ? e.target.closest('[data-attach-drop]') : null;
      const attachTo = target?.getAttribute('data-attach-drop') ?? undefined;
      setDropping((d) => (!target ? (d && !d.attachTo ? d : {}) : attachTo ? (d && d.attachTo === attachTo ? d : { attachTo }) : false));
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setDropping(false);
      if (!hasFiles(e) || e.defaultPrevented) return; // a dialog's drop area took it
      e.preventDefault();
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) void upload(files);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [upload]);

  const changeDraft = useCallback(
    (key: string, draft: DetailsDraft) => {
      const entry = queueRef.current.find((u) => u.key === key);
      patch(key, { draft, dirty: true });
      // Switched to Bibliography after upload: look up now (never for sources).
      if (entry?.item && entry.status === 'done' && draft.kind === 'bibliography' && (!entry.lookup || entry.lookup === 'idle')) {
        void lookupFor(key, entry.item, entry.frontText);
      }
    },
    [patch, lookupFor],
  );

  const lookupAgain = useCallback(
    async (key: string) => {
      const entry = queueRef.current.find((u) => u.key === key);
      if (!entry?.item || !entry.draft) return;
      patch(key, { lookup: 'searching' });
      const found = await lookupDetails(cluesFor(entry.item, entry.draft, entry.frontText));
      patch(key, { lookup: 'done', candidates: found });
    },
    [patch],
  );

  const saveEntry = useCallback(
    async (key: string) => {
      const entry = queueRef.current.find((u) => u.key === key);
      if (!entry?.item || !entry.draft || entry.status !== 'done') return;
      patch(key, { saving: true, saveError: undefined });
      try {
        const { item, renameFailed } = await saveItemDetails(getData(), entry.item, draftToInput(entry.draft, entry.item));
        lib.upsertItem(item);
        patch(key, { saving: false, saved: true, item, dirty: false });
        jobsRef.current.get(key)?.file.onSaved?.(item);
        if (renameFailed) toast(tDetails('renameFailed'));
        // Move on to the next file still to review; after the last one, the dialog closes.
        setReview((r) => {
          if (!r) return r;
          const next = r.keys.find((k) => {
            const u = queueRef.current.find((q) => q.key === k);
            return k !== key && !!u && !u.saved && toCheck(u);
          });
          return next ? { ...r, selected: next } : null;
        });
      } catch (e) {
        patch(key, { saving: false, saveError: e instanceof Error ? e.message : String(e) });
      }
    },
    [lib, patch, toast, tDetails],
  );

  /**
   * Cancel in the upload dialog: the PDFs of this batch not saved yet are removed, item and files
   * (they go to Drive's trash). Ones still uploading or being read are removed as soon as they arrive.
   */
  const cancelReview = useCallback(async () => {
    const r = review;
    if (!r) return;
    const entries = r.keys.map((k) => queueRef.current.find((u) => u.key === k)).filter((u): u is Upload => !!u && !u.saved);
    const now: string[] = [];
    for (const u of entries) {
      if (u.status === 'done' && u.item) now.push(u.item.id);
      else if (u.status === 'waiting' || u.status === 'uploading' || u.status === 'processing') cancelledRef.current.add(u.key);
    }
    const gone = new Set(entries.map((u) => u.key));
    setQueue((q) => q.filter((u) => !gone.has(u.key)));
    setReview(null);
    try {
      await discard(now);
      if (entries.length) toast(t('cancelled', { count: entries.length }));
    } catch (e) {
      await lib.reload();
      toast(e instanceof DriveNotConnectedError ? t('driveNotConnected') : e instanceof Error ? e.message : String(e));
    }
  }, [review, discard, lib, toast, t]);

  const process = useCallback(
    async (item: Item) => {
      if (processing.has(item.id)) return;
      const key = `${Date.now()}-process-${item.id}`;
      setQueue((q) => [
        ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'processing'),
        { key, name: item.drive?.fileName ?? item.title, progress: 0, status: 'processing', itemId: item.id },
      ]);
      await processInto(key, item, undefined, undefined, false);
    },
    [processing, processInto],
  );

  const readInBackground = useCallback(
    (jobs: ToRead[]) => {
      if (!jobs.length) return;
      const key = `${Date.now()}-reading`;
      const total = jobs.length;
      let next = 0;
      let done = 0;
      let failed = 0;
      let annotations = 0;
      const onlyHighlights = jobs.every((j) => j.onlyHighlights);
      setQueue((q) => [
        ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'processing'),
        {
          key,
          name: onlyHighlights ? tHighlights('readingForAnnotations') : t('readingPdfs'),
          progress: 0,
          status: 'processing',
          batch: { done: 0, total, failed: 0, annotations: jobs.some((j) => j.highlights) ? 0 : undefined },
        },
      ]);
      const worker = async () => {
        while (next < jobs.length) {
          const job = jobs[next++];
          setProcessing((s) => new Set(s).add(job.item.id));
          try {
            let extraction: PdfExtraction;
            if (job.onlyHighlights && isProcessed(job.item) && job.item.drive) {
              // The text was read before: only the annotations are needed.
              extraction = job.extraction ?? (await extractPdf(job.file ?? (await getData().readFile(job.item.drive))));
            } else {
              const brought = job.highlights || job.file || job.extraction ? null : await bringText(job.item);
              if (brought) {
                lib.upsertItem(brought);
                continue;
              }
              const read = await processPdf(job.item, { file: job.file, extraction: job.extraction, textFolderName });
              lib.upsertItem(read.item);
              extraction = read.extraction;
            }
            if (job.highlights) annotations += await bringIn(job.item, newFound(extraction), job.highlights);
          } catch {
            failed++; // stays "not processed": "Process" can be tried later
          } finally {
            setProcessing((s) => {
              const rest = new Set(s);
              rest.delete(job.item.id);
              return rest;
            });
            done++;
            patch(key, { progress: done / total, batch: { done, total, failed, annotations: jobs.some((j) => j.highlights) ? annotations : undefined } });
          }
        }
      };
      void Promise.all(Array.from({ length: Math.min(READ_AT_ONCE, total) }, worker)).then(() => patch(key, { status: 'done' }));
    },
    [lib, patch, t, tHighlights, textFolderName, bringIn, newFound],
  );

  /** Attach PDF, last part: store the PDF under the reference's name, make it its file, read it. */
  const attachNow = useCallback(
    async (check: AttachCheck) => {
      const { key, incoming, blob, extraction } = check;
      const item = lib.itemById(check.item.id) ?? check.item;
      if (!canAttachPdf(item)) {
        patch(key, { status: 'error', error: t('attachHasFile') });
        return;
      }
      patch(key, { status: 'uploading', progress: 0, pages: null });
      try {
        const name = attachedPdfName(item).name;
        // From this computer (or a Google Doc made into a PDF): upload. From Drive: a copy inside Drive.
        const drive =
          incoming.from === 'drive'
            ? await getData().copyIntoStorage(incoming.id, name)
            : await getData().storeFile(blob, name, { onProgress: (p) => patch(key, { progress: p }) });
        const googleDoc =
          incoming.from === 'doc'
            ? { fileId: incoming.id, importedAt: new Date().toISOString(), modifiedTime: (await getData().googleDocInfo(incoming.id))?.modifiedTime ?? new Date().toISOString() }
            : null;
        const attached = await attachStoredPdf(getData(), item, drive, googleDoc ? { googleDoc } : {});
        lib.upsertItem(attached);
        patch(key, { progress: 1, item: attached, itemId: attached.id, name });
        markAttaching(item.id, false); // the page is now the reader; reading goes on in the panel
        const done = await processInto(key, attached, blob, extraction);
        if (done) toast(t('attached', { title: attached.title }));
      } catch (e) {
        if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
        else patch(key, { status: 'error', error: e instanceof Error ? e.message : String(e) });
      } finally {
        markAttaching(item.id, false);
      }
    },
    [lib, patch, processInto, t, toast, markAttaching],
  );

  /** Attach PDF, first part: get the PDF, read it, and check it before attaching it. */
  const attachPdf = useCallback(
    async (item: Item, file: File | DrivePick) => {
      const incoming = file instanceof File ? fromDevice(file) : fromPick(file);
      const image = file instanceof File && canAttachImage(item) ? imageExtension(file) : null;
      if (!isPdf(incoming) && !image) {
        toast(t('notPdf'));
        return;
      }
      let location = storage;
      try {
        // Not known yet, or just chosen in the folder dialog: ask the profile.
        if (!location) location = await refreshStorage();
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
        return;
      }
      if (!location) {
        setSetup({ pending: [], attach: { item, file } }); // first time: choose the Qipu folder, then continue
        return;
      }
      const key = `${Date.now()}-attach-${item.id}`;
      if (image && file instanceof File) {
        // A post's screenshot (or an Image source's picture): stored as it is, named after the item.
        markAttaching(item.id, true);
        setQueue((q) => [
          ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'processing'),
          { key, name: file.name, progress: 0, status: 'uploading', itemId: item.id },
        ]);
        try {
          const name = attachedImageName(item, image).name;
          const drive = await getData().storeFile(file, name, { onProgress: (p) => patch(key, { progress: p }) });
          const attached = await attachStoredImage(getData(), item, drive, image, await imageSize(file));
          lib.upsertItem(attached);
          patch(key, { progress: 1, item: attached, itemId: attached.id, name, status: 'done' });
          toast(t('imageAttached', { title: attached.title }));
        } catch (e) {
          if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
          else patch(key, { status: 'error', error: e instanceof Error ? e.message : String(e) });
        } finally {
          markAttaching(item.id, false);
        }
        return;
      }
      markAttaching(item.id, true);
      setQueue((q) => [
        ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'processing'),
        { key, name: incoming.name, progress: 0, status: 'processing', pages: null, itemId: item.id },
      ]);
      try {
        // The PDF itself is needed to read it (and to check its DOI / ISBN) before it is attached.
        const blob =
          incoming.from === 'device'
            ? incoming.file
            : incoming.from === 'doc'
              ? await getData().googleDocPdf(incoming.id)
              : await getData().readFile({ fileId: incoming.id, fileName: incoming.name, fileSize: null, sha256: null });
        // Already another item? Drive's fingerprint of the PDFs in the library, or the Doc it came from.
        let duplicateOf: AttachCheck['duplicateOf'];
        const describe = async (id: string) => {
          const live = lib.itemById(id);
          if (live) return { itemId: id, title: live.title, inTrash: false };
          const gone = (await getData().listItems({ trash: true }).catch(() => [] as Item[])).find((i) => i.id === id);
          return gone ? { itemId: id, title: gone.title, inTrash: true } : undefined;
        };
        if (incoming.from === 'doc') {
          const same = lib.items.find((i) => i.id !== item.id && googleDocLink(i)?.fileId === incoming.id);
          if (same) duplicateOf = await describe(same.id);
        } else {
          const md5 = incoming.from === 'device' ? await md5File(blob).catch(() => null) : await getData().storedFileMd5(incoming.id).catch(() => null);
          if (md5) {
            const labelled = await getData()
              .listLabelledFiles()
              .catch(() => []);
            const same = labelled.find((f) => f.label === 'pdf' && f.md5 === md5 && f.itemId !== item.id);
            if (same) duplicateOf = await describe(same.itemId);
          }
        }
        const extraction = await extractPdf(blob, (done, total) => patch(key, { pages: { done, total } }));
        const check: AttachCheck = { key, item, incoming, blob, extraction, duplicateOf, mismatch: pdfMismatch(item, extraction) };
        if (check.duplicateOf || check.mismatch) {
          patch(key, { status: 'waiting', pages: null });
          setAttachCheck(check);
        } else await attachNow(check);
      } catch (e) {
        markAttaching(item.id, false);
        if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
        else patch(key, { status: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    },
    [storage, refreshStorage, lib, patch, attachNow, t, toast, markAttaching],
  );

  const importHighlights = useCallback((items: Item[]) => {
    const pdfs = items.filter((i) => i.contentSource === 'drive_pdf' && i.drive);
    if (pdfs.length) setColorsFor({ items: pdfs });
  }, []);

  // A pasted text becomes a PDF in the Qipu folder: the first time, choose the folder first.
  const pasteText = useCallback(async () => {
    const location = storage === undefined ? await refreshStorage().catch(() => null) : storage;
    if (location) setPasting(true);
    else setSetup({ pending: [], kind: 'source', paste: true });
  }, [storage, refreshStorage]);

  const api = useMemo<UploadApi>(
    () => ({
      addFiles: (kind?: UploadKind) => setAdding({ kind: kind ?? null }),
      pasteText,
      addReference: () => setNewReference(true),
      upload,
      uploadFromDrive,
      openStorageSetup: () => setSetup({ pending: [] }),
      storage,
      refreshStorage,
      process,
      processing,
      readInBackground,
      importHighlights,
      attachPdf,
      chooseAttach: (item: Item) => setAttachFor(item),
      attaching,
    }),
    [pasteText, upload, uploadFromDrive, storage, refreshStorage, process, processing, readInBackground, importHighlights, attachPdf, attaching],
  );

  const reviewEntries = review ? review.keys.map((k) => queue.find((u) => u.key === k)).filter((u): u is Upload => !!u) : [];
  const toReview = reviewEntries.filter((u) => !u.saved && toCheck(u)).length;
  const duplicateActions = { onOpen: openDuplicate, onRestore: (key: string) => void restoreDuplicate(key), onAddAnyway: addAnyway };
  const dialogOpen = !!review?.open;
  const active = queue.length > 0 && !dialogOpen;
  const finished = queue.every((u) => u.status !== 'waiting' && u.status !== 'uploading' && u.status !== 'processing');
  const uploading = queue.some((u) => u.status === 'waiting' || u.status === 'uploading');
  // On a phone the list covers what is being read: once all went well, with nothing to answer, it goes away.
  const { narrow } = useShell();
  const allWell =
    narrow &&
    active &&
    toReview === 0 &&
    queue.every((u) => u.status === 'done' && !u.pdfAnnotations && !u.batch?.failed && !(u.result && ('failed' in u.result || u.result.copyFailed)));
  useEffect(() => {
    if (!allWell) return;
    const timer = setTimeout(() => {
      setQueue([]);
      setReview(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [allWell]);

  return (
    <UploadContext.Provider value={api}>
      {children}

      {adding && (
        <AddFilesDialog
          kind={adding.kind}
          onDevice={(files) => {
            setAdding(null);
            void upload(files, adding.kind ?? undefined);
          }}
          onDrive={(docs) => {
            setAdding(null);
            void uploadFromDrive(docs, adding.kind ?? undefined);
          }}
          onPaste={() => {
            setAdding(null);
            void pasteText();
          }}
          onWebLink={() => {
            setAdding(null);
            setWebLink(true);
          }}
          onReference={() => {
            setAdding(null);
            setNewReference(true);
          }}
          onImportLibrary={() => {
            setAdding(null);
            setImportingLibrary(true);
          }}
          onClose={() => setAdding(null)}
        />
      )}

      {importingLibrary && <ImportDialog onClose={() => setImportingLibrary(false)} />}
      {newReference && <NewReferenceDialog onClose={() => setNewReference(false)} />}
      {webLink && <NewReferenceDialog web onClose={() => setWebLink(false)} />}

      {pasting && <PasteTextDialog onClose={() => setPasting(false)} />}

      {attachFor && (
        <AttachPdfDialog
          item={attachFor}
          onChosen={(file) => {
            setAttachFor(null);
            void attachPdf(attachFor, file);
          }}
          onClose={() => setAttachFor(null)}
        />
      )}

      {attachCheck && (
        <AttachConfirmDialog
          item={attachCheck.item}
          duplicateOf={attachCheck.duplicateOf}
          mismatch={attachCheck.mismatch ?? null}
          onOpen={(id) => {
            markAttaching(attachCheck.item.id, false);
            setQueue((q) => q.filter((u) => u.key !== attachCheck.key));
            setAttachCheck(null);
            nav.go(itemHref(id));
          }}
          onAttach={() => {
            const check = attachCheck;
            setAttachCheck(null);
            void attachNow(check);
          }}
          onCancel={() => {
            markAttaching(attachCheck.item.id, false);
            setQueue((q) => q.filter((u) => u.key !== attachCheck.key));
            setAttachCheck(null);
          }}
        />
      )}

      {dropping && !adding && !review?.open && !attachFor && (
        <div className="pointer-events-none fixed inset-0 z-[85] flex items-center justify-center bg-scrim/20 p-6">
          <p className="rounded-xl border-2 border-dashed border-accent2 bg-paper px-8 py-6 text-[15px] shadow-xl">
            {dropping.attachTo ? tAttach('dropOnRow', { title: dropping.attachTo }) : t('dropAnywhere')}
          </p>
        </div>
      )}

      {setup && (
        <StorageSetupDialog
          current={storage ?? null}
          onCancel={() => setSetup(null)}
          onDone={(location) => {
            setStorage(location);
            const { pending, kind, paste, attach } = setup;
            setSetup(null);
            if (attach) void attachPdf(attach.item, attach.file);
            else if (paste) setPasting(true);
            else if (pending.length) begin(pending, kind);
          }}
        />
      )}

      {colorsFor && (
        <HighlightColorsDialog
          initial={defaultChoice(palette)}
          palette={palette}
          found={colorsFor.found}
          pdfCount={colorsFor.items?.length}
          onClose={() => setColorsFor(null)}
          onConfirm={async (choice) => {
            if (colorsFor.items) {
              readInBackground(colorsFor.items.map((item) => ({ item, highlights: choice, onlyHighlights: true })));
              setColorsFor(null);
              return;
            }
            if (!colorsFor.item || !colorsFor.found || !colorsFor.key) return;
            try {
              const count = await lib.track(bringIn(colorsFor.item, colorsFor.found, choice));
              patch(colorsFor.key, { pdfAnnotations: undefined, annotationsImported: count });
              setColorsFor(null);
            } catch (e) {
              toast(e instanceof Error ? e.message : String(e));
            }
          }}
        />
      )}

      {review?.open && (
        <UploadDialog
          fileCount={review.kind ? reviewEntries.length : review.files.length}
          kind={review.kind}
          entries={reviewEntries}
          selected={review.selected}
          onChooseKind={chooseKind}
          onSelect={(key) => setReview((r) => (r ? { ...r, selected: key } : r))}
          onDraftChange={changeDraft}
          onLookup={(key) => void lookupAgain(key)}
          onSave={(key) => void saveEntry(key)}
          onCancel={() => void cancelReview()}
          duplicateActions={duplicateActions}
          onClose={() => setReview((r) => (r && r.kind ? { ...r, open: false } : null))}
        />
      )}

      {active && (
        <section
          aria-label={t('title')}
          className="fixed bottom-4 right-4 z-[80] max-md:z-[55] flex w-[340px] max-md:bottom-[calc(76px+env(safe-area-inset-bottom))] max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl border border-dust bg-surface p-3 shadow-xl"
        >
          <header className="flex items-center gap-2">
            <h2 className="flex-1 font-mono text-[10.5px] uppercase tracking-wider text-sage">
              {finished ? t('finished') : uploading ? t('title') : t('processingTitle')}
              {storage && <span className="normal-case"> · {storage.folderName}</span>}
            </h2>
            {finished && (
              <button
                type="button"
                onClick={() => {
                  setQueue([]);
                  setReview(null);
                }}
                aria-label={t('close')}
                className="text-stone hover:text-ink"
              >
                <X size={15} />
              </button>
            )}
          </header>
          {review && toReview > 0 && (
            <button
              type="button"
              onClick={() => setReview((r) => (r ? { ...r, open: true } : r))}
              className="flex items-center justify-between rounded-md bg-accent px-2.5 py-1 text-[13px] text-paper hover:opacity-90"
            >
              {t('review')}
              <span className="text-[12px] opacity-80">{t('pending', { count: toReview })}</span>
            </button>
          )}
          <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {queue.map((u) => (
              <li key={u.key} className="flex flex-col gap-1 text-[13px]">
                <div className="flex items-center gap-2">
                  {u.status === 'done' ? (
                    <Check size={14} className="shrink-0 text-kind-source" />
                  ) : u.status === 'uploading' || u.status === 'processing' ? (
                    <Loader2 size={14} className="shrink-0 animate-spin text-sage" />
                  ) : null}
                  <span className="truncate" title={u.name}>
                    {u.item?.drive?.fileName ?? u.name}
                  </span>
                </div>
                {u.status === 'uploading' && (
                  <div className="h-1 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={Math.round(u.progress * 100)}>
                    <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                  </div>
                )}
                {u.batch && (
                  <>
                    <div className="h-1 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={Math.round(u.progress * 100)}>
                      <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                    </div>
                    <span className="text-[12px] text-stone">
                      {u.status === 'processing' ? t('batchReading', { done: u.batch.done, total: u.batch.total }) : t('batchDone', { count: u.batch.total - u.batch.failed })}
                      {u.batch.annotations !== undefined && <span className="block">{tHighlights('batchAnnotations', { count: u.batch.annotations })}</span>}
                      {u.batch.failed > 0 && <span className="block text-danger">{t('batchFailed', { count: u.batch.failed })}</span>}
                    </span>
                  </>
                )}
                {u.status === 'processing' && !u.batch && (
                  <span className="text-[12px] text-stone">
                    {u.pages ? t('reading', { done: u.pages.done, total: u.pages.total }) : t('saving')}
                  </span>
                )}
                {u.status === 'done' && u.result && <ResultLine result={u.result} />}
                {u.status === 'done' && u.pdfAnnotations && u.item && (
                  <span className="flex flex-wrap items-center gap-x-2 text-[12px] text-stone">
                    {tHighlights('foundInPdf', { count: u.pdfAnnotations.length })}
                    <button
                      type="button"
                      onClick={() => setColorsFor({ key: u.key, item: u.item, found: u.pdfAnnotations })}
                      className="text-accent hover:underline"
                    >
                      {tHighlights('chooseAndImport')}
                    </button>
                  </span>
                )}
                {u.annotationsImported !== undefined && (
                  <span className="text-[12px] text-kind-source">{tHighlights('imported', { count: u.annotationsImported })}</span>
                )}
                {u.status === 'waiting' && <span className="text-[12px] text-stone">{t('waiting')}</span>}
                {u.status === 'notPdf' && <span className="text-[12px] text-danger">{t('notPdf')}</span>}
                {(u.status === 'duplicate' || u.status === 'restored') && <DuplicateLine u={u} actions={duplicateActions} />}
                {u.status === 'error' && <span className="text-[12px] text-danger">{u.error}</span>}
                {u.status === 'drive' && (
                  <span className="flex items-center gap-2 text-[12px] text-danger">
                    {t('driveNotConnected')}
                    <button type="button" onClick={() => void connectDrive(screen)} className="rounded bg-accent px-2 py-0.5 text-paper">
                      {t('connect')}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </UploadContext.Provider>
  );
}

export function ResultLine({ result }: { result: NonNullable<Upload['result']> }) {
  const t = useTranslations('upload');
  if ('failed' in result) return <span className="text-[12px] text-danger">{t('processFailed', { error: result.failed })}</span>;
  if (!result.hasText) return <span className="text-[12px] text-stone">{t('noText')}</span>;
  return (
    <span className="flex flex-col text-[12px] text-stone">
      {t('processedPages', { count: result.pageCount })}
      {result.copyFailed && <span className="text-danger">{t('copyFailed')}</span>}
    </span>
  );
}

export interface DuplicateActions {
  onOpen: (key: string) => void;
  onRestore: (key: string) => void;
  onAddAnyway: (key: string) => void;
}

/** "Already in your library: …" with what can be done about it. */
export function DuplicateLine({ u, actions }: { u: Upload; actions: DuplicateActions }) {
  const t = useTranslations('upload');
  const dup = u.duplicateOf;
  if (!dup) return null;
  if (u.status === 'restored') return <span className="text-[12px] text-kind-source">{t('restored', { title: dup.title })}</span>;
  const link = 'text-accent hover:underline';
  return (
    <span className="flex flex-col gap-1 text-[12px]">
      <span className="text-accent2">{t(dup.inTrash ? 'duplicateInTrash' : 'duplicateInLibrary', { title: dup.title })}</span>
      <span className="flex flex-wrap gap-x-3">
        {dup.inTrash ? (
          <button type="button" onClick={() => actions.onRestore(u.key)} className={link}>
            {t('restore')}
          </button>
        ) : (
          <button type="button" onClick={() => actions.onOpen(u.key)} className={link}>
            {t('openExisting')}
          </button>
        )}
        <button type="button" onClick={() => actions.onAddAnyway(u.key)} className="text-sage hover:text-ink hover:underline">
          {t('addAnyway')}
        </button>
      </span>
    </span>
  );
}

export function useUploads(): UploadApi {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error('useUploads must be used inside <UploadProvider>');
  return ctx;
}
