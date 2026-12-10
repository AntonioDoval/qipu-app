'use client';

// A matrix (spec §7C): a note whose rows are sources, whose columns are tags, and whose cells hold
// the annotations from that source with that tag. Dynamic: computed from the library each time.
// The settings live in the note's metadata; its text is the table in Markdown (kept current here
// and in the .md copy in Drive), so other apps can read it. The right panel sets rows, columns and
// which annotations go in the cells.

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp, Download, MessageSquare, Pencil, Plus, Search, X } from '@/components/ui/icons';
import { ItemDetails } from '@/components/library/ItemDetails';
import { useLibrary } from '@/components/library/LibraryProvider';
import { TagFilter } from '@/components/library/FilterPanel';
import { useTypeLabel } from '@/components/library/labels';
import { saveFile } from '@/components/library/useDownload';
import { NoteProperties } from '@/components/note/NoteProperties';
import { usePalette } from '@/components/reader/usePalette';
import { KindIcon } from '@/components/shell/KindIcon';
import { useShell } from '@/components/shell/ShellProvider';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { Loading } from '@/components/ui/Loading';
import { Popover } from '@/components/ui/Popover';
import { SearchPick } from '@/components/ui/SearchPick';
import { ConflictError, getData, type Annotation, type ColorSlot, type Item, type ItemKind } from '@/data';
import { timeAgo } from '@/lib/format';
import { ANNOTATION_GROUPS, typeKey } from '@/lib/libraryQuery';
import { noteDraft, noteFileName } from '@/lib/markdownCopies';
import {
  addSearchColumn,
  buildMatrix,
  columnLabel,
  columnTest,
  EMPTY_SEARCH,
  inCells,
  isSearchColumn,
  removeColumn,
  type MatrixCells,
  type MatrixSearch,
  matrixRowLabel,
  matrixSettings,
  orphanComments,
  rowFilter,
  rowIsEmpty,
  suggestedColumns,
  type MatrixComment,
  type MatrixSettings,
} from '@/lib/matrix';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { annotationColor } from '@/lib/pdfColors';
import { tagLabel } from '@/lib/tags';
import { useMatrixFiles } from './useMatrixFiles';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'error';
const AUTOSAVE_MS = 700;
/** Annotations longer than this are cut to three lines, with "Show all". */
const LONG = 180;

