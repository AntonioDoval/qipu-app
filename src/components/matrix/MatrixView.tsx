'use client';

// A matrix (spec §7C): a note whose rows are sources and whose columns are searches; each cell holds
// what that column finds in that source: annotations first, then (with "annotations + text") passages
// of the text. Dynamic: computed from the library each time. The settings live in the note's
// metadata; its text is the table in Markdown (kept current here and in the .md copy in Drive), so
// other apps can read it. The right panel holds the matrix's Info. Which sources are rows is changed
// from the first column's heading (Edit rows), each column from its own heading, and whether cells
// show text in the toolbar (each column can choose its own way). The title and properties stay in
// place when the table scrolls sideways.

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ConfirmDelete } from '@/components/ui/ConfirmDelete';
import { ArrowLeft, Download, MessageSquare, Plus, Search, SlidersHorizontal, X } from '@/components/ui/icons';
import { ItemDetails } from '@/components/library/ItemDetails';
import { useLibrary } from '@/components/library/LibraryProvider';
import { SourceFilters, TagFilter, TagsChoice } from '@/components/library/FilterPanel';
import { Passages } from '@/components/library/Passages';
import { saveFile } from '@/components/library/useDownload';
import { NoteProperties } from '@/components/note/NoteProperties';
import { OtherVersionNotice } from '@/components/note/OtherVersionNotice';
import { TextHereNotice } from '@/components/library/TextHereNotice';
import { annotationTop } from '@/components/reader/geometry';
import { usePalette } from '@/components/reader/usePalette';
import { PhoneItemBar } from '@/components/phone/DetailsButton';
import { KindIcon } from '@/components/shell/KindIcon';
import { useShell } from '@/components/shell/ShellProvider';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { Loading } from '@/components/ui/Loading';
import { Popover } from '@/components/ui/Popover';
import { SearchPick } from '@/components/ui/SearchPick';
import { ConflictError, getData, type Item, type ItemKind, type PagePassage } from '@/data';
import { keepOtherVersion } from '@/data/otherVersion';
import { useOpenView, whenSaved } from '@/lib/libraryChanged';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { timeAgo } from '@/lib/format';
import { noteDraft, noteFileName } from '@/lib/markdownCopies';
import {
  addSearchColumn,
  columnLabel,
  columnTextToo,
  EMPTY_SEARCH,
  matrixCells,
  matrixRowLabel,
  matrixRows,
  matrixSettings,
  moveColumn,
  orphanComments,
  removeColumn,
  rowFilter,
  rowIsEmpty,
  searchIsEmpty,
  suggestedTags,
  tagColumns,
  tagSearch,
  typeKeysOf,
  type ColumnCells,
  type MatrixComment,
  type MatrixSearch,
  type MatrixSettings,
} from '@/lib/matrix';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { parseSearch } from '@/lib/searchWords';
import type { SearchPassage } from '@/lib/searchResults';
import { tagLabel } from '@/lib/tags';
import { cachedPages, pageQueries, rememberPages } from './matrixPages';
import { PhoneMatrix } from './PhoneMatrix';
import { useMatrixFiles } from './useMatrixFiles';
import { itemHref } from '@/lib/itemHref';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'error';
const AUTOSAVE_MS = 700;
/** Rows are sources: bibliography and sources, never notes. */
const ROW_KINDS: ItemKind[] = ['source', 'bibliography'];

