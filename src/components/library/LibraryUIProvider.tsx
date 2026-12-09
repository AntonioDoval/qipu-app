'use client';

// What the library is showing: search, filters, sorting, selection, scroll position, trash.
// Kept in the app layout, so opening an item and coming back finds the library as it was.
// Sorting and visible columns are also remembered in this browser.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { getData, type Item, type ItemKind, type SearchHit } from '@/data';
import type { ColorSlot } from '@/data';
import { DEFAULT_QUERY, nextSort, typeKey, type AnnotationGroup, type HasFilter, type HasState, type LibraryMode, type LibraryQuery, type SortKey } from '@/lib/libraryQuery';
import { useStored } from '@/lib/useStored';

export const ALL_COLUMNS = ['kind', 'title', 'authors', 'year', 'created', 'modified', 'tags', 'has'] as const;
export type Column = (typeof ALL_COLUMNS)[number];

type SearchStatus = 'idle' | 'searching' | 'done' | 'error';

interface LibraryUI {
  query: LibraryQuery;
  /** Items, or the annotations in them (spec §7). */
  mode: LibraryMode;
  setMode: (mode: LibraryMode) => void;
  /** A tag clicked in the sidebar or a suggestion: items mode filters items by it, annotations mode filters annotations. */
  pickTag: (path: string) => void;
  setAnnotationTags: (paths: string[]) => void;
  toggleColor: (slot: ColorSlot) => void;
  toggleAnnotationGroup: (group: AnnotationGroup) => void;
  setText: (text: string) => void;
  /** Enter in the search bar: search the full text (titles, authors, notes, PDF pages). */
  runFullText: () => Promise<void>;
  clearFullText: () => void;
  fullTextHits: Map<string, SearchHit> | null;
  searchStatus: SearchStatus;
  /** Show or hide one kind of item (the three are independent). */
  toggleKind: (kind: ItemKind) => void;
  setProject: (projectId: string | null) => void;
  setTag: (tag: string | null) => void;
  setKeyword: (keyword: string | null) => void;
  /** Types shown within one kind (the others are hidden); all of them = no type filter. */
  setShownTypes: (kind: ItemKind, shown: string[], all: string[]) => void;
  /** With / without a PDF or annotations; null = either. */
  setHas: (has: HasFilter, state: HasState | null) => void;
  clearFilters: () => void;
  /** The Qipu logo: everything back to the start. */
  resetAll: () => void;
  sortBy: (key: SortKey) => void;
  columns: Column[];
  toggleColumn: (column: Column) => void;
  selectedId: string | null;
  select: (id: string | null) => void;
  /** Annotations mode: the annotation shown in the right panel. */
  selectedAnnotationId: string | null;
  selectAnnotation: (id: string | null) => void;
  /** Trash view. */
  trash: boolean;
  trashItems: Item[];
  showTrash: () => Promise<void>;
  /** Scroll position of the list, restored when coming back. */
  savedScroll: () => number;
  rememberScroll: (top: number) => void;
}

const LibraryUIContext = createContext<LibraryUI | null>(null);

