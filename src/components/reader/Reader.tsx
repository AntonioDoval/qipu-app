'use client';

// The reader (spec §6, build order 1): the PDF, highlights with keys 1–5 or the color dots,
// a click on a highlight to change it, Cmd/Ctrl+Z to undo, and the right panel
// (Info · Annotations · Search).
// On a phone: the page takes the screen, a bar at the foot has the tools (PhoneReaderBar), the panel
// comes up as a sheet, and the text can also be read as running text (PdfTextView).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { ConfirmDelete } from '@/components/ui/ConfirmDelete';
import { CanvasIcon, Highlighter, ChevronDown, MoreHorizontal, ChevronUp, Circle, Download, Eraser, Link2, Loader2, MessageSquare, Minus, MousePointer2, NoteIcon, Palette, PenTool, Plus, Search, Square, Star, TagIcon, TrashIcon, Type, X } from '@/components/ui/icons';
import { getData, isImageItem, itemComment, type Annotation, type ColorSlot, type Item } from '@/data';
import { blankPagePdf, imageAsPdf, imageSize } from '@/lib/images';
import { useLibrary } from '@/components/library/LibraryProvider';
import { ItemDetails } from '@/components/library/ItemDetails';
import { useFind } from '@/components/shell/useFind';
import { useShell } from '@/components/shell/ShellProvider';
import { PhoneItemBar } from '@/components/phone/DetailsButton';
import { usePhoneSubtitle } from '@/components/phone/subtitle';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { useNewNote } from '@/components/note/useNewNote';
import { useToast } from '@/components/ui/Toaster';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { bringText } from '@/lib/pdf/bringText';
import { isProcessed } from '@/lib/pdf/process';
import { foldText } from '@/lib/format';
import { citationFor, freeTitle, noteTitles, plainTitle, type NotePart } from '@/lib/noteFrom';
import { CANVAS_TYPE, canvasText } from '@/lib/canvas';
import { canvasFromHighlights } from '@/lib/fromList';
import { useCanvasFiles } from '@/components/canvas/useCanvasFiles';
import { useCitations } from '@/components/citation/CitationProvider';
import { copyRich } from '@/lib/clipboard';
import { tagLabel, toTagPath } from '@/lib/tags';
import { Popover } from '@/components/ui/Popover';
import { SearchPick } from '@/components/ui/SearchPick';
import { AnnotationPopover } from './AnnotationPopover';
import { FloatingPanel } from './FloatingPanel';
import { annotationTop, commentAt, continueHighlight, fragmentsOf, locatorForPages, printedPage, type Point, type Rect } from './geometry';
import { PaletteDialog } from './PaletteDialog';
import { exportAnnotations, noteAsComment } from './annotationExport';
import { PdfView, type NewDrawing, type PageInfo, type PdfHandle, type PendingHighlight, type SearchHit, type Tool } from './PdfView';
import { PdfTextView } from './PdfTextView';
import { PhoneReaderBar } from './PhoneReaderBar';
import { FirstTip } from '@/components/onboarding/FirstTip';
import { usePalette } from './usePalette';
import { annotationColor } from '@/lib/pdfColors';
import { linkPointsSomewhere, loadReadingPlace, saveReadingPlace } from '@/lib/readingPlace';
import { itemHref } from '@/lib/itemHref';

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
const KIND_ICONS: Record<Annotation['kind'], typeof Square> = { highlight: Highlighter, square: Square, circle: Circle, star: Star, ink: PenTool, comment: MessageSquare };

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


