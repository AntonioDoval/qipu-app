'use client';

// The library: search bar, kind switch, filters, columns, the sortable list, and details on the right.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import {
  ArrowDown,
  ArrowUp,
  BibliographyIcon,
  CanvasIcon,
  GraphIcon,
  List,
  Highlighter,
  Inbox,
  LibraryIcon,
  Loader2,
  MatrixIcon,
  NoteIcon,
  OpenExternalIcon,
  ImageFileIcon,
  PdfIcon,
  Plus,
  PersonIcon,
  ProjectIcon,
  Search,
  SlidersHorizontal,
  SourceIcon,
  TagIcon,
  TrashIcon,
  X,
} from '@/components/ui/icons';
import { Loading } from '@/components/ui/Loading';
import { QuickTip } from '@/components/ui/QuickTip';
import { ChoiceCard, ChoiceCards } from '@/components/ui/ChoiceCard';
import { Modal } from '@/components/ui/Modal';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { TextHereNotice } from './TextHereNotice';
import { BringLibrary } from '@/components/phone/BringLibrary';
import { PhoneLibrary } from '@/components/phone/PhoneLibrary';
import { KindIcon } from '@/components/shell/KindIcon';
import { useShell } from '@/components/shell/ShellProvider';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { Popover } from '@/components/ui/Popover';
import { canAttachPdf, getData, storedFolderUrl, type Item, type ItemKind } from '@/data';
import { useToast } from '@/components/ui/Toaster';
import { tagLabel } from '@/lib/tags';
import { filterItems, scopeHasText, searchSuggestions, SEARCH_SCOPES, sortItems, typeKey, type SearchScope, type SortKey, type Suggestion } from '@/lib/libraryQuery';
import { parseSearch } from '@/lib/searchWords';
import { searchResults, type ItemResult } from '@/lib/searchResults';
import { annotationTop } from '@/components/reader/geometry';
import { Passages } from './Passages';
import { usePalette } from '@/components/reader/usePalette';
import { useUploads } from '@/components/upload/UploadProvider';
import { draggingFiles } from '@/components/upload/AttachPdf';
import { useStored } from '@/lib/useStored';
import { buildGraph, DEFAULT_LINES } from '@/lib/graph';
import { DEFAULT_GRAPH_OPTIONS, GraphOptionsCard, type GraphOptionsState } from '@/components/graph/GraphOptionsCard';
import { ItemDetails } from './ItemDetails';
import { RowMenu } from './RowMenu';
import { BatchBar } from './BatchBar';
import { FILTER_KINDS, FilterPanel, useKindTypes } from './FilterPanel';
import { AuthorMaybeBar, AuthorsCell } from './Authors';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { textElsewhere } from '@/lib/pdf/bringText';
import { isProcessed } from '@/lib/pdf/process';
import { useItemActions } from './itemActions';
import { ConfirmTrash } from './ConfirmTrash';
import { startDrag, useDropTarget, type DragPayload } from '@/components/dnd/drag';
import { useDropActions } from '@/components/dnd/useDropActions';
import { ConfirmDelete } from '@/components/ui/ConfirmDelete';
import { EditDetailsDialog } from '@/components/details/EditDetailsDialog';
import { ImportDialog } from '@/components/import/ImportDialog';
import { useDates, useTypeLabel } from './labels';
import { useLibrary } from './LibraryProvider';
import { ALL_COLUMNS, useLibraryUI, type Column } from './LibraryUIProvider';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { useNewMatrix } from '@/components/matrix/useNewMatrix';
import { MakeMenu } from './MakeMenu';
import { FitRow } from './FitRow';
import { useNewCanvas } from '@/components/canvas/useNewCanvas';
import { itemHref } from '@/lib/itemHref';

/** Fixed column widths, so columns don't jump around as the list changes. The title takes the rest. */
const COLUMN_WIDTH: Record<Column, string> = {
  kind: 'w-[104px] md:w-[112px]',
  title: '',
  authors: 'w-[204px]',
  year: 'w-[60px]',
  created: 'w-[96px]',
  modified: 'w-[96px]',
  tags: 'w-[136px]',
  has: 'w-[56px]',
};

/** Row height steps (the slider under Columns): space above and below each row, and text size. */
const DENSITY = [
  { pad: 2, size: 12.5, titleLines: 1 },
  { pad: 4, size: 13, titleLines: 1 },
  { pad: 6, size: 13.5, titleLines: 1 },
  { pad: 8, size: 14, titleLines: 2 },
  { pad: 11, size: 14.5, titleLines: 2 },
] as const;
const DEFAULT_DENSITY = 1;

const SORTABLE: Partial<Record<Column, SortKey>> = {
  kind: 'kind',
  title: 'title',
  authors: 'authors',
  year: 'year',
  created: 'created',
  modified: 'modified',
};

// The graph code (d3-force and the drawing) loads only when the graph is opened.
const GraphCanvas = dynamic(() => import('@/components/graph/GraphCanvas').then((m) => m.GraphCanvas), { ssr: false });

