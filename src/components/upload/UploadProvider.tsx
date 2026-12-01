'use client';

// Adding PDFs (step 4): pick files → (first time) choose the Qipu folder → upload each file to
// Drive with a progress bar → create a bibliography item → process it (read its text for search,
// keep a plain-text copy in Drive, note DOI/ISBN for part 4).
// Parts 4–5 add automatic details and the full upload dialog on top of this.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check, Loader2, X } from 'lucide-react';
import { useLibrary } from '@/components/library/LibraryProvider';
import { getData, StorageNotSetUpError, type Item, type StorageLocation } from '@/data';
import { connectDrive, DriveNotConnectedError } from '@/lib/google/driveAuth';
import { processPdf } from '@/lib/pdf/process';
import { StorageSetupDialog } from './StorageSetupDialog';

type UploadStatus = 'waiting' | 'uploading' | 'processing' | 'done' | 'error' | 'drive' | 'notPdf';
interface Upload {
  key: string;
  name: string;
  progress: number;
  status: UploadStatus;
  error?: string;
  itemId?: string;
  /** While processing: which page is being read. */
  pages?: { done: number; total: number } | null;
  /** After processing. */
  result?: { pageCount: number; hasText: boolean; copyFailed: boolean } | { failed: string };
}

interface UploadApi {
  /** Open the file chooser for PDFs. */
  addPdfs: () => void;
  /** Start uploading these files (also used for drag & drop later). */
  upload: (files: File[]) => Promise<void>;
  /** Choose or change the Qipu folder. */
  openStorageSetup: () => void;
  /** Where files go (undefined = not loaded yet). */
  storage: StorageLocation | null | undefined;
  refreshStorage: () => Promise<StorageLocation | null>;
  /** Process a PDF that is already in the library (the "Process" button). */
  process: (item: Item) => Promise<void>;
  /** Items being processed right now. */
  processing: ReadonlySet<string>;
}

const UploadContext = createContext<UploadApi | null>(null);
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

