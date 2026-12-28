'use client';

// A canvas (spec §7D): a note shown as a board of cards and arrows. The board lives in the note's
// metadata as JSON Canvas; its text is the text of its cards and the references of its items (so
// the library search finds them, and the items' Info lists the canvas); its copy in Drive is
// <title>.canvas, which Obsidian opens. Saved a moment after each change. The right panel has the
// tabs Info (shown first) and Search (the words on the board), as a note has.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ReactFlowProvider } from '@xyflow/react';
import { ItemDetails } from '@/components/library/ItemDetails';
import { useLibrary } from '@/components/library/LibraryProvider';
import { NoteProperties } from '@/components/note/NoteProperties';
import { OtherVersionNotice } from '@/components/note/OtherVersionNotice';
import { useFind } from '@/components/shell/useFind';
import { useShell } from '@/components/shell/ShellProvider';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { Loading } from '@/components/ui/Loading';
import { ConflictError, getData, type Item } from '@/data';
import { keepOtherVersion } from '@/data/otherVersion';
import { useOpenView, whenSaved } from '@/lib/libraryChanged';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { canvasOf, canvasText, cardAnnotationId, cardItemId, refreshCards, type CanvasData } from '@/lib/canvas';
import { timeAgo } from '@/lib/format';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { CanvasSearch } from './CanvasSearch';
import { Board } from './Board';
import { useCanvasFiles } from './useCanvasFiles';

/** The items and highlights on the board. */
function placedOn(data: CanvasData) {
  const items = new Set<string>();
  const highlights = new Set<string>();
  for (const n of data.nodes) {
    const item = cardItemId(n);
    if (item) items.add(item);
    const a = cardAnnotationId(n);
    if (a) highlights.add(a);
  }
  return { items, highlights };
}

type SaveState = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'error';
const AUTOSAVE_MS = 700;