export function LibraryView() {
  const t = useTranslations('library');
  const tCol = useTranslations('columns');
  const tKinds = useTranslations('kinds');
  const tF = useTranslations('filters');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { narrow } = useShell();
  const [density, setDensity] = useStored<number>('qipu.library.density', DEFAULT_DENSITY);
  const rows = DENSITY[Math.min(DENSITY.length - 1, Math.max(0, Math.round(density)))] ?? DENSITY[DEFAULT_DENSITY];
  const [viewMode, setViewMode] = useStored<'list' | 'graph'>('qipu.library.view', 'list');
  const nav = useNavigation();
  const typeLabel = useTypeLabel();
  const dates = useDates();
  const { query } = ui;
  const tAuthors = useTranslations('authors');
  const { toast } = useToast();
  const uploads = useUploads();
  const actions = useItemActions();
  const tagColor = useTagColor();
  const [editing, setEditing] = useState<Item | null>(null);
  const [trashing, setTrashing] = useState<Item | null>(null);
  const [importing, setImporting] = useState(false);
  const [choosingNote, setChoosingNote] = useState(false);
  // Checked rows (batch actions). Only rows still visible count as selected.
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  // Drag and drop (2026-12-17): a row drags itself, or every checked row when it is one of them;
  // a tag dropped on a row tags it, or every checked row when it is one of them (all light up).
  const drops = useDropActions();
  const tDrag = useTranslations('drag');
  const [tagOver, setTagOver] = useState<string | null>(null);
  const markTagOver = useCallback((id: string, on: boolean) => setTagOver((cur) => (on ? id : cur === id ? null : cur)), []);

  const newNote = async () => {
    const title = freeTitle(t('untitledNote'), noteTitles(lib.items));
    nav.start('creatingNote', title);
    try {
      const note = await lib.track(getData().createItem({ kind: 'note', type: 'note', title, body: '' }));
      lib.upsertItem(note);
      nav.go(itemHref(note.id));
    } catch (e) {
      nav.stop();
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const newMatrix = useNewMatrix();
  const newCanvas = useNewCanvas();

  // Spec §4 and §7: the filters choose the items; the words, in the search's scope, what shows under them.
  const sources = useMemo(() => {
    if (ui.trash) return sortItems(ui.trashItems, query.sort);
    return sortItems(filterItems(lib.items, query, lib.facts), query.sort);
  }, [ui.trash, ui.trashItems, lib.items, lib.facts, query]);
  // The first word (or phrase) searched, for the reader's own search.
  const readerWord = useMemo(
    () =>
      parseSearch(query.fullText ?? '')
        .flat()
        .find((term) => !term.negate)
        ?.words.join(' ') ?? '',
    [query.fullText],
  );
  const results = useMemo<Map<string, ItemResult> | null>(() => {
    if (ui.trash) return null;
    return searchResults({
      sources,
      annotations: lib.annotations,
      tagPathsByAnnotation: lib.tagPathsByAnnotation,
      tagPathsByItem: lib.facts.tagPathsByItem,
      q: query,
      search: parseSearch(query.fullText ?? ''),
      pagePassages: ui.pagePassages,
      topOf: annotationTop,
    });
  }, [ui.trash, sources, lib.annotations, lib.tagPathsByAnnotation, lib.facts.tagPathsByItem, query, ui.pagePassages]);
  const visible = useMemo(() => (results ? sources.filter((i) => results.has(i.id)) : sources), [sources, results]);
  const showGraph = viewMode === 'graph' && !ui.trash;
  const [gopt, setGopt] = useStored<GraphOptionsState>('qipu.graph.options', DEFAULT_GRAPH_OPTIONS);
  const graph = useMemo(
    () =>
      showGraph
        ? buildGraph(visible, lib.links, {
            annotationCount: lib.facts.annotationCount,
            lines: gopt.lines,
            references: lib.references,
            hideOrphans: gopt.hideOrphans,
            tags: gopt.tags ? { tags: lib.tags, itemTags: lib.itemTags } : undefined,
            projects: gopt.projects ? { projects: lib.projects, itemProjects: lib.itemProjects } : undefined,
          })
        : null,
    [showGraph, visible, lib.links, lib.references, lib.facts.annotationCount, lib.tags, lib.itemTags, lib.projects, lib.itemProjects, gopt],
  );
  const openDot = (id: string) => {
    if (id.startsWith('tag:')) ui.setTag(lib.tags.find((x) => x.id === id.slice(4))?.path ?? null);
    else if (id.startsWith('project:')) ui.setProject(id.slice(8));
    else nav.go(itemHref(id));
  };
  // A click on a dot selects it (its details show in the right panel, as in the list); a double click opens it.
  const selectDot = (id: string) => {
    if (id.startsWith('tag:') || id.startsWith('project:')) openDot(id);
    else ui.select(id);
  };
  const { palette } = usePalette();
  const paletteColors = useMemo(() => palette.map((p) => p.color), [palette]);
  const passageCount = useMemo(() => (results ? [...results.values()].reduce((n, r) => n + r.passages.length, 0) : 0), [results]);

  const checkedItems = useMemo(() => visible.filter((i) => checked.has(i.id)), [visible, checked]);
  // What a drag from this row (or a tag dropped on it) covers: every checked row when it is one of them.
  const group = (id: string) => (checked.has(id) ? checkedItems.map((i) => i.id) : [id]);
  const allChecked = visible.length > 0 && checkedItems.length === visible.length;
  /** Check or uncheck a row; with Shift, the whole range from the last one clicked. */
  const toggleCheck = (id: string, range: boolean) => {
    const next = new Set(checked);
    const on = !checked.has(id);
    const from = range && lastChecked ? visible.findIndex((i) => i.id === lastChecked) : -1;
    const to = visible.findIndex((i) => i.id === id);
    if (from >= 0 && to >= 0) {
      for (const i of visible.slice(Math.min(from, to), Math.max(from, to) + 1)) {
        if (on) next.add(i.id);
        else next.delete(i.id);
      }
    } else if (on) next.add(id);
    else next.delete(id);
    setChecked(next);
    setLastChecked(id);
  };
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(visible.map((i) => i.id)));

  const selected = (ui.trash ? ui.trashItems.find((i) => i.id === ui.selectedId) : lib.itemById(ui.selectedId ?? '')) ?? null;

  // Come back to the same scroll position after opening an item.
  const scroller = useRef<HTMLDivElement>(null);
  const { savedScroll } = ui;
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = savedScroll();
  }, [savedScroll]);

  const project = lib.projects.find((p) => p.id === query.projectId);
  const tagOptions = useMemo(() => [...new Set([...lib.facts.tagPathsByItem.values()].flat())].sort(), [lib.facts.tagPathsByItem]);
  const hasSet = Object.entries(query.has) as [keyof typeof query.has, 'yes' | 'no'][];
  const kindTypes = useKindTypes();
  // Kinds whose types are narrowed (some ticked off), with how many of their types are shown.
  const narrowed = FILTER_KINDS.filter((k) => !query.hiddenKinds.includes(k)).flatMap((k) => {
    const all = kindTypes.get(k) ?? [];
    const shown = all.filter((x) => !query.hiddenTypes.includes(typeKey(k, x.type))).length;
    return shown < all.length ? [{ kind: k, shown, total: all.length, types: all.map((x) => x.type) }] : [];
  });
  const hasYears = query.yearFrom != null || query.yearTo != null;
  // The filter button counts what its panel sets; each also shows as a removable badge.
  const filterCount =
    query.hiddenKinds.length +
    narrowed.length +
    hasSet.length +
    (query.projectId ? 1 : 0) +
    query.tags.length +
    query.excludedTags.length +
    (query.keyword ? 1 : 0) +
    (query.author ? 1 : 0) +
    (hasYears ? 1 : 0);
  const activeFilters = filterCount > 0;

  // Suggestions under the search bar: authors, tags and projects whose name matches, to use as filters.
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const suggestions = useMemo(
    () => searchSuggestions(query.text, [...new Set([...tagOptions, ...lib.tags.map((tg) => tg.path)])], lib.projects, 4, lib.authors.authors),
    [query.text, tagOptions, lib.tags, lib.projects, lib.authors],
  );
  const showSuggestions = suggestOpen && suggestions.length > 0;
  const pickSuggestion = (s: Suggestion) => {
    if (s.kind === 'tag') ui.addTag(s.path);
    else if (s.kind === 'author') ui.setAuthor(s.name);
    else ui.setProject(s.id);
    ui.setText('');
    setSuggestIndex(-1);
    setSuggestOpen(false);
  };
  // The filters as removable badges, on the selection bar's right (one line; the rest under "+N").
  const badges: { key: string; node: React.ReactNode }[] = [
    ...query.hiddenKinds.map((k) => ({ key: `kind-${k}`, node: <Badge onRemove={() => ui.toggleKind(k)}>{t('kindHidden', { kind: tKinds(k) })}</Badge> })),
    ...(project ? [{ key: 'project', node: <Badge onRemove={() => ui.setProject(null)}>{project.name}</Badge> }] : []),
    ...(query.author
      ? [{ key: 'author', node: <Badge onRemove={() => ui.setAuthor(null)}>{tAuthors('badge', { name: lib.authors.byForm.get(query.author)?.label ?? query.author })}</Badge> }]
      : []),
    ...query.tags.map((p) => ({
      key: `tag-${p}`,
      node: <Badge onRemove={() => ui.patch({ tags: query.tags.filter((x) => x !== p) })}>{`#${tagLabel(p)}`}</Badge>,
    })),
    ...(query.tags.length > 1
      ? [
          {
            key: 'tag-mode',
            node: (
              <button
                type="button"
                onClick={() => ui.patch({ tagMode: query.tagMode === 'all' ? 'any' : 'all' })}
                title={tF('tagMode')}
                className="whitespace-nowrap rounded-full border border-dust px-2 py-px text-[12px] text-sage hover:border-stone hover:text-ink"
              >
                {tF(query.tagMode === 'all' ? 'tagModeAll' : 'tagModeAny')}
              </button>
            ),
          },
        ]
      : []),
    ...query.excludedTags.map((p) => ({
      key: `not-${p}`,
      node: <Badge onRemove={() => ui.patch({ excludedTags: query.excludedTags.filter((x) => x !== p) })}>{tF('notTagBadge', { tag: tagLabel(p) })}</Badge>,
    })),
    ...(query.keyword ? [{ key: 'keyword', node: <Badge onRemove={() => ui.setKeyword(null)}>{t('keywordBadge', { keyword: query.keyword })}</Badge> }] : []),
    ...(hasYears
      ? [
          {
            key: 'years',
            node: (
              <Badge onRemove={() => ui.patch({ yearFrom: null, yearTo: null })}>
                {tF('yearsBadge', { from: query.yearFrom ?? '…', to: query.yearTo ?? '…' })}
              </Badge>
            ),
          },
        ]
      : []),
    ...narrowed.map((n) => ({
      key: `types-${n.kind}`,
      node: <Badge onRemove={() => ui.setShownTypes(n.kind, n.types, n.types)}>{t('typesBadge', { kind: tKinds(n.kind), shown: n.shown, total: n.total })}</Badge>,
    })),
    ...hasSet.map(([h, v]) => ({
      key: `has-${h}`,
      node: <Badge onRemove={() => ui.setHas(h, null)}>{t(`${h === 'pdf' ? 'pdf' : 'annotations'}${v === 'yes' ? 'With' : 'Without'}`)}</Badge>,
    })),
    ...(query.fullText ? [{ key: 'search', node: <Badge onRemove={ui.clearFullText}>{t('fullText', { query: query.fullText })}</Badge> }] : []),
  ];
  // What the pencil makes things from: the ticked items, with their passages.
  const makeFrom = useMemo(
    () => checkedItems.map((item) => ({ item, passages: results?.get(item.id)?.passages ?? [] })),
    [checkedItems, results],
  );
  const heading = ui.trash ? t('trashTitle') : t('title');
  const show = (c: Column) => ui.columns.includes(c);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const n = suggestions.length;
      setSuggestIndex((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n));
      return;
    }
    if (e.key === 'Enter') {
      if (showSuggestions && suggestIndex >= 0) pickSuggestion(suggestions[suggestIndex]);
      else {
        setSuggestOpen(false);
        ui.runFullText();
      }
    }
    if (e.key === 'Escape') {
      if (showSuggestions) setSuggestOpen(false);
      else ui.clearFullText();
    }
  };

  const panel = selected ? (
    <ItemDetails item={selected} inTrash={ui.trash} />
  ) : (
    <p className="text-[13px] italic text-sage">{t('selectHint')}</p>
  );

  // Loading, a problem, the first run and "nothing found": the same on a computer and on a phone.
  const states = (
    <>
      {lib.status === 'loading' && <Loading />}

      {lib.status === 'error' && (
        <div className="m-6 rounded-lg border border-dust bg-surface p-4 text-[13.5px]">
          <p className="font-medium text-danger">{t('loadError')}</p>
          <p className="mt-1 font-mono text-[11.5px] text-sage">{lib.error}</p>
          <button
            type="button"
            onClick={() => void lib.reload()}
            className="mt-3 rounded-md border border-dust px-3 py-1 text-[13px] hover:border-stone"
          >
            {tCommon('retry')}
          </button>
        </div>
      )}

      {!ui.trash && (query.scope === 'text' || (query.fullText && scopeHasText(query.scope))) && <TextHereNotice className="px-6 pt-3 max-md:px-5" />}
      {query.fullText && scopeHasText(query.scope) && ui.searchStatus === 'searching' && (
        <p className="flex items-center gap-2 px-6 py-3 text-[13px] text-sage">
          <Loader2 size={15} className="animate-spin" /> {t('searching')}
        </p>
      )}
      {query.fullText && scopeHasText(query.scope) && ui.searchStatus === 'error' && (
        <p className="px-6 py-3 text-[13px] text-danger">
          {t('searchError')} {ui.searchError && <span className="block text-[12px] text-stone">{ui.searchError}</span>}
        </p>
      )}

      {/* First run (spec §1, Empty library): nothing in the library at all, not a search that found nothing. */}
      {lib.status === 'ready' && !ui.trash && lib.items.length === 0 && (
        <div className="mx-auto mt-14 flex w-full max-w-[760px] max-md:mt-8 flex-col items-center gap-3 px-6 pb-10 text-center">
          <Inbox size={36} className="text-stone" />
          <h2 className="font-display text-[21px] font-medium">{t('emptyTitle')}</h2>
          <div className="mb-3 mt-5 grid w-full grid-cols-2 gap-3 max-md:[&>:last-child]:col-span-2 xl:grid-cols-4">
            <FirstStep text kind="bibliography" types={['article-journal', 'book', 'chapter', 'thesis']} label={t('emptyAddBibliography')} onClick={() => uploads.addFiles('bibliography')} />
            <FirstStep text kind="source" types={['interview', 'archival', 'image', 'webpage']} label={t('emptyAddSource')} onClick={() => uploads.addFiles('source')} />
            {!narrow && <FirstStep text icon={<LibraryIcon size={26} className="text-kind-bibliography" />} label={t('emptyImport')} onClick={() => setImporting(true)} />}
            <FirstStep icon={<NoteIcon size={26} className="text-kind-note" />} label={t('emptyNote')} onClick={() => void newNote()} />
          </div>
          {!narrow && <p className="mt-2 text-[12.5px] text-stone">{t('emptyDrop')}</p>}
          <BringLibrary />
        </div>
      )}

      {lib.status === 'ready' && visible.length === 0 && (ui.trash || lib.items.length > 0) && !(scopeHasText(query.scope) && ui.searchStatus === 'searching') && (
        <div className="mx-auto mt-12 flex max-w-md flex-col items-center gap-3 px-6 text-center text-[14px] text-sage">
          <p className="italic">{ui.trash ? t('trashEmpty') : t('noMatches')}</p>
          {!ui.trash && (activeFilters || query.text) && (
            <button
              type="button"
              onClick={() => {
                ui.clearFilters();
                ui.clearFullText();
              }}
              className="text-[13px] text-accent hover:underline"
            >
              {t('clearFilters')}
            </button>
          )}
        </div>
      )}
    </>
  );
  const dialogs = (
    <>
      {choosingNote && (
        <NoteChoice onClose={() => setChoosingNote(false)} onText={() => void newNote()} onMatrix={() => void newMatrix()} onCanvas={() => void newCanvas()} />
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {editing && <EditDetailsDialog item={lib.itemById(editing.id) ?? editing} onClose={() => setEditing(null)} />}
      {trashing && <ConfirmTrash items={[trashing]} onConfirm={() => actions.trash(trashing)} onClose={() => setTrashing(null)} />}
    </>
  );

  if (narrow)
    return (
      <ViewWithPanel panelLabel={t('title')} panel={selected && panel}>
        <PhoneLibrary
          scrollerRef={scroller}
          items={lib.status === 'ready' ? visible : []}
          results={results}
          passageCount={passageCount}
          readerWord={readerWord}
          colors={paletteColors}
          badges={badges}
          filterCount={filterCount}
          suggestions={showSuggestions ? suggestions : []}
          onPickSuggestion={pickSuggestion}
          onSuggest={setSuggestOpen}
          onSearchKey={onSearchKey}
          states={states}
          trashTools={
            <>
              <TrashFolderLink />
              <EmptyTrashButton count={ui.trashItems.length} />
            </>
          }
        />
        {dialogs}
      </ViewWithPanel>
    );

  return (
    <ViewWithPanel panelLabel={t('title')} panel={panel}>
      {/* Heading */}
      <div className="flex items-baseline gap-3 border-b border-dust px-5 py-2 md:px-6">
        <h1 className="font-display text-[18px] font-medium">{heading}</h1>
        {lib.status === 'ready' && (
          <span className="text-[12.5px] text-sage">
            {t('count', { count: visible.length })}
            {results && passageCount > 0 && ` · ${t('passageCount', { count: passageCount })}`}
          </span>
        )}
        {ui.trash ? (
          <div className="ml-auto flex items-center gap-2 self-center">
            <TrashFolderLink />
            <EmptyTrashButton count={ui.trashItems.length} />
          </div>
        ) : (
          <div data-tour="add" className="ml-auto self-center">
            <Popover
              align="right"
              button={() => (
                <>
                  <Plus size={14} /> {t('addNew')}
                </>
              )}
              buttonClassName="flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-[3px] text-[12.5px] text-paper hover:opacity-90 disabled:opacity-50"
              panelClassName="w-72 p-1.5"
            >
              {(close) => (
                <div role="menu" className="flex flex-col">
                  <MenuItem
                    icon={<NoteIcon size={15} className="text-kind-note" />}
                    label={t('addNote')}
                    hint={`${t('noteText')} · ${t('noteMatrix')} · ${t('noteCanvas')}`}
                    onClick={() => {
                      close();
                      setChoosingNote(true);
                    }}
                  />
                  <MenuItem
                    icon={<SourceIcon size={15} className="text-kind-source" />}
                    label={t('addSource')}
                    hint={t('addSourceHint')}
                    onClick={() => {
                      close();
                      uploads.addFiles('source');
                    }}
                  />
                  <MenuItem
                    icon={<BibliographyIcon size={15} className="text-kind-bibliography" />}
                    label={t('addBibliography')}
                    hint={t('addBibliographyHint')}
                    onClick={() => {
                      close();
                      uploads.addFiles('bibliography');
                    }}
                  />
                </div>
              )}
            </Popover>
          </div>
        )}
      </div>

      {/* Search, kind, filters, columns */}
      {!ui.trash && (
        <div data-tour="search" className="flex flex-wrap items-center gap-2 border-b border-sand px-5 py-1.5 md:px-6">
          <div className="relative flex min-w-0 flex-[1_1_260px]">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-dust bg-surface px-2.5 py-1 focus-within:border-accent2">
              <Search size={14} className="shrink-0 text-sage" />
              <input
                value={query.text}
                onChange={(e) => {
                  ui.setText(e.target.value);
                  setSuggestOpen(true);
                  setSuggestIndex(-1);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => setSuggestOpen(false)}
                role="combobox"
                aria-expanded={showSuggestions}
                aria-controls="qipu-search-suggestions"
                aria-activedescendant={showSuggestions && suggestIndex >= 0 ? `qipu-suggestion-${suggestIndex}` : undefined}
                onKeyDown={onSearchKey}
                placeholder={t('searchPlaceholder', { scope: query.scope })}
                aria-label={t('searchPlaceholder', { scope: query.scope })}
                title={t('searchSyntax')}
                className="w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-stone"
              />
              {query.text && (
                <button type="button" onClick={ui.clearFullText} aria-label={t('clearSearch')} className="text-stone hover:text-ink">
                  <X size={14} />
                </button>
              )}
            </label>
            {showSuggestions && (
              <ul
                id="qipu-search-suggestions"
                role="listbox"
                aria-label={t('suggestions')}
                className="absolute left-0 right-0 top-full z-40 mt-1 flex flex-col rounded-md border border-dust bg-surface p-1 shadow-lg"
              >
                {suggestions.map((sg, i) => (
                  <li
                    key={sg.kind === 'tag' ? `t-${sg.path}` : sg.kind === 'author' ? `a-${sg.name}` : `p-${sg.id}`}
                    id={`qipu-suggestion-${i}`}
                    role="option"
                    aria-selected={i === suggestIndex}
                    // mousedown: before the search box loses focus and closes the list
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickSuggestion(sg);
                    }}
                    onMouseEnter={() => setSuggestIndex(i)}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] aria-selected:bg-softer"
                  >
                    {sg.kind === 'tag' ? (
                      <TagIcon size={13} className="shrink-0 text-sage" />
                    ) : sg.kind === 'author' ? (
                      <PersonIcon size={13} className="shrink-0 text-sage" />
                    ) : (
                      <ProjectIcon size={13} className="shrink-0 text-sage" />
                    )}
                    <span className="truncate">{sg.label}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10.5px] uppercase tracking-wider text-stone">
                      {sg.kind === 'author' ? tAuthors('suggest', { count: sg.count }) : t(sg.kind === 'tag' ? 'suggestTag' : 'suggestProject')}
                    </span>
                  </li>
                ))}
                <li className="px-2 pb-0.5 pt-1 text-[11.5px] text-stone">{t('suggestHint')}</li>
              </ul>
            )}
          </div>

          <ScopeChoice value={query.scope} onChange={ui.setScope} />

          <QuickTip label={t('filter')} align="right">
            <Popover
              button={() => (
                <>
                  <SlidersHorizontal size={15} />
                  {filterCount > 0 && <span className="rounded-full bg-soft px-1.5 font-mono text-[10.5px] text-accent">{filterCount}</span>}
                </>
              )}
              buttonLabel={t('filter')}
              buttonClassName="flex h-7 min-w-8 items-center justify-center gap-1.5 rounded-md border border-dust bg-surface px-2 text-[12.5px] hover:border-stone aria-expanded:border-accent2"
              align="right"
              panelClassName="max-h-[80vh] w-[22rem] overflow-y-auto"
            >
              <FilterPanel />
              {!showGraph && (
                <div className="mt-3 border-t border-sand pt-3">
                  <fieldset className="text-[13px]">
                    <legend className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('columns')}</legend>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                      {ALL_COLUMNS.map((c) => (
                        <label key={c} className="flex items-center gap-2">
                          <input type="checkbox" checked={show(c)} disabled={c === 'title'} onChange={() => ui.toggleColumn(c)} className="accent-accent" />
                          {tCol(c)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="mt-3 flex flex-col gap-1.5 text-[13px]">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('rowHeight')}</span>
                    <input type="range" min={0} max={DENSITY.length - 1} step={1} value={density} onChange={(e) => setDensity(Number(e.target.value))} className="w-full accent-accent" />
                    <span className="flex justify-between text-[11.5px] text-stone">
                      <span>{t('compact')}</span>
                      <span>{t('spacious')}</span>
                    </span>
                  </label>
                </div>
              )}
            </Popover>
          </QuickTip>

          <QuickTip label={showGraph ? t('changeToList') : t('changeToGraph')} align="right">
            <button
              type="button"
              onClick={() => setViewMode(showGraph ? 'list' : 'graph')}
              aria-label={showGraph ? t('changeToList') : t('changeToGraph')}
              className="flex h-7 min-w-8 items-center justify-center rounded-md border border-accent bg-soft px-2 text-accent hover:bg-softer"
            >
              {showGraph ? <List size={15} /> : <GraphIcon size={15} />}
            </button>
          </QuickTip>
        </div>
      )}

      <BatchBar
        items={checkedItems}
        onClear={() => setChecked(new Set())}
        make={(className) => <MakeMenu entries={makeFrom} buttonClassName={className} />}
        filters={
          !ui.trash && badges.length > 0 ? (
            <FitRow
              badges={badges}
              tail={
                activeFilters && (
                  <button type="button" onClick={ui.clearFilters} className="whitespace-nowrap text-[12px] text-accent hover:underline">
                    {t('clearFilters')}
                  </button>
                )
              }
            />
          ) : undefined
        }
      />

      {!ui.trash && <AuthorMaybeBar />}

      {/* The list */}
      <div ref={scroller} onScroll={(e) => ui.rememberScroll(e.currentTarget.scrollTop)} className="qipu-list min-h-0 flex-1 overflow-auto">
        {states}

        {lib.status === 'ready' && graph && visible.length > 0 && (
          <div className="relative h-full">
            <GraphCanvas nodes={graph.nodes} edges={graph.edges} selectedId={ui.selectedId} onSelect={selectDot} onOpen={openDot} onDeselect={() => ui.select(null)} />
            <GraphOptionsCard options={{ ...gopt, lines: { ...DEFAULT_LINES, ...gopt.lines } }} onChange={setGopt} />
          </div>
        )}

        {lib.status === 'ready' && !graph && visible.length > 0 && (
          <table className="w-full table-fixed border-collapse" style={{ fontSize: rows.size, ['--row-pad' as string]: `${rows.pad}px` }}>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky top-0 z-10 w-[40px] border-b border-dust bg-paper py-1 pl-5 text-left md:w-[44px] md:pl-6"
                >
                  <input
                    type="checkbox"
                    checked={allChecked}
                    ref={(el) => {
                      if (el) el.indeterminate = checkedItems.length > 0 && !allChecked;
                    }}
                    onChange={toggleAll}
                    aria-label={t('selectAll')}
                    title={t('selectAll')}
                    className="accent-accent"
                  />
                </th>
                {ALL_COLUMNS.filter(show).map((c) => {
                  const key = SORTABLE[c];
                  const active = key && query.sort.key === key;
                  const hideSmall = c !== 'kind' && c !== 'title';
                  return (
                    <th
                      key={c}
                      scope="col"
                      aria-sort={active ? (query.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                      className={`qipu-col-${c} ${COLUMN_WIDTH[c]} sticky top-0 z-10 overflow-hidden whitespace-nowrap border-b border-dust bg-paper px-1.5 py-1 text-left font-normal  ${hideSmall ? 'hidden md:table-cell' : ''}`}
                    >
                      {key ? (
                        <button
                          type="button"
                          onClick={() => ui.sortBy(key)}
                          className={`inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider ${active ? 'text-ink' : 'text-sage hover:text-ink'}`}
                        >
                          {tCol(c)}
                          {active && (query.sort.dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                        </button>
                      ) : (
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-sage">{tCol(c)}</span>
                      )}
                    </th>
                  );
                })}
                <th scope="col" className="sticky top-0 z-10 w-[40px] border-b border-dust bg-paper pr-3">
                  <span className="sr-only">{t('actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  columns={ALL_COLUMNS.filter(show)}
                  selected={item.id === ui.selectedId}
                  onSelect={() => ui.select(item.id)}
                  checked={checked.has(item.id)}
                  onCheck={(range) => toggleCheck(item.id, range)}
                  onDragStart={(e) => {
                    const ids = group(item.id);
                    const label = ids.length === 1 ? item.title : tDrag('items', { count: ids.length });
                    startDrag(e, { kind: 'items', ids, projectId: ui.trash ? null : (query.projectId ?? null), trash: ui.trash }, label);
                  }}
                  acceptTag={!ui.trash}
                  onTagDrop={(path) => void drops.tagItems(path, group(item.id))}
                  onAttachFile={!ui.trash && canAttachPdf(item) ? (file) => void uploads.attachPdf(item, file) : undefined}
                  onTagOver={markTagOver}
                  tagLit={tagOver !== null && (tagOver === item.id || (checked.has(tagOver) && checked.has(item.id)))}
                  onOpen={() => !ui.trash && nav.go(itemHref(item.id))}
                  trash={ui.trash}
                  typeLabel={typeLabel(item)}
                  smartDate={dates.smart}
                  fullDate={dates.full}
                  tagPaths={lib.facts.tagPathsByItem.get(item.id) ?? []}
                  onTag={ui.setTag}
                  tagColor={tagColor}
                  annotationCount={lib.facts.annotationCount.get(item.id) ?? 0}
                  result={results?.get(item.id)}
                  readerWord={readerWord}
                  colors={paletteColors}
                  titleLines={rows.titleLines}
                  menu={
                    <RowMenu
                      item={item}
                      trash={ui.trash}
                      onEdit={() => setEditing(item)}
                      onProcess={() => void uploads.process(item)}
                      onAttach={() => uploads.chooseAttach(item)}
                      onTrash={() => setTrashing(item)}
                      onRestore={() => void actions.restore(item)}
                    />
                  }
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
      {dialogs}
    </ViewWithPanel>
  );
}

/** + Add → Creations: a text note, a matrix or a canvas, as squares like the other Add windows. */
function NoteChoice({ onClose, onText, onMatrix, onCanvas }: { onClose: () => void; onText: () => void; onMatrix: () => void; onCanvas: () => void }) {
  const t = useTranslations('library');
  const pick = (make: () => void) => () => {
    onClose();
    make();
  };
  return (
    <Modal title={t('addCreationTitle')} onClose={onClose} width="max-w-[520px]">
      <ChoiceCards>
        <ChoiceCard icon={<NoteIcon size={24} className="text-kind-note" />} label={t('noteText')} hint={t('noteTextHint')} onClick={pick(onText)} />
        <ChoiceCard icon={<MatrixIcon size={24} className="text-kind-note" />} label={t('noteMatrix')} hint={t('noteMatrixHint')} onClick={pick(onMatrix)} />
        <ChoiceCard icon={<CanvasIcon size={24} className="text-kind-note" />} label={t('noteCanvas')} hint={t('noteCanvasHint')} onClick={pick(onCanvas)} />
      </ChoiceCards>
    </Modal>
  );
}

/** One of the first-run screen's four ways to start: the whole card is the button. Adding shows several of its kind's types. */
/** `text`: it brings a text in (the Getting started list points at these). */
function FirstStep(props: { label: string; text?: boolean; onClick: () => void } & ({ icon: React.ReactNode } | { kind: ItemKind; types: string[] })) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      data-tour-first={props.text || undefined}
      className="flex flex-col items-center gap-3 rounded-lg border border-dust bg-surface px-2.5 pb-5 pt-6 text-center shadow-sm transition-colors hover:border-accent hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2"
    >
      <span className="flex h-7 items-center gap-1.5">
        {'icon' in props ? props.icon : props.types.map((type) => <KindIcon key={type} kind={props.kind} type={type} size={21} />)}
      </span>
      <span className="flex min-h-[38px] items-center text-[14.5px] font-semibold leading-tight text-ink">{props.label}</span>
    </button>
  );
}

function MenuItem(props: { icon: React.ReactNode; label: string; hint?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={props.disabled}
      onClick={props.onClick}
      className="flex items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-softer disabled:text-stone disabled:hover:bg-transparent"
    >
      <span className="mt-0.5">{props.icon}</span>
      <span className="flex flex-col">
        {props.label}
        {props.hint && <span className="font-body text-[11.5px] text-stone">{props.hint}</span>}
      </span>
    </button>
  );
}

/** What the search looks in (spec §4): one of four, Details first (the default). */
function ScopeChoice({ value, onChange }: { value: SearchScope; onChange: (scope: SearchScope) => void }) {
  const t = useTranslations('library');
  return (
    <div role="radiogroup" aria-label={t('scopeLabel')} className="flex shrink-0 gap-0.5 rounded-md bg-sand p-0.5">
      {SEARCH_SCOPES.map((scope) => (
        <QuickTip key={scope} label={t('scopeHint', { scope })} wide>
          <button
            type="button"
            role="radio"
            aria-checked={value === scope}
            onClick={() => onChange(scope)}
            className="whitespace-nowrap rounded px-2 py-0.5 text-[12px] text-sage hover:text-ink aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
          >
            {t('scope', { scope })}
          </button>
        </QuickTip>
      ))}
    </div>
  );
}

function Badge({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2 py-px text-[12px] text-accent">
      {children}
      <button type="button" onClick={onRemove} aria-label="×" className="text-accent2 hover:text-ink">
        <X size={12} />
      </button>
    </span>
  );
}

function Row(props: {
  item: Item;
  columns: Column[];
  selected: boolean;
  onSelect: () => void;
  checked: boolean;
  /** range: Shift was held (select everything since the last checked row). */
  onCheck: (range: boolean) => void;
  onDragStart: (e: React.DragEvent) => void;
  /** Tags can be dropped on the row (not in the trash). */
  acceptTag: boolean;
  onTagDrop: (path: string) => void;
  /** A reference without a PDF: a PDF dropped on its row is attached to it. */
  onAttachFile?: (file: File) => void;
  onTagOver: (id: string, on: boolean) => void;
  /** Lit up: a tag held over it (or over another checked row, when this one is checked) would tag it. */
  tagLit: boolean;
  onOpen: () => void;
  trash: boolean;
  typeLabel: string;
  smartDate: (v: string) => string;
  fullDate: (v: string) => string;
  tagPaths: string[];
  onTag: (path: string) => void;
  tagColor: (path: string) => string | null;
  annotationCount: number;
  /** What a search found inside the item (spec §7). */
  result?: ItemResult;
  /** The searched words to look for in the reader (for "also on N other pages"). */
  readerWord: string;
  /** Highlight colors (palette), for annotation passages. */
  colors: readonly string[];
  titleLines: 1 | 2;
  menu: React.ReactNode;
}) {
  const t = useTranslations('library');
  const { item } = props;
  const cell = 'border-b border-sand px-1.5 py-[var(--row-pad)] align-top ';
  const small = 'hidden md:table-cell';
  const clamp = props.titleLines === 1 ? 'block truncate' : 'line-clamp-2';

  const cells: Record<Column, React.ReactNode> = {
    kind: (
      <td key="kind" className={`qipu-col-kind ${cell}`}>
        <span className="flex min-w-0 items-center gap-1.5 leading-snug" title={props.typeLabel}>
          <KindIcon kind={item.kind} type={item.type} size={14} />
          <span className="truncate font-mono text-[0.76em] text-sage">{props.typeLabel}</span>
        </span>
      </td>
    ),
    title: (
      <td key="title" className={`qipu-col-title ${cell}`} title={item.title}>
        {props.trash ? (
          <span className={`${clamp} font-display font-medium leading-snug`}>{item.title}</span>
        ) : (
          <Link
            href={itemHref(item.id)}
            onClick={(e) => e.stopPropagation()}
            className={`${clamp} font-display font-medium leading-snug hover:text-accent hover:underline hover:underline-offset-2`}
          >
            {item.title}
          </Link>
        )}
        {props.result && (props.result.passages.length > 0 || props.result.otherPages > 0 || props.result.pendingPages > 0) && (
          <Passages
            passages={props.result.passages}
            colors={props.colors}
            otherPages={props.result.otherPages}
            pendingPages={props.result.pendingPages}
            otherPagesHref={props.readerWord ? itemHref(item.id, { word: props.readerWord }) : undefined}
          />
        )}
      </td>
    ),
    authors: (
      <td key="authors" className={`qipu-col-authors ${cell} ${small} font-display leading-snug`}>
        <AuthorsCell item={item} plain={props.trash} />
      </td>
    ),
    year: (
      <td key="year" className={`qipu-col-year ${cell} ${small} font-mono text-[0.85em] leading-snug text-sage`}>
        {item.kind === 'note' ? '' : (item.year ?? '')}
      </td>
    ),
    created: (
      <td
        key="created"
        className={`qipu-col-created ${cell} ${small} truncate font-mono text-[0.85em] leading-snug text-sage`}
        title={props.fullDate(item.createdAt)}
      >
        {props.smartDate(item.createdAt)}
      </td>
    ),
    modified: (
      <td
        key="modified"
        className={`qipu-col-modified ${cell} ${small} truncate font-mono text-[0.85em] leading-snug text-sage`}
        title={props.fullDate(item.updatedAt)}
      >
        {props.smartDate(item.updatedAt)}
      </td>
    ),
    tags: (
      <td key="tags" className={`qipu-col-tags ${cell} ${small}`}>
        <div className="flex items-center gap-1 overflow-hidden">
          {props.tagPaths.slice(0, 2).map((path) => (
            <TagBadge
              key={path}
              path={path}
              color={props.tagColor(path)}
              className="shrink"
              onClick={(e) => {
                e.stopPropagation();
                props.onTag(path);
              }}
            />
          ))}
          {props.tagPaths.length > 2 && <span className="shrink-0 font-mono text-[0.8em] text-stone">+{props.tagPaths.length - 2}</span>}
        </div>
      </td>
    ),
    has: (
      <td key="has" className={`qipu-col-has ${cell} ${small}`}>
        {/* Two fixed places, so icons line up: the file (faint = not processed), then annotations
            (darker when there is at least one for every two pages). */}
        <span className="flex items-center gap-2 leading-snug">
          <span className="inline-flex w-[14px] justify-center">
            {item.contentSource === 'drive_image' && (
              <ImageFileIcon size={13} className="text-ink" aria-label={t('imageFile')}>
                <title>{t('imageFile')}</title>
              </ImageFileIcon>
            )}
            {item.contentSource === 'drive_pdf' &&
              (isProcessed(item) ? (
                <PdfIcon
                  size={13}
                  className={item.hasTextLayer === false ? 'text-sage' : 'text-ink'}
                  aria-label={item.hasTextLayer === false ? t('pdfNoText') : t('pdfProcessed')}
                >
                  <title>{item.hasTextLayer === false ? t('pdfNoText') : t('pdfProcessed')}</title>
                </PdfIcon>
              ) : (
                <PdfIcon size={13} className="text-dust" aria-label={t(textElsewhere(item) ? 'pdfTextElsewhere' : 'pdfNotProcessed')}>
                  <title>{t(textElsewhere(item) ? 'pdfTextElsewhere' : 'pdfNotProcessed')}</title>
                </PdfIcon>
              ))}
          </span>
          <span className="inline-flex w-[14px] justify-center">
            {props.annotationCount > 0 &&
              (() => {
                const many = !!item.pageCount && props.annotationCount / item.pageCount >= 0.5;
                const label = t('annotationsCount', { count: props.annotationCount });
                return (
                  <Highlighter size={13} strokeWidth={many ? 2 : 1.5} className={many ? 'text-ink' : 'text-stone'} aria-label={label}>
                    <title>{label}</title>
                  </Highlighter>
                );
              })()}
          </span>
        </span>
      </td>
    ),
  };

  const { onTagOver } = props;
  const drop = useDropTarget({
    accept: (p: DragPayload) => props.acceptTag && p.kind === 'tag',
    onDrop: (p) => p.kind === 'tag' && props.onTagDrop(p.path),
  });
  useEffect(() => onTagOver(item.id, drop.over), [drop.over, item.id, onTagOver]);
  const { onDragEnter, onDragOver, onDragLeave, onDrop } = drop.props;
  // Files from the computer dragged over a reference without a PDF: the row lights up and takes it.
  const [fileOver, setFileOver] = useState(false);
  const attachFile = props.onAttachFile;
  const fileDrop = (e: React.DragEvent) => !!attachFile && draggingFiles(e);

  return (
    <tr
      draggable
      onDragStart={props.onDragStart}
      onDragEnter={(e) => (fileDrop(e) ? (e.preventDefault(), setFileOver(true)) : onDragEnter(e))}
      onDragOver={(e) => (fileDrop(e) ? e.preventDefault() : onDragOver(e))}
      onDragLeave={(e) => {
        if (!fileDrop(e)) return onDragLeave(e);
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(false);
      }}
      onDrop={(e) => {
        if (!fileDrop(e)) return onDrop(e);
        e.preventDefault(); // attached here, not added as a new item
        setFileOver(false);
        const pdf = [...e.dataTransfer.files].find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
        if (pdf) attachFile?.(pdf);
      }}
      data-attach-drop={attachFile ? item.title : undefined}
      data-drop-over={props.tagLit || fileOver || undefined}
      onClick={(e) => {
        // Cmd/Ctrl-click or Shift-click checks rows, like in a file manager.
        if (e.metaKey || e.ctrlKey || e.shiftKey) {
          e.preventDefault();
          props.onCheck(e.shiftKey);
        } else props.onSelect();
      }}
      onDoubleClick={props.onOpen}
      aria-selected={props.selected}
      data-checked={props.checked || undefined}
      className="qipu-row cursor-default hover:bg-softer aria-selected:bg-soft data-[checked]:bg-softer data-[drop-over]:bg-soft data-[drop-over]:shadow-[inset_3px_0_0_var(--accent)]"
    >
      <td className="w-[40px] border-b border-sand py-[var(--row-pad)] pl-5 align-top md:pl-6" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={props.checked}
          onChange={() => undefined}
          onClick={(e) => props.onCheck((e as React.MouseEvent).shiftKey)}
          aria-label={t('selectItem', { title: item.title })}
          className="accent-accent"
        />
      </td>
      {props.columns.map((c) => cells[c])}
      <td className="border-b border-sand py-[var(--row-pad)] pr-3 align-top">{props.menu}</td>
    </tr>
  );
}

/** In the trash: open Qipu's trash folder in Drive (greyed out until it exists). */
function TrashFolderLink() {
  const t = useTranslations('library');
  const [folder, setFolder] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getData()
      .trashFolderId()
      .then((id) => alive && setFolder(id))
      .catch(() => alive && setFolder(null));
    return () => {
      alive = false;
    };
  }, []);
  const look = 'font-ui flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2.5 py-[3px] text-[12.5px]';
  return folder ? (
    <a href={storedFolderUrl(folder)} target="_blank" rel="noreferrer" className={`${look} hover:border-stone`}>
      <OpenExternalIcon size={13} /> {t('openTrashFolder')}
    </a>
  ) : (
    <span title={folder === null ? t('noTrashFolder') : undefined} className={`${look} cursor-default text-stone`}>
      <OpenExternalIcon size={13} /> {t('openTrashFolder')}
    </span>
  );
}

/** In the trash: remove everything in it for good (asks first). Its files go to Drive's own trash. */
function EmptyTrashButton({ count }: { count: number }) {
  const t = useTranslations('library');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [working, setWorking] = useState(false);
  const empty = async () => {
    setWorking(true);
    try {
      const { removed, filesLeft } = await getData().emptyTrash((done, total) => setProgress({ done, total }));
      ui.select(null);
      await Promise.all([lib.reload(), ui.showTrash()]);
      toast(filesLeft ? t('trashEmptiedFilesLeft', { count: removed, files: filesLeft }) : t('trashEmptied', { count: removed }));
    } catch (e) {
      throw e instanceof DriveNotConnectedError ? new Error(t('emptyTrashNoDrive')) : e;
    } finally {
      setWorking(false);
      setProgress(null);
    }
  };
  return (
    <>
      <button
        type="button"
        disabled={!count}
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2.5 py-[3px] text-[12.5px] text-danger hover:border-danger disabled:cursor-default disabled:border-dust disabled:text-stone"
      >
        <TrashIcon size={13} /> {t('emptyTrash')}
      </button>
      {open && (
        <ConfirmDelete
          title={t('emptyTrashTitle')}
          action={t('emptyTrashConfirm')}
          sure={t('emptyTrashSure')}
          again={t('emptyTrashAgain')}
          onConfirm={empty}
          onClose={() => setOpen(false)}
        >
          <p className="text-[13.5px]">{t('emptyTrashWhat', { count })}</p>
          <p className="text-[13px] text-sage">{t('emptyTrashFiles')}</p>
          {working && (
            <p role="status" className="flex items-center gap-2 text-[13px] text-sage">
              <Loader2 size={14} className="animate-spin" />
              {progress && progress.total
                ? t('emptyTrashProgress', { done: progress.done, total: progress.total })
                : t('emptyTrashWorking')}
            </p>
          )}
        </ConfirmDelete>
      )}
    </>
  );
}