export function MatrixView({ id }: { id: string }) {
  const t = useTranslations('matrix');
  const tNote = useTranslations('note');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const lib = useLibrary();
  const files = useMatrixFiles();
  /** On a phone the matrix is only read: nothing is saved but a change made just before (a window made narrow). */
  const { narrow } = useShell();
  const { palette } = usePalette();
  const colors = palette.map((p) => p.color);

  const [note, setNote] = useState<Item | null>(null);
  const [missing, setMissing] = useState(false);
  const [title, setTitle] = useState('');
  const [settings, setSettings] = useState<MatrixSettings | null>(null);
  const [askComment, setAskComment] = useState<MatrixComment | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [now, setNow] = useState(() => new Date());

  // What the database has, and what is shown now (readable from timers and when leaving).
  const saved = useRef({ title: '', metadata: '', body: '', revision: 0 });
  const latest = useRef<{ title: string; settings: MatrixSettings | null; note: Item | null }>({ title: '', settings: null, note: null });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = async () => {
    const item = await getData().getItem(id);
    if (!item || item.kind !== 'note' || item.deletedAt) {
      setMissing(true);
      return;
    }
    const s = matrixSettings(item, typeKeysOf(lib.items));
    saved.current = { title: item.title, metadata: JSON.stringify(item.metadata ?? {}), body: item.body ?? '', revision: item.revision };
    latest.current = { title: item.title, settings: s, note: item };
    setNote(item);
    setTitle(item.title);
    setSettings(s);
    setSaveState('saved');
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes after the data arrives
    void load();
    void getData().markOpened(id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per matrix (the page gives each its own view)
  }, [id]);

  // ── Rows, and the text passages of PDFs (from the database; kept for the session) ──
  const rows = useMemo(() => (settings ? matrixRows(settings, lib.items, lib.facts) : []), [settings, lib.items, lib.facts]);
  const queries = useMemo(() => (settings ? pageQueries(settings, rows) : []), [settings, rows]);
  const [pagesVersion, setPagesVersion] = useState(0);
  const [textError, setTextError] = useState(false);
  const fetching = useRef(new Set<string>());
  /** Each text column's passages; null while some are still being fetched. */
  const pages = useMemo(() => {
    void pagesVersion;
    const out = new Map<string, PagePassage[]>();
    for (const q of queries) {
      const found = cachedPages(q.cacheKey);
      if (!found) return null;
      out.set(q.column, found);
    }
    return out;
  }, [queries, pagesVersion]);
  useEffect(() => {
    for (const q of queries) {
      if (cachedPages(q.cacheKey) || fetching.current.has(q.cacheKey)) continue;
      fetching.current.add(q.cacheKey);
      getData()
        .searchPages(parseSearch(q.text), q.itemIds)
        .then((found) => rememberPages(q.cacheKey, found))
        .catch(() => {
          rememberPages(q.cacheKey, []);
          setTextError(true);
        })
        .finally(() => {
          fetching.current.delete(q.cacheKey);
          setPagesVersion((v) => v + 1);
        });
    }
  }, [queries]);

  // ── Saving: settings in the metadata; title and the table (the text) as a note ──
  const saveNow = useRef<() => Promise<void>>(async () => undefined);
  const refreshNow = useRef<() => Promise<void>>(async () => undefined);
  const schedule = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
  };
  const saving = useRef(false);
  /** The table came from another device, where a PDF's text may be read or not: it stays until something changes here. */
  const madeElsewhere = useRef(false);
  /** What would be saved now. */
  const pending = () => {
    const { title: tNow, settings: sNow, note: base } = latest.current;
    if (!sNow || !base) return null;
    const metadata = { ...base.metadata, matrix: sNow };
    // While text passages are being fetched, the text (the table) waits for them.
    const body = pages && !madeElsewhere.current ? files.markdown({ ...base, metadata }, pages) : saved.current.body;
    const metaChanged = JSON.stringify(metadata) !== saved.current.metadata;
    const textChanged = tNow !== saved.current.title || body !== saved.current.body;
    return { tNow, sNow, base, metadata, body, metaChanged, textChanged };
  };
  const save = async (): Promise<void> => {
    const now = saving.current || (narrow && saveState !== 'unsaved') ? null : pending();
    if (!now) return;
    const { tNow, sNow, base, metadata, body, metaChanged, textChanged } = now;
    if (!metaChanged && !textChanged) return setSaveState('saved');
    saving.current = true;
    setSaveState('saving');
    try {
      let result = base;
      if (metaChanged) {
        result = await getData().updateItem(id, { metadata }, saved.current.revision);
        saved.current = { ...saved.current, metadata: JSON.stringify(result.metadata ?? {}), revision: result.revision };
      }
      if (textChanged) {
        result = await getData().saveNote(id, { title: tNow, body }, saved.current.revision);
        saved.current = { ...saved.current, title: tNow, body, revision: result.revision };
        void lib.reloadLinks().catch(() => undefined);
      }
      latest.current = { ...latest.current, note: result };
      setNote(result);
      lib.upsertItem(result);
      saving.current = false;
      const changedSince = latest.current.title !== tNow || latest.current.settings !== sNow;
      setSaveState(changedSince ? 'unsaved' : 'saved');
      if (changedSince) schedule();
    } catch (e) {
      saving.current = false;
      if (BROWSER_LIBRARY && e instanceof ConflictError) return refreshNow.current();
      setSaveState(e instanceof ConflictError ? 'conflict' : 'error');
    }
  };
  useEffect(() => {
    saveNow.current = save;
  });

  // ── Another device's changes, or another tab's (browser library) ──
  /**
   * What is in the database now, or, when there is something here not saved yet, that: a table is not
   * mixed, so the other one stays as a copy (only if it changed too).
   */
  const refresh = async (): Promise<void> => {
    await whenSaved(saving);
    const item = await getData().getItem(id);
    if (saving.current) return; // that save finds out by itself
    if (!item || item.kind !== 'note' || item.deletedAt) return setMissing(true);
    const base = saved.current;
    if (!base.revision || item.revision === base.revision) return;
    const matrixIn = (metadata: string) => JSON.stringify((JSON.parse(metadata) as Record<string, unknown>).matrix);
    const mine = pending();
    const metadata = JSON.stringify(item.metadata ?? {});
    if (!mine || (matrixIn(JSON.stringify(mine.metadata)) === matrixIn(base.metadata) && latest.current.title === base.title)) {
      madeElsewhere.current = true;
      return load();
    }
    if (matrixIn(metadata) !== matrixIn(base.metadata)) lib.upsertItem(await keepOtherVersion(getData(), item, lib.items));
    saved.current = { title: item.title, metadata, body: item.body ?? '', revision: item.revision };
    latest.current = { ...latest.current, title: latest.current.title === base.title ? item.title : latest.current.title, note: item };
    setNote(item);
    setTitle(latest.current.title);
    setSaveState('unsaved');
    schedule();
  };
  useEffect(() => {
    refreshNow.current = refresh;
  });
  useOpenView({
    save: async () => {
      await whenSaved(saving);
      clearTimeout(timer.current);
      await saveNow.current();
    },
    refresh,
  });

  const change = (next: MatrixSettings) => {
    madeElsewhere.current = false;
    setSettings(next);
    latest.current = { ...latest.current, settings: next };
    if (saveState === 'conflict') return;
    setSaveState('unsaved');
    schedule();
  };
  const patchRows = (patch: Partial<MatrixSettings['rows']>) => settings && change({ ...settings, rows: { ...settings.rows, ...patch } });

  // The table changes when annotations or tags do: keep the text (and so links and the copy) current.
  const tableNow = useMemo(
    () => (note && settings && pages ? files.markdown({ ...note, metadata: { ...note.metadata, matrix: settings } }, pages) : null),
    [note, settings, files, pages],
  );
  useEffect(() => {
    if (narrow || madeElsewhere.current || !note || !settings || tableNow == null || saveState !== 'saved' || tableNow === saved.current.body) return;
    const timer = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [narrow, tableNow, note, settings, saveState]);

  // Leaving: save what is left.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      void saveNow.current();
    },
    [],
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // ── The title: never the same as another note's ──
  const otherTitles = useMemo(() => noteTitles(lib.items, id), [lib.items, id]);
  const clash = (value: string) => !!value.trim() && freeTitle(value, otherTitles) !== value.trim();
  const titleTaken = clash(title);
  const typeTitle = (value: string) => {
    const one = value.replace(/\s*\n\s*/g, ' ');
    setTitle(one);
    if (clash(one)) return;
    latest.current = { ...latest.current, title: one };
    setSaveState('unsaved');
    schedule();
  };
  const leaveTitle = () => {
    if (!titleTaken) return;
    const free = freeTitle(title, otherTitles);
    setTitle(free);
    latest.current = { ...latest.current, title: free };
    schedule();
  };

  // The cells: annotations at once; PDF text as it arrives.
  const cells = useMemo(() => {
    if (!settings) return null;
    const known = pages ?? new Map(queries.flatMap((q) => (cachedPages(q.cacheKey) ? [[q.column, cachedPages(q.cacheKey)!] as const] : [])));
    return matrixCells(settings, rows, lib, known, annotationTop);
  }, [settings, rows, lib, pages, queries]);

  if (missing) return <p className="mx-auto mt-16 max-w-md px-6 text-center text-[14px] text-sage">{tNote('missing')}</p>;
  if (!note || !settings || !cells) return <Loading />;

  const visible = settings.rows.hideEmpty ? rows.filter((r) => !rowIsEmpty(cells, r.id)) : rows;
  const orphans = orphanComments(settings, rows);

  const commentOf = (row: string, column: string) => settings.comments.find((c) => c.row === row && c.column === column)?.text ?? '';
  const setComment = (row: string, column: string, text: string) => {
    const others = settings.comments.filter((c) => !(c.row === row && c.column === column));
    change({ ...settings, comments: text.trim() ? [...others, { row, column, text }] : others });
  };
  const dropComment = (c: MatrixComment) => change({ ...settings, comments: settings.comments.filter((x) => x !== c) });
  const removeRow = (item: Item) => {
    const matches = rowFilter(settings, lib.facts)(item);
    patchRows({
      added: settings.rows.added.filter((x) => x !== item.id),
      excluded: matches ? [...settings.rows.excluded, item.id] : settings.rows.excluded,
    });
  };

  const download = (as: 'md' | 'csv') => {
    const current = { ...note, title, metadata: { ...note.metadata, matrix: settings } };
    const projectNames = [...(lib.facts.projectIdsByItem.get(id) ?? [])].map((p) => lib.projects.find((x) => x.id === p)?.name).filter((x): x is string => !!x);
    if (as === 'md') {
      const d = noteDraft(current, projectNames, tNote('untitled'), { ...files, table: (n) => files.markdown(n, pages ?? undefined) });
      saveFile(new Blob([d.content], { type: 'text/markdown;charset=utf-8' }), d.name);
    } else {
      // The mark at the start tells spreadsheet apps the file is UTF-8 (accents read right).
      const name = noteFileName(title, tNote('untitled')).replace(/\.md$/, '.csv');
      saveFile(new Blob(['﻿' + files.csv(current, pages ?? undefined)], { type: 'text/csv;charset=utf-8' }), name);
    }
  };

  const status =
    saveState === 'saving'
      ? tNote('saving')
      : saveState === 'unsaved'
        ? tNote('unsaved')
        : saveState === 'error'
          ? tNote('saveError')
          : tNote('saved', { ago: timeAgo(note.updatedAt, locale, now) });

  const panel = <ItemDetails item={lib.itemById(id) ?? note} inTrash={false} showOpen={false} />;
  if (narrow)
    return (
      <ViewWithPanel panelLabel={t('panel')} panel={panel}>
        <OtherVersionNotice item={note} className="mx-5 mt-3" />
        {settings.textToo && <TextHereNotice className="px-5 pt-3" />}
        <PhoneMatrix title={title || tNote('untitled')} settings={settings} rows={visible} cells={cells} colors={colors} searching={!pages} textError={textError} />
        <PhoneItemBar />
      </ViewWithPanel>
    );
  const rowsButton = <RowsButton settings={settings} rows={rows} onRows={patchRows} />;

  return (
    <ViewWithPanel panelLabel={t('panel')} panel={panel}>
      <div role="toolbar" aria-label={t('toolbar')} className="flex flex-wrap items-center gap-1 border-b border-dust px-4 py-1.5 text-[12.5px]">
        <div role="radiogroup" aria-label={t('cellsTitle')} title={t('cellsTitle')} className="mr-1 flex gap-0.5 rounded-md bg-sand p-0.5">
          {([false, true] as const).map((on) => (
            <button
              key={String(on)}
              type="button"
              role="radio"
              aria-checked={settings.textToo === on}
              onClick={() => change({ ...settings, textToo: on })}
              title={t(on ? 'cellsTextTooHint' : 'cellsAnnotationsHint')}
              className="whitespace-nowrap rounded px-2 py-0.5 text-[12px] text-sage hover:text-ink aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
            >
              {t(on ? 'cellsTextToo' : 'cellsAnnotations')}
            </button>
          ))}
        </div>
        <Switch on={settings.showComments} label={t('showComments')} onClick={() => change({ ...settings, showComments: !settings.showComments })} />
        <Switch on={settings.rows.hideEmpty} label={t('hideEmpty')} onClick={() => patchRows({ hideEmpty: !settings.rows.hideEmpty })} />
        <label className="flex items-center gap-1.5 px-1.5 text-sage">
          {t('sortBy')}
          <select
            value={settings.rows.sort}
            onChange={(e) => patchRows({ sort: e.target.value as MatrixSettings['rows']['sort'] })}
            className="rounded-md border border-dust bg-surface px-1.5 py-0.5 text-[12.5px] text-ink"
          >
            <option value="author">{t('sortAuthor')}</option>
            <option value="year">{t('sortYear')}</option>
            <option value="title">{t('sortTitle')}</option>
          </select>
        </label>
        <Popover
          buttonLabel={t('download')}
          buttonClassName="flex items-center gap-1 rounded-md px-1.5 py-1 text-sage hover:bg-sand hover:text-ink"
          button={() => (
            <>
              <Download size={14} /> {t('download')}
            </>
          )}
          panelClassName="w-56"
        >
          {(close) => (
            <div className="flex flex-col py-1 text-[13px]">
              {(['md', 'csv'] as const).map((as) => (
                <button
                  key={as}
                  type="button"
                  onClick={() => {
                    close();
                    download(as);
                  }}
                  className="flex flex-col items-start px-3 py-1.5 text-left hover:bg-softer"
                >
                  <span>{t(as === 'md' ? 'downloadMd' : 'downloadCsv')}</span>
                  <span className="font-body text-[11.5px] text-stone">{t(as === 'md' ? 'downloadMdHint' : 'downloadCsvHint')}</span>
                </button>
              ))}
            </div>
          )}
        </Popover>
        <p aria-live="polite" className={`ml-auto text-[12px] ${saveState === 'error' ? 'text-danger' : 'text-stone'}`}>
          {status}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {/* Pinned: stays in place when the table scrolls sideways. */}
        <div className="sticky left-0 flex flex-col gap-2 px-5 pt-8 md:px-8">
          {saveState === 'conflict' && (
            <div role="alert" className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-dust bg-cream px-4 py-3 text-[13.5px]">
              <span className="flex-1">{tNote('conflict')}</span>
              <button type="button" onClick={() => void load()} className="rounded-md border border-dust bg-surface px-3 py-1 text-[13px] hover:border-stone">
                {tNote('reload')}
              </button>
            </div>
          )}
          <OtherVersionNotice item={note} className="mb-2 max-w-[720px]" />
          {settings.textToo && <TextHereNotice />}
          <div className="grid max-w-[720px] font-display text-[30px] font-medium leading-[1.45] tracking-tight">
            <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words">
              {(title || tNote('untitled')) + ' '}
            </span>
            <textarea
              value={title}
              rows={1}
              onChange={(e) => typeTitle(e.target.value)}
              onBlur={leaveTitle}
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              aria-label={tNote('titleLabel')}
              aria-invalid={titleTaken || undefined}
              placeholder={tNote('untitled')}
              maxLength={1000}
              className="col-start-1 row-start-1 w-full resize-none overflow-hidden break-words bg-transparent outline-none placeholder:text-stone"
            />
          </div>
          {titleTaken && (
            <p role="alert" className="text-[12.5px] text-danger">
              {tNote('titleTaken', { title: freeTitle(title, otherTitles) })}
            </p>
          )}
          <NoteProperties note={note} />
          <p className="flex flex-wrap gap-x-2 text-[12.5px] text-sage">
            <span>{t('summary', { rows: visible.length, columns: settings.columns.length })}</span>
            {!pages && <span aria-live="polite">· {t('searchingText')}</span>}
            {textError && <span className="text-danger">· {t('textError')}</span>}
          </p>
        </div>

        {!rows.length ? (
          <div className="sticky left-0 mx-5 my-6 max-w-[560px] rounded-lg border border-dashed border-dust px-5 py-6 text-[13.5px] text-sage md:mx-8">
            <p className="text-ink">{t('emptyRows')}</p>
            <p className="mt-1">{t('emptyRowsHint')}</p>
            <div className="mt-3 w-fit">{rowsButton}</div>
          </div>
        ) : (
          <div className="px-5 pb-10 pt-3 md:px-8">
            <table className="border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-40 min-w-[180px] max-w-[220px] border-b border-r border-dust bg-paper px-2 py-1.5 text-left font-normal">
                    {rowsButton}
                  </th>
                  {settings.columns.map((col, i) => (
                    <th key={col} className="sticky top-0 z-30 min-w-[240px] max-w-[320px] border-b border-r border-dust bg-paper px-2 py-1.5 text-left font-normal">
                      <ColumnHead settings={settings} column={col} index={i} rows={rows} onSettings={change} />
                    </th>
                  ))}
                  <th className="sticky top-0 z-30 border-b border-dust bg-paper px-2 py-1.5 text-left font-normal">
                    <AddColumn settings={settings} rows={rows} onSettings={change} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} className="align-top">
                    <th scope="row" className="group sticky left-0 z-10 min-w-[180px] max-w-[220px] border-b border-r border-dust bg-paper px-3 py-2 text-left font-normal">
                      <div className="flex items-start gap-1.5">
                        <KindIcon kind={row.kind} type={row.type} size={13} className="mt-0.5" />
                        <Link href={itemHref(row.id)} className="min-w-0 flex-1 hover:text-accent">
                          <span className="block font-medium">{matrixRowLabel(row)}</span>
                          {matrixRowLabel(row) !== row.title && <span className="line-clamp-2 text-[11.5px] text-sage">{row.title}</span>}
                          {settings.columns.length > 0 && rowIsEmpty(cells, row.id) && <span className="mt-0.5 block text-[11.5px] italic text-stone">{t('noMatchesRow')}</span>}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeRow(row)}
                          aria-label={t('removeRow', { source: matrixRowLabel(row) })}
                          title={t('removeRow', { source: matrixRowLabel(row) })}
                          className="rounded p-0.5 text-stone opacity-0 touch:opacity-100 hover:text-ink focus:opacity-100 group-hover:opacity-100"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </th>
                    {settings.columns.map((col) => (
                      <MatrixCell
                        key={col}
                        passages={cells.get(row.id)?.get(col) ?? []}
                        colors={colors}
                        comment={commentOf(row.id, col)}
                        showComments={settings.showComments}
                        onComment={(text) => setComment(row.id, col, text)}
                        where={`${matrixRowLabel(row)} · ${columnLabel(settings, col, t('unnamedSearch'))}`}
                      />
                    ))}
                    <td className="border-b border-dust" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {orphans.length > 0 && (
          <section className="sticky left-0 mx-5 mb-10 max-w-[720px] md:mx-8">
            <h2 className="mb-1 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('orphans')}</h2>
            <p className="mb-2 text-[12px] text-stone">{t('orphansHint')}</p>
            <ul className="flex flex-col gap-1.5">
              {orphans.map((c) => {
                const item = lib.itemById(c.row);
                return (
                  <li key={`${c.row}\u0000${c.column}`} className="flex items-start gap-2 rounded-md border border-dust bg-surface px-3 py-2 text-[13px]">
                    <span className="flex-1">
                      <em>{c.text}</em>
                      <span className="ml-2 text-[11.5px] text-stone">
                        {item ? matrixRowLabel(item) : t('goneSource')} · {columnLabel(settings, c.column, t('unnamedSearch'))}
                      </span>
                    </span>
                    <button type="button" onClick={() => setAskComment(c)} aria-label={t('deleteComment')} title={t('deleteComment')} className="rounded p-0.5 text-stone hover:text-ink">
                      <X size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {askComment && (
        <ConfirmDelete
          title={t('deleteCommentTitle')}
          action={tCommon('delete')}
          sure={t('deleteCommentSure')}
          onConfirm={() => dropComment(askComment)}
          onClose={() => setAskComment(null)}
        >
          <p className="border-l-2 border-dust pl-3 text-[13.5px] italic">{askComment.text}</p>
        </ConfirmDelete>
      )}
    </ViewWithPanel>
  );
}

function Switch({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sage hover:bg-sand hover:text-ink aria-checked:text-ink"
    >
      <span className={`relative h-3.5 w-6 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-dust'}`}>
        <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-surface transition-all ${on ? 'left-3' : 'left-0.5'}`} />
      </span>
      {label}
    </button>
  );
}

/** One cell: its passages (annotations first, then text; the first few, then "+ N more"), and its comment. */
function MatrixCell(props: { passages: SearchPassage[]; colors: string[]; comment: string; showComments: boolean; onComment: (text: string) => void; where: string }) {
  const t = useTranslations('matrix');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(props.comment);
  const [peek, setPeek] = useState(false);
  const commentShown = editing || (!!props.comment && (props.showComments || peek));

  const startEditing = () => {
    setDraft(props.comment);
    setEditing(true);
  };
  const finish = () => {
    setEditing(false);
    if (draft !== props.comment) props.onComment(draft);
  };

  return (
    <td className="group relative min-w-[240px] max-w-[320px] border-b border-r border-dust px-3 py-2 text-[14px]">
      {props.passages.length > 0 && <Passages passages={props.passages} colors={props.colors} />}

      {commentShown &&
        (editing ? (
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setDraft(props.comment);
                setEditing(false);
              } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) finish();
            }}
            rows={3}
            aria-label={t('commentOn', { where: props.where })}
            placeholder={t('commentPlaceholder')}
            className="mt-2 w-full resize-y rounded-md border border-accent2 bg-surface px-2 py-1 text-[12.5px] italic outline-none"
          />
        ) : (
          <button type="button" onClick={startEditing} title={t('editComment')} className="font-body mt-2 block w-full rounded-md bg-cream px-2 py-1 text-left text-[12.5px] italic hover:bg-sand">
            {props.comment}
          </button>
        ))}

      {!commentShown && (
        <div className="mt-1 flex gap-1">
          {props.comment ? (
            <button
              type="button"
              onClick={() => setPeek(true)}
              aria-label={t('showComment')}
              title={props.comment}
              className="flex items-center gap-1 rounded px-1 text-[11.5px] text-stone hover:text-ink"
            >
              <MessageSquare size={12} />
            </button>
          ) : (
            <button
              type="button"
              onClick={startEditing}
              aria-label={t('commentOn', { where: props.where })}
              className="flex items-center gap-1 rounded px-1 text-[11.5px] text-accent opacity-0 touch:opacity-100 hover:underline focus:opacity-100 group-hover:opacity-100"
            >
              <Plus size={11} /> {t('addComment')}
            </button>
          )}
        </div>
      )}
    </td>
  );
}

/**
 * The first column's heading: "Sources" and Edit rows, which opens the filters that choose the rows
 * (the library's), the sources added by hand and the ones taken out. The rows keep following them.
 */
function RowsButton(props: { settings: MatrixSettings; rows: Item[]; onRows: (patch: Partial<MatrixSettings['rows']>) => void }) {
  const t = useTranslations('matrix');
  return (
    <Popover
      buttonLabel={t('editRows')}
      title={t('editRows')}
      buttonClassName="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-sand"
      button={() => (
        <>
          <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('source')}</span>
          <span className="flex shrink-0 items-center gap-1 text-[12px] text-accent">
            <SlidersHorizontal size={12} /> {t('editRows')}
          </span>
        </>
      )}
      panelClassName="max-h-[75vh] w-[22rem] overflow-y-auto"
    >
      <RowsEditor {...props} />
    </Popover>
  );
}

function RowsEditor(props: { settings: MatrixSettings; rows: Item[]; onRows: (patch: Partial<MatrixSettings['rows']>) => void }) {
  const t = useTranslations('matrix');
  const tA = useTranslations('annotationsMode');
  const lib = useLibrary();
  const { settings, rows, onRows } = props;
  const r = settings.rows;
  const [addingRow, setAddingRow] = useState(false);
  const live = lib.items.filter((i) => !i.deletedAt && i.kind !== 'note');
  const rowIds = new Set(rows.map((x) => x.id));
  const itemLine = (item: Item, action: React.ReactNode) => (
    <li key={item.id} className="flex items-center gap-1.5 text-[12.5px]">
      <KindIcon kind={item.kind} type={item.type} size={12} />
      <span className="min-w-0 flex-1 truncate" title={item.title}>
        {matrixRowLabel(item)} · <span className="text-sage">{item.title}</span>
      </span>
      {action}
    </li>
  );

  return (
    <div className="flex flex-col gap-4 text-[13px]">
      <p className="text-[12px] leading-snug text-stone">{t('editRowsHint')}</p>
      <SourceFilters value={r} onChange={onRows} kinds={ROW_KINDS} />

      <section className="flex flex-col gap-1.5 border-t border-dust pt-3">
        <div className="flex items-center justify-between">
          <span>{t('added')}</span>
          <button type="button" onClick={() => setAddingRow((v) => !v)} className="flex items-center gap-1 text-[12px] text-accent hover:underline">
            {addingRow ? <X size={12} /> : <Plus size={12} />} {addingRow ? tA('closePicker') : t('addSource')}
          </button>
        </div>
        {addingRow && (
          <div className="rounded-md border border-dust bg-surface p-2">
            <SearchPick
              options={live.filter((i) => !rowIds.has(i.id)).map((i) => ({ id: i.id, label: `${matrixRowLabel(i)} · ${i.title}` }))}
              placeholder={t('sourceSearch')}
              emptyLabel={t('noSources')}
              icon={<Plus size={12} />}
              onPick={(o) => {
                setAddingRow(false);
                onRows({ added: [...r.added, o.id], excluded: r.excluded.filter((x) => x !== o.id) });
              }}
            />
          </div>
        )}
        <ul className="flex flex-col gap-1">
          {r.added
            .map((x) => lib.itemById(x))
            .filter((i): i is Item => !!i)
            .map((i) =>
              itemLine(
                i,
                <button type="button" onClick={() => onRows({ added: r.added.filter((x) => x !== i.id) })} aria-label={t('unadd')} title={t('unadd')} className="text-stone hover:text-ink">
                  <X size={12} />
                </button>,
              ),
            )}
        </ul>
        {r.excluded.length > 0 && (
          <>
            <span className="mt-1">{t('excluded')}</span>
            <ul className="flex flex-col gap-1">
              {r.excluded
                .map((x) => lib.itemById(x))
                .filter((i): i is Item => !!i)
                .map((i) =>
                  itemLine(
                    i,
                    <button type="button" onClick={() => onRows({ excluded: r.excluded.filter((x) => x !== i.id) })} className="text-[12px] text-accent hover:underline">
                      {t('putBack')}
                    </button>,
                  ),
                )}
            </ul>
          </>
        )}
      </section>
      <p className="text-[12px] text-stone">{t('dynamicHint')}</p>
    </div>
  );
}

/** A column's heading: its name; opens its search to change, move or remove it. */
function ColumnHead(props: { settings: MatrixSettings; column: string; index: number; rows: Item[]; onSettings: (s: MatrixSettings) => void }) {
  const t = useTranslations('matrix');
  const { settings, column, index, onSettings } = props;
  const s = settings.searches[column] ?? EMPTY_SEARCH;
  const label = columnLabel(settings, column, t('unnamedSearch'));
  return (
    <Popover
      buttonLabel={t('editColumn', { name: label })}
      buttonClassName="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-sand"
      button={() => (
        <>
          <Search size={12} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{label}</span>
            {s.name.trim() && s.text.trim() && <span className="block truncate font-mono text-[11px] text-stone">{s.text}</span>}
          </span>
        </>
      )}
      panelClassName="w-80"
    >
      {(close) => (
        <div className="flex flex-col gap-2">
          <ColumnEditor
            settings={settings}
            rows={props.rows}
            initial={s}
            isNew={false}
            onCancel={close}
            onSave={(search) => {
              close();
              onSettings({ ...settings, searches: { ...settings.searches, [column]: search } });
            }}
          />
          <div className="flex items-center gap-1 border-t border-dust pt-2 text-[12px]">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onSettings(moveColumn(settings, column, -1))}
              aria-label={t('moveLeft')}
              title={t('moveLeft')}
              className="rounded p-1 text-sage hover:bg-sand hover:text-ink disabled:opacity-30"
            >
              <ArrowLeft size={13} />
            </button>
            <button
              type="button"
              disabled={index === settings.columns.length - 1}
              onClick={() => onSettings(moveColumn(settings, column, 1))}
              aria-label={t('moveRight')}
              title={t('moveRight')}
              className="rounded p-1 text-sage hover:bg-sand hover:text-ink disabled:opacity-30"
            >
              <ArrowLeft size={13} className="rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                onSettings(removeColumn(settings, column));
              }}
              className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-danger hover:bg-sand"
            >
              <X size={12} /> {t('removeColumn')}
            </button>
          </div>
        </div>
      )}
    </Popover>
  );
}

/** "+ column": a new search, or one of the tags used in these sources' annotations. */
function AddColumn(props: { settings: MatrixSettings; rows: Item[]; onSettings: (s: MatrixSettings) => void }) {
  const t = useTranslations('matrix');
  const lib = useLibrary();
  const { settings, rows, onSettings } = props;
  const used = tagColumns(settings);
  const suggested = suggestedTags(rows, lib.annotations, lib.tagPathsByAnnotation).filter(([path]) => !used.has(path));
  return (
    <Popover
      buttonLabel={t('addSearchButton')}
      buttonClassName="flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[12.5px] text-accent hover:bg-softer"
      button={() => (
        <>
          <Plus size={13} /> {t('addColumn')}
        </>
      )}
      align="right"
      panelClassName="w-80"
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <ColumnEditor
            settings={settings}
            rows={rows}
            initial={EMPTY_SEARCH}
            isNew
            onCancel={close}
            onSave={(search) => {
              close();
              onSettings(addSearchColumn(settings, search).settings);
            }}
          />
          {suggested.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-dust pt-2">
              <span className="text-[12px] text-sage">{t('suggested')}</span>
              <div className="flex flex-wrap gap-1">
                {suggested.slice(0, 12).map(([path, n]) => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => {
                      close();
                      onSettings(addSearchColumn(settings, tagSearch(path)).settings);
                    }}
                    title={t('addThisColumn', { tag: tagLabel(path) })}
                    className="font-body inline-flex items-center gap-1 rounded-full border border-dashed border-dust px-2 py-px text-[12px] hover:border-accent2 hover:bg-softer"
                  >
                    <Plus size={10} /> {tagLabel(path)} <span className="text-stone">{n}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}

/** A column's search: words, a name, the tags of its annotations, and how its cells show; with what it finds. */
function ColumnEditor(props: { settings: MatrixSettings; rows: Item[]; initial: MatrixSearch; isNew: boolean; onSave: (s: MatrixSearch) => void; onCancel: () => void }) {
  const t = useTranslations('matrix');
  const tA = useTranslations('annotationsMode');
  const tF = useTranslations('filters');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const [draft, setDraft] = useState<MatrixSearch>(props.initial);
  const set = (patch: Partial<MatrixSearch>) => setDraft((d) => ({ ...d, ...patch }));
  const empty = searchIsEmpty(draft);
  const textToo = columnTextToo(props.settings, draft);

  // How many annotations in these rows it takes.
  const found = useMemo(() => {
    if (empty) return 0;
    const preview: MatrixSettings = { ...props.settings, textToo: false, columns: ['draft'], searches: { draft: { ...draft, cells: 'annotations' } } };
    const cells = matrixCells(preview, props.rows, lib);
    return [...cells.values()].reduce((n, row) => n + (row.get('draft')?.length ?? 0), 0);
  }, [empty, draft, props.settings, props.rows, lib]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!empty) props.onSave({ ...draft, name: draft.name.trim(), text: draft.text.trim() });
      }}
      className="flex flex-col gap-2 text-[12.5px]"
    >
      <label className="flex flex-col gap-0.5">
        <span className="text-sage">{t('searchWords')}</span>
        <input
          autoFocus
          value={draft.text}
          onChange={(e) => set({ text: e.target.value })}
          placeholder={t('searchWordsPlaceholder')}
          className="rounded-md border border-dust bg-surface px-2 py-1 outline-none focus:border-accent2"
        />
        <span className="text-[11.5px] leading-snug text-stone">{t('searchWordsHint')}</span>
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="text-sage">{t('searchName')}</span>
        <input
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder={draft.text.trim() || t('searchNamePlaceholder')}
          maxLength={80}
          className="rounded-md border border-dust bg-surface px-2 py-1 outline-none focus:border-accent2"
        />
      </label>
      <TagsChoice
        title={tA('annotationTags')}
        paths={draft.annotationTags}
        mode={draft.annotationTagMode}
        onChange={(patch) => set({ ...(patch.paths ? { annotationTags: patch.paths } : {}), ...(patch.mode ? { annotationTagMode: patch.mode } : {}) })}
      />
      <TagFilter title={tF('withoutTags')} paths={draft.excludedAnnotationTags} onChange={(excludedAnnotationTags) => set({ excludedAnnotationTags })} several />
      <label className="flex flex-col gap-0.5">
        <span className="text-sage">{t('columnCells')}</span>
        <select
          value={draft.cells}
          onChange={(e) => set({ cells: e.target.value as ColumnCells })}
          className="w-full rounded-md border border-dust bg-surface px-1.5 py-1 text-[12.5px]"
        >
          <option value="matrix">{t('columnCellsMatrix', { cells: t(props.settings.textToo ? 'cellsTextToo' : 'cellsAnnotations') })}</option>
          <option value="annotations">{t('cellsAnnotations')}</option>
          <option value="text">{t('cellsTextToo')}</option>
        </select>
      </label>
      {(draft.annotationTags.length > 0 || draft.excludedAnnotationTags.length > 0) && (draft.cells === 'text' || (draft.cells === 'matrix' && props.settings.textToo)) && (
        <p className="-mt-1 text-[11.5px] leading-snug text-stone">{t('columnTagsAnnotations')}</p>
      )}
      <p aria-live="polite" className="pt-1 text-[11.5px] text-stone">
        {empty ? t('searchEmpty') : t('searchFound', { count: found })}
        {!empty && textToo && ` · ${t('searchFoundText')}`}
      </p>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={props.onCancel} className="rounded-md px-2 py-1 text-sage hover:bg-sand hover:text-ink">
          {tCommon('cancel')}
        </button>
        <button type="submit" disabled={empty} className="rounded-md bg-accent px-2.5 py-1 text-paper hover:opacity-90 disabled:opacity-40">
          {props.isNew ? t('addSearchButton') : tCommon('save')}
        </button>
      </div>
    </form>
  );
}