export function CanvasView({ id }: { id: string }) {
  const t = useTranslations('canvas');
  const tNote = useTranslations('note');
  const locale = useLocale();
  const lib = useLibrary();
  const files = useCanvasFiles();
  /** On a phone the canvas is only looked at: nothing is saved but a change made just before (a window made narrow). */
  const { narrow, setPanel } = useShell();
  const [tab, setTab] = useState<'info' | 'search'>('info');
  const searchInput = useFind(() => setTab('search'));
  /** The board as it is now (for the Search tab and the new-card dialog's checks). */
  const [live, setLive] = useState<CanvasData>({ nodes: [], edges: [] });
  const placed = useMemo(() => placedOn(live), [live]);
  const focusRef = useRef<((id: string) => void) | null>(null);

  const [note, setNote] = useState<Item | null>(null);
  const [board, setBoard] = useState<CanvasData | null>(null);
  /** A new board view after a reload (the board keeps its own state otherwise). */
  const [loads, setLoads] = useState(0);
  const [missing, setMissing] = useState(false);
  const [title, setTitle] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [now, setNow] = useState(() => new Date());

  // What the database has, and what is shown now (readable from timers and when leaving).
  const saved = useRef({ title: '', metadata: '', body: '', revision: 0 });
  const latest = useRef<{ title: string; data: CanvasData | null; note: Item | null }>({ title: '', data: null, note: null });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = async () => {
    const item = await getData().getItem(id);
    if (!item || item.kind !== 'note' || item.deletedAt) {
      setMissing(true);
      return;
    }
    const data = canvasOf(item);
    saved.current = { title: item.title, metadata: JSON.stringify(item.metadata ?? {}), body: item.body ?? '', revision: item.revision };
    latest.current = { title: item.title, data, note: item };
    setNote(item);
    setTitle(item.title);
    setBoard(data);
    setLive(data);
    setLoads((n) => n + 1);
    setSaveState('saved');
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes after the data arrives
    void load();
    void getData().markOpened(id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per canvas (the page gives each its own view)
  }, [id]);

  // ── Saving: the board in the metadata; the title and the cards' text as a note ──
  const saveNow = useRef<() => Promise<void>>(async () => undefined);
  const refreshNow = useRef<() => Promise<void>>(async () => undefined);
  const schedule = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
  };
  const saving = useRef(false);
  /** What would be saved now. */
  const pending = () => {
    const { title: tNow, data, note: base } = latest.current;
    if (!data || !base) return null;
    // Item and highlight cards as they are now (file names, highlights' text and color).
    const board = refreshCards(data, files);
    const metadata = { ...base.metadata, canvas: board };
    const body = canvasText(board, lib.itemById);
    const metaChanged = JSON.stringify(metadata) !== saved.current.metadata;
    const textChanged = tNow !== saved.current.title || body !== saved.current.body;
    return { tNow, data, base, metadata, body, metaChanged, textChanged };
  };
  const save = async (): Promise<void> => {
    const now = saving.current || (narrow && saveState !== 'unsaved') ? null : pending();
    if (!now) return;
    const { tNow, data, base, metadata, body, metaChanged, textChanged } = now;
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
      const changedSince = latest.current.title !== tNow || latest.current.data !== data;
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
   * What is in the database now, or, when there is something here not saved yet, that: a board is not
   * mixed, so the other one stays as a copy (only if it changed too).
   */
  const refresh = async (): Promise<void> => {
    await whenSaved(saving);
    const item = await getData().getItem(id);
    if (saving.current) return; // that save finds out by itself
    if (!item || item.kind !== 'note' || item.deletedAt) return setMissing(true);
    const base = saved.current;
    if (!base.revision || item.revision === base.revision) return;
    const canvasIn = (metadata: string) => JSON.stringify((JSON.parse(metadata) as Record<string, unknown>).canvas);
    const mine = pending();
    const metadata = JSON.stringify(item.metadata ?? {});
    if (!mine || (canvasIn(JSON.stringify(mine.metadata)) === canvasIn(base.metadata) && latest.current.title === base.title)) return load();
    if (canvasIn(metadata) !== canvasIn(base.metadata)) lib.upsertItem(await keepOtherVersion(getData(), item, lib.items));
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

  // Stable, so the board does not report again just because this view drew itself.
  const onBoard = useCallback((data: CanvasData) => {
    latest.current = { ...latest.current, data };
    setLive(data);
    setSaveState((s) => (s === 'conflict' ? s : 'unsaved'));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
  }, []);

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

  if (missing) return <p className="mx-auto mt-16 max-w-md px-6 text-center text-[14px] text-sage">{tNote('missing')}</p>;
  if (!note || !board) return <Loading />;

  const status = (
    <p aria-live="polite" className={`text-[12px] ${saveState === 'error' ? 'text-danger' : 'text-stone'}`}>
      {saveState === 'saving'
        ? tNote('saving')
        : saveState === 'unsaved'
          ? tNote('unsaved')
          : saveState === 'error'
            ? tNote('saveError')
            : tNote('saved', { ago: timeAgo(note.updatedAt, locale, now) })}
    </p>
  );

  const header = (
    <div className="flex flex-col gap-1.5 border-b border-dust px-5 pb-3 pt-4 md:px-8">
      {saveState === 'conflict' && (
        <div role="alert" className="mb-1 flex flex-wrap items-center gap-3 rounded-lg border border-dust bg-cream px-4 py-3 text-[13.5px]">
          <span className="flex-1">{tNote('conflict')}</span>
          <button type="button" onClick={() => void load()} className="rounded-md border border-dust bg-surface px-3 py-1 text-[13px] hover:border-stone">
            {tNote('reload')}
          </button>
        </div>
      )}
      <OtherVersionNotice item={note} className="mb-1" />
      <input
        value={title}
        onChange={(e) => typeTitle(e.target.value)}
        onBlur={leaveTitle}
        aria-label={tNote('titleLabel')}
        aria-invalid={titleTaken || undefined}
        placeholder={tNote('untitled')}
        maxLength={1000}
        className="w-full max-w-[720px] bg-transparent font-display text-[24px] font-medium leading-[1.55] tracking-tight outline-none placeholder:text-stone"
      />
      {titleTaken && (
        <p role="alert" className="text-[12.5px] text-danger">
          {tNote('titleTaken', { title: freeTitle(title, otherTitles) })}
        </p>
      )}
      <NoteProperties note={note} />
    </div>
  );

  const tabButton = (which: 'info' | 'search', label: string) => (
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
        {tabButton('info', tNote('tabInfo'))}
        {tabButton('search', tNote('tabSearch'))}
      </div>
      {tab === 'info' ? (
        <ItemDetails item={lib.itemById(id) ?? note} inTrash={false} showOpen={false} />
      ) : (
        <CanvasSearch
          inputRef={searchInput}
          board={live}
          onShow={(cardId) => {
            if (narrow) setPanel(false);
            focusRef.current?.(cardId);
          }}
        />
      )}
    </div>
  );

  return (
    <ViewWithPanel panelLabel={t('panel')} panel={panel}>
      <ReactFlowProvider key={loads}>
        <Board
          initial={board}
          onChange={onBoard}
          header={header}
          status={status}
          focusRef={focusRef}
          canvasId={id}
          placed={placed}
          readOnly={narrow}
        />
      </ReactFlowProvider>
    </ViewWithPanel>
  );
}
