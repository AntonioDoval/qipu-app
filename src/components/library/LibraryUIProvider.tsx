'use client';

// What the library is showing: search, filters, sorting, selection, scroll position, trash.
// Kept in the app layout, so opening an item and coming back finds the library as it was.
// Sorting and visible columns are also remembered in this browser.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getData, passagesInBatches, type Item, type ItemKind, type PagePassage } from '@/data';
import { DEFAULT_QUERY, filterItems, hasTags, nextSort, scopeHasText, sourceFilterCount, typeKey, type HasFilter, type HasState, type LibraryQuery, type SearchScope, type SortKey } from '@/lib/libraryQuery';
import { parseSearch } from '@/lib/searchWords';
import { AuthorNamesDialog } from './AuthorNamesDialog';
import { useLibrary } from './LibraryProvider';
import { useStored } from '@/lib/useStored';

export const ALL_COLUMNS = ['kind', 'title', 'authors', 'year', 'created', 'modified', 'tags', 'has'] as const;
export type Column = (typeof ALL_COLUMNS)[number];

type SearchStatus = 'idle' | 'searching' | 'done' | 'error';

interface LibraryUI {
  query: LibraryQuery;
  /** A tag clicked in the sidebar: just that tag. */
  pickTag: (path: string) => void;
  /** A tag chosen from the search suggestions: added to the tags looked for. */
  addTag: (path: string) => void;
  /** Change any filters at once (the filter panel). */
  patch: (patch: Partial<Omit<LibraryQuery, 'sort' | 'text' | 'fullText'>>) => void;
  /** What the search looks in: details, text (with details), annotations or all. */
  setScope: (scope: SearchScope) => void;
  setText: (text: string) => void;
  /** Enter in the search bar: search the words in the scope (with Text or All, also the PDF pages). */
  runFullText: () => void;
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
  /** Just this tag (null: no tags). */
  setTag: (tag: string | null) => void;
  setKeyword: (keyword: string | null) => void;
  /** What is by this author. `alone`: with no other filter or search left on. */
  setAuthor: (author: string | null, alone?: boolean) => void;
  /** Opens "Check author names": the ones that may be this author, or all of them (null). */
  checkNames: (author: string | null) => void;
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
  const [checkingNames, setCheckingNames] = useState<{ author: string | null } | null>(null);
  const scrollTop = useRef(0);

  const leaveTrash = useCallback(() => setTrash(false), []);
  const savedScroll = useCallback(() => scrollTop.current, []);
  const rememberScroll = useCallback((top: number) => {
    scrollTop.current = top;
  }, []);

  /** What the PDF pages in `pagePassages` were searched for (words and items); null when none. */
  const pagesFor = useRef<string | null>(null);
  const forgetPages = useCallback(() => {
    searchRun++;
    pagesFor.current = null;
    setHits(null);
    setSearchStatus('idle');
  }, []);

  const setText = useCallback(
    (text: string) => {
      // Typing again goes back to the instant title/author search.
      setFilters((f) => ({ ...f, text, fullText: null }));
      forgetPages();
    },
    [forgetPages],
  );

  // With filters on, the database only looks in the items that pass them (faster on a large
  // library). The key changes when that set of items does, and the search runs again. With All, the
  // text counts only in items with the wanted tags.
  const lib = useLibrary();
  const onlyItems = useMemo(() => {
    const q = { ...filters, sort, fullText: filters.fullText ?? filters.text };
    if (!sourceFilterCount(q)) return null;
    const items = filterItems(lib.items, q, lib.facts);
    const tagged = q.scope === 'all' && q.tags.length ? items.filter((i) => hasTags(lib.facts.tagPathsByItem.get(i.id) ?? [], q.tags, q.tagMode)) : items;
    return tagged.map((i) => i.id).sort();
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

  const runFullText = useCallback(() => {
    const text = filters.text.trim();
    if (!parseSearch(text).length) return;
    setFilters((f) => ({ ...f, fullText: text }));
  }, [filters.text]);

  // The PDF pages are searched when the scope takes in the text (Text, All): after Enter, when the
  // scope changes to one of those, and again when the filters change the items to look in. Going
  // back to Details or Annotations keeps what was found, for when the text is wanted again.
  const textsHere = lib.items.filter((i) => i.hasTextLayer && i.pageCount !== null).length;
  const searchedIn = useRef(textsHere);
  const wantPages = filters.fullText && scopeHasText(filters.scope) ? `${filters.fullText}\u0001${onlyKey}` : null;
  useEffect(() => {
    if (!wantPages || pagesFor.current === wantPages) return;
    pagesFor.current = wantPages;
    searchedIn.current = textsHere;
    void search(filters.fullText!, onlyItems);
  }, [wantPages, filters.fullText, onlyItems, search]); // eslint-disable-line react-hooks/exhaustive-deps -- `textsHere` is only noted

  // The text of more PDFs is here now (read, or brought from Drive): look in it too, once it stops arriving.
  useEffect(() => {
    if (!wantPages || pagesFor.current !== wantPages || searchedIn.current === textsHere) return;
    const timer = setTimeout(() => {
      searchedIn.current = textsHere;
      void search(filters.fullText!, onlyItems);
    }, 1500);
    return () => clearTimeout(timer);
  }, [textsHere, wantPages, filters.fullText, onlyItems, search]);

  const clearFullText = useCallback(() => {
    setFilters((f) => ({ ...f, text: '', fullText: null }));
    forgetPages();
  }, [forgetPages]);

  const value = useMemo<LibraryUI>(
    () => ({
      query: { ...filters, sort },
      pickTag: (path) => {
        leaveTrash();
        setFilters((f) => ({ ...f, tags: [path], excludedTags: f.excludedTags.filter((t) => t !== path) }));
      },
      addTag: (path) => {
        leaveTrash();
        setFilters((f) => ({ ...f, tags: f.tags.includes(path) ? f.tags : [...f.tags, path], excludedTags: f.excludedTags.filter((t) => t !== path) }));
      },
      patch: (patch) => {
        leaveTrash();
        setFilters((f) => ({ ...f, ...patch }));
      },
      setScope: (scope) => setFilters((f) => ({ ...f, scope })),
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
        setFilters((f) => ({ ...f, tags: tag ? [tag] : [] }));
      },
      setKeyword: (keyword) => {
        leaveTrash();
        setFilters((f) => ({ ...f, keyword }));
      },
      setAuthor: (author, alone) => {
        leaveTrash();
        if (alone) {
          setFilters({ ...DEFAULT_QUERY, author });
          forgetPages();
          scrollTop.current = 0;
        } else setFilters((f) => ({ ...f, author }));
      },
      checkNames: (author) => setCheckingNames({ author }),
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
        setFilters((f) => ({ ...DEFAULT_QUERY, text: f.text, fullText: f.fullText, scope: f.scope })),
      resetAll: () => {
        leaveTrash();
        setFilters(DEFAULT_QUERY);
        forgetPages();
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
    [filters, sort, setText, runFullText, clearFullText, forgetPages, pagePassages, searchStatus, searchError, leaveTrash, setSort, columns, setColumns, selectedId, trash, trashItems, savedScroll, rememberScroll],
  );

  return (
    <LibraryUIContext.Provider value={value}>
      {children}
      {checkingNames && <AuthorNamesDialog author={checkingNames.author} onClose={() => setCheckingNames(null)} />}
    </LibraryUIContext.Provider>
  );
}

export function useLibraryUI(): LibraryUI {
  const ctx = useContext(LibraryUIContext);
  if (!ctx) throw new Error('useLibraryUI must be used inside <LibraryUIProvider>');
  return ctx;
}