export function MatrixView({ id }: { id: string }) {
  const t = useTranslations('matrix');
  const tNote = useTranslations('note');
  const locale = useLocale();
  const lib = useLibrary();
  const files = useMatrixFiles();
  const { palette } = usePalette();
  const colors = palette.map((p) => p.color);

  const [note, setNote] = useState<Item | null>(null);
  const [missing, setMissing] = useState(false);
  const [title, setTitle] = useState('');
  const [settings, setSettings] = useState<MatrixSettings | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [tab, setTab] = useState<'setup' | 'info'>('setup');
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
    const s = matrixSettings(item);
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

  // ── Saving: settings in the metadata; title and the table (the text) as a note ──
  const saveNow = useRef<() => Promise<void>>(async () => undefined);
  const schedule = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
  };
  const saving = useRef(false);
  const save = async (): Promise<void> => {
    const { title: tNow, settings: sNow, note: base } = latest.current;
    if (saving.current || !sNow || !base) return;
    const metadata = { ...base.metadata, matrix: sNow };
    const body = files.markdown({ ...base, metadata });
    const metaChanged = JSON.stringify(metadata) !== saved.current.metadata;
    const textChanged = tNow !== saved.current.title || body !== saved.current.body;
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
      setSaveState(e instanceof ConflictError ? 'conflict' : 'error');
    }
  };
  useEffect(() => {
    saveNow.current = save;
  });

  const change = (next: MatrixSettings) => {
    setSettings(next);
    latest.current = { ...latest.current, settings: next };
    if (saveState === 'conflict') return;
    setSaveState('unsaved');
    schedule();
  };
  const patchRows = (patch: Partial<MatrixSettings['rows']>) => settings && change({ ...settings, rows: { ...settings.rows, ...patch } });
  const patchCells = (patch: Partial<MatrixSettings['cells']>) => settings && change({ ...settings, cells: { ...settings.cells, ...patch } });

  // The table changes when annotations or tags do: keep the text (and so links and the copy) current.
  const tableNow = useMemo(() => (note && settings ? files.markdown({ ...note, metadata: { ...note.metadata, matrix: settings } }) : ''), [note, settings, files]);
  useEffect(() => {
    if (!note || !settings || saveState !== 'saved' || tableNow === saved.current.body) return;
    const timer = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [tableNow, note, settings, saveState]);

  // Leaving: save what is left.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      void saveNow.current();
    },
    [],
  );

  // A new matrix opens with its setup panel showing.
  const shell = useShell();
  const opened = useRef(false);
  useEffect(() => {
    if (!note || opened.current) return;
    opened.current = true;
    if (Date.now() - new Date(note.createdAt).getTime() < 15_000 && !shell.panelOpen) shell.togglePanel();
  }, [note, shell]);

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

  const built = useMemo(() => (settings ? buildMatrix(settings, lib) : null), [settings, lib]);

  if (missing) return <p className="mx-auto mt-16 max-w-md px-6 text-center text-[14px] text-sage">{tNote('missing')}</p>;
  if (!note || !settings || !built) return <Loading />;

  const { rows, cells } = built;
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
      const d = noteDraft(current, projectNames, tNote('untitled'), files);
      saveFile(new Blob([d.content], { type: 'text/markdown;charset=utf-8' }), d.name);
    } else {
      // The mark at the start tells spreadsheet apps the file is UTF-8 (accents read right).
      const name = noteFileName(title, tNote('untitled')).replace(/\.md$/, '.csv');
      saveFile(new Blob(['﻿' + files.csv(current)], { type: 'text/csv;charset=utf-8' }), name);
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

  const tabButton = (which: 'setup' | 'info', label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === which}
      onClick={() => setTab(which)}
      className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded px-1.5 py-1 text-[12.5px] text-sage aria-selected:bg-surface aria-selected:text-ink aria-selected:shadow-sm"
    >
      {label}
    </button>
  );

  const panel = (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-0.5 rounded-md bg-sand p-0.5">
        {tabButton('setup', t('tabSetup'))}
        {tabButton('info', tNote('tabInfo'))}
      </div>
      {tab === 'setup' ? (
        <MatrixSetup settings={settings} rows={rows} cells={cells} onRows={patchRows} onCells={patchCells} onSettings={change} />
      ) : (
        <ItemDetails item={lib.itemById(id) ?? note} inTrash={false} showOpen={false} />
      )}
    </div>
  );

  return (
    <ViewWithPanel panelLabel={t('setup')} panel={panel}>
      <div role="toolbar" aria-label={t('toolbar')} className="flex flex-wrap items-center gap-1 border-b border-dust px-4 py-1.5 text-[12.5px]">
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
                  <span className="text-[11.5px] text-stone">{t(as === 'md' ? 'downloadMdHint' : 'downloadCsvHint')}</span>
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
        <div className="flex flex-col gap-2 px-5 pt-8 md:px-8">
          {saveState === 'conflict' && (
            <div role="alert" className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-dust bg-cream px-4 py-3 text-[13.5px]">
              <span className="flex-1">{tNote('conflict')}</span>
              <button type="button" onClick={() => void load()} className="rounded-md border border-dust bg-surface px-3 py-1 text-[13px] hover:border-stone">
                {tNote('reload')}
              </button>
            </div>
          )}
          <div className="grid max-w-[720px] font-display text-[30px] font-medium leading-tight tracking-tight">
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
          <CellFilterChips settings={settings} onCells={patchCells} />
          <p className="text-[12.5px] text-sage">{t('summary', { rows: visible.length, columns: settings.columns.length })}</p>
        </div>

        {!settings.columns.length || !rows.length ? (
          <div className="mx-5 my-6 max-w-[560px] rounded-lg border border-dashed border-dust px-5 py-6 text-[13.5px] text-sage md:mx-8">
            <p className="text-ink">{!rows.length ? t('emptyRows') : t('emptyColumns')}</p>
            <p className="mt-1">{t('emptyHint')}</p>
          </div>
        ) : (
          <div className="px-5 pb-10 pt-3 md:px-8">
            <table className="border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-20 min-w-[180px] max-w-[220px] border-b border-r border-dust bg-paper px-3 py-2 text-left font-mono text-[10.5px] font-normal uppercase tracking-wider text-sage">
                    {t('source')}
                  </th>
                  {settings.columns.map((col) => (
                    <th key={col} className="sticky top-0 z-10 min-w-[240px] max-w-[320px] border-b border-r border-dust bg-paper px-3 py-2 text-left font-normal">
                      <ColumnBadge settings={settings} column={col} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} className="align-top">
                    <th scope="row" className="group sticky left-0 z-10 min-w-[180px] max-w-[220px] border-b border-r border-dust bg-paper px-3 py-2 text-left font-normal">
                      <div className="flex items-start gap-1.5">
                        <KindIcon kind={row.kind} type={row.type} size={13} className="mt-0.5" />
                        <Link href={`/item/${row.id}`} className="min-w-0 flex-1 hover:text-accent">
                          <span className="block font-medium">{matrixRowLabel(row)}</span>
                          {matrixRowLabel(row) !== row.title && <span className="line-clamp-2 text-[11.5px] text-sage">{row.title}</span>}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeRow(row)}
                          aria-label={t('removeRow', { source: matrixRowLabel(row) })}
                          title={t('removeRow', { source: matrixRowLabel(row) })}
                          className="rounded p-0.5 text-stone opacity-0 hover:text-ink focus:opacity-100 group-hover:opacity-100"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </th>
                    {settings.columns.map((col) => (
                      <MatrixCell
                        key={col}
                        annotations={cells.get(row.id)?.get(col) ?? []}
                        colors={colors}
                        comment={commentOf(row.id, col)}
                        showComments={settings.showComments}
                        onComment={(text) => setComment(row.id, col, text)}
                        where={`${matrixRowLabel(row)} · ${columnLabel(settings, col, t('unnamedSearch'))}`}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {orphans.length > 0 && (
          <section className="mx-5 mb-10 max-w-[720px] md:mx-8">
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
                    <button type="button" onClick={() => dropComment(c)} aria-label={t('deleteComment')} title={t('deleteComment')} className="rounded p-0.5 text-stone hover:text-ink">
                      <X size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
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

/** One cell: the annotations (colour bar, text cut to three lines, page), and its comment. */
function MatrixCell(props: { annotations: Annotation[]; colors: string[]; comment: string; showComments: boolean; onComment: (text: string) => void; where: string }) {
  const t = useTranslations('matrix');
  const router = useRouter();
  const [open, setOpen] = useState<Set<string>>(new Set());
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
    <td className="group relative min-w-[240px] max-w-[320px] border-b border-r border-dust px-3 py-2">
      <ul className="flex flex-col gap-2">
        {props.annotations.map((a) => {
          const long = (a.text ?? '').length > LONG;
          const full = open.has(a.id);
          return (
            <li key={a.id} className="flex gap-2">
              <span aria-hidden className="w-[3px] shrink-0 rounded-full" style={{ background: annotationColor(a, props.colors) }} />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => router.push(`/item/${a.itemId}?a=${a.id}`)}
                  title={t('openPassage')}
                  className={`text-left leading-snug hover:text-accent ${long && !full ? 'line-clamp-3' : ''}`}
                >
                  {a.text?.trim() || <span className="italic text-sage">{t('drawing')}</span>}
                </button>
                <span className="flex gap-2 text-[11px] text-stone">
                  {a.locator && <span className="font-mono">{a.locator}</span>}
                  {long && (
                    <button
                      type="button"
                      onClick={() => setOpen((s) => new Set(full ? [...s].filter((x) => x !== a.id) : [...s, a.id]))}
                      className="text-accent hover:underline"
                    >
                      {full ? t('showLess') : t('showAll')}
                    </button>
                  )}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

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
          <button type="button" onClick={startEditing} title={t('editComment')} className="mt-2 block w-full rounded-md bg-cream px-2 py-1 text-left text-[12.5px] italic hover:bg-sand">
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
              className="flex items-center gap-1 rounded px-1 text-[11.5px] text-accent opacity-0 hover:underline focus:opacity-100 group-hover:opacity-100"
            >
              <Plus size={11} /> {t('addComment')}
            </button>
          )}
        </div>
      )}
    </td>
  );
}

/** The cell filters kept with the matrix (from the search it was made from), each removable. */
function CellFilterChips({ settings, onCells }: { settings: MatrixSettings; onCells: (patch: Partial<MatrixSettings['cells']>) => void }) {
  const t = useTranslations('matrix');
  const tA = useTranslations('annotationsMode');
  const { palette } = usePalette();
  const c = settings.cells;
  if (!c.colors.length && !c.hiddenGroups.length && !c.text.trim()) return null;
  const chip = (key: string, label: React.ReactNode, onRemove: () => void) => (
    <span key={key} className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-px text-[12px]">
      {label}
      <button type="button" onClick={onRemove} aria-label={t('removeFilter')} title={t('removeFilter')} className="opacity-60 hover:opacity-100">
        <X size={11} />
      </button>
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-sage">
      <span>{t('cellFilters')}</span>
      {c.colors.map((slot) =>
        chip(
          `c${slot}`,
          <>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: palette[slot - 1]?.color }} />
            {palette[slot - 1]?.name ?? tA('color', { n: slot })}
          </>,
          () => onCells({ colors: c.colors.filter((x) => x !== slot) }),
        ),
      )}
      {c.hiddenGroups.map((g) => chip(`g${g}`, t('without', { what: tA(`group_${g}`) }), () => onCells({ hiddenGroups: c.hiddenGroups.filter((x) => x !== g) })))}
      {c.text.trim() &&
        chip(
          'text',
          <>
            <Search size={11} /> “{c.text.trim()}”
          </>,
          () => onCells({ text: '' }),
        )}
    </div>
  );
}

/** The right panel: which sources are rows, which tags are columns, which annotations go in cells. */
function MatrixSetup(props: {
  settings: MatrixSettings;
  rows: Item[];
  cells: MatrixCells;
  onRows: (patch: Partial<MatrixSettings['rows']>) => void;
  onCells: (patch: Partial<MatrixSettings['cells']>) => void;
  onSettings: (settings: MatrixSettings) => void;
}) {
  const t = useTranslations('matrix');
  const tA = useTranslations('annotationsMode');
  const tKinds = useTranslations('kinds');
  const lib = useLibrary();
  const typeLabel = useTypeLabel();
  const { palette } = usePalette();
  const { settings, rows, cells, onRows, onCells, onSettings } = props;
  const onColumns = (columns: string[]) => onSettings({ ...settings, columns });
  /** The search column being edited ('new' for one being added). */
  const [editing, setEditing] = useState<string | null>(null);
  const r = settings.rows;
  const [addingRow, setAddingRow] = useState(false);
  const [addingColumn, setAddingColumn] = useState(false);

  const kinds: Exclude<ItemKind, 'note'>[] = ['bibliography', 'source'];
  const live = lib.items.filter((i) => !i.deletedAt && i.kind !== 'note');
  // The types in the library for the chosen kinds.
  const types = [...new Map(live.filter((i) => r.kinds.includes(i.kind as Exclude<ItemKind, 'note'>)).map((i) => [typeKey(i.kind, i.type), i])).entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  );
  const suggested = suggestedColumns(rows, lib.annotations, lib.tagPathsByAnnotation, settings).filter(([path]) => !settings.columns.includes(path));
  const columnCount = (col: string) => rows.reduce((n, r) => n + (cells.get(r.id)?.get(col)?.length ?? 0), 0);

  // Projects as an indented list (subprojects under their project).
  const projectOptions: { id: string; label: string }[] = [];
  const addProjects = (parentId: string | null, depth: number) => {
    for (const p of lib.projects.filter((x) => x.parentId === parentId).sort((a, b) => a.name.localeCompare(b.name))) {
      projectOptions.push({ id: p.id, label: `${'  '.repeat(depth)}${p.name}` });
      addProjects(p.id, depth + 1);
    }
  };
  addProjects(null, 0);

  const move = (i: number, by: number) => {
    const next = [...settings.columns];
    const [col] = next.splice(i, 1);
    next.splice(i + by, 0, col);
    onColumns(next);
  };
  const section = (title: string, hint: string, children: React.ReactNode) => (
    <section className="flex flex-col gap-2 text-[13px]">
      <div>
        <h3 className="font-mono text-[10.5px] font-normal uppercase tracking-wider text-sage">{title}</h3>
        <p className="text-[12px] text-stone">{hint}</p>
      </div>
      {children}
    </section>
  );
  const chipButton = (on: boolean, label: string, onClick: () => void, key?: string) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="rounded-md border border-dust px-2 py-0.5 text-[12px] text-stone aria-pressed:border-accent2 aria-pressed:bg-softer aria-pressed:text-ink"
    >
      {label}
    </button>
  );
  const itemLine = (item: Item, action: React.ReactNode) => (
    <li key={item.id} className="flex items-center gap-1.5 text-[12.5px]">
      <KindIcon kind={item.kind} type={item.type} size={12} />
      <span className="min-w-0 flex-1 truncate" title={item.title}>
        {matrixRowLabel(item)} · <span className="text-sage">{item.title}</span>
      </span>
      {action}
    </li>
  );
  const rowIds = new Set(rows.map((x) => x.id));

  return (
    <div className="flex flex-col gap-5">
      {section(
        t('rowsTitle'),
        t('rowsHint'),
        <>
          <div className="flex flex-wrap items-center gap-1">
            {kinds.map((k) =>
              chipButton(r.kinds.includes(k), tKinds(k), () => onRows({ kinds: r.kinds.includes(k) ? r.kinds.filter((x) => x !== k) : [...r.kinds, k], types: [] }), k),
            )}
          </div>
          {types.length > 1 && (
            <div className="flex flex-col gap-1">
              <span className="text-[12px] text-sage">{r.types.length ? t('someTypes') : t('allTypes')}</span>
              <div className="flex flex-wrap gap-1">
                {types.map(([key, item]) =>
                  chipButton(r.types.includes(key), typeLabel(item), () => onRows({ types: r.types.includes(key) ? r.types.filter((x) => x !== key) : [...r.types, key] }), key),
                )}
              </div>
            </div>
          )}
          <label className="flex items-center justify-between gap-2">
            <span>{t('project')}</span>
            <select
              value={r.projectId ?? ''}
              onChange={(e) => onRows({ projectId: e.target.value || null })}
              className="min-w-0 max-w-[60%] rounded-md border border-dust bg-surface px-1.5 py-0.5 text-[12.5px]"
            >
              <option value="">{t('anyProject')}</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <TagFilter title={t('sourceTags')} paths={r.sourceTags} onChange={(sourceTags) => onRows({ sourceTags })} several />

          <div className="flex flex-col gap-1">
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
          </div>
          {r.excluded.length > 0 && (
            <div className="flex flex-col gap-1">
              <span>{t('excluded')}</span>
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
            </div>
          )}
        </>,
      )}

      {section(
        t('columnsTitle'),
        t('columnsHint'),
        <>
          <ol className="flex flex-col gap-1">
            {settings.columns.map((col, i) => (
              <li key={col} className="flex items-center gap-1">
                <ColumnBadge settings={settings} column={col} />
                <span className="text-[11.5px] text-stone">{columnCount(col)}</span>
                <span className="ml-auto flex">
                  {isSearchColumn(col) && (
                    <button
                      type="button"
                      onClick={() => setEditing(editing === col ? null : col)}
                      aria-label={t('editSearch')}
                      title={t('editSearch')}
                      className="rounded p-0.5 text-stone hover:text-ink"
                    >
                      <Pencil size={12} />
                    </button>
                  )}
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('moveLeft')} title={t('moveLeft')} className="rounded p-0.5 text-stone hover:text-ink disabled:opacity-30">
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={i === settings.columns.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={t('moveRight')}
                    title={t('moveRight')}
                    className="rounded p-0.5 text-stone hover:text-ink disabled:opacity-30"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSettings(removeColumn(settings, col))}
                    aria-label={t('removeColumn', { tag: columnLabel(settings, col, t('unnamedSearch')) })}
                    title={t('removeColumn', { tag: columnLabel(settings, col, t('unnamedSearch')) })}
                    className="rounded p-0.5 text-stone hover:text-ink"
                  >
                    <X size={13} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
          {editing && (
            <SearchEditor
              key={editing}
              settings={settings}
              rows={rows}
              initial={editing === 'new' ? EMPTY_SEARCH : (settings.searches[editing] ?? EMPTY_SEARCH)}
              onCancel={() => setEditing(null)}
              onSave={(search) => {
                setEditing(null);
                if (editing === 'new') onSettings(addSearchColumn(settings, search).settings);
                else onSettings({ ...settings, searches: { ...settings.searches, [editing]: search } });
              }}
            />
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setAddingColumn((v) => !v);
                setEditing(null);
              }}
              className="flex items-center gap-1 text-[12px] text-accent hover:underline"
            >
              {addingColumn ? <X size={12} /> : <Plus size={12} />} {addingColumn ? tA('closePicker') : t('addColumn')}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(editing === 'new' ? null : 'new');
                setAddingColumn(false);
              }}
              className="flex items-center gap-1 text-[12px] text-accent hover:underline"
            >
              <Search size={12} /> {t('addSearch')}
            </button>
          </div>
          {addingColumn && (
            <div className="rounded-md border border-dust bg-surface p-2">
              <SearchPick
                options={lib.tags.filter((tg) => !settings.columns.includes(tg.path)).map((tg) => ({ id: tg.path, label: tg.path }))}
                placeholder={t('tagSearch')}
                emptyLabel={t('noTags')}
                icon={<Plus size={12} />}
                onPick={(o) => {
                  setAddingColumn(false);
                  onColumns([...settings.columns, o.id]);
                }}
              />
            </div>
          )}
          {suggested.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[12px] text-sage">{t('suggested')}</span>
              <div className="flex flex-wrap gap-1">
                {suggested.slice(0, 12).map(([path, n]) => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => onColumns([...settings.columns, path])}
                    title={t('addThisColumn', { tag: tagLabel(path) })}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-dust px-2 py-px text-[12px] hover:border-accent2 hover:bg-softer"
                  >
                    <Plus size={10} /> {tagLabel(path)} <span className="text-stone">{n}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>,
      )}

      {section(
        t('cellsTitle'),
        t('cellsHint'),
        <>
          <div className="flex items-center justify-between gap-2">
            <span>{tA('colors')}</span>
            <div className="flex gap-1">
              {palette.map((p, i) => {
                const slot = (i + 1) as ColorSlot;
                const on = settings.cells.colors.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onCells({ colors: on ? settings.cells.colors.filter((x) => x !== slot) : [...settings.cells.colors, slot] })}
                    title={p.name ?? String(slot)}
                    aria-label={p.name ?? tA('color', { n: slot })}
                    className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-transparent aria-pressed:border-ink"
                  >
                    <span className="h-4 w-4 rounded-full" style={{ background: p.color }} />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>{tA('types')}</span>
            <div className="flex gap-1">
              {ANNOTATION_GROUPS.map((g) =>
                chipButton(
                  !settings.cells.hiddenGroups.includes(g),
                  tA(`group_${g}`),
                  () => onCells({ hiddenGroups: settings.cells.hiddenGroups.includes(g) ? settings.cells.hiddenGroups.filter((x) => x !== g) : [...settings.cells.hiddenGroups, g] }),
                  g,
                ),
              )}
            </div>
          </div>
          <label className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2 focus-within:border-accent2">
            <Search size={13} className="shrink-0 text-stone" />
            <input
              value={settings.cells.text}
              onChange={(e) => onCells({ text: e.target.value })}
              placeholder={t('textFilter')}
              aria-label={t('textFilter')}
              title={t('textFilterHint')}
              className="min-w-0 flex-1 bg-transparent py-1 text-[12.5px] outline-none placeholder:text-stone"
            />
          </label>
        </>,
      )}
      <p className="text-[12px] text-stone">{t('dynamicHint')}</p>
    </div>
  );
}

/** A column's heading: the tag as a badge, or a search (magnifier and its name). */
function ColumnBadge({ settings, column }: { settings: MatrixSettings; column: string }) {
  const t = useTranslations('matrix');
  const tagColor = useTagColor();
  if (!isSearchColumn(column)) return <TagBadge path={column} label={tagLabel(column)} color={tagColor(column)} size="md" />;
  const s = settings.searches[column];
  const label = columnLabel(settings, column, t('unnamedSearch'));
  return (
    <span
      title={s ? [t('searchColumn'), s.text && `“${s.text}”`, s.tags.length ? s.tags.map(tagLabel).join(', ') : ''].filter(Boolean).join(' · ') : undefined}
      className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-soft px-2 py-[2px] text-[12px] text-accent"
    >
      <Search size={11} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Making or changing a search column: name, words, annotation tags, colors and types, with how many it finds. */
function SearchEditor(props: { settings: MatrixSettings; rows: Item[]; initial: MatrixSearch; onSave: (s: MatrixSearch) => void; onCancel: () => void }) {
  const t = useTranslations('matrix');
  const tA = useTranslations('annotationsMode');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const { palette } = usePalette();
  const [draft, setDraft] = useState<MatrixSearch>(props.initial);
  const set = (patch: Partial<MatrixSearch>) => setDraft((d) => ({ ...d, ...patch }));
  const empty = !draft.text.trim() && !draft.tags.length && !draft.colors.length;

  // How many annotations in these rows it would take (with the matrix's cell filters).
  const found = useMemo(() => {
    const key = '#search-draft';
    const preview = { ...props.settings, searches: { ...props.settings.searches, [key]: draft } };
    const takes = columnTest(preview, key, (a) => lib.tagPathsByAnnotation.get(a.id) ?? []);
    const rowIds = new Set(props.rows.map((r) => r.id));
    return lib.annotations.filter((a) => rowIds.has(a.itemId) && inCells(a, props.settings) && takes(a)).length;
  }, [draft, props.settings, props.rows, lib.annotations, lib.tagPathsByAnnotation]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!empty) props.onSave({ ...draft, name: draft.name.trim(), text: draft.text.trim() });
      }}
      className="flex flex-col gap-2 rounded-md border border-dust bg-surface p-2.5 text-[12.5px]"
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
        <span className="text-[11.5px] text-stone">{t('searchWordsHint')}</span>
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
      <TagFilter title={tA('annotationTags')} paths={draft.tags} onChange={(tags) => set({ tags })} several />
      <div className="flex items-center justify-between gap-2">
        <span>{tA('colors')}</span>
        <div className="flex gap-1">
          {palette.map((p, i) => {
            const slot = (i + 1) as ColorSlot;
            const on = draft.colors.includes(slot);
            return (
              <button
                key={slot}
                type="button"
                aria-pressed={on}
                onClick={() => set({ colors: on ? draft.colors.filter((x) => x !== slot) : [...draft.colors, slot] })}
                title={p.name ?? String(slot)}
                aria-label={p.name ?? tA('color', { n: slot })}
                className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-transparent aria-pressed:border-ink"
              >
                <span className="h-4 w-4 rounded-full" style={{ background: p.color }} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>{tA('types')}</span>
        <div className="flex gap-1">
          {ANNOTATION_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={!draft.hiddenGroups.includes(g)}
              onClick={() => set({ hiddenGroups: draft.hiddenGroups.includes(g) ? draft.hiddenGroups.filter((x) => x !== g) : [...draft.hiddenGroups, g] })}
              className="rounded-md border border-dust px-2 py-0.5 text-[12px] text-stone aria-pressed:border-accent2 aria-pressed:bg-softer aria-pressed:text-ink"
            >
              {tA(`group_${g}`)}
            </button>
          ))}
        </div>
      </div>
      <p aria-live="polite" className="pt-1 text-[11.5px] text-stone">
        {empty ? t('searchEmpty') : t('searchFound', { count: found })}
      </p>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={props.onCancel} className="rounded-md px-2 py-1 text-sage hover:bg-sand hover:text-ink">
          {tCommon('cancel')}
        </button>
        <button type="submit" disabled={empty} className="rounded-md bg-accent px-2.5 py-1 text-paper hover:opacity-90 disabled:opacity-40">
          {props.initial === EMPTY_SEARCH ? t('addSearchButton') : tCommon('save')}
        </button>
      </div>
    </form>
  );
}
