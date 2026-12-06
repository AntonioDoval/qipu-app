'use client';

// The reader (spec §6, build order 1): the PDF, highlights with keys 1–5 or the color dots,
// a click on a highlight to change it, Cmd/Ctrl+Z to undo, and the right panel
// (Info · Annotations · Search).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ChevronDown, ChevronUp, Circle, Download, Eraser, Link2, Loader2, MessageSquare, Minus, MousePointer2, Palette, PenLine, PenTool, Plus, Search, Square, Star, Trash2, Type, X } from 'lucide-react';
import { getData, type Annotation, type ColorSlot, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { ItemDetails } from '@/components/library/ItemDetails';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { NoteEditor } from '@/components/note/NoteEditor';
import { useToast } from '@/components/ui/Toaster';
import { authorsShort, foldText } from '@/lib/format';
import { tagLabel } from '@/lib/tags';
import { AnnotationPopover } from './AnnotationPopover';
import { FloatingPanel } from './FloatingPanel';
import { authorDate, commentAt, continueHighlight, drawingTop, fragmentsOf, locatorForPages, printedPage, type Point, type Rect } from './geometry';
import { PaletteDialog } from './PaletteDialog';
import { PdfView, type NewDrawing, type PageInfo, type PdfHandle, type PendingHighlight, type SearchHit, type Tool } from './PdfView';
import { usePalette } from './usePalette';

type Tab = 'info' | 'annotations' | 'search';

const TOOLS: { id: Tool; icon: typeof Square }[] = [
  { id: 'select', icon: MousePointer2 },
  { id: 'square', icon: Square },
  { id: 'circle', icon: Circle },
  { id: 'star', icon: Star },
  { id: 'pen', icon: PenTool },
  { id: 'text', icon: Type },
  { id: 'comment', icon: MessageSquare },
  { id: 'eraser', icon: Eraser },
];
const KIND_ICONS: Record<Annotation['kind'], typeof Square> = { highlight: PenLine, square: Square, circle: Circle, star: Star, ink: PenTool, comment: MessageSquare };

/** Quotes longer than this get a "Show more" arrow in the Annotations list. */
const LONG_QUOTE = 220;

/** Add or remove a value (or force it with `on`). */
function toggleIn<T>(set: Set<T>, value: T, on?: boolean): Set<T> {
  const next = new Set(set);
  if (on ?? !next.has(value)) next.add(value);
  else next.delete(value);
  return next;
}
interface UndoStep {
  run: () => Promise<void>;
}

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

/** "Mauss 1925, p. 81" — the citation that goes with a copied quote. */
export function citationFor(item: Item, locator: string | null): string {
  const who = authorDate(authorsShort(item.csl), item.year, item.title);
  return locator ? `${who}, ${locator}` : who;
}

export function Reader({ item }: { item: Item }) {
  const t = useTranslations('reader');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const { toast } = useToast();
  const { palette, save: savePalette } = usePalette();
  const colors = useMemo(() => palette.map((p) => p.color), [palette]);
  const pdf = useRef<PdfHandle>(null);

  const [data, setData] = useState<Uint8Array | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [pdfLabels, setPdfLabels] = useState<(string | null)[] | null>(null);
  const [pending, setPending] = useState<{ list: PendingHighlight[]; anchor: DOMRect } | null>(null);
  const [open, setOpen] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('annotations');
  const [editingPalette, setEditingPalette] = useState(false);
  const [pageSetup, setPageSetup] = useState<DOMRect | null>(null);
  /** Drawing: the tool in use and the color (slot) for shapes and pen. */
  const [tool, setTool] = useState<Tool>('select');
  const [drawSlot, setDrawSlot] = useState<ColorSlot>(1);
  const [exporting, setExporting] = useState(false);
  /** "Continue highlight": the highlight that the next selected text will be added to. */
  const [continuing, setContinuing] = useState<string | null>(null);
  const [filter, setFilter] = useState<ColorSlot | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [hitIndex, setHitIndex] = useState(-1);
  const [searching, setSearching] = useState<{ done: number; total: number } | null>(null);
  const [annotationTags, setAnnotationTags] = useState<{ annotationId: string; tagId: string; inherited: boolean }[]>([]);
  const undo = useRef<UndoStep[]>([]);
  // Notes from reading: the one open in the panel, which highlights each note is attached to,
  // and highlights ticked in the list for "Note on these".
  const [noteId, setNoteId] = useState<string | null>(null);
  const [noteLinks, setNoteLinks] = useState<Map<string, string[]>>(new Map());
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  /** Two-click delete in the Annotations list: the id waiting for "Delete?" (or 'batch'). */
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [annQuery, setAnnQuery] = useState('');
  /** A comment just placed on the page: its box opens ready to type. */
  const [fresh, setFresh] = useState<string | null>(null);
  /** Comment text is saved shortly after typing stops. */
  const textSaves = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const annotations = useMemo(
    () =>
      lib.annotations
        .filter((a) => a.itemId === item.id && !a.deletedAt)
        .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || topOf(b) - topOf(a)),
    [lib.annotations, item.id],
  );

  // ── Load the PDF (from this browser's copy, or from Drive) ──
  useEffect(() => {
    let alive = true;
    void getData().markOpened(item.id).catch(() => undefined);
    if (!item.drive) return;
    getData()
      .readFile(item.drive)
      .then(async (blob) => alive && setData(new Uint8Array(await blob.arrayBuffer())))
      .catch((e: unknown) => alive && setLoadError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [item.id, item.drive]);

  const loadTags = useCallback(async () => setAnnotationTags(await getData().listAnnotationTags()), []);
  useEffect(() => {
    // Fetching from outside: state changes only when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadTags().catch(() => undefined);
  }, [loadTags]);

  const readingNotes = useMemo(
    () => lib.items.filter((n) => n.kind === 'note' && n.anchorItemId === item.id && !n.deletedAt),
    [lib.items, item.id],
  );
  const noteIdsKey = readingNotes.map((n) => n.id).join(',');
  const loadLinks = useCallback(async () => {
    const ids = noteIdsKey ? noteIdsKey.split(',') : [];
    const pairs = await Promise.all(ids.map(async (id) => [id, await getData().listNoteAnnotations(id)] as const));
    setNoteLinks(new Map(pairs));
  }, [noteIdsKey]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetched from outside
    void loadLinks().catch(() => undefined);
  }, [loadLinks]);
  /** Notes attached to one highlight. */
  const notesOn = (annotationId: string) => readingNotes.filter((n) => noteLinks.get(n.id)?.includes(annotationId));

  /** A new reading note on the whole text, or on some highlights (their quotes go in, with citations). */
  const newNote = async (annotationIds: string[]) => {
    const quotes = annotationIds
      .map((id) => annotations.find((a) => a.id === id))
      .filter((a): a is Annotation => !!a)
      .map((a) => `> ${a.text ?? ''}\n> — ${citationFor(item, a.locator)}`);
    try {
      const note = await getData().createItem({
        kind: 'note',
        type: 'note',
        title: t('noteTitle', { title: item.title.length > 60 ? `${item.title.slice(0, 57)}…` : item.title }),
        body: quotes.length ? `${quotes.join('\n\n')}\n\n` : '',
        anchorItemId: item.id,
      });
      lib.upsertItem(note);
      if (annotationIds.length) await getData().attachNoteToAnnotations(note.id, annotationIds);
      setNoteLinks((m) => new Map(m).set(note.id, annotationIds));
      setTicked(new Set());
      setOpen(null);
      setNoteId(note.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  // ── Search: every match in the text, listed page by page ──
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing results when the box is emptied
      setHits(null);
      setHitIndex(-1);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      setSearching({ done: 0, total: page?.pages ?? 0 });
      void pdf.current
        ?.searchAll(q, (done, total) => alive && setSearching({ done, total }))
        .then((list) => {
          if (!alive) return;
          setHits(list);
          setHitIndex(-1);
        })
        .finally(() => alive && setSearching(null));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const goToHit = (i: number) => {
    if (!hits?.length) return;
    const n = (i + hits.length) % hits.length;
    setHitIndex(n);
    void pdf.current?.selectHit(hits[n], query);
  };

  // ── Page numbers to cite: printed page, not PDF page ──
  const firstPage = typeof item.metadata.firstPage === 'number' ? item.metadata.firstPage : null;
  const labelOf = (n: number, pdfLabel: string | null = pdfLabels?.[n - 1] ?? null) =>
    printedPage({ page: n, pdfLabel, firstPage, pagesField: item.csl.page, pageCount: page?.pages ?? item.pageCount });

  // Highlights made before this rule existed say "p. 1" for PDF page 1: give them the printed page.
  const relabelled = useRef(false);
  useEffect(() => {
    if (!page || relabelled.current) return;
    relabelled.current = true;
    for (const a of annotations) {
      if (!a.page || a.locator !== `p. ${a.page}`) continue;
      const locator = `p. ${labelOf(a.page)}`;
      if (locator !== a.locator) void getData().updateAnnotation(a.id, { locator }).then(lib.upsertAnnotation).catch(() => undefined);
    }
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The user says which printed page PDF page 1 is (null = automatic); highlights follow. */
  const setFirstPage = async (value: number | null) => {
    const metadata = { ...item.metadata };
    if (value === null) delete metadata.firstPage;
    else metadata.firstPage = value;
    try {
      const updated = await getData().updateItem(item.id, { metadata });
      lib.upsertItem(updated);
      const label = (n: number) =>
        printedPage({ page: n, pdfLabel: pdfLabels?.[n - 1] ?? null, firstPage: value, pagesField: updated.csl.page, pageCount: page?.pages ?? null });
      for (const a of annotations) {
        if (!a.page || !/^pp?\. /.test(a.locator ?? 'p. ')) continue;
        const locator = locatorForPages(fragmentsOf(a).map((f) => f.page), label) || `p. ${label(a.page)}`;
        if (locator !== a.locator) lib.upsertAnnotation(await getData().updateAnnotation(a.id, { locator }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  // ── Actions ──
  /** Add the selected text to a highlight as one more piece; the texts are joined with "(…)". */
  const appendTo = async (id: string) => {
    const a = annotations.find((x) => x.id === id);
    if (!a || !pending) return;
    const added = pending.list.map((p) => ({ page: p.page, rects: p.rects, text: p.text, quote: p.quote }));
    setPending(null);
    setContinuing(null);
    window.getSelection()?.removeAllRanges();
    const before = { position: a.position, text: a.text, locator: a.locator };
    try {
      const next = continueHighlight(a, added, (n) => labelOf(n));
      lib.upsertAnnotation(await getData().updateAnnotation(a.id, next));
      setSelectedId(a.id);
      undo.current.push({ run: async () => lib.upsertAnnotation(await getData().updateAnnotation(a.id, before)) });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  /** A finished shape or pen stroke becomes an annotation (one undo step). */
  const draw = async (d: NewDrawing) => {
    try {
      const a = await getData().createAnnotation({
        itemId: item.id,
        kind: d.kind,
        color: drawSlot,
        page: d.page,
        position: d.position,
        locator: `p. ${labelOf(d.page)}`,
      });
      lib.upsertAnnotation(a);
      undo.current.push({
        run: async () => {
          await getData().deleteAnnotation(a.id);
          lib.removeAnnotation(a.id);
        },
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  /** The eraser removes shapes and strokes (never text highlights); Cmd+Z brings them back. */
  const erase = async (id: string) => {
    const a = annotations.find((x) => x.id === id);
    if (!a || a.kind === 'highlight') return;
    try {
      await getData().deleteAnnotation(a.id);
      lib.removeAnnotation(a.id);
      undo.current.push({
        run: async () => {
          await getData().restoreAnnotation(a.id);
          lib.upsertAnnotation({ ...a, deletedAt: null });
        },
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  // ── Comments: placed with the Text or Comment tool, typed in their box, dragged to move ──
  const placeComment = async (c: { page: number; at: Point; show: 'text' | 'icon' }) => {
    try {
      const a = await getData().createAnnotation({
        itemId: item.id,
        kind: 'comment',
        color: drawSlot,
        page: c.page,
        position: { at: c.at, show: c.show },
        text: '',
        locator: `p. ${labelOf(c.page)}`,
      });
      lib.upsertAnnotation(a);
      setTool('select');
      setSelectedId(a.id);
      setFresh(a.id);
      // Open its box next to it once it is on the page.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const el = document.querySelector(`.qipu-comment[data-id="${a.id}"]`);
          setOpen({ id: a.id, anchor: el?.getBoundingClientRect() ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 3, 0, 0) });
        }),
      );
      undo.current.push({
        run: async () => {
          await getData().deleteAnnotation(a.id);
          lib.removeAnnotation(a.id);
        },
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const editCommentText = (a: Annotation, text: string) => {
    lib.upsertAnnotation({ ...a, text });
    clearTimeout(textSaves.current.get(a.id));
    textSaves.current.set(
      a.id,
      setTimeout(() => {
        textSaves.current.delete(a.id);
        void getData()
          .updateAnnotation(a.id, { text })
          .catch((e: unknown) => toast(e instanceof Error ? e.message : String(e)));
      }, 500),
    );
  };

  /** A comment left empty when its box closes is not kept. */
  const dropIfEmpty = (id: string | undefined) => {
    const a = id ? lib.annotations.find((x) => x.id === id) : undefined;
    if (!a || a.kind !== 'comment' || a.text?.trim()) return;
    clearTimeout(textSaves.current.get(a.id));
    textSaves.current.delete(a.id);
    lib.removeAnnotation(a.id);
    void getData().deleteAnnotation(a.id).catch(() => undefined);
  };

  const closeOpen = () => {
    dropIfEmpty(open?.id);
    setOpen(null);
    setFresh(null);
  };

  const setCommentPlace = async (a: Annotation, change: { at?: Point; show?: 'text' | 'icon' }) => {
    const c = commentAt(a);
    if (!c) return;
    const position = { at: change.at ?? c.at, show: change.show ?? c.show };
    const before = { at: c.at, show: c.show };
    lib.upsertAnnotation({ ...a, position });
    try {
      lib.upsertAnnotation(await getData().updateAnnotation(a.id, { position }));
      undo.current.push({ run: async () => lib.upsertAnnotation(await getData().updateAnnotation(a.id, { position: before })) });
    } catch (e) {
      lib.upsertAnnotation(a);
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  /** A copy of the PDF with every annotation written in it (the file in Drive is not changed). */
  const downloadAnnotated = async () => {
    if (!data || !item.drive) return;
    setExporting(true);
    try {
      const { annotatedPdf } = await import('@/lib/pdf/annotatedExport');
      const profile = await getData().getProfile().catch(() => null);
      const list = annotations.filter((a) => !(a.kind === 'comment' && !a.text?.trim())).map((a) => {
        const notes = notesOn(a.id).map((n) => [n.title, n.body?.trim()].filter(Boolean).join('\n\n'));
        const { own } = tagsOf(a.id);
        const hashtags = own.length ? own.map((p) => `#${p}`).join(' ') : '';
        const place = commentAt(a);
        // A comment's own words are its PDF comment (a text box shows exactly those words).
        const comment = place
          ? [a.text ?? '', place.show === 'icon' ? hashtags : ''].filter(Boolean).join('\n\n')
          : [...notes, hashtags].filter(Boolean).join('\n\n—\n\n');
        const position = (a.position ?? {}) as { box?: Rect; paths?: [number, number][][] };
        const pieces =
          a.kind === 'highlight'
            ? fragmentsOf(a).map((f) => ({ page: f.page, rects: f.rects as Rect[] }))
            : a.page && place
              ? [{ page: a.page, at: place.at, show: place.show }]
              : a.page
                ? [{ page: a.page, box: position.box, paths: position.paths }]
                : [];
        return {
          id: a.id,
          kind: a.kind,
          color: colors[a.color - 1] ?? colors[0],
          colorName: palette[a.color - 1]?.name ?? null,
          pieces,
          comment,
          words: place ? (a.text ?? '') : undefined,
          createdAt: a.createdAt,
        };
      });
      const bytes = await annotatedPdf(data.slice(), list, { author: profile?.fullName || 'Qipu' });
      const base = (item.drive.fileName ?? item.title).replace(/\.pdf$/i, '');
      const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${base}${t('annotatedSuffix')}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(t('downloaded', { count: list.length }));
    } catch (e) {
      toast(t('downloadError', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setExporting(false);
    }
  };

  const create = async (slot: ColorSlot) => {
    if (!pending) return;
    const list = pending.list;
    setPending(null);
    window.getSelection()?.removeAllRanges();
    try {
      const made: Annotation[] = [];
      for (const p of list) {
        made.push(
          await getData().createAnnotation({
            itemId: item.id,
            kind: 'highlight',
            color: slot,
            page: p.page,
            position: { rects: p.rects },
            quote: p.quote,
            text: p.text,
            locator: `p. ${labelOf(p.page, p.pageLabel)}`,
          }),
        );
      }
      made.forEach(lib.upsertAnnotation);
      undo.current.push({
        run: async () => {
          for (const a of made) {
            await getData().deleteAnnotation(a.id);
            lib.removeAnnotation(a.id);
          }
        },
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const recolor = async (a: Annotation, slot: ColorSlot) => {
    if (a.color === slot) return;
    const before = a.color;
    try {
      lib.upsertAnnotation(await getData().updateAnnotation(a.id, { color: slot }));
      undo.current.push({ run: async () => lib.upsertAnnotation(await getData().updateAnnotation(a.id, { color: before })) });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async (a: Annotation) => {
    setConfirmDelete(null);
    setTicked((set) => toggleIn(set, a.id, false));
    setOpen(null);
    setSelectedId(null);
    const restore = async () => {
      await getData().restoreAnnotation(a.id);
      lib.upsertAnnotation({ ...a, deletedAt: null });
    };
    try {
      await getData().deleteAnnotation(a.id);
      lib.removeAnnotation(a.id);
      undo.current.push({ run: restore });
      toast(t('deleted'), { label: tCommon('undo'), onClick: () => void restore() });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const removeMany = async (ids: string[]) => {
    const gone = annotations.filter((a) => ids.includes(a.id));
    setConfirmDelete(null);
    setTicked(new Set());
    setOpen(null);
    setSelectedId(null);
    const restore = async () => {
      for (const a of gone) {
        await getData().restoreAnnotation(a.id);
        lib.upsertAnnotation({ ...a, deletedAt: null });
      }
    };
    try {
      for (const a of gone) {
        await getData().deleteAnnotation(a.id);
        lib.removeAnnotation(a.id);
      }
      undo.current.push({ run: restore });
      toast(t('deletedMany', { count: gone.length }), { label: tCommon('undo'), onClick: () => void restore() });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const setTags = async (a: Annotation, paths: string[]) => {
    try {
      await getData().setAnnotationTags(a.id, paths);
      await Promise.all([loadTags(), lib.reloadTags()]);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const copy = async (a: Annotation) => {
    const text = a.kind === 'comment' ? `${a.text ?? ''} (${citationFor(item, a.locator)})` : `“${a.text ?? ''}” (${citationFor(item, a.locator)})`;
    try {
      await navigator.clipboard.writeText(text);
      toast(t('copied'));
    } catch {
      toast(text);
    }
  };

  const select = (a: Annotation) => {
    setSelectedId(a.id);
    pdf.current?.scrollToAnnotation(a);
  };

  // ── Keyboard: 1–5 highlight, Esc closes, Cmd/Ctrl+Z undoes ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const step = undo.current.pop();
        if (step) {
          e.preventDefault();
          void step.run().catch((err: unknown) => toast(err instanceof Error ? err.message : String(err)));
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (continuing && pending && (e.key === 'Enter' || /^[1-5]$/.test(e.key))) {
        e.preventDefault();
        void appendTo(continuing);
        return;
      }
      if (/^[1-5]$/.test(e.key)) {
        const slot = Number(e.key) as ColorSlot;
        if (pending) {
          e.preventDefault();
          void create(slot);
        } else if (open) {
          const a = annotations.find((x) => x.id === open.id);
          if (a) void recolor(a, slot);
        } else {
          // Nothing selected: the color for shapes and pen.
          setDrawSlot(slot);
        }
      }
      if (e.key === 'Escape') {
        setTool('select');
        setContinuing(null);
        closeOpen();
        setPending(null);
        setSelectedId(null);
        window.getSelection()?.removeAllRanges();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tagPath = useMemo(() => new Map(lib.tags.map((tg) => [tg.id, tg.path])), [lib.tags]);
  const tagsOf = (id: string) => {
    const rows = annotationTags.filter((r) => r.annotationId === id);
    const own = rows.filter((r) => !r.inherited).map((r) => tagPath.get(r.tagId)).filter((p): p is string => !!p);
    const inherited = rows.filter((r) => r.inherited).map((r) => tagPath.get(r.tagId)).filter((p): p is string => !!p && !own.includes(p));
    return { own, inherited };
  };
  const openAnnotation = open ? annotations.find((a) => a.id === open.id) : undefined;
  const annWords = foldText(annQuery).split(/\s+/).filter(Boolean);
  const shown = annotations.filter((a) => {
    if (filter && a.color !== filter) return false;
    if (!annWords.length) return true;
    const { own, inherited } = tagsOf(a.id);
    const hay = foldText(
      [a.text, a.kind !== 'highlight' && a.kind !== 'comment' && t(`kind_${a.kind}`), a.locator, ...own.map(tagLabel), ...inherited.map(tagLabel), palette[a.color - 1]?.name]
        .filter(Boolean)
        .join(' '),
    );
    return annWords.every((w) => hay.includes(w));
  });

  // ── Right panel ──
  const tabButton = (id: Tab, label: string, count?: number) => (
    <button
      key={id}
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded px-1.5 py-1 text-[12.5px] text-sage aria-selected:bg-surface aria-selected:text-ink aria-selected:shadow-sm"
    >
      {label}
      {count !== undefined && count > 0 && <span className="font-mono text-[10.5px] text-stone">{count}</span>}
    </button>
  );

  const notePanel = noteId && (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-[12.5px]">
        <button type="button" onClick={() => setNoteId(null)} className="flex items-center gap-1 text-sage hover:text-ink">
          <ArrowLeft size={13} /> {t('backToPanel')}
        </button>
        <Link href={`/item/${noteId}`} className="ml-auto text-accent hover:underline">
          {t('openAsNote')} →
        </Link>
      </div>
      {(noteLinks.get(noteId) ?? []).length > 0 && (
        <div className="flex flex-wrap gap-1">
          {(noteLinks.get(noteId) ?? [])
            .map((id) => annotations.find((a) => a.id === id))
            .filter((a): a is Annotation => !!a)
            .map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => select(a)}
                title={a.text ?? ''}
                className="flex items-center gap-1 rounded-full border border-dust px-2 py-px text-[11.5px] text-sage hover:text-ink"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[a.color - 1] }} />
                {a.locator}
              </button>
            ))}
        </div>
      )}
      <NoteEditor key={noteId} id={noteId} compact />
    </div>
  );

  const panel = notePanel || (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-0.5 rounded-md bg-sand p-0.5">
        {tabButton('info', t('tabInfo'))}
        {tabButton('annotations', t('tabAnnotations'), annotations.length)}
        {tabButton('search', t('tabSearch'))}
      </div>

      {tab === 'info' && <ItemDetails item={item} inTrash={false} showOpen={false} />}

      {tab === 'annotations' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1 border-b border-sand pb-2">
            <button type="button" onClick={() => void newNote([])} className="flex items-center gap-1.5 self-start rounded-md px-1.5 py-1 text-[12.5px] text-accent hover:bg-softer">
              <Plus size={13} /> {t('noteWhole')}
            </button>
            {readingNotes.map((n) => (
              <button key={n.id} type="button" onClick={() => setNoteId(n.id)} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[12.5px] hover:bg-softer">
                <PenLine size={13} className="shrink-0 text-kind-note" />
                <span className="truncate">{n.title}</span>
                {(noteLinks.get(n.id) ?? []).length > 0 && <span className="ml-auto font-mono text-[10.5px] text-stone">{(noteLinks.get(n.id) ?? []).length}</span>}
              </button>
            ))}
          </div>
          {ticked.size > 0 && (
            <div className="flex items-center gap-2 rounded-md bg-soft px-2 py-1 text-[12.5px]">
              <button type="button" onClick={() => void newNote([...ticked])} title={t('noteOnTheseFull', { count: ticked.size })} className="flex items-center gap-1 whitespace-nowrap font-medium text-accent hover:underline">
                <PenLine size={13} /> {t('noteOnThese', { count: ticked.size })}
              </button>
              {confirmDelete === 'batch' ? (
                <button type="button" onClick={() => void removeMany([...ticked])} className="ml-auto rounded bg-danger px-2 py-0.5 text-[12px] text-paper hover:opacity-90">
                  {t('deleteConfirmMany', { count: ticked.size })}
                </button>
              ) : (
                <button type="button" onClick={() => setConfirmDelete('batch')} className="ml-auto flex items-center gap-1 text-danger hover:underline">
                  <Trash2 size={12} /> {t('deleteMany', { count: ticked.size })}
                </button>
              )}
              <button type="button" onClick={() => (setTicked(new Set()), setConfirmDelete(null))} aria-label={t('clearTicks')} className="text-stone hover:text-ink">
                <X size={13} />
              </button>
            </div>
          )}
          <div className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2 focus-within:border-accent2">
            <Search size={13} className="shrink-0 text-stone" />
            <input
              value={annQuery}
              onChange={(e) => setAnnQuery(e.target.value)}
              placeholder={t('annotationsSearch')}
              className="min-w-0 flex-1 bg-transparent py-1 text-[12.5px] outline-none placeholder:text-stone"
            />
            {annQuery && (
              <button type="button" onClick={() => setAnnQuery('')} aria-label={t('clearSearch')} className="text-stone hover:text-ink">
                <X size={13} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {palette.map((p, i) => {
              const slot = (i + 1) as ColorSlot;
              const n = annotations.filter((a) => a.color === slot).length;
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={filter === slot}
                  onClick={() => setFilter(filter === slot ? null : slot)}
                  title={p.name ?? t('colorN', { n: i + 1 })}
                  className="flex items-center gap-1 rounded-full border border-dust px-1.5 py-0.5 text-[11.5px] text-sage aria-pressed:border-accent2 aria-pressed:text-ink"
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
                  {p.name ? <span className="max-w-[80px] truncate">{p.name}</span> : null}
                  <span className="font-mono">{n}</span>
                </button>
              );
            })}
          </div>
          {shown.length === 0 ? (
            <p className="text-[13px] italic text-sage">{!annotations.length ? t('noAnnotations') : annWords.length ? t('noneFound') : t('noneOfColor')}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {shown.map((a) => {
                const { own } = tagsOf(a.id);
                return (
                  <li key={a.id} className="group/ann relative flex items-start gap-1">
                    <input
                      type="checkbox"
                      checked={ticked.has(a.id)}
                      onChange={() => {
                        setConfirmDelete(null);
                        setTicked((set) => {
                          const next = new Set(set);
                          if (next.has(a.id)) next.delete(a.id);
                          else next.add(a.id);
                          return next;
                        });
                      }}
                      aria-label={t('tick', { text: (a.text ?? '').slice(0, 40) })}
                      className={`mt-2 accent-accent ${ticked.size ? '' : 'opacity-0 focus:opacity-100 group-hover/ann:opacity-100'}`}
                    />
                    <div
                      aria-current={a.id === selectedId || undefined}
                      className="flex min-w-0 flex-1 gap-2 rounded-md border border-transparent p-1.5 hover:bg-softer aria-[current]:border-dust aria-[current]:bg-softer"
                    >
                      <span className="w-1 shrink-0 rounded-full" style={{ background: colors[a.color - 1] }} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => select(a)}
                          className={`pr-5 text-left text-[12.5px] ${expanded.has(a.id) ? 'whitespace-pre-line' : 'line-clamp-4'}`}
                        >
                          {a.kind === 'highlight' ? (
                            a.text
                          ) : a.kind === 'comment' ? (
                            <span className="flex items-start gap-1.5">
                              <MessageSquare size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" style={{ color: colors[a.color - 1] }} />
                              <span className={a.text?.trim() ? '' : 'italic text-stone'}>{a.text?.trim() ? a.text : t('emptyComment')}</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 italic text-sage">
                              {(() => {
                                const Icon = KIND_ICONS[a.kind];
                                return <Icon size={13} strokeWidth={1.8} style={{ color: colors[a.color - 1] }} />;
                              })()}
                              {t(`kind_${a.kind}`)}
                            </span>
                          )}
                        </button>
                        <span className="flex items-center gap-1 font-mono text-[10.5px] text-stone">
                          {a.locator}
                          {own.length ? ` · ${own.map(tagLabel).join(', ')}` : ''}
                          {notesOn(a.id).length > 0 && (
                            <span className="ml-1 inline-flex items-center gap-0.5 text-kind-note">
                              <PenLine size={10} /> {notesOn(a.id).length}
                            </span>
                          )}
                          {(a.text?.length ?? 0) > LONG_QUOTE && (
                            <button
                              type="button"
                              onClick={() => setExpanded((set) => toggleIn(set, a.id))}
                              aria-expanded={expanded.has(a.id)}
                              className="ml-auto flex items-center gap-0.5 font-sans text-[11.5px] text-accent hover:underline"
                            >
                              {expanded.has(a.id) ? t('showLess') : t('showMore')}
                              <ChevronDown size={12} className={expanded.has(a.id) ? 'rotate-180' : ''} />
                            </button>
                          )}
                        </span>
                      </span>
                    </div>
                    {/* Delete: × then a confirmation, both in place */}
                    {confirmDelete === a.id ? (
                      <button
                        type="button"
                        onClick={() => void remove(a)}
                        onBlur={() => setConfirmDelete(null)}
                        autoFocus
                        className="absolute right-1 top-1 rounded bg-danger px-1.5 py-0.5 text-[11px] text-paper shadow hover:opacity-90"
                      >
                        {t('deleteConfirm')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(a.id)}
                        aria-label={t('deleteOne', { text: (a.text ?? '').slice(0, 40) })}
                        title={t('delete')}
                        className="absolute right-1 top-1 rounded p-0.5 text-stone opacity-0 hover:bg-sand hover:text-danger focus:opacity-100 group-hover/ann:opacity-100"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {tab === 'search' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2 focus-within:border-accent2">
            <Search size={14} className="shrink-0 text-stone" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  goToHit(e.shiftKey ? hitIndex - 1 : hitIndex + 1);
                }
              }}
              placeholder={t('searchPlaceholder')}
              className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] outline-none placeholder:text-stone"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label={t('clearSearch')} className="text-stone hover:text-ink">
                <X size={14} />
              </button>
            )}
          </div>
          {query.trim().length >= 2 && (
            <div className="flex items-center gap-2 text-[12.5px] text-sage">
              <span>
                {searching
                  ? t('searching', { done: searching.done, total: searching.total })
                  : hits && hits.length
                    ? t('matches', { count: hits.length })
                    : t('notFound')}
              </span>
              <span className="ml-auto flex gap-1">
                {(['previous', 'next'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    disabled={!hits?.length}
                    onClick={() => goToHit(dir === 'previous' ? hitIndex - 1 : hitIndex + 1)}
                    aria-label={t(dir)}
                    className="rounded border border-dust p-0.5 hover:bg-sand disabled:opacity-40"
                  >
                    {dir === 'previous' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                ))}
              </span>
            </div>
          )}
          {hits && hits.length > 0 ? (
            <ol className="flex flex-col">
              {hits.map((h, i) => (
                <li key={`${h.page}-${h.k}`}>
                  {(i === 0 || hits[i - 1].page !== h.page) && (
                    <p className="mb-1 mt-2 font-mono text-[10.5px] uppercase tracking-wider text-stone">{t('pageLabel', { page: labelOf(h.page) })}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => goToHit(i)}
                    aria-current={i === hitIndex || undefined}
                    className="mb-1 w-full rounded-md border-l-2 border-dust px-2 py-1.5 text-left text-[12.5px] leading-snug text-sage hover:bg-softer aria-[current]:border-accent2 aria-[current]:bg-soft aria-[current]:text-ink"
                  >
                    …{h.before}
                    <mark className="rounded-sm bg-soft px-0.5 text-ink">{h.match}</mark>
                    {h.after}…
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[12px] text-stone">{t('searchHint')}</p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <ViewWithPanel panelLabel={t('panel')} panel={panel}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-dust px-4 py-1.5 text-[12.5px]">
        <button
          type="button"
          disabled={!page}
          onClick={(e) => setPageSetup(e.currentTarget.getBoundingClientRect())}
          title={t('pageSetupHint')}
          className="rounded px-1 py-0.5 font-mono text-sage hover:bg-sand hover:text-ink"
        >
          {page ? t('pageOf', { page: labelOf(page.page, page.label), pdfPage: page.page, pages: page.pages }) : '—'}
        </button>
        <span className="ml-2 flex items-center gap-0.5">
          <button type="button" onClick={() => pdf.current?.zoomBy(1 / 1.15)} aria-label={t('zoomOut')} className="rounded p-1 text-sage hover:bg-sand hover:text-ink">
            <Minus size={14} />
          </button>
          <button type="button" onClick={() => pdf.current?.fitWidth()} title={t('fitWidth')} className="min-w-[46px] rounded px-1 py-0.5 font-mono text-sage hover:bg-sand hover:text-ink">
            {page ? `${Math.round(page.scale * 100)}%` : '—'}
          </button>
          <button type="button" onClick={() => pdf.current?.zoomBy(1.15)} aria-label={t('zoomIn')} className="rounded p-1 text-sage hover:bg-sand hover:text-ink">
            <Plus size={14} />
          </button>
        </span>
        {/* Tools: select (read and highlight) · shapes · pen · eraser. PDFs only. */}
        <span role="toolbar" aria-label={t('tools')} className="ml-3 flex items-center gap-0.5 rounded-md bg-sand p-0.5">
          {TOOLS.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tool === id}
              onClick={() => setTool(id)}
              title={t(`tool_${id}`)}
              aria-label={t(`tool_${id}`)}
              className="rounded p-1 text-sage hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
            >
              <Icon size={14} strokeWidth={1.8} />
            </button>
          ))}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          {palette.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setDrawSlot((i + 1) as ColorSlot)}
              title={`${i + 1}${p.name ? ` · ${p.name}` : ''} — ${t('drawColor')}`}
              aria-pressed={drawSlot === i + 1}
              className="flex items-center gap-0.5 rounded-full font-mono text-[10.5px] text-stone"
            >
              <span
                className={`h-3.5 w-3.5 rounded-full border border-dust ${drawSlot === i + 1 && tool !== 'select' ? 'ring-2 ring-accent2 ring-offset-1 ring-offset-paper' : ''}`}
                style={{ background: p.color }}
              />
              {i + 1}
            </button>
          ))}
          <button type="button" onClick={() => setEditingPalette(true)} title={t('editColors')} aria-label={t('editColors')} className="rounded p-1 text-sage hover:bg-sand hover:text-ink">
            <Palette size={14} />
          </button>
          <button
            type="button"
            onClick={() => void downloadAnnotated()}
            disabled={!data || exporting}
            title={t('downloadAnnotated')}
            aria-label={t('downloadAnnotated')}
            className="rounded p-1 text-sage hover:bg-sand hover:text-ink disabled:opacity-40"
          >
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          </button>
        </span>
      </div>

      {/* The document */}
      <div className="relative min-h-[60vh] flex-1">
        {!item.drive ? (
          <p className="p-8 text-center text-[14px] text-sage">{t('noPdf')}</p>
        ) : loadError ? (
          <p role="alert" className="p-8 text-center text-[14px] text-danger">
            {t('loadError', { error: loadError })}
          </p>
        ) : !data ? (
          <p className="flex items-center justify-center gap-2 p-8 text-[14px] text-sage">
            <Loader2 size={16} className="animate-spin" /> {t('loading')}
          </p>
        ) : (
          <PdfView
            ref={pdf}
            data={data}
            annotations={annotations}
            colors={colors}
            selectedId={selectedId}
            search={tab === 'search' && query.trim().length >= 2 ? { query, current: hits?.[hitIndex] ? { page: hits[hitIndex].page, k: hits[hitIndex].k } : null } : null}
            onReady={(info) => {
              setPage(info);
              setPdfLabels(info.labels ?? null);
            }}
            onPage={setPage}
            onSelection={(list, anchor) => setPending(list && anchor ? { list, anchor } : null)}
            onAnnotationClick={(id, anchor) => {
              if (open && open.id !== id) dropIfEmpty(open.id);
              setFresh(null);
              setSelectedId(id);
              setOpen({ id, anchor });
            }}
            onFindCount={() => undefined}
            tool={tool}
            drawColor={colors[drawSlot - 1] ?? colors[0]}
            onDraw={(d) => void draw(d)}
            onErase={(id) => void erase(id)}
            onPlaceComment={(c) => void placeComment(c)}
            onMoveComment={(id, at) => {
              const a = annotations.find((x) => x.id === id);
              if (a) void setCommentPlace(a, { at });
            }}
            emptyComment={t('emptyComment')}
            onError={setLoadError}
          />
        )}
        {continuing && (
          <p className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-accent px-3 py-1 text-[12.5px] text-paper shadow">
            <Link2 size={13} /> {t('continueBanner')}
            <button type="button" onClick={() => setContinuing(null)} className="ml-1 underline opacity-80 hover:opacity-100">
              {t('continueCancel')}
            </button>
          </p>
        )}
        {item.hasTextLayer === false && data && (
          <p className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full bg-surface px-3 py-1 text-[12px] text-sage shadow">{t('noTextLayer')}</p>
        )}
      </div>

      {/* Continuing a highlight: add the selected text to it */}
      {continuing && pending && !open && (
        <FloatingPanel anchor={pending.anchor} onClose={() => setPending(null)} label={t('continueAdd')} width={230} compact>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void appendTo(continuing)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-2.5 py-1.5 text-[12.5px] text-paper hover:opacity-90"
            >
              <Link2 size={13} /> {t('continueAdd')}
            </button>
            <button type="button" onClick={() => setContinuing(null)} aria-label={t('continueCancel')} className="rounded p-1 text-stone hover:bg-sand hover:text-ink">
              <X size={14} />
            </button>
          </div>
        </FloatingPanel>
      )}

      {/* Color dots next to a text selection: click, or press 1–5 */}
      {pending && !open && !continuing && (
        <FloatingPanel anchor={pending.anchor} onClose={() => setPending(null)} label={t('highlightWith')} width={176} compact>
          <div className="flex items-center gap-1.5">
            {palette.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => void create((i + 1) as ColorSlot)}
                title={`${i + 1}${p.name ? ` · ${p.name}` : ''}`}
                aria-label={t('highlightColor', { n: i + 1 })}
                className="grid h-7 w-7 place-items-center rounded-full border border-dust font-mono text-[11px] text-ink/70 hover:scale-110"
                style={{ background: p.color }}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </FloatingPanel>
      )}

      {openAnnotation && open && (
        <AnnotationPopover
          annotation={openAnnotation}
          anchor={open.anchor}
          palette={palette}
          {...(() => {
            const { own, inherited } = tagsOf(openAnnotation.id);
            return { ownTags: own, inheritedTags: inherited };
          })()}
          allTags={lib.tags.map((tg) => tg.path)}
          onColor={(slot) => void recolor(openAnnotation, slot)}
          onText={(text) => editCommentText(openAnnotation, text)}
          onShow={(show) => void setCommentPlace(openAnnotation, { show })}
          fresh={fresh === openAnnotation.id}
          onTags={(paths) => void setTags(openAnnotation, paths)}
          onCopy={() => void copy(openAnnotation)}
          onContinue={() => {
            setContinuing(openAnnotation.id);
            setSelectedId(openAnnotation.id);
            setOpen(null);
          }}
          notes={notesOn(openAnnotation.id).map((n) => ({ id: n.id, title: n.title }))}
          onNewNote={() => void newNote([openAnnotation.id])}
          onOpenNote={(id) => {
            setOpen(null);
            setNoteId(id);
          }}
          onDelete={() => void remove(openAnnotation)}
          onClose={closeOpen}
        />
      )}

      {pageSetup && (
        <FirstPagePanel
          anchor={pageSetup}
          current={firstPage}
          suggested={Number(labelOf(1)) || 1}
          onSave={(v) => {
            setPageSetup(null);
            void setFirstPage(v);
          }}
          onClose={() => setPageSetup(null)}
        />
      )}
      {editingPalette && <PaletteDialog palette={palette} onSave={savePalette} onClose={() => setEditingPalette(false)} />}
    </ViewWithPanel>
  );
}

/** How high on its page an annotation starts (PDF y is up), to list them in reading order. */
function topOf(a: Annotation): number {
  if (!a.position) return 0;
  const comment = commentAt(a);
  if (comment) return comment.at[1];
  if ('rects' in a.position) return Math.max(...(a.position.rects as Rect[]).map((r) => r[3]));
  return drawingTop(a.position as { box?: Rect; paths?: [number, number][][] }) ?? 0;
}

/** "PDF page 1 is printed page [17]" (null = automatic: from the PDF or the details' pages). */
function FirstPagePanel(props: { anchor: DOMRect; current: number | null; suggested: number; onSave: (v: number | null) => void; onClose: () => void }) {
  const t = useTranslations('reader');
  const [value, setValue] = useState(String(props.current ?? props.suggested));
  return (
    <FloatingPanel anchor={props.anchor} onClose={props.onClose} label={t('pageSetupTitle')} width={280}>
      <form
        className="flex flex-col gap-2 text-[13px]"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(value);
          if (Number.isInteger(n) && n > 0) props.onSave(n);
        }}
      >
        <label className="flex flex-col gap-1">
          <span>{t('pageSetupLabel')}</span>
          <input
            autoFocus
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ''))}
            className="w-24 rounded-md border border-dust bg-surface px-2 py-1 font-mono outline-none focus:border-accent2"
          />
        </label>
        <p className="text-[12px] text-stone">{t('pageSetupNote')}</p>
        <div className="flex gap-2">
          {props.current !== null && (
            <button type="button" onClick={() => props.onSave(null)} className="text-[12.5px] text-accent hover:underline">
              {t('pageSetupAuto')}
            </button>
          )}
          <button type="submit" className="ml-auto rounded-md bg-accent px-3 py-1 text-[12.5px] text-paper hover:opacity-90">
            {t('pageSetupSave')}
          </button>
        </div>
      </form>
    </FloatingPanel>
  );
}