export function LibraryUIProvider({ children }: { children: React.ReactNode }) {
  const [sort, setSort] = useStored<LibraryQuery['sort']>('qipu.library.sort', DEFAULT_QUERY.sort);
  const [columns, setColumns] = useStored<Column[]>('qipu.library.columns', [...ALL_COLUMNS]);
  const [filters, setFilters] = useState<Omit<LibraryQuery, 'sort'>>(DEFAULT_QUERY);
  const [mode, setModeState] = useState<LibraryMode>('items');
  const [fullTextHits, setHits] = useState<Map<string, SearchHit> | null>(null);
  const [searchStatus, setSearchStatus] = useState<SearchStatus>('idle');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [trashItems, setTrashItems] = useState<Item[]>([]);
  const scrollTop = useRef(0);

  const leaveTrash = useCallback(() => setTrash(false), []);
  const savedScroll = useCallback(() => scrollTop.current, []);
  const rememberScroll = useCallback((top: number) => {
    scrollTop.current = top;
  }, []);

  const setText = useCallback((text: string) => {
    // Typing again goes back to the instant title/author search.
    setFilters((f) => ({ ...f, text, fullText: null }));
    setHits(null);
    setSearchStatus('idle');
  }, []);

  const runFullText = useCallback(async () => {
    const text = filters.text.trim();
    if (!text) return;
    setFilters((f) => ({ ...f, fullText: text }));
    setSearchStatus('searching');
    try {
      const hits = await getData().search(text);
      const best = new Map<string, SearchHit>();
      for (const h of hits) if (!best.has(h.itemId) || h.rank > best.get(h.itemId)!.rank) best.set(h.itemId, h);
      setHits(best);
      setSearchStatus('done');
    } catch {
      setHits(new Map());
      setSearchStatus('error');
    }
  }, [filters.text]);

  const clearFullText = useCallback(() => {
    setFilters((f) => ({ ...f, text: '', fullText: null }));
    setHits(null);
    setSearchStatus('idle');
  }, []);

  const value = useMemo<LibraryUI>(
    () => ({
      query: { ...filters, sort },
      mode,
      setMode: (next) => {
        leaveTrash();
        setModeState(next);
        // Full-text search is an items-mode search.
        if (next === 'annotations') {
          setFilters((f) => ({ ...f, fullText: null }));
          setHits(null);
          setSearchStatus('idle');
        }
      },
      pickTag: (path) => {
        leaveTrash();
        if (mode === 'annotations') setFilters((f) => ({ ...f, annotationTags: [path] }));
        else setFilters((f) => ({ ...f, tag: path }));
      },
      setAnnotationTags: (paths) => setFilters((f) => ({ ...f, annotationTags: paths })),
      toggleColor: (slot) =>
        setFilters((f) => ({ ...f, colors: f.colors.includes(slot) ? f.colors.filter((c) => c !== slot) : [...f.colors, slot].sort() })),
      toggleAnnotationGroup: (g) =>
        setFilters((f) => ({
          ...f,
          hiddenAnnotationGroups: f.hiddenAnnotationGroups.includes(g) ? f.hiddenAnnotationGroups.filter((x) => x !== g) : [...f.hiddenAnnotationGroups, g],
        })),
      setText,
      runFullText,
      clearFullText,
      fullTextHits,
      searchStatus,
      toggleKind: (kind) => {
        leaveTrash();
        setFilters((f) => ({ ...f, hiddenKinds: f.hiddenKinds.includes(kind) ? f.hiddenKinds.filter((k) => k !== kind) : [...f.hiddenKinds, kind] }));
      },
      setProject: (projectId) => {
        leaveTrash();
        setFilters((f) => ({ ...f, projectId }));
      },
      setTag: (tag) => {
        leaveTrash();
        setFilters((f) => ({ ...f, tag }));
      },
      setKeyword: (keyword) => {
        leaveTrash();
        setFilters((f) => ({ ...f, keyword }));
      },
      setShownTypes: (kind, shown, all) => {
        leaveTrash();
        setFilters((f) => ({
          ...f,
          hiddenTypes: [
            ...f.hiddenTypes.filter((k) => !k.startsWith(`${kind}:`)),
            ...all.filter((type) => !shown.includes(type)).map((type) => typeKey(kind, type)),
          ],
        }));
      },
      setHas: (h, state) =>
        setFilters((f) => {
          const has = { ...f.has };
          if (state) has[h] = state;
          else delete has[h];
          return { ...f, has };
        }),
      clearFilters: () =>
        setFilters((f) => ({ ...f, hiddenKinds: [], hiddenTypes: [], projectId: null, tag: null, keyword: null, has: {}, annotationTags: [], colors: [], hiddenAnnotationGroups: [] })),
      resetAll: () => {
        leaveTrash();
        setFilters(DEFAULT_QUERY);
        setModeState('items');
        setHits(null);
        setSearchStatus('idle');
        scrollTop.current = 0;
      },
      sortBy: (key) => setSort(nextSort(sort, key)),
      columns,
      toggleColumn: (column) =>
        setColumns(
          columns.includes(column)
            ? columns.filter((c) => c !== column)
            : ALL_COLUMNS.filter((c) => c === column || columns.includes(c)),
        ),
      selectedId,
      select: setSelectedId,
      selectedAnnotationId,
      selectAnnotation: setSelectedAnnotationId,
      trash,
      trashItems,
      showTrash: async () => {
        setTrash(true);
        setTrashItems(await getData().listItems({ trash: true }));
      },
      savedScroll,
      rememberScroll,
    }),
    [filters, sort, mode, setText, runFullText, clearFullText, fullTextHits, searchStatus, leaveTrash, setSort, columns, setColumns, selectedId, selectedAnnotationId, trash, trashItems, savedScroll, rememberScroll],
  );

  return <LibraryUIContext.Provider value={value}>{children}</LibraryUIContext.Provider>;
}

export function useLibraryUI(): LibraryUI {
  const ctx = useContext(LibraryUIContext);
  if (!ctx) throw new Error('useLibraryUI must be used inside <LibraryUIProvider>');
  return ctx;
}
