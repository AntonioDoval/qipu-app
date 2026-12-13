'use client';

// What the library is showing: search, filters, sorting, selection, scroll position, trash.
// Kept in the app layout, so opening an item and coming back finds the library as it was.
// Sorting and visible columns are also remembered in this browser.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getData, passagesInBatches, type Item, type ItemKind, type PagePassage } from '@/data';
import type { ColorSlot } from '@/data';
import { DEFAULT_QUERY, filterItems, nextSort, sourceFilterCount, typeKey, type AnnotationGroup, type HasFilter, type HasState, type LibraryQuery, type SortKey } from '@/lib/libraryQuery';
import { parseSearch } from '@/lib/searchWords';
import { useLibrary } from './LibraryProvider';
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
  /**
   * The PDF pages found by the last Enter (null when not searching). Pages whose passages are still
   * loading come with `pending` and no snippet.
   */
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

/** Each full-text search gets a number; results of an older one are dropped (there is one provider). */
let searchRun = 0;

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
    searchRun++;
    setFilters((f) => ({ ...f, text, fullText: null }));
    setHits(null);
    setSearchStatus('idle');
  }, []);

  // With source filters on, the database only looks in the items that pass them (faster on a large
  // library). The key changes when that set of items does, and the search runs again.
  const lib = useLibrary();
  const onlyItems = useMemo(() => {
    const q = { ...filters, sort, fullText: filters.fullText ?? filters.text };
    if (!sourceFilterCount(q)) return null;
    return filterItems(lib.items, q, lib.facts).map((i) => i.id).sort();
  }, [filters, sort, lib.items, lib.facts]);
  const onlyKey = onlyItems ? onlyItems.join(',') : '';

  const search = useCallback(async (text: string, only: string[] | null) => {
    const words = parseSearch(text);
    if (!words.length) return;
    const run = ++searchRun;
    const current = () => run === searchRun;
    setSearchStatus('searching');
    setSearchError(null);
    const data = getData();
    try {
      // Step 1: which pages match (fast). They show at once as "loading passages".
      const hits = await data.findPages(words, only ?? undefined);
      if (!current()) return;
      setHits(hits.map((h) => ({ ...h, snippet: '', pending: true })));
      setSearchStatus('done');
      // Step 2: their passages, in small batches.
      const key = (p: { itemId: string; page: number }) => `${p.itemId}\u0000${p.page}`;
      await passagesInBatches(data, words, hits, (batch, error) => {
        if (!current()) return;
        if (error) console.error(error);
        const done = new Set(batch.map(key));
        setHits((prev) => [...(prev ?? []).filter((p) => !done.has(key(p))), ...batch]);
      });
    } catch (e) {
      if (!current()) return;
      console.error(e);
      setHits([]);
      setSearchError(e instanceof Error ? e.message : String(e));
      setSearchStatus('error');
    }
  }, []);

  const runFullText = useCallback(async () => {
    const text = filters.text.trim();
    if (!parseSearch(text).length) return;
    setFilters((f) => ({ ...f, fullText: text }));
    await search(text, onlyItems);
  }, [filters.text, onlyItems, search]);

  // Source filters changed while showing a search: search again within the new set.
  const searched = useRef({ fullText: filters.fullText, onlyKey });
  useEffect(() => {
    const before = searched.current;
    searched.current = { fullText: filters.fullText, onlyKey };
    if (filters.fullText && before.fullText === filters.fullText && before.onlyKey !== onlyKey) void search(filters.fullText, onlyItems);
  }, [filters.fullText, onlyKey, onlyItems, search]);

  const clearFullText = useCallback(() => {
    searchRun++;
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
