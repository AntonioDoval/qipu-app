'use client';

// What the library is showing: search, filters, sorting, selection, scroll position, trash.
// Kept in the app layout, so opening an item and coming back finds the library as it was.
// Sorting and visible columns are also remembered in this browser.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { getData, type Item, type ItemKind, type PagePassage } from '@/data';
import type { ColorSlot } from '@/data';
import { DEFAULT_QUERY, nextSort, typeKey, type AnnotationGroup, type HasFilter, type HasState, type LibraryQuery, type SortKey } from '@/lib/libraryQuery';
import { parseSearch } from '@/lib/searchWords';
import { useStored } from '@/lib/useStored';

export const ALL_COLUMNS = ['kind', 'title', 'authors', 'year', 'created', 'modified', 'tags', 'has'] as const;
export type Column = (typeof ALL_COLUMNS)[number];

type SearchStatus = 'idle' | 'searching' | 'done' | 'error';

interface LibraryUI {
  query: LibraryQuery;
  /** A tag clicked in the sidebar or a suggestion: the sources with that tag. */
  pickTag: (path: string) => void;
  /** Change any filters at once (the filter panel). */
  patch: (patch: Partial<Omit<LibraryQuery, 'sort' | 'text' | 'fullText'>>) => void;
  setAnnotationTags: (paths: string[]) => void;
  toggleColor: (slot: ColorSlot) => void;
  toggleAnnotationGroup: (group: AnnotationGroup) => void;
  setText: (text: string) => void;
  /** Enter in the search bar: search inside everything (annotations, notes, pasted texts, PDF pages). */
  runFullText: () => Promise<void>;
  clearFullText: () => void;
  /** The PDF page passages found by the last Enter (null when not searching). */
  pagePassages: PagePassage[] | null;
  searchStatus: SearchStatus;
  /** Why the last full-text search failed (shown small, to help fix it). */
  searchError: string | null;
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
  const [pagePassages, setHits] = useState<PagePassage[] | null>(null);
  const [searchStatus, setSearchStatus] = useState<SearchStatus>('idle');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
    const search = parseSearch(text);
    if (!search.length) return;
    setFilters((f) => ({ ...f, fullText: text }));
    setSearchStatus('searching');
    try {
      setHits(await getData().searchPages(search));
      setSearchStatus('done');
    } catch (e) {
      console.error(e);
      setHits([]);
      setSearchError(e instanceof Error ? e.message : String(e));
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
      pickTag: (path) => {
        leaveTrash();
        setFilters((f) => ({ ...f, tag: path, excludedTags: f.excludedTags.filter((t) => t !== path) }));
      },
      patch: (patch) => {
        leaveTrash();
        setFilters((f) => ({ ...f, ...patch }));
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
      pagePassages,
      searchStatus,
      searchError,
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
        setFilters((f) => ({ ...DEFAULT_QUERY, text: f.text, fullText: f.fullText })),
      resetAll: () => {
        leaveTrash();
        setFilters(DEFAULT_QUERY);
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
      trash,
      trashItems,
      showTrash: async () => {
        setTrash(true);
        setTrashItems(await getData().listItems({ trash: true }));
      },
      savedScroll,
      rememberScroll,
    }),
    [filters, sort, setText, runFullText, clearFullText, pagePassages, searchStatus, searchError, leaveTrash, setSort, columns, setColumns, selectedId, trash, trashItems, savedScroll, rememberScroll],
  );

  return <LibraryUIContext.Provider value={value}>{children}</LibraryUIContext.Provider>;
}

export function useLibraryUI(): LibraryUI {
  const ctx = useContext(LibraryUIContext);
  if (!ctx) throw new Error('useLibraryUI must be used inside <LibraryUIProvider>');
  return ctx;
}
