'use client';

// The signed-in user's library, loaded once through the data layer and shared by the
// sidebar, the top bar and the views. It lives in the app layout, so it survives
// moving between the library and an open item.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getData, type Annotation, type AnnotationTag, type AuthorMatch, type Item, type ItemLink, type ItemProject, type ItemReference, type ItemTag, type ReferenceDraft, type Project, type ReferenceCheck, type Tag } from '@/data';
import { planAutoScan, planScan, runScan, type ScanPlanOptions, type ScanProgress } from '@/lib/referenceScan';
import { buildAuthorIndex, type AuthorIndex } from '@/lib/authors';
import type { LibraryFacts } from '@/lib/libraryQuery';

type Status = 'loading' | 'ready' | 'error';

interface LibraryState {
  status: Status;
  error: string | null;
  items: Item[];
  projects: Project[];
  tags: Tag[];
  itemTags: ItemTag[];
  itemProjects: ItemProject[];
  annotations: Annotation[];
  /** Tags given to annotations (their own; no inheritance from the item). */
  annotationTags: AnnotationTag[];
  /** Each annotation's tag paths. */
  tagPathsByAnnotation: Map<string, string[]>;
  /** Links between items: a note's [[links]] (and links added by hand). */
  links: ItemLink[];
  itemById: (id: string) => Item | undefined;
  /** Notes that mention this item with [[…]], newest first. */
  notesAbout: (itemId: string) => Item[];
  /** Lookups the library list needs (tags, projects, counts per item). */
  facts: Omit<LibraryFacts, 'fullTextHits'>;
  reload: () => Promise<void>;
  /** Show a just-saved or just-created item right away, before the next full reload. */
  upsertItem: (item: Item) => void;
  /** Take items out of the list right away (e.g. just moved to the trash). */
  dropItems: (ids: string[]) => void;
  /** Put a new or changed annotation in the shared list (the reader keeps it up to date). */
  upsertAnnotation: (a: Annotation) => void;
  /** Take a deleted annotation out of the shared list. */
  removeAnnotation: (id: string) => void;
  /** Refresh only tags (e.g. after a note was saved with new #tags, or an annotation was tagged). */
  reloadTags: () => Promise<void>;
  /** Refresh only links (e.g. after a note was saved with new [[links]]). */
  reloadLinks: () => Promise<void>;
  /** Refresh only projects and which items are in them. */
  reloadProjects: () => Promise<void>;
  /** Citations between items (migration 019). Empty, and `referencesAvailable` false, until the database has the tables. */
  references: ItemReference[];
  referenceChecks: ReferenceCheck[];
  referencesAvailable: boolean;
  /** Progress of the pass that reads the library for citations, or null when none is running. */
  referenceScan: ScanProgress | null;
  /** How many items a default pass would read (new ones). */
  unreadReferences: number;
  /** Reads the library for citations: what is new, everything, or one item. */
  scanReferences: (options?: ScanPlanOptions) => Promise<ScanProgress | null>;
  cancelReferenceScan: () => void;
  /** Confirm or reject a citation that was found. */
  setReferenceStatus: (id: string, status: ItemReference['status']) => Promise<void>;
  /** Saves what the person decided in the citation review. */
  decideReferences: (citingItemId: string, decisions: { draft: ReferenceDraft; status: ItemReference['status'] }[]) => Promise<void>;
  /** The library's authors, and which of their names may be the same person. */
  authors: AuthorIndex;
  /** The person's answers in "Check author names" (migration 021); not available until the database has the table. */
  authorMatches: AuthorMatch[];
  authorMatchesAvailable: boolean;
  saveAuthorMatches: (saved: AuthorMatch[], removed: Pick<AuthorMatch, 'a' | 'b'>[]) => Promise<void>;
  /** True while something is being saved or reloaded (the top bar shows it). */
  busy: boolean;
  /** Mark a piece of work as in progress until it ends, so the top bar shows it. */
  track: <T>(work: Promise<T>) => Promise<T>;
}

const LibraryContext = createContext<LibraryState | null>(null);