export function UploadProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('upload');
  const tStorage = useTranslations('storage');
  const lib = useLibrary();
  const pathname = usePathname();
  const input = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<Upload[]>([]);
  const [storage, setStorage] = useState<StorageLocation | null | undefined>(undefined);
  const [setup, setSetup] = useState<{ pending: File[] } | null>(null);
  const [processing, setProcessing] = useState<ReadonlySet<string>>(new Set());
  const textFolderName = tStorage('textFolder');

  const patch = (key: string, change: Partial<Upload>) =>
    setQueue((q) => q.map((u) => (u.key === key ? { ...u, ...change } : u)));

  const refreshStorage = useCallback(async () => {
    const profile = await getData().getProfile();
    setStorage(profile.storage);
    return profile.storage;
  }, []);

  /** Read the text of one PDF item, showing progress in the panel row `key`. */
  const processInto = useCallback(
    async (key: string, item: Item, file?: Blob) => {
      setProcessing((s) => new Set(s).add(item.id));
      patch(key, { status: 'processing', pages: null, itemId: item.id });
      try {
        const done = await processPdf(item, {
          file,
          textFolderName,
          onProgress: (stage, d, total) => patch(key, { pages: stage === 'reading' ? { done: d, total } : null }),
        });
        lib.upsertItem(done.item);
        patch(key, {
          status: 'done',
          result: { pageCount: done.extraction.pageCount, hasText: done.extraction.hasTextLayer, copyFailed: done.copyFailed },
        });
      } catch (e) {
        if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
        else patch(key, { status: 'done', result: { failed: e instanceof Error ? e.message : String(e) } });
      } finally {
        setProcessing((s) => {
          const next = new Set(s);
          next.delete(item.id);
          return next;
        });
      }
    },
    [lib, textFolderName],
  );

  const run = useCallback(
    async (files: File[]) => {
      const jobs = files.map((file, k) => ({ file, key: `${Date.now()}-${k}-${file.name}` }));
      setQueue((q) => [
        ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting'),
        ...jobs.map(({ file, key }) => ({ key, name: file.name, progress: 0, status: (isPdf(file) ? 'waiting' : 'notPdf') as UploadStatus })),
      ]);
      // One at a time: keeps the connection steady for large books.
      for (const { file, key } of jobs) {
        if (!isPdf(file)) continue;
        patch(key, { status: 'uploading' });
        try {
          const drive = await getData().storeFile(file, file.name, { onProgress: (p) => patch(key, { progress: p }) });
          const item = await getData().createItem({
            kind: 'bibliography',
            type: 'document',
            title: file.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim() || file.name,
            contentSource: 'drive_pdf',
            drive,
          });
          lib.upsertItem(item);
          patch(key, { progress: 1 });
          await processInto(key, item, file);
        } catch (e) {
          if (e instanceof DriveNotConnectedError) patch(key, { status: 'drive' });
          else patch(key, { status: 'error', error: e instanceof Error ? e.message : String(e) });
          if (e instanceof DriveNotConnectedError || e instanceof StorageNotSetUpError) break;
        }
      }
    },
    [lib, processInto],
  );

  const process = useCallback(
    async (item: Item) => {
      if (processing.has(item.id)) return;
      const key = `${Date.now()}-process-${item.id}`;
      setQueue((q) => [
        ...q.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'processing'),
        { key, name: item.drive?.fileName ?? item.title, progress: 0, status: 'processing', itemId: item.id },
      ]);
      await processInto(key, item);
    },
    [processing, processInto],
  );

  const upload = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      let location = storage;
      try {
        if (location === undefined) location = await refreshStorage();
      } catch (e) {
        setQueue([{ key: 'profile', name: '', progress: 0, status: 'error', error: e instanceof Error ? e.message : String(e) }]);
        return;
      }
      if (!location) {
        setSetup({ pending: files }); // first time: ask where the Qipu folder goes, then continue
        return;
      }
      await run(files);
    },
    [storage, refreshStorage, run],
  );

  const api = useMemo<UploadApi>(
    () => ({
      addPdfs: () => input.current?.click(),
      upload,
      openStorageSetup: () => setSetup({ pending: [] }),
      storage,
      refreshStorage,
      process,
      processing,
    }),
    [upload, storage, refreshStorage, process, processing],
  );

  const active = queue.length > 0;
  const finished = queue.every((u) => u.status !== 'waiting' && u.status !== 'uploading' && u.status !== 'processing');
  const uploading = queue.some((u) => u.status === 'waiting' || u.status === 'uploading');

  return (
    <UploadContext.Provider value={api}>
      {children}

      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void upload(files);
        }}
      />

      {setup && (
        <StorageSetupDialog
          current={storage ?? null}
          onCancel={() => setSetup(null)}
          onDone={(location) => {
            setStorage(location);
            const pending = setup.pending;
            setSetup(null);
            if (pending.length) void run(pending);
          }}
        />
      )}

      {active && (
        <section
          aria-label={t('title')}
          className="fixed bottom-4 right-4 z-[80] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl border border-dust bg-surface p-3 shadow-xl"
        >
          <header className="flex items-center gap-2">
            <h2 className="flex-1 font-mono text-[10.5px] uppercase tracking-wider text-sage">
              {finished ? t('finished') : uploading ? t('title') : t('processingTitle')}
              {storage && <span className="normal-case"> · {storage.folderName}</span>}
            </h2>
            {finished && (
              <button type="button" onClick={() => setQueue([])} aria-label={t('close')} className="text-stone hover:text-ink">
                <X size={15} />
              </button>
            )}
          </header>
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
                    {u.name}
                  </span>
                </div>
                {u.status === 'uploading' && (
                  <div className="h-1 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={Math.round(u.progress * 100)}>
                    <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                  </div>
                )}
                {u.status === 'processing' && (
                  <span className="text-[12px] text-stone">
                    {u.pages ? t('reading', { done: u.pages.done, total: u.pages.total }) : t('saving')}
                  </span>
                )}
                {u.status === 'done' && u.result && <ResultLine result={u.result} />}
                {u.status === 'waiting' && <span className="text-[12px] text-stone">{t('waiting')}</span>}
                {u.status === 'notPdf' && <span className="text-[12px] text-danger">{t('notPdf')}</span>}
                {u.status === 'error' && <span className="text-[12px] text-danger">{u.error}</span>}
                {u.status === 'drive' && (
                  <span className="flex items-center gap-2 text-[12px] text-danger">
                    {t('driveNotConnected')}
                    <button type="button" onClick={() => void connectDrive(pathname)} className="rounded bg-accent px-2 py-0.5 text-paper">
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

function ResultLine({ result }: { result: NonNullable<Upload['result']> }) {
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

export function useUploads(): UploadApi {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error('useUploads must be used inside <UploadProvider>');
  return ctx;
}
