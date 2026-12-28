'use client';

// Importing a library (spec §5): BibTeX file → PDFs (Drive picker or a computer folder) →
// automatic matching → review (matched · unsure · without PDF · PDFs without reference ·
// duplicates) → import with progress. Safe to repeat: imported references are recognised.

import { useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, ChevronDown, ChevronRight, DriveIcon, FolderOpen, Loader2, PdfIcon, Search } from '@/components/ui/icons';
import { getData, itemComment, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { Modal } from '@/components/ui/Modal';
import { useUploads } from '@/components/upload/UploadProvider';
import { pickDriveFilesById, pickDrivePdfs, type PickerDoc } from '@/lib/google/picker';
import { parseBibtex, type BibEntry, type BibParseResult } from '@/lib/import/bibtex';
import { looksLikePaperpileJson, OLD_STARRED_TAG, parsePaperpileJson, STARRED_TAG } from '@/lib/import/paperpile';
import { md5File } from '@/lib/md5';
import { findDuplicates, matchByContent, matchByName, type Duplicate, type Match } from '@/lib/import/match';
import { guessFolderNames, runImport, type ImportReport, type ImportSource, type PlanRow } from '@/lib/import/run';
import { extractPdf, type PdfExtraction } from '@/lib/pdf/extract';
import { defaultChoice, type HighlightColorChoice } from '@/lib/pdfColors';
import { usePalette } from '@/components/reader/usePalette';
import { HighlightColorsChoice } from '@/components/upload/HighlightColors';
import { ImportEntryDialog } from './ImportEntryDialog';

/** How many files Google's picker is asked to show at once when finding an export's PDFs. */
const FIND_BATCH = 100;

type Step = 'bib' | 'files' | 'matching' | 'review' | 'importing' | 'done';
interface SourceFile {
  id: string;
  name: string;
  path?: string;
  source: ImportSource;
}

const isPdf = (name: string) => /\.pdf$/i.test(name);

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('import');
  const locale = useLocale();
  const lib = useLibrary();
  const uploads = useUploads();

  const [step, setStep] = useState<Step>('bib');
  // Annotations already in the PDFs (spec §6): brought in with the colors chosen here.
  const { palette } = usePalette();
  const tHighlights = useTranslations('pdfHighlights');
  const [bringHighlights, setBringHighlights] = useState(true);
  const [highlightChoice, setHighlightChoice] = useState<HighlightColorChoice | null>(null);
  const colors = highlightChoice ?? defaultChoice(palette);
  const [bib, setBib] = useState<(BibParseResult & { name: string }) | null>(null);
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string }>({ done: 0, total: 0, label: '' });
  const [matches, setMatches] = useState<Map<number, Match>>(new Map());
  const [duplicates, setDuplicates] = useState<Map<number, Duplicate>>(new Map());
  const [extractions, setExtractions] = useState<Map<string, PdfExtraction>>(new Map());
  // Decisions on the review screen.
  const [chosenFile, setChosenFile] = useState<Map<number, string | null>>(new Map());
  const [skipEntries, setSkipEntries] = useState<Set<number>>(new Set());
  const [skipFiles, setSkipFiles] = useState<Set<string>>(new Set());
  /** Duplicates whose PDF is added to the item already in the library (it has none). */
  const [attach, setAttach] = useState<Set<number>>(new Set());
  /** Items in the Trash (references found there are restored, not imported again). */
  const [trashedItems, setTrashedItems] = useState<Item[]>([]);
  /** Duplicates in the Trash to bring back. */
  const [restore, setRestore] = useState<Set<number>>(new Set());
  /** PDFs without a reference that are identical to a PDF already in the library (not imported unless ticked). */
  const [samePdf, setSamePdf] = useState<Map<string, { title: string; inTrash: boolean }>>(new Map());
  /** Extra PDFs of a reference that already has one (Paperpile allows several): file id → entry index. */
  const [extraPdfs, setExtraPdfs] = useState<Map<string, number>>(new Map());
  const [report, setReport] = useState<ImportReport | null>(null);
  /** Folder paths whose "/" is part of the name (one project), not a subfolder. */
  const [folderNames, setFolderNames] = useState<Set<string>>(new Set());
  const stop = useRef(false);

  const bibInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  /** References whose details were checked or changed in the details screen (by their place in the export). */
  const [edited, setEdited] = useState<Map<number, BibEntry>>(new Map());
  const [opened, setOpened] = useState<number | null>(null);
  const entries = useMemo(() => (bib?.entries ?? []).map((e, i) => edited.get(i) ?? e), [bib, edited]);
  const folderPaths = useMemo(() => [...new Set(entries.flatMap((e) => e.folders ?? []))].sort((a, b) => a.localeCompare(b)), [entries]);

  // ── Step 1: the BibTeX file ──
  const readBib = async (file: File) => {
    setError(null);
    const content = await file.text();
    const parsed = looksLikePaperpileJson(content) ? parsePaperpileJson(content) : parseBibtex(content);
    if (parsed.entries.length === 0) {
      setError(t('noEntries'));
      return;
    }
    setBib({ ...parsed, name: file.name });
    setEdited(new Map());
    setFolderNames(guessFolderNames([...new Set(parsed.entries.flatMap((e) => e.folders ?? []))]));
  };

  // ── Step 2: the PDFs ──
  const addLocal = (list: FileList | null) => {
    const picked = [...(list ?? [])].filter((f) => isPdf(f.name));
    setFiles((prev) => {
      const known = new Set(prev.map((f) => f.id));
      const next = picked
        .map((file): SourceFile => {
          const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          return { id: `local:${path}:${file.size}`, name: file.name, path, source: { kind: 'local', file, name: file.name } };
        })
        .filter((f) => !known.has(f.id));
      return [...prev, ...next];
    });
  };

  const addDriveDocs = (docs: PickerDoc[]) =>
    setFiles((prev) => {
      const known = new Set(prev.map((f) => f.id));
      return [
        ...prev,
        ...docs
          .filter((d) => isPdf(d.name) || d.mimeType === 'application/pdf')
          .filter((d) => !known.has(d.id))
          .map((d): SourceFile => ({ id: d.id, name: d.name, source: { kind: 'drive', id: d.id, name: d.name } })),
      ];
    });

  const addFromDrive = async () => {
    setError(null);
    try {
      const docs = await pickDrivePdfs({ title: t('pickDrive'), locale });
      if (docs) addDriveDocs(docs);
    } catch (e) {
      setError(t('pickerError', { error: e instanceof Error ? e.message : String(e) }));
    }
  };

  // The PDFs a Paperpile export names, by their Drive ids: Google's picker shows just those, in
  // rounds (a very long list of ids may not fit in one), and the user selects them all.
  const wantedIds = useMemo(() => [...new Set(entries.flatMap((e) => e.driveIds ?? []))], [entries]);
  const chosenIds = useMemo(() => new Set(files.map((f) => f.id)), [files]);
  const foundCount = wantedIds.filter((id) => chosenIds.has(id)).length;
  const [finding, setFinding] = useState<{ round: number; rounds: number } | null>(null);
  const [searched, setSearched] = useState(false);
  const findInDrive = async () => {
    setError(null);
    const todo = wantedIds.filter((id) => !chosenIds.has(id));
    const rounds = Math.ceil(todo.length / FIND_BATCH);
    try {
      for (let r = 0; r < rounds; r++) {
        const batch = todo.slice(r * FIND_BATCH, (r + 1) * FIND_BATCH);
        setFinding({ round: r + 1, rounds });
        const docs = await pickDriveFilesById({ title: t('findTitle', { round: r + 1, rounds, count: batch.length }), locale, fileIds: batch });
        if (!docs) break;
        addDriveDocs(docs);
      }
    } catch (e) {
      setError(t('pickerError', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setFinding(null);
      setSearched(true);
    }
  };

  // ── Step 3: matching ──
  const compare = async () => {
    setStep('matching');
    stop.current = false;
    const trashed = await getData().listItems({ trash: true }).catch(() => [] as Item[]);
    setTrashedItems(trashed);
    const dups = findDuplicates(entries, [...lib.items, ...trashed]);
    const found = matchByName(entries, files);
    // PDFs whose names say nothing: look inside them (DOI, title on the first pages).
    const used = new Set([...found.values()].map((m) => m.fileId));
    const loose = files.filter((f) => !used.has(f.id));
    const read = new Map<string, PdfExtraction>();
    let open = entries.map((_, i) => i).filter((i) => !found.has(i) && !dups.has(i));
    for (const [n, f] of loose.entries()) {
      if (stop.current || open.length === 0) break;
      setProgress({ done: n, total: loose.length, label: f.name });
      try {
        const blob = f.source.kind === 'local' ? f.source.file : await getData().readFile({ fileId: f.id, fileName: f.name, fileSize: null, sha256: null });
        const ex = await extractPdf(blob);
        read.set(f.id, ex);
        const hit = matchByContent(entries, open, { dois: ex.dois, frontText: ex.pages.slice(0, 2).join('\n') });
        if (hit) {
          found.set(hit.entry, { fileId: f.id, level: hit.level, reason: hit.reason, score: hit.score });
          open = open.filter((i) => i !== hit.entry);
        }
      } catch {
        // Unreadable PDF: it stays a PDF without reference.
      }
    }
    // PDFs left without a reference: are they the same file as a PDF already in the library?
    const same = new Map<string, { title: string; inTrash: boolean }>();
    const taken = new Set([...found.values()].map((m) => m.fileId));
    const left = files.filter((f) => !taken.has(f.id));
    if (left.length && !stop.current) {
      const known = new Map<string, string>();
      try {
        for (const f of await getData().listLabelledFiles()) if (f.label === 'pdf' && f.md5) known.set(f.md5, f.itemId);
      } catch {
        // Cannot check now: they are listed as PDFs without reference.
      }
      for (const [n, f] of (known.size ? left : []).entries()) {
        if (stop.current) break;
        setProgress({ done: n, total: left.length, label: f.name });
        const md5 = await (f.source.kind === 'local' ? md5File(f.source.file) : getData().storedFileMd5(f.source.id)).catch(() => null);
        const itemId = md5 ? known.get(md5) : undefined;
        const item = itemId ? (lib.itemById(itemId) ?? trashed.find((i) => i.id === itemId)) : undefined;
        if (item) same.set(f.id, { title: item.title, inTrash: !!item.deletedAt });
      }
    }
    const itemOf = (id: string) => lib.itemById(id) ?? trashed.find((i) => i.id === id);
    setExtractions(read);
    setMatches(found);
    setDuplicates(dups);
    setChosenFile(new Map([...found].map(([i, m]) => [i, m.fileId])));
    setSkipEntries(new Set(dups.keys()));
    setAttach(new Set([...dups].filter(([i, d]) => found.has(i) && d.itemId && !itemOf(d.itemId)?.drive).map(([i]) => i)));
    setRestore(new Set([...dups].filter(([, d]) => d.inTrash).map(([i]) => i)));
    // A reference's other PDFs (Paperpile can hold several): left out unless ticked, since an item has one PDF.
    const picked = new Set(files.map((f) => f.id));
    const chosen = new Set([...found.values()].map((m) => m.fileId));
    const extra = new Map<string, number>();
    entries.forEach((e, i) => {
      for (const id of e.driveIds ?? []) if (picked.has(id) && !chosen.has(id) && !extra.has(id)) extra.set(id, i);
    });
    setExtraPdfs(extra);
    setSamePdf(same);
    setSkipFiles(new Set([...same.keys(), ...extra.keys()]));
    setStep('review');
  };

  // ── Review: what will be imported ──
  const assigned = useMemo(() => {
    const s = new Set<string>();
    chosenFile.forEach((id, i) => id && !skipEntries.has(i) && s.add(id));
    return s;
  }, [chosenFile, skipEntries]);
  const orphans = files.filter((f) => !assigned.has(f.id) && ![...chosenFile.values()].includes(f.id));
  const groups = useMemo(() => {
    const matched: number[] = [];
    const unsure: number[] = [];
    const noFile: number[] = [];
    const dups: number[] = [];
    entries.forEach((_, i) => {
      if (duplicates.has(i)) dups.push(i);
      else if (!matches.has(i)) noFile.push(i);
      else if (matches.get(i)!.level === 'sure') matched.push(i);
      else unsure.push(i);
    });
    return { matched, unsure, noFile, dups };
  }, [entries, matches, duplicates]);

  /** Rows that only give an item already in the library its comment or star. */
  const fillOnly = (r: PlanRow) => !!r.attachTo && !r.source && !r.restore;
  const plan: PlanRow[] = useMemo(() => {
    const byId = new Map(files.map((f) => [f.id, f]));
    const rows: PlanRow[] = [];
    entries.forEach((entry, i) => {
      const f = chosenFile.get(i) ? byId.get(chosenFile.get(i)!) : undefined;
      const dup = duplicates.get(i);
      const existing = dup?.itemId ? (lib.itemById(dup.itemId) ?? trashedItems.find((x) => x.id === dup.itemId)) : undefined;
      const attaching = attach.has(i) && !!f && !!existing;
      const restoring = !!dup?.inTrash && restore.has(i) && !!existing;
      // Already in the library: it can still get its comment and star from the export.
      const fill = existing && (!dup?.inTrash || restoring) ? fillFrom(entry, existing, lib.facts.tagPathsByItem.get(existing.id) ?? []) : undefined;
      if (existing && (attaching || restoring || fill)) {
        rows.push({ entry, source: attaching ? f!.source : null, extraction: attaching ? extractions.get(f!.id) : undefined, attachTo: existing, restore: restoring, fill });
        return;
      }
      if (skipEntries.has(i)) return;
      rows.push({ entry, source: f?.source ?? null, extraction: f ? extractions.get(f.id) : undefined });
    });
    for (const f of orphans) if (!skipFiles.has(f.id)) rows.push({ entry: null, source: f.source, extraction: extractions.get(f.id) });
    return rows;
  }, [entries, files, chosenFile, skipEntries, skipFiles, orphans, extractions, attach, duplicates, lib, restore, trashedItems]);
  const fillRows = plan.filter(fillOnly).length;
  const mainRows = plan.length - fillRows;

  // ── Step 4: import ──
  const start = async () => {
    // The Qipu folder must exist before files can be copied into it.
    if (plan.some((r) => r.source) && !(uploads.storage ?? (await uploads.refreshStorage().catch(() => null)))) {
      uploads.openStorageSetup();
      return;
    }
    setStep('importing');
    stop.current = false;
    const result = await runImport(getData(), plan, {
      onProgress: (done, total, label) => setProgress({ done, total, label }),
      shouldStop: () => stop.current,
      folderNames,
    });
    setReport(result);
    await lib.reload();
    setStep('done');
    // The library is ready; the PDFs' text is read in the background (see the panel at the bottom right).
    uploads.readInBackground(bringHighlights ? result.toRead.map((job) => ({ ...job, highlights: colors })) : result.toRead);
  };

  const busy = step === 'matching' || step === 'importing';
  const fileName = (id: string | null | undefined) => files.find((f) => f.id === id)?.name ?? '';
  const reasonLabel = (m: Match) => t(m.reason === 'drive' ? 'byDrive' : m.reason === 'path' ? 'byPath' : m.reason === 'name' ? 'byName' : m.reason === 'doi' ? 'byDoi' : 'byContent');
  const freeFiles = (current: string | null | undefined) => files.filter((f) => f.id === current || !assigned.has(f.id));

  const primary = 'flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  const secondary = 'rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand';

  const footer =
    step === 'bib' ? (
      <>
        <button type="button" onClick={onClose} className={secondary}>{t('back')}</button>
        <button type="button" disabled={!bib} onClick={() => setStep('files')} className={primary}>{t('filesTitle')}</button>
      </>
    ) : step === 'files' ? (
      <>
        <button type="button" onClick={() => setStep('bib')} className={secondary}>{t('back')}</button>
        <button type="button" onClick={() => void compare()} className={primary}>{files.length ? t('compare') : t('noPdfs')}</button>
      </>
    ) : step === 'matching' ? (
      <button type="button" onClick={() => (stop.current = true)} className={secondary}>{t('skipReading')}</button>
    ) : step === 'review' ? (
      <>
        <button type="button" onClick={() => setStep('files')} className={secondary}>{t('back')}</button>
        <button type="button" disabled={plan.length === 0} onClick={() => void start()} className={primary}>
          {mainRows ? t('importButton', { count: mainRows }) : t('fillButton', { count: fillRows })}
        </button>
      </>
    ) : step === 'importing' ? (
      <button type="button" onClick={() => (stop.current = true)} className={secondary}>{t('stop')}</button>
    ) : (
      <button type="button" onClick={onClose} className={primary}>OK</button>
    );

  return (
    <Modal title={t('title')} onClose={onClose} busy={busy} width="max-w-[820px]" footer={footer}>
      <input ref={bibInput} type="file" accept=".json,.bib,.bibtex,.txt,application/json,text/x-bibtex,application/x-bibtex" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readBib(f); }} />
      <input ref={folderInput} type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={(e) => { addLocal(e.target.files); e.target.value = ''; }} />
      <input ref={filesInput} type="file" hidden multiple accept="application/pdf,.pdf" onChange={(e) => { addLocal(e.target.files); e.target.value = ''; }} />

      {step === 'bib' && (
        <>
          <p className="text-[13.5px] text-sage">{t('bibIntro')}</p>
          <button type="button" onClick={() => bibInput.current?.click()} className="flex items-center gap-2 self-start rounded-md border border-dust bg-surface px-3 py-1.5 text-[13.5px] hover:border-stone">
            <PdfIcon size={15} /> {t('chooseBib')}
          </button>
          {bib && (
            <div className="flex flex-col gap-1 rounded-md bg-cream px-3 py-2 text-[13px]">
              <span className="flex items-center gap-1.5 font-medium"><Check size={14} className="text-kind-source" /> {t('readBib', { count: bib.entries.length, name: bib.name })}</span>
              <span className="text-sage">{t('withLabels', { count: bib.entries.filter((e) => e.tags.length).length })}</span>
              {folderPaths.length > 0 && (
                <span className="text-sage">
                  {t('folders', { count: folderPaths.length })}: {folderPaths.slice(0, 8).join(' · ')}
                  {folderPaths.length > 8 ? ' …' : ''}
                </span>
              )}
              {folderPaths.some((p) => p.includes('/')) && (
                <div className="mt-1.5 flex flex-col gap-1.5 border-t border-dust pt-2">
                  <span className="text-[12.5px] text-sage">{t('slashQuestion')}</span>
                  {folderPaths
                    .filter((p) => p.includes('/'))
                    .map((p) => {
                      const oneName = folderNames.has(p);
                      return (
                        <div key={p} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                          <span className="font-medium">{p}</span>
                          <span className="flex gap-0.5 rounded-md bg-sand p-0.5">
                            <button type="button" aria-pressed={!oneName} onClick={() => setFolderNames(toggleTo(folderNames, p, false))} className="font-body rounded px-2 py-0.5 text-sage aria-pressed:bg-surface aria-pressed:text-ink">
                              {t('slashSub', { parent: p.slice(0, p.lastIndexOf('/')), child: p.slice(p.lastIndexOf('/') + 1) })}
                            </button>
                            <button type="button" aria-pressed={oneName} onClick={() => setFolderNames(toggleTo(folderNames, p, true))} className="font-body rounded px-2 py-0.5 text-sage aria-pressed:bg-surface aria-pressed:text-ink">
                              {t('slashName')}
                            </button>
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
              {bib.entries.some((e) => e.addedAt) && <span className="text-sage">{t('keepsDates')}</span>}
              {bib.problems.length > 0 && <span className="text-danger">{t('problems', { count: bib.problems.length })}</span>}
            </div>
          )}
        </>
      )}

      {step === 'files' && (
        <>
          <p className="text-[13.5px] text-sage">{t('filesIntro')}</p>
          {wantedIds.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-accent2 bg-softer p-3">
              <button
                type="button"
                disabled={!!finding || foundCount === wantedIds.length}
                onClick={() => void findInDrive()}
                className="flex items-start gap-3 text-left disabled:cursor-default"
              >
                <span className="mt-0.5 text-accent">{finding ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}</span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-[14px] font-medium">
                    {finding
                      ? t('findRound', { round: finding.round, rounds: finding.rounds })
                      : foundCount === 0
                        ? t('findInDrive', { count: wantedIds.length })
                        : foundCount < wantedIds.length
                          ? t('findRest', { count: wantedIds.length - foundCount })
                          : t('findAllFound')}
                  </span>
                  <span className="font-body text-[12.5px] text-sage">{t('findHint', { batch: FIND_BATCH })}</span>
                </span>
              </button>
              {(foundCount > 0 || searched) && (
                <p className="text-[13px]">
                  <Check size={14} className="mr-1 inline text-kind-source" />
                  {t('findFound', { found: foundCount, total: wantedIds.length })}
                  {searched && !finding && foundCount < wantedIds.length && <span className="text-sage"> {t('findMissing', { count: wantedIds.length - foundCount })}</span>}
                </p>
              )}
            </div>
          )}
          <SourceButton icon={<DriveIcon size={16} />} label={t('pickDrive')} hint={t('pickDriveHint')} onClick={() => void addFromDrive()} />
          <SourceButton icon={<FolderOpen size={16} />} label={t('pickFolder')} hint={t('pickFolderHint')} onClick={() => folderInput.current?.click()} />
          <button type="button" onClick={() => filesInput.current?.click()} className="self-start text-[13px] text-accent hover:underline">{t('pickFiles')}</button>
          {files.length > 0 && <p className="flex items-center gap-1.5 text-[13.5px] font-medium"><Check size={14} className="text-kind-source" /> {t('filesChosen', { count: files.length })}</p>}
        </>
      )}

      {(step === 'matching' || step === 'importing') && (
        <div className="flex flex-col gap-2 py-4">
          <p className="flex items-center gap-2 text-[14px]">
            <Loader2 size={15} className="animate-spin" />
            {step === 'matching'
              ? progress.total ? t('readingUnmatched', { done: progress.done, total: progress.total }) : t('matching')
              : t('importing', { done: progress.done, total: progress.total })}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={progress.done} aria-valuemax={progress.total}>
            <div className="h-full bg-accent transition-[width]" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
          {progress.label && <p className="truncate text-[12.5px] text-stone">{t('current', { title: progress.label })}</p>}
          {step === 'importing' && <p className="text-[12.5px] text-sage">{t('dontClose')}</p>}
        </div>
      )}

      {step === 'review' && (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-sage">{t('reviewIntro')}</p>
          {fillRows > 0 && (
            <p className="flex items-center gap-1.5 text-[13px]">
              <Check size={14} className="text-kind-source" /> {t('fillNote', { count: fillRows })}
            </p>
          )}
          <Section label={t('secMatched')} count={groups.matched.length} open={false}>
            {groups.matched.map((i) => (
              <Row key={i} checked={!skipEntries.has(i)} onToggle={() => setSkipEntries(toggle(skipEntries, i))} onOpen={() => setOpened(i)} edited={edited.has(i)} title={entries[i].title} detail={`${fileName(chosenFile.get(i))} · ${reasonLabel(matches.get(i)!)}`} />
            ))}
          </Section>
          <Section label={t('secUnsure')} count={groups.unsure.length} open>
            {groups.unsure.map((i) => (
              <Row key={i} checked={!skipEntries.has(i)} onToggle={() => setSkipEntries(toggle(skipEntries, i))} onOpen={() => setOpened(i)} edited={edited.has(i)} title={entries[i].title}>
                <select
                  value={chosenFile.get(i) ?? ''}
                  onChange={(e) => setChosenFile(new Map(chosenFile).set(i, e.target.value || null))}
                  className="mt-1 w-full min-w-0 rounded-md border border-dust bg-surface px-2 py-1 text-[12.5px]"
                >
                  <option value="">{t('noFile')}</option>
                  {freeFiles(chosenFile.get(i)).map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </Row>
            ))}
          </Section>
          <Section label={t('secNoFile')} count={groups.noFile.length} open={false}>
            {groups.noFile.map((i) => (
              <Row key={i} checked={!skipEntries.has(i)} onToggle={() => setSkipEntries(toggle(skipEntries, i))} onOpen={() => setOpened(i)} edited={edited.has(i)} title={entries[i].title} />
            ))}
          </Section>
          <Section label={t('secOrphans')} count={orphans.filter((f) => !samePdf.has(f.id) && !extraPdfs.has(f.id)).length} open={orphans.length <= 20} note={t('orphanNote')}>
            {orphans.filter((f) => !samePdf.has(f.id) && !extraPdfs.has(f.id)).map((f) => (
              <Row key={f.id} checked={!skipFiles.has(f.id)} onToggle={() => setSkipFiles(toggle(skipFiles, f.id))} title={f.name} />
            ))}
          </Section>
          <Section label={t('secExtraPdfs')} count={orphans.filter((f) => extraPdfs.has(f.id)).length} open={false} note={t('extraPdfsNote')}>
            {orphans.filter((f) => extraPdfs.has(f.id)).map((f) => (
              <Row key={f.id} checked={!skipFiles.has(f.id)} onToggle={() => setSkipFiles(toggle(skipFiles, f.id))} title={f.name} detail={t('extraPdfOf', { title: entries[extraPdfs.get(f.id)!].title || '—' })} />
            ))}
          </Section>
          <Section label={t('secDuplicates')} count={groups.dups.length + samePdf.size} open={groups.dups.some((i) => duplicates.get(i)!.inTrash)}>
            {groups.dups.map((i) => {
              const d = duplicates.get(i)!;
              const why = d.why === 'imported' ? 'dupImported' : d.why === 'doi' ? 'dupDoi' : d.why === 'title' ? 'dupTitle' : 'dupRepeated';
              const file = chosenFile.get(i);
              const existing = d.itemId ? (lib.itemById(d.itemId) ?? trashedItems.find((x) => x.id === d.itemId)) : undefined;
              const canAttach = !!file && !!existing && !existing.drive;
              if (d.inTrash)
                return (
                  <Row
                    key={i}
                    checked={restore.has(i)}
                    onToggle={() => setRestore(toggle(restore, i))}
                    title={entries[i].title}
                    detail={`${t(why)} · ${t('dupInTrash')}${canAttach && attach.has(i) ? ` · ${t('dupAttach', { file: fileName(file) })}` : ''}`}
                  />
                );
              return canAttach ? (
                <Row key={i} checked={attach.has(i)} onToggle={() => setAttach(toggle(attach, i))} title={entries[i].title} detail={`${t(why)} · ${t('dupAttach', { file: fileName(file) })}`} />
              ) : (
                <Row key={i} title={entries[i].title} detail={t(why)} />
              );
            })}
            {[...samePdf].map(([id, same]) => (
              <Row
                key={id}
                checked={!skipFiles.has(id)}
                onToggle={() => setSkipFiles(toggle(skipFiles, id))}
                title={files.find((f) => f.id === id)?.name ?? id}
                detail={t(same.inTrash ? 'dupSamePdfTrash' : 'dupSamePdf', { title: same.title })}
              />
            ))}
          </Section>
          {plan.some((r) => r.source) && (
            <div className="flex flex-col gap-2 rounded-lg border border-dust bg-paper p-3">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium">
                <input type="checkbox" checked={bringHighlights} onChange={(e) => setBringHighlights(e.target.checked)} />
                {tHighlights('importThem')}
              </label>
              {bringHighlights && (
                <>
                  <p className="text-[12px] text-sage">{tHighlights('intro')}</p>
                  <HighlightColorsChoice value={colors} onChange={setHighlightChoice} palette={palette} />
                </>
              )}
            </div>
          )}
          {bib && bib.problems.length > 0 && (
            <Section label={t('secProblems')} count={bib.problems.length} open={false}>
              {bib.problems.map((p, k) => (
                <li key={k} className="px-1 py-1 text-[12.5px] text-danger">{p.key ?? '?'} — {p.message}</li>
              ))}
            </Section>
          )}
        </div>
      )}

      {step === 'done' && report && (
        <div className="flex flex-col gap-1.5 py-2 text-[14px]">
          <p className="flex items-center gap-2 font-medium"><Check size={16} className="text-kind-source" /> {t('done', { count: report.created.length })}</p>
          {report.attached > 0 && <p className="text-[13px] text-sage">{t('attachedCount', { count: report.attached })}</p>}
          {report.restored > 0 && <p className="text-[13px] text-sage">{t('restoredCount', { count: report.restored })}</p>}
          {report.stopped && <p className="text-[13px] text-sage">{t('stoppedNote')}</p>}
          {report.filled > 0 && <p className="text-[13px] text-sage">{t('filledCount', { count: report.filled })}</p>}
          {report.toRead.length > 0 && <p className="text-[13px] text-sage">{t('readingInBackground', { count: report.toRead.length })}</p>}
          {report.failed.length > 0 && (
            <>
              <p className="text-[13px] text-danger">{t('failedCount', { count: report.failed.length })}</p>
              <ul className="max-h-40 overflow-y-auto text-[12.5px] text-sage">
                {report.failed.map((f, k) => <li key={k}>{f.title} — {f.error}</li>)}
              </ul>
            </>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      {opened !== null && entries[opened] && (
        <ImportEntryDialog entry={entries[opened]} onUse={(e) => setEdited(new Map(edited).set(opened, e))} onClose={() => setOpened(null)} />
      )}
    </Modal>
  );
}

/** What an item already in the library lacks from its reference: its comment (if it has none) and the star. */
function fillFrom(entry: BibEntry, item: Item, tags: string[]): PlanRow['fill'] {
  const annote = typeof entry.csl.annote === 'string' && entry.csl.annote && !itemComment(item) ? entry.csl.annote : undefined;
  const star = entry.tags.includes(STARRED_TAG) && !tags.some((p) => p === STARRED_TAG || p.toLowerCase() === OLD_STARRED_TAG);
  return annote || star ? { annote, tags: star ? [...tags, STARRED_TAG] : undefined } : undefined;
}

function toggleTo<T>(set: Set<T>, value: T, on: boolean): Set<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function SourceButton(props: { icon: React.ReactNode; label: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={props.onClick} className="flex items-start gap-3 rounded-lg border border-dust bg-surface p-3 text-left hover:border-accent2 hover:bg-softer">
      <span className="mt-0.5 text-sage">{props.icon}</span>
      <span className="flex flex-col gap-0.5">
        <span className="text-[14px] font-medium">{props.label}</span>
        <span className="font-body text-[12.5px] text-sage">{props.hint}</span>
      </span>
    </button>
  );
}

function Section(props: { label: string; count: number; open: boolean; note?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(props.open);
  if (props.count === 0) return null;
  return (
    <section className="rounded-lg border border-dust bg-surface">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="text-[13.5px] font-medium">{props.label}</span>
        <span className="font-mono text-[12px] text-stone">{props.count}</span>
      </button>
      {open && (
        <div className="border-t border-sand px-3 pb-2">
          {props.note && <p className="pt-2 text-[12px] text-stone">{props.note}</p>}
          <ul className="flex max-h-72 flex-col overflow-y-auto">{props.children}</ul>
        </div>
      )}
    </section>
  );
}

function Row(props: { checked?: boolean; onToggle?: () => void; onOpen?: () => void; edited?: boolean; title: string; detail?: string; children?: React.ReactNode }) {
  const t = useTranslations('import');
  return (
    <li className="flex items-start gap-2 border-b border-sand py-1.5 last:border-b-0">
      {props.onToggle ? (
        <input type="checkbox" checked={props.checked} onChange={props.onToggle} className="mt-1 accent-accent" aria-label={props.title} />
      ) : (
        <span className="mt-1 w-[13px] shrink-0" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        {props.onOpen ? (
          <button type="button" onClick={props.onOpen} title={t('openDetails')} className="font-body truncate text-left text-[13px] hover:text-accent hover:underline">
            {props.title || '—'}
            {props.edited && <span className="ml-1.5 font-mono text-[10.5px] uppercase tracking-wider text-kind-source">{t('edited')}</span>}
          </button>
        ) : (
          <span className="truncate text-[13px]" title={props.title}>{props.title || '—'}</span>
        )}
        {props.detail && <span className="truncate text-[12px] text-stone" title={props.detail}>{props.detail}</span>}
        {props.children}
      </span>
    </li>
  );
}