function group<K, V>(pairs: [K, V][]): Map<K, V[]> {
  const map = new Map<K, V[]>();
  for (const [k, v] of pairs) map.set(k, [...(map.get(k) ?? []), v]);
  return map;
}

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [itemTags, setItemTags] = useState<ItemTag[]>([]);
  const [itemProjects, setItemProjects] = useState<ItemProject[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [annotationTags, setAnnotationTags] = useState<AnnotationTag[]>([]);
  const [links, setLinks] = useState<ItemLink[]>([]);
  const [references, setReferences] = useState<ItemReference[]>([]);
  const [referenceChecks, setReferenceChecks] = useState<ReferenceCheck[]>([]);
  const [referencesAvailable, setReferencesAvailable] = useState(false);
  const [referenceScan, setReferenceScan] = useState<ScanProgress | null>(null);
  const [authorMatches, setAuthorMatches] = useState<AuthorMatch[]>([]);
  const [authorMatchesAvailable, setAuthorMatchesAvailable] = useState(false);
  const scanning = useRef<AbortController | null>(null);

  // Work in progress: a counter, so overlapping saves and reloads keep the indicator on.
  const pending = useRef(0);
  const [busy, setBusy] = useState(false);
  const track = useCallback(<T,>(work: Promise<T>): Promise<T> => {
    pending.current++;
    setBusy(true);
    return work.finally(() => {
      pending.current--;
      if (!pending.current) setBusy(false);
    });
  }, []);

  // Citations load apart from the rest: if the database does not have the tables yet, the library
  // works as before and the citation features stay hidden.
  const loadReferences = useCallback(async () => {
    const data = getData();
    try {
      const [refs, checks] = await Promise.all([data.listReferences(), data.listReferenceChecks()]);
      setReferences(refs);
      setReferenceChecks(checks);
      setReferencesAvailable(true);
    } catch {
      setReferencesAvailable(false);
    }
  }, []);

  // The same for the answers about author names: without the table, names are only not checkable.
  const loadAuthorMatches = useCallback(async () => {
    try {
      setAuthorMatches(await getData().listAuthorMatches());
      setAuthorMatchesAvailable(true);
    } catch {
      setAuthorMatchesAvailable(false);
    }
  }, []);
  const saveAuthorMatches = useCallback(
    async (saved: AuthorMatch[], removed: Pick<AuthorMatch, 'a' | 'b'>[]) => {
      try {
        await track(getData().saveAuthorMatches(saved, removed));
      } finally {
        await loadAuthorMatches();
      }
    },
    [track, loadAuthorMatches],
  );
  const authors = useMemo(() => buildAuthorIndex(items, authorMatches), [items, authorMatches]);

  const loadAll = useCallback(async () => {
    const data = getData();
    try {
      const [i, p, t, it, ip, an, ln, at] = await Promise.all([
        data.listItems(),
        data.listProjects(),
        data.listTags(),
        data.listItemTags(),
        data.listItemProjects(),
        data.listAnnotations(),
        data.listLinks(),
        data.listAnnotationTags(),
      ]);
      setItems(i);
      setProjects(p);
      setTags(t);
      setItemTags(it);
      setItemProjects(ip);
      setAnnotations(an);
      setLinks(ln);
      setAnnotationTags(at);
      setError(null);
      setStatus('ready');
      void loadReferences();
      void loadAuthorMatches();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    }
  }, [loadReferences, loadAuthorMatches]);
  const reload = useCallback(() => track(loadAll()), [track, loadAll]);


  const upsertItem = useCallback((item: Item) => {
    setItems((list) => (list.some((i) => i.id === item.id) ? list.map((i) => (i.id === item.id ? item : i)) : [item, ...list]));
  }, []);

  const dropItems = useCallback((ids: string[]) => {
    const gone = new Set(ids);
    setItems((list) => list.filter((i) => !gone.has(i.id)));
  }, []);

  const upsertAnnotation = useCallback((a: Annotation) => {
    setAnnotations((list) => (list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a]));
  }, []);
  const removeAnnotation = useCallback((id: string) => {
    setAnnotations((list) => list.filter((x) => x.id !== id));
  }, []);

  const loadTags = useCallback(async () => {
    const data = getData();
    const [t, it, at] = await Promise.all([data.listTags(), data.listItemTags(), data.listAnnotationTags()]);
    setTags(t);
    setItemTags(it);
    setAnnotationTags(at);
  }, []);
  const reloadTags = useCallback(() => track(loadTags()), [track, loadTags]);

  const reloadLinks = useCallback(() => track(getData().listLinks().then(setLinks)), [track]);

  const loadProjects = useCallback(async () => {
    const data = getData();
    const [p, ip] = await Promise.all([data.listProjects(), data.listItemProjects()]);
    setProjects(p);
    setItemProjects(ip);
  }, []);
  const reloadProjects = useCallback(() => track(loadProjects()), [track, loadProjects]);

  // Reading the library for citations, in the background, one item at a time.
  const itemsRef = useRef(items);
  const checksRef = useRef(referenceChecks);
  const refsRef = useRef(references);
  useEffect(() => {
    itemsRef.current = items;
    checksRef.current = referenceChecks;
    refsRef.current = references;
  });
  const scanReferences = useCallback(
    async (options?: ScanPlanOptions & { auto?: boolean }) => {
      if (scanning.current) return null;
      const jobs = options?.auto ? planAutoScan(itemsRef.current, checksRef.current) : planScan(itemsRef.current, checksRef.current, options);
      if (jobs.length === 0) return { found: 0, done: 0, total: 0, failed: 0 };
      const stop = new AbortController();
      scanning.current = stop;
      setReferenceScan({ found: 0, done: 0, total: jobs.length, failed: 0 });
      try {
        return await runScan(getData(), jobs, refsRef.current, setReferenceScan, stop.signal);
      } finally {
        scanning.current = null;
        setReferenceScan(null);
        await loadReferences();
      }
    },
    [loadReferences],
  );
  const cancelReferenceScan = useCallback(() => scanning.current?.abort(), []);
  const setReferenceStatus = useCallback(async (id: string, status: ItemReference['status']) => {
    await getData().setReferenceStatus(id, status);
    setReferences((list) => list.map((r) => (r.id === id ? { ...r, status } : r)));
  }, []);
  const decideReferences = useCallback(
    async (citingItemId: string, decisions: { draft: ReferenceDraft; status: ItemReference['status'] }[]) => {
      try {
        for (const d of decisions) await getData().decideReference(citingItemId, d.draft, d.status);
      } finally {
        await loadReferences();
      }
    },
    [loadReferences],
  );
  const unreadReferences = useMemo(() => (referencesAvailable ? planScan(items, referenceChecks).length : 0), [referencesAvailable, items, referenceChecks]);

  // What is added after the first reading is read by itself a few seconds later
  // (one try for the same set of items, so a failure does not repeat forever).
  const autoKey = useRef('');
  useEffect(() => {
    if (!referencesAvailable || status !== 'ready' || referenceScan) return;
    const key = planAutoScan(items, referenceChecks).map((j) => j.citing.id).join(',');
    if (!key || key === autoKey.current) return;
    const timer = setTimeout(() => {
      autoKey.current = key;
      void scanReferences({ auto: true });
    }, 5000);
    return () => clearTimeout(timer);
  }, [referencesAvailable, status, items, referenceChecks, referenceScan, scanReferences]);

  useEffect(() => {
    // Load the library once, when the app opens. The state only changes after the data
    // arrives (asynchronously), which is the intended use of an effect: fetching from outside.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const value = useMemo<LibraryState>(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    const pathById = new Map(tags.map((t) => [t.id, t.path]));
    const annotationCount = new Map<string, number>();
    for (const a of annotations) annotationCount.set(a.itemId, (annotationCount.get(a.itemId) ?? 0) + 1);
    // Notes about an item: the notes that mention it with [[…]].
    const notesByItem = new Map<string, Item[]>();
    for (const l of links) {
      const note = byId.get(l.fromItemId);
      if (!note || note.kind !== 'note' || note.deletedAt || l.toItemId === note.id) continue;
      const list = notesByItem.get(l.toItemId) ?? [];
      if (!list.includes(note)) notesByItem.set(l.toItemId, [...list, note]);
    }
    for (const list of notesByItem.values()) list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const noteCount = new Map([...notesByItem].map(([id, list]) => [id, list.length]));
    const facts: LibraryState['facts'] = {
      tagPathsByItem: group(itemTags.map((r) => [r.itemId, pathById.get(r.tagId) ?? ''] as [string, string])),
      projectIdsByItem: new Map(
        [...group(itemProjects.map((r) => [r.itemId, r.projectId] as [string, string]))].map(([k, v]) => [k, new Set(v)]),
      ),
      projects,
      annotationCount,
      noteCount,
      authors,
    };
    return {
      status,
      error,
      items,
      projects,
      tags,
      itemTags,
      itemProjects,
      annotations,
      annotationTags,
      tagPathsByAnnotation: group(annotationTags.map((r) => [r.annotationId, pathById.get(r.tagId) ?? ''] as [string, string])),
      links,
      references,
      referenceChecks,
      referencesAvailable,
      referenceScan,
      unreadReferences,
      scanReferences,
      cancelReferenceScan,
      decideReferences,
      setReferenceStatus,
      authors,
      authorMatches,
      authorMatchesAvailable,
      saveAuthorMatches,
      itemById: (id) => byId.get(id),
      notesAbout: (id) => notesByItem.get(id) ?? [],
      facts,
      reload,
      upsertItem,
      dropItems,
      reloadTags,
      reloadLinks,
      reloadProjects,
      busy,
      track,
      upsertAnnotation,
      removeAnnotation,
    };
  }, [status, error, items, projects, tags, itemTags, itemProjects, annotations, annotationTags, links, references, referenceChecks, referencesAvailable, referenceScan, unreadReferences, scanReferences, cancelReferenceScan, setReferenceStatus, decideReferences, authors, authorMatches, authorMatchesAvailable, saveAuthorMatches, reload, upsertItem, dropItems, reloadTags, reloadLinks, reloadProjects, busy, track, upsertAnnotation, removeAnnotation]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryState {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside <LibraryProvider>');
  return ctx;
}