export function Reader({ item }: { item: Item }) {
  const t = useTranslations('reader');
  const tCommon = useTranslations('common');
  const tPhone = useTranslations('phone');
  const { narrow, setPanel } = useShell();
  const lib = useLibrary();
  const citations = useCitations();
  const { toast } = useToast();
  const { palette, save: savePalette } = usePalette();
  const colors = useMemo(() => palette.map((p) => p.color), [palette]);
  const pdf = useRef<PdfHandle>(null);
  const nav = useNavigation();
  const createNote = useNewNote();
  const canvasFiles = useCanvasFiles();
  /** One canvas at a time: a second click while the first is being made does nothing. */
  const makingCanvas = useRef(false);

  // An image (spec §11) is shown through a one-page PDF made in memory, the size of the image
  // (lib/images.ts): the same tools and annotations, in the image's own pixels. It has no text
  // and no pages, so no text search, no page numbers and no "p. N" places.
  const image = isImageItem(item);
  const [data, setData] = useState<Uint8Array | null>(null);
  /** An image's picture (drawn by the browser over its empty page) and the file, for the annotated download. */
  const [picture, setPicture] = useState<string | null>(null);
  const imageFile = useRef<Blob | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [pdfLabels, setPdfLabels] = useState<(string | null)[] | null>(null);
  const [pending, setPending] = useState<{ list: PendingHighlight[]; anchor: DOMRect } | null>(null);
  const [open, setOpen] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Info first, and shown on opening (a link to a highlight or a searched word opens their tab).
  const [tab, setTab] = useState<Tab>('info');
  // ⌘F: the search in the text; an image has none, so the search in its annotations.
  const searchInput = useFind(() => setTab(image ? 'annotations' : 'search'));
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
  /** Opened from a library search (?q=<word>&p=<page>): the page whose match to select once found. */
  const jumpTo = useRef<number | null>(null);
  /** True once the reader has gone to the remembered page (or the one a link asked for). */
  const placeRestored = useRef(false);
  const [hitIndex, setHitIndex] = useState(-1);
  const [searching, setSearching] = useState<{ done: number; total: number } | null>(null);
  const annotationTags = lib.annotationTags;
  const undo = useRef<UndoStep[]>([]);
  // Notes made from annotations: which annotations each note came from,
  // and annotations ticked in the list for the batch "Note".
  const [noteLinks, setNoteLinks] = useState<Map<string, string[]>>(new Map());
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  /** Two-click delete in the Annotations list: the id waiting for "Delete?" (or 'batch'). */
  // Highlights waiting for the two-step delete confirmation.
  const [askDelete, setAskDelete] = useState<Annotation[] | null>(null);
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
        .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || annotationTop(b) - annotationTop(a)),
    [lib.annotations, item.id],
  );

  // ── Load the PDF (from this browser's copy, or from Drive) ──
  useEffect(() => {
    let alive = true;
    void getData().markOpened(item.id).catch(() => undefined);
    if (!item.drive) return;
    getData()
      .readFile(item.drive)
      .then(async (blob) => {
        if (!image) {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (!alive) return;
          setData(bytes);
          // Read on another device: its text comes to this one, to search inside it (docs/browser-data-plan.md).
          if (BROWSER_LIBRARY && !isProcessed(item)) {
            const brought = await bringText(item, blob).catch(() => null);
            if (brought) lib.upsertItem(brought);
          }
          return;
        }
        // An image: an empty page of its size, with the picture drawn over it by the browser.
        const known = item.metadata.image as { width?: number; height?: number } | undefined;
        const size = known?.width && known?.height ? { width: known.width, height: known.height } : await imageSize(blob);
        if (!size) throw new Error(t('imageUnreadable'));
        const page = await blankPagePdf(size.width, size.height);
        if (!alive) return;
        imageFile.current = blob;
        setPicture(URL.createObjectURL(blob));
        setData(page);
      })
      .catch((e: unknown) => alive && setLoadError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [item.id, item.drive?.fileId]); // eslint-disable-line react-hooks/exhaustive-deps -- `image` and the name follow the file; the library may load again without it changing
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture)), [picture]);


  // Notes about this text (they mention it with [[…]]); some were made from its annotations.
  const readingNotes = lib.notesAbout(item.id);
  const noteIdsKey = readingNotes.map((n) => n.id).join(',');
  useEffect(() => {
    let alive = true;
    const ids = noteIdsKey ? noteIdsKey.split(',') : [];
    void Promise.all(ids.map(async (id) => [id, await getData().listNoteAnnotations(id)] as const))
      .then((pairs) => alive && setNoteLinks(new Map(pairs)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [noteIdsKey]);
  /** Notes attached to one highlight. */
  const notesOn = (annotationId: string) => readingNotes.filter((n) => noteLinks.get(n.id)?.includes(annotationId));

  /**
   * A new note from annotations (one, or several ticked): it starts with this text's citation,
   * then each one's text from its page with its citation, and opens in the note editor.
   */
  const newNote = async (annotationIds: string[]) => {
    const chosen = annotations.filter((a) => annotationIds.includes(a.id));
    const parts: NotePart[] = await Promise.all(
      chosen.map(async (a): Promise<NotePart> => {
        const base = { locator: a.locator, annotationId: a.id };
        if (a.kind === 'highlight') return { ...base, kind: 'quote', text: a.text ?? '' };
        if (a.kind === 'comment') return { ...base, kind: 'words', text: a.text ?? '' };
        const box = a.position && 'box' in a.position ? (a.position.box as Rect) : null;
        // Square, circle, star: the text inside it, if there is any. A pen stroke: just the citation.
        const inside = box && a.page ? await pdf.current?.textIn(a.page, box).catch(() => '') : '';
        return inside ? { ...base, kind: 'quote', text: inside } : { ...base, kind: 'cite', text: '' };
      }),
    );
    const pages = chosen.flatMap((a) => (a.kind === 'highlight' ? fragmentsOf(a).map((f) => f.page) : a.page ? [a.page] : []));
    setTicked(new Set());
    setOpen(null);
    await createNote({ item, locator: pages.length && !image ? locatorForPages(pages, (n) => labelOf(n)) : null, parts, annotationIds: chosen.map((a) => a.id) });
  };

  /**
   * A new canvas from ticked annotations: this text's card, and a highlight card for each, in
   * reading order (lib/fromList.ts, canvasFromHighlights). Named like a note made from them.
   */
  const newCanvas = async (annotationIds: string[]) => {
    if (makingCanvas.current) return;
    const chosen = annotations.filter((a) => annotationIds.includes(a.id));
    if (!chosen.length) return;
    makingCanvas.current = true;
    const pages = chosen.flatMap((a) => (a.kind === 'highlight' ? fragmentsOf(a).map((f) => f.page) : a.page ? [a.page] : []));
    const locator = pages.length && !image ? locatorForPages(pages, (n) => labelOf(n)) : null;
    const title = freeTitle(plainTitle(citationFor(item, locator)), noteTitles(lib.items));
    setTicked(new Set());
    setOpen(null);
    nav.start('creatingCanvas', title);
    try {
      const canvas = canvasFromHighlights(item, chosen, canvasFiles);
      // Its text (the cards' text) at once, so the text counts as cited right away.
      const made = await lib.track(getData().createItem({ kind: 'note', type: CANVAS_TYPE, title, body: canvasText(canvas, lib.itemById), metadata: { canvas } }));
      lib.upsertItem(made);
      void lib.reloadLinks().catch(() => undefined);
      nav.go(itemHref(made.id));
    } catch (e) {
      nav.stop();
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      makingCanvas.current = false;
    }
  };

  // ── On a phone: the page, or its words as running text ──
  const [textPage, setTextPage] = useState<number | null>(null);
  /** A finger is on the bar at the foot. */
  const barHeld = useRef(false);
  const canReadAsText = !image && item.hasTextLayer !== false;
  const textView = narrow && canReadAsText && textPage !== null && !!page;
  /** Back to the page itself, at `at` or where the text was. */
  const leaveTextView = (at: number | null = textPage) => {
    if (textPage === null) return;
    setTextPage(null);
    setPending(null);
    if (at) pdf.current?.scrollToPage(at);
  };
  const pageItems = useCallback(async (n: number) => (await pdf.current?.pageItems(n)) ?? [], []);
  const onTextPage = useCallback(
    (n: number) => {
      setTextPage(n);
      saveReadingPlace(item.id, n);
    },
    [item.id],
  );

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
          const want = jumpTo.current;
          if (want != null) {
            jumpTo.current = null;
            const n = list.findIndex((h) => h.page >= want);
            if (n >= 0 && list[n].page === want) {
              setHitIndex(n);
              void pdf.current?.selectHit(list[n], q).then(() => narrow && window.getSelection()?.removeAllRanges());
            } else pdf.current?.scrollToPage(want);
          }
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
    if (narrow) {
      setPanel(false);
      leaveTextView();
    }
    const n = (i + hits.length) % hits.length;
    setHitIndex(n);
    // On a phone the bar goes through the results: the word is marked, not selected.
    void pdf.current?.selectHit(hits[n], query).then(() => narrow && window.getSelection()?.removeAllRanges());
  };

  // ── Page numbers to cite: printed page, not PDF page ──
  const firstPage = typeof item.metadata.firstPage === 'number' ? item.metadata.firstPage : null;
  const labelOf = (n: number, pdfLabel: string | null = pdfLabels?.[n - 1] ?? null) =>
    printedPage({ page: n, pdfLabel, firstPage, pagesField: item.csl.page, pageCount: page?.pages ?? item.pageCount });

  /** "p. 3 of 20", or "p. 83 (3 of 20)" when the printed number is another. */
  const phonePlace = (label: string, at: number, pages: number) =>
    label === String(at) ? tPhone('pageOf', { page: label, pages }) : tPhone('pageAt', { page: label, at, pages });
  const shownPage = textView ? textPage : (page?.page ?? null);
  usePhoneSubtitle(
    page && shownPage && !image ? phonePlace(labelOf(shownPage, textView ? undefined : page.label), shownPage, page.pages) : null,
  );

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
        locator: image ? null : `p. ${labelOf(d.page)}`,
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
  /** On a phone, "Comment" with text selected: the comment goes at the end of that text. */
  const commentOnSelection = () => {
    const last = pending?.list.at(-1);
    const rect = last?.rects.at(-1);
    setPending(null);
    window.getSelection()?.removeAllRanges();
    if (last && rect) void placeComment({ page: last.page, at: [rect[2] + 2, rect[3] + 4], show: 'icon' });
  };

  const placeComment = async (c: { page: number; at: Point; show: 'text' | 'icon' }) => {
    try {
      const a = await getData().createAnnotation({
        itemId: item.id,
        kind: 'comment',
        color: drawSlot,
        page: c.page,
        position: { at: c.at, show: c.show },
        text: '',
        locator: image ? null : `p. ${labelOf(c.page)}`,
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
      const list = exportAnnotations(annotations, {
        palette,
        notesOn: (id) => notesOn(id).map(noteAsComment),
        ownTags: (id) => tagsOf(id).own,
      });
      // An image: a PDF of the picture (its own size) gets the marks.
      const pages = image && imageFile.current ? await imageAsPdf(imageFile.current, item.drive.fileName ?? item.title) : data.slice();
      const bytes = await annotatedPdf(pages, list, { author: profile?.fullName || 'Qipu', documentComment: itemComment(item) });
      const base = (item.drive.fileName ?? item.title).replace(/\.(pdf|jpe?g|png|webp)$/i, '');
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
    if (a.color === slot && !a.originalColor) return;
    const before = a.color;
    try {
      // Picking a Qipu color drops an original PDF color (undo brings it back).
      const original = a.originalColor;
      lib.upsertAnnotation(await getData().updateAnnotation(a.id, original ? { color: slot, originalColor: null } : { color: slot }));
      undo.current.push({
        run: async () => lib.upsertAnnotation(await getData().updateAnnotation(a.id, original ? { color: before, originalColor: original } : { color: before })),
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async (a: Annotation) => {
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
      await lib.track(getData().setAnnotationTags(a.id, paths));
      await lib.reloadTags();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  /** Several ticked highlights get one more tag (an existing one, or new from what was typed). */
  const tagMany = async (ids: string[], typed: string, close: () => void) => {
    const path = toTagPath(typed);
    if (!path) return;
    try {
      for (const id of ids) {
        const { own } = tagsOf(id);
        if (own.some((p) => p.toLowerCase() === path.toLowerCase())) continue;
        await lib.track(getData().setAnnotationTags(id, [...own, path]));
      }
      await lib.reloadTags();
      close();
      toast(t('taggedMany', { tag: tagLabel(path), count: ids.length }));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const copy = async (a: Pick<Annotation, 'kind' | 'text' | 'locator'>) => {
    const c = citations.cite(item, a.locator);
    const words = a.text ?? '';
    const quoted = (s: string) => (a.kind === 'comment' ? s : `“${s}”`);
    const text = `${quoted(words)} (${c.text})`;
    const html = `${quoted(words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))} (${c.html})`;
    try {
      await copyRich(text, html);
      toast(t('copied'));
    } catch {
      toast(text);
    }
  };

  /** On a phone: the selected text with its citation, without making a highlight. */
  const copySelection = async () => {
    if (!pending) return;
    const words = pending.list.map((p) => p.text).join(' ');
    const locator = locatorForPages(pending.list.map((p) => p.page), (n) => labelOf(n)) || null;
    setPending(null);
    window.getSelection()?.removeAllRanges();
    await copy({ kind: 'highlight', text: words, locator });
  };

  /** Text was selected, on the page or in the phone's Text view (null: no longer). */
  const onSelection = (list: PendingHighlight[] | null, anchor: DOMRect | null) => {
    // A finger on the phone's bar may drop the selection before its button acts.
    if (!list && barHeld.current) return;
    setPending(list && anchor ? { list, anchor } : null);
  };

  /** A click on an annotation opens its card. */
  const openMark = (id: string, anchor: DOMRect) => {
    if (open && open.id !== id) dropIfEmpty(open.id);
    setFresh(null);
    setSelectedId(id);
    setOpen({ id, anchor });
  };

  const select = (a: Annotation) => {
    if (narrow) leaveTextView(null);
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
      // Not when it closed a window opened over the page.
      if (e.key === 'Escape' && !e.defaultPrevented) {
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
    const own = rows.map((r) => tagPath.get(r.tagId)).filter((p): p is string => !!p);
    return { own };
  };
  const openAnnotation = open ? annotations.find((a) => a.id === open.id) : undefined;
  const annWords = foldText(annQuery).split(/\s+/).filter(Boolean);
  const shown = annotations.filter((a) => {
    if (filter && a.color !== filter) return false;
    if (!annWords.length) return true;
    const { own } = tagsOf(a.id);
    const hay = foldText(
      [a.text, a.kind !== 'highlight' && a.kind !== 'comment' && t(`kind_${a.kind}`), a.locator, ...own.map(tagLabel), palette[a.color - 1]?.name]
        .filter(Boolean)
        .join(' '),
    );
    return annWords.every((w) => hay.includes(w));
  });

  // On a phone, the bar's buttons open the sheet at their tab.
  const openSheet = (at: Tab) => {
    setTab(at);
    setPanel(true);
  };
  const closeSheet = () => {
    setPanel(false);
    if (tab !== 'search' || hitIndex < 0) stopSearch();
  };
  const stopSearch = () => {
    setTab('info');
    setQuery('');
  };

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

  // A button on the bar over the list of annotations (grey until one is ticked).
  const tickIcon = 'flex h-6 w-6 max-md:size-11 items-center justify-center rounded hover:bg-sand disabled:cursor-default disabled:text-stone disabled:hover:bg-transparent';
  const panel = (
    <div className="flex flex-col gap-4">
      {/* Tabs (and, in Annotations, search, color filters and actions) stay at the top while the panel scrolls */}
      <div className="sticky -top-5 z-10 -mx-1 -mb-1 -mt-5 flex flex-col gap-2 bg-paper px-1 pb-1 pt-5">
        <div role="tablist" className="flex gap-0.5 rounded-md bg-sand p-0.5">
          {tabButton('info', t('tabInfo'))}
          {tabButton('annotations', t('tabAnnotations'), annotations.length)}
          {!image && tabButton('search', t('tabSearch'))}
        </div>
        {tab === 'annotations' && (
          <div className="mt-2 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2 focus-within:border-accent2">
              <Search size={13} className="shrink-0 text-stone" />
              <input
                ref={image ? searchInput : undefined}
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
                    className="font-body flex items-center gap-1 rounded-full border border-dust px-1.5 py-0.5 text-[11.5px] text-sage aria-pressed:border-accent2 aria-pressed:text-ink"
                  >
                    <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
                    {p.name ? <span className="max-w-[80px] truncate">{p.name}</span> : null}
                    <span className="font-mono">{n}</span>
                  </button>
                );
              })}
            </div>
            {/* Actions on the ticked annotations: always here, greyed out until one is ticked */}
            <div className="flex flex-wrap items-center gap-x-1 gap-y-1 rounded-md bg-soft px-2 py-1 text-[12.5px]">
              {/* Tick all the annotations shown (after search and color filter), or untick everything */}
              <input
                type="checkbox"
                checked={shown.length > 0 && shown.every((a) => ticked.has(a.id))}
                ref={(el) => {
                  if (el) el.indeterminate = ticked.size > 0 && !shown.every((a) => ticked.has(a.id));
                }}
                disabled={!shown.length}
                onChange={() => setTicked(ticked.size ? new Set() : new Set(shown.map((a) => a.id)))}
                aria-label={ticked.size ? t('clearTicks') : t('tickAll')}
                title={ticked.size ? t('clearTicks') : t('tickAll')}
                className="accent-accent"
              />
              {/* Create (a note or a canvas from them), Add tag, Delete: icons, named on hover */}
              <Popover
                disabled={!ticked.size}
                title={t('create')}
                buttonLabel={t('create')}
                button={() => <NoteIcon size={14} />}
                buttonClassName={`${tickIcon} text-accent`}
                panelClassName="w-72 p-1.5"
              >
                {(close) => (
                  <div role="menu" className="flex flex-col">
                    {(
                      [
                        { icon: <NoteIcon size={15} className="text-kind-note" />, label: t('noteOnThese'), hint: t('noteOnTheseFull', { count: ticked.size }), run: () => void newNote([...ticked]) },
                        { icon: <CanvasIcon size={15} className="text-kind-note" />, label: t('canvasOnThese'), hint: t('canvasOnTheseFull', { count: ticked.size }), run: () => void newCanvas([...ticked]) },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          c.run();
                        }}
                        className="flex items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-softer"
                      >
                        <span className="mt-0.5">{c.icon}</span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate">{c.label}</span>
                          <span className="font-body text-[11.5px] text-stone">{c.hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </Popover>
              <Popover
                disabled={!ticked.size}
                title={t('addTag')}
                buttonLabel={t('addTag')}
                button={() => <TagIcon size={14} />}
                buttonClassName={`${tickIcon} text-accent`}
                panelClassName="w-60"
              >
                {(close) => (
                  <SearchPick
                    options={lib.tags.map((tg) => ({ id: tg.path, label: tagLabel(tg.path) })).sort((x, y) => x.label.localeCompare(y.label))}
                    placeholder={t('tagSearch')}
                    createLabel={(x) => t('createTag', { tag: tagLabel(toTagPath(x) ?? x) })}
                    emptyLabel={t('noTagsYet')}
                    icon={<TagIcon size={13} />}
                    onPick={(o) => void tagMany([...ticked], o.id, close)}
                    onCreate={(x) => void tagMany([...ticked], x, close)}
                  />
                )}
              </Popover>
              <button
                type="button"
                disabled={!ticked.size}
                onClick={() => setAskDelete(annotations.filter((a) => ticked.has(a.id)))}
                title={t('delete')}
                aria-label={t('delete')}
                className={`${tickIcon} text-danger`}
              >
                <TrashIcon size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {tab === 'info' && <ItemDetails item={item} inTrash={false} showOpen={false} />}

      {tab === 'annotations' && (
        <div className="flex flex-col gap-2">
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
                        setTicked((set) => {
                          const next = new Set(set);
                          if (next.has(a.id)) next.delete(a.id);
                          else next.add(a.id);
                          return next;
                        });
                      }}
                      aria-label={t('tick', { text: (a.text ?? '').slice(0, 40) })}
                      className={`mt-2 accent-accent ${ticked.size ? '' : 'opacity-0 touch:opacity-100 focus:opacity-100 group-hover/ann:opacity-100'}`}
                    />
                    <div
                      aria-current={a.id === selectedId || undefined}
                      className="flex min-w-0 flex-1 gap-2 rounded-md border border-transparent p-1.5 hover:bg-softer aria-[current]:border-dust aria-[current]:bg-softer"
                    >
                      <span className="w-1 shrink-0 rounded-full" style={{ background: annotationColor(a, colors) }} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            select(a);
                            if (narrow) closeSheet();
                          }}
                          className={`font-body pr-5 max-md:pr-9 text-left text-[12.5px] ${expanded.has(a.id) ? 'whitespace-pre-line' : 'line-clamp-4'}`}
                        >
                          {a.kind === 'highlight' ? (
                            a.text
                          ) : a.kind === 'comment' ? (
                            <span className="flex items-start gap-1.5">
                              <MessageSquare size={13} className="mt-0.5 shrink-0" style={{ color: annotationColor(a, colors) }} />
                              <span className={a.text?.trim() ? '' : 'italic text-stone'}>{a.text?.trim() ? a.text : t('emptyComment')}</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 italic text-sage">
                              {(() => {
                                const Icon = KIND_ICONS[a.kind];
                                return <Icon size={13} style={{ color: annotationColor(a, colors) }} />;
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
                              <NoteIcon size={10} /> {notesOn(a.id).length}
                            </span>
                          )}
                          {(a.text?.length ?? 0) > LONG_QUOTE && (
                            <button
                              type="button"
                              onClick={() => setExpanded((set) => toggleIn(set, a.id))}
                              aria-expanded={expanded.has(a.id)}
                              className="ml-auto flex items-center gap-0.5 text-[11.5px] text-accent hover:underline"
                            >
                              {expanded.has(a.id) ? t('showLess') : t('showMore')}
                              <ChevronDown size={12} className={expanded.has(a.id) ? 'rotate-180' : ''} />
                            </button>
                          )}
                        </span>
                      </span>
                    </div>
                    {/* ⋯ opens the same card as clicking the annotation in the text */}
                    <button
                      type="button"
                      // Its own card is open: keep the card's click-outside (also on document) from closing it first.
                      onMouseDown={(e) => open?.id === a.id && e.nativeEvent.stopImmediatePropagation()}
                      onClick={(e) => {
                        if (open?.id === a.id) return closeOpen();
                        const anchor = e.currentTarget.getBoundingClientRect();
                        select(a);
                        setOpen({ id: a.id, anchor });
                      }}
                      aria-label={t('annotationMenu', { text: (a.text ?? '').slice(0, 40) })}
                      title={t('annotationMenuShort')}
                      aria-expanded={open?.id === a.id}
                      className="absolute right-1 top-1 rounded p-0.5 text-stone opacity-0 touch:opacity-100 hover:bg-sand hover:text-ink focus:opacity-100 group-hover/ann:opacity-100 aria-expanded:bg-sand aria-expanded:text-ink aria-expanded:opacity-100"
                    >
                      <MoreHorizontal size={15} />
                    </button>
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
              ref={searchInput}
              autoFocus={narrow}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (narrow) e.currentTarget.blur(); // the keyboard goes, the list shows
                  else goToHit(e.shiftKey ? hitIndex - 1 : hitIndex + 1);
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
                    className="font-body mb-1 w-full rounded-md border-l-2 border-dust px-2 py-1.5 text-left text-[12.5px] leading-snug text-sage hover:bg-softer aria-[current]:border-accent2 aria-[current]:bg-soft aria-[current]:text-ink"
                  >
                    …{h.before}
                    <mark className="rounded-sm bg-soft px-0.5 text-ink">{h.match}</mark>
                    {h.after}…
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[12px] text-stone">{narrow ? tPhone('searchHint') : t('searchHint')}</p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <ViewWithPanel
      panelLabel={t('panel')}
      panel={panel}
      sheetTall
      onSheetClose={closeSheet}
      sheetFooter={
        tab === 'annotations' && shown.length > 0 ? (
          <button
            type="button"
            onClick={() => void newNote(ticked.size ? [...ticked] : shown.map((a) => a.id))}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[16px] text-paper"
          >
            <NoteIcon size={18} /> {tPhone('noteFrom', { count: ticked.size || shown.length })}
          </button>
        ) : undefined
      }
    >
      {/* Toolbar (on a phone, the bar at the foot) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-dust px-4 py-1.5 text-[12.5px] max-md:hidden">
        <button
          type="button"
          disabled={!page}
          hidden={image}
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
              <Icon size={14} />
            </button>
          ))}
        </span>
        <span data-tour="colors" className="ml-auto flex items-center gap-1.5">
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

      {/* The first PDF: how to highlight. Only once its pages are there, with text to select. */}
      <FirstTip tip="reader" hidden={textView || image || !page || item.hasTextLayer === false || !!pending || !!open} />

      {/* The document */}
      <div className="relative flex-1 md:min-h-[60vh]">
        {!item.drive ? (
          <p className="p-8 text-center text-[14px] text-sage">{t('noPdf')}</p>
        ) : loadError ? (
          <p role="alert" className="p-8 text-center text-[14px] text-danger">
            {t('loadError', { error: loadError })}
          </p>
        ) : !data ? (
          <p className="flex items-center justify-center gap-2 p-8 text-[14px] text-sage">
            <Loader2 size={16} className="animate-spin" /> {t(image ? 'loadingImage' : 'loading')}
          </p>
        ) : (
          <PdfView
            ref={pdf}
            data={data}
            picture={picture}
            annotations={annotations}
            colors={colors}
            selectedId={selectedId}
            search={tab === 'search' && query.trim().length >= 2 ? { query, current: hits?.[hitIndex] ? { page: hits[hitIndex].page, k: hits[hitIndex].k } : null } : null}
            onReady={(info) => {
              setPage(info);
              setPdfLabels(info.labels ?? null);
              // Opened from a quote in a note (?a=<annotation>): go to that passage and select it.
              const params = new URLSearchParams(window.location.search);
              const focus = params.get('a');
              const target = focus ? annotations.find((x) => x.id === focus) : undefined;
              if (target) {
                // (On a phone the page is what shows; ⓘ goes on opening Info.)
                if (!narrow) setTab('annotations');
                setSelectedId(target.id);
                setTimeout(() => pdf.current?.scrollToAnnotation(target), 50);
              }
              // Opened from a passage in a library search: search the word and select it on that page.
              const word = params.get('q');
              const at = Number(params.get('p'));
              if (!target && word && word.trim().length >= 2) {
                jumpTo.current = Number.isInteger(at) && at > 0 ? at : 1;
                setTab('search');
                setQuery(word);
              }
              // Opened from a citation in a note (?p=81): the page printed as 81, else the 81st.
              if (!target && !word && Number.isInteger(at) && at > 0) {
                const printed = info.labels?.indexOf(String(at)) ?? -1;
                const index = printed >= 0 ? printed + 1 : at;
                setTimeout(() => pdf.current?.scrollToPage(index), 50);
              }
              // Otherwise, back to the page the person was on the last time, on this device.
              const last = linkPointsSomewhere(window.location.search) ? null : loadReadingPlace(item.id);
              setTimeout(() => {
                if (last && Number.isInteger(last) && last > 1 && last <= info.pages) pdf.current?.scrollToPage(last);
                placeRestored.current = true;
              }, 50);
            }}
            onPage={(info) => {
              setPage(info);
              // Remembered only once the reader has opened where it should, so the first page
              // shown while loading doesn't replace the remembered one.
              if (placeRestored.current) saveReadingPlace(item.id, info.page);
            }}
            // (While the Text view covers the page, the selection is the Text view's to tell.)
            onSelection={(list, anchor) => !textView && onSelection(list, anchor)}
            onAnnotationClick={openMark}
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
        {textView && (
          <PdfTextView
            start={textPage}
            pages={page.pages}
            items={pageItems}
            label={(n) => labelOf(n)}
            onPage={onTextPage}
            annotations={annotations}
            colors={colors}
            selectedId={selectedId}
            onSelection={(list, anchor) => onSelection(list?.map((p) => ({ ...p, pageLabel: pdfLabels?.[p.page - 1] ?? null })) ?? null, anchor)}
            onAnnotationClick={openMark}
          />
        )}
        {continuing && (
          <p className="absolute left-1/2 top-3 z-10 flex max-md:w-max max-md:max-w-[94%] max-md:py-2 -translate-x-1/2 items-center gap-2 rounded-full bg-accent px-3 py-1 text-[12.5px] text-paper shadow">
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

      {narrow && !(item.drive && data && !loadError) && <PhoneItemBar />}
      {narrow && item.drive && data && !loadError && (
        <PhoneReaderBar
          onHeld={(held) => {
            barHeld.current = held;
          }}
          mode={
            tool === 'comment' ? 'place' : pending && !open ? (continuing ? 'continue' : 'selected') : tab === 'search' && hitIndex >= 0 && hits?.length ? 'found' : 'read'
          }
          view={textView ? 'text' : 'page'}
          onView={canReadAsText && page ? (v) => (v === 'page' ? leaveTextView() : setTextPage(textPage ?? page.page)) : null}
          onSearch={image ? null : () => openSheet('search')}
          onComment={() => {
            leaveTextView();
            setTool('comment');
          }}
          onAnnotations={() => openSheet('annotations')}
          onDetails={() => openSheet('info')}
          annotationCount={annotations.length}
          palette={palette}
          onColor={(slot) => void create(slot)}
          onCopy={() => void copySelection()}
          onCommentHere={commentOnSelection}
          onContinue={() => continuing && void appendTo(continuing)}
          found={hits?.length ? { at: hitIndex + 1, total: hits.length } : null}
          onFound={(step) => goToHit(hitIndex + step)}
          onFoundList={() => openSheet('search')}
          onCancel={() => {
            if (tool === 'comment') return setTool('select');
            if (pending) {
              setPending(null);
              setContinuing(null);
              window.getSelection()?.removeAllRanges();
              return;
            }
            stopSearch();
          }}
        />
      )}

      {/* Continuing a highlight: add the selected text to it */}
      {continuing && pending && !open && !narrow && (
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
      {pending && !open && !continuing && !narrow && (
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
          ownTags={tagsOf(openAnnotation.id).own}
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
            nav.go(itemHref(id));
          }}
          onDelete={() => setAskDelete([openAnnotation])}
          onClose={closeOpen}
        />
      )}

      {askDelete && (
        <ConfirmDelete
          title={t('deleteTitle', { count: askDelete.length })}
          action={t('delete')}
          once
          onConfirm={() => (askDelete.length === 1 ? remove(askDelete[0]!) : removeMany(askDelete.map((x) => x.id)))}
          onClose={() => setAskDelete(null)}
        >
          {askDelete.length === 1 && askDelete[0]!.text && (
            <p className="line-clamp-3 border-l-2 border-dust pl-3 text-[13.5px] italic">{askDelete[0]!.text}</p>
          )}
          <p className="text-[13.5px]">{t('deleteWhat', { count: askDelete.length })}</p>
        </ConfirmDelete>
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
