'use client';

// The note editor (spec §8): title, a formatting bar (same place and shape as the reader's
// annotation bar) and the text, written in Markdown with live preview (like Obsidian). Typing
// [[, @ or # opens a picker for links, citations and tags. Saved automatically. The right panel shows what the
// note's details (what it mentions and was made from right below the title), and a search inside it.
// On a phone the formatting bar is at the foot (PhoneNoteBar) and the header says whether it is saved.
// Two notes never share a title: a taken title is not saved, and leaving the title adds "(1)".

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useLocale, useTranslations } from 'next-intl';
import { AtSign, Bold, CheckCitationsIcon, ChevronDown, ChevronUp, Hash, Heading1, Heading2, Heading3, Italic, Link2, List, ListOrdered, Loader2, Search, TextQuote, X } from '@/components/ui/icons';
import type { EditorView } from '@codemirror/view';
import { useCitations } from '@/components/citation/CitationProvider';
import { ItemDetails } from '@/components/library/ItemDetails';
import { ButtonCard, InfoSection, ItemCard, ShortList } from '@/components/library/infoParts';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { usePalette } from '@/components/reader/usePalette';
import { useFind } from '@/components/shell/useFind';
import { useShell } from '@/components/shell/ShellProvider';
import { usePhoneSubtitle } from '@/components/phone/subtitle';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { useTagColor } from '@/components/tags/TagBadge';
import { useToast } from '@/components/ui/Toaster';
import { useUploads } from '@/components/upload/UploadProvider';
import { ConflictError, getData, type Item } from '@/data';
import { useOpenView, whenSaved } from '@/lib/libraryChanged';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { mergeTyped } from '@/lib/mergeText';
import { readableOn } from '@/lib/color';
import { foldText, timeAgo } from '@/lib/format';
import { citationFor, freeTitle, linkableTitle, noteTitles } from '@/lib/noteFrom';
import { citedKeys, parseCitations, type CiteCluster, type CiteItem } from '@/lib/pandocCite';
import { findMatches } from '@/lib/textSearch';
import { imageFileName, imageMarkdown } from '@/lib/noteImages';
import { CitationCard } from './CitationCard';
import { NoteCitationsDialog } from './NoteCitationsDialog';
import { citationPreview } from './editor/citationPreview';
import { citationEdit, citeMatches, citeOpen, fullCitationEdit, quoteEdit } from './editor/cite';
import { setHeading, startCite, startLink, startTag, toggleLines, toggleWrap, type Trigger } from './editor/commands';
import { MarkdownEditor, type EditorHandle, type OpenTarget, type PickerKeys } from './editor/MarkdownEditor';
import { FirstTip } from '@/components/onboarding/FirstTip';
import { useOnboarding } from '@/components/onboarding/OnboardingProvider';
import { citeOptions, NotePicker, pickerOptions, type PickerOption } from './editor/NotePicker';
import { NoteProperties } from './NoteProperties';
import { OtherVersionNotice } from './OtherVersionNotice';
import { PhoneNoteBar } from './PhoneNoteBar';
import { annotationColor } from '@/lib/pdfColors';
import { itemHref } from '@/lib/itemHref';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'error';
const AUTOSAVE_MS = 800;

export function NoteEditor({ id }: { id: string }) {
  const t = useTranslations('note');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { markDone } = useOnboarding();
  const nav = useNavigation();
  const { narrow, setPanel } = useShell();
  const { toast } = useToast();
  const uploads = useUploads();
  const tagColor = useTagColor();
  const { palette } = usePalette();
  const citations = useCitations();
  const editor = useRef<EditorHandle>(null);
  const titleInput = useRef<HTMLTextAreaElement>(null);

  const [note, setNote] = useState<Item | null>(null);
  const [missing, setMissing] = useState(false);
  const [title, setTitle] = useState('');
  /** The text as loaded from the database; a new load starts the editor again with it. */
  const [loaded, setLoaded] = useState({ body: '', count: 0 });
  /** The text as typed (for the search tab). */
  const [body, setBody] = useState('');
  const [tab, setTab] = useState<'info' | 'search'>('info');
  const [query, setQuery] = useState('');
  const [hitIndex, setHitIndex] = useState(0);
  const searchInput = useFind(() => setTab('search'));
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [now, setNow] = useState(() => new Date());

  // What the database has (to know whether there is something to save), and its revision.
  const saved = useRef({ title: '', body: '', revision: 0 });
  // The text as typed, readable from timers and when leaving (updated on every keystroke).
  const latest = useRef({ title: '', body: '' });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = async () => {
    const item = await getData().getItem(id);
    if (!item || item.kind !== 'note' || item.deletedAt) {
      setMissing(true);
      return;
    }
    saved.current = { title: item.title, body: item.body ?? '', revision: item.revision };
    latest.current = { title: item.title, body: item.body ?? '' };
    setNote(item);
    setTitle(item.title);
    setLoaded((l) => ({ body: item.body ?? '', count: l.count + 1 }));
    setBody(item.body ?? '');
    setSaveState('saved');
  };

  useEffect(() => {
    // Load the note when it opens, and remember it as recently opened.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes after the data arrives
    void load();
    void getData().markOpened(id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per note (the page gives each note its own editor)
  }, [id]);

  /** Save a moment after typing stops. */
  const schedule = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow.current(), AUTOSAVE_MS);
  };
  /** Saves what is typed; one save at a time (another one follows if typing went on meanwhile). */
  const saving = useRef(false);
  const refreshNow = useRef<() => Promise<void>>(async () => undefined);
  const save = async (): Promise<void> => {
    const { title: tNow, body: bNow } = latest.current;
    if (saving.current || (tNow === saved.current.title && bNow === saved.current.body)) return;
    saving.current = true;
    setSaveState('saving');
    try {
      const result = await getData().saveNote(id, { title: tNow, body: bNow }, saved.current.revision);
      saved.current = { title: tNow, body: bNow, revision: result.revision };
      setNote(result);
      lib.upsertItem(result);
      void lib.reloadTags().catch(() => undefined);
      void lib.reloadLinks().catch(() => undefined);
      const changedSince = latest.current.title !== tNow || latest.current.body !== bNow;
      setSaveState(changedSince ? 'unsaved' : 'saved');
      saving.current = false;
      // Typed more while saving: save again shortly.
      if (changedSince) schedule();
    } catch (e) {
      saving.current = false;
      if (BROWSER_LIBRARY && e instanceof ConflictError) return refreshNow.current();
      setSaveState(e instanceof ConflictError ? 'conflict' : 'error');
    }
  };
  // The latest `save`, for timers and for leaving the page.
  const saveNow = useRef<() => Promise<void>>(async () => undefined);
  useEffect(() => {
    saveNow.current = save;
  });

  // ── Another device's changes, or another tab's (browser library) ──
  /** The note as it is now in the database, with what was typed here since the last save on top of it. */
  const refresh = async (): Promise<void> => {
    await whenSaved(saving);
    const item = await getData().getItem(id);
    if (saving.current) return; // that save finds out by itself
    const [base, mine] = [saved.current, latest.current];
    if (!item || item.kind !== 'note' || item.deletedAt) return setMissing(true);
    if (!base.revision || item.revision === base.revision) return;
    const theirs = { title: item.title, body: item.body ?? '' };
    const next = { title: mine.title === base.title ? theirs.title : mine.title, body: mergeTyped(base.body, mine.body, theirs.body) };
    saved.current = { ...theirs, revision: item.revision };
    latest.current = next;
    setNote(item);
    setTitle(next.title);
    setBody(next.body);
    editor.current?.update(next.body);
    const typed = next.title !== theirs.title || next.body !== theirs.body;
    setSaveState(typed ? 'unsaved' : 'saved');
    if (typed) schedule();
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

  // ── The title: never the same as another note's ──
  const otherTitles = useMemo(() => noteTitles(lib.items, id), [lib.items, id]);
  const clash = (value: string) => !!value.trim() && freeTitle(value, otherTitles) !== value.trim();
  const titleTaken = clash(title);
  const typeTitle = (value: string) => {
    const one = value.replace(/\s*\n\s*/g, ' ');
    setTitle(one);
    // A taken title is not saved; the note keeps its last free one until the title is left.
    if (!clash(one)) changed({ title: one });
  };
  const leaveTitle = () => {
    if (!titleTaken) return;
    const free = freeTitle(title, otherTitles);
    setTitle(free);
    changed({ title: free });
  };

  const changed = (next: Partial<{ title: string; body: string }>) => {
    latest.current = { ...latest.current, ...next };
    if (saveState === 'conflict') return;
    setSaveState('unsaved');
    schedule();
  };

  // Leaving the note: save what is left, then refresh tags and links in the library.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const { title: tNow, body: bNow } = latest.current;
      if (tNow !== saved.current.title || bNow !== saved.current.body) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      clearTimeout(timer.current);
      void saveNow.current().finally(() => void lib.reload());
    };
    // Only on mount/unmount: `save` and `lib` read the latest values through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A note made a moment ago opens ready to write: an empty one with its title selected,
  // one made from an item or annotations with the cursor at the end of its text.
  const readied = useRef(false);
  useEffect(() => {
    if (!note || !loaded.count || readied.current || Date.now() - new Date(note.createdAt).getTime() > 15_000) return;
    const timer = setTimeout(() => {
      readied.current = true;
      if (!loaded.body.trim()) titleInput.current?.select();
      else editor.current?.focusEnd();
    }, 60);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the note first loads
  }, [loaded.count]);

  // Mark the search matches in the text, and bring the current one into view.
  const matchKey = tab === 'search' && query.trim().length >= 2 ? `${query}\u0000${hitIndex}` : '';
  useEffect(() => {
    const found = matchKey ? findMatches(latest.current.body, query) : [];
    editor.current?.showMatches(
      found.map((m) => ({ from: m.from, to: m.to })),
      found.length ? Math.min(hitIndex, found.length - 1) : -1,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the query and the chosen match, not every keystroke
  }, [matchKey, loaded.count]);

  // Keep "Saved 2 minutes ago" current.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  // ── What the text shows: tag colors, links that exist or not ──
  const titles = useMemo(() => new Set(lib.items.filter((i) => !i.deletedAt).map((i) => foldText(i.title))), [lib.items]);
  const citeClusters = citations.clusters;
  // Pictures of the images the note shows: read from the library's image files, once each.
  const pictures = useRef(new Map<string, Promise<string | null>>());
  useEffect(() => {
    const held = pictures.current;
    return () => {
      for (const p of held.values()) void p.then((url) => url && URL.revokeObjectURL(url));
    };
  }, []);
  const imageSrc = useCallback(
    (destination: string): Promise<string | null> => {
      const name = imageFileName(destination);
      const item = name ? lib.items.find((i) => i.contentSource === 'drive_image' && i.drive?.fileName === name && !i.deletedAt) : undefined;
      if (!item?.drive) return Promise.resolve(null);
      const key = item.drive.fileId;
      let found = pictures.current.get(key);
      if (!found) {
        found = getData()
          .readFile(item.drive)
          .then((blob) => URL.createObjectURL(blob))
          .catch(() => null);
        pictures.current.set(key, found);
      }
      return found;
    },
    [lib.items],
  );

  const preview = useMemo(
    () => ({
      tagStyle: (path: string) => {
        const color = tagColor(path);
        return color ? { background: color, color: readableOn(color) } : null;
      },
      linkExists: (title: string) => titles.has(foldText(title)),
      citation: citationPreview(lib.items, citeClusters),
      image: (destination: string) => imageSrc(destination),
    }),
    [tagColor, titles, lib.items, citeClusters, imageSrc],
  );

  // ── Clicking a link, a passage, a tag ──
  const open = async (target: OpenTarget) => {
    if (target.kind === 'cite') {
      const cluster = parseCitations(latest.current.body).find((c) => c.from === target.pos);
      if (cluster) setCard({ cluster, anchor: new DOMRect(target.at.left, target.at.top, 0, target.at.bottom - target.at.top) });
    } else if (target.kind === 'external') {
      window.open(target.href, '_blank', 'noopener,noreferrer');
    } else if (target.kind === 'tag') {
      ui.setTag(target.path);
      nav.go('/library');
    } else if (target.kind === 'passage') {
      const a = lib.annotations.find((x) => x.id === target.annotationId);
      if (a) nav.go(itemHref(a.itemId, { annotation: a.id }));
      else toast(t('passageMissing'));
    } else {
      const found = lib.items.find((i) => !i.deletedAt && foldText(i.title) === foldText(target.title));
      if (found) return nav.go(itemHref(found.id));
      // A link to a note that does not exist yet creates it.
      nav.start('creatingNote', target.title);
      try {
        const created = await getData().createItem({ kind: 'note', type: 'note', title: target.title, body: '' });
        lib.upsertItem(created);
        nav.go(itemHref(created.id));
      } catch (e) {
        nav.stop();
        toast(e instanceof Error ? e.message : String(e));
      }
    }
  };

  // ── A citation's card ──
  const [card, setCard] = useState<{ cluster: CiteCluster; anchor: DOMRect } | null>(null);
  const cardItems = useMemo(
    () => card?.cluster.items.map((c) => lib.items.find((i) => !i.deletedAt && i.citekey === c.key) ?? null) ?? [],
    [card, lib.items],
  );

  /** Open the cited text where the note quotes it: its highlight, else the page. */
  const openCited = async (item: Item, part: CiteItem) => {
    const linked = await getData()
      .listNoteAnnotations(id)
      .catch(() => [] as string[]);
    const same = (a: string | null) => (a ?? '').replace(/\s+/g, '').toLowerCase() === part.suffix.replace(/\s+/g, '').toLowerCase();
    const mine = lib.annotations.filter((a) => a.itemId === item.id && !a.deletedAt);
    // The highlight this note quotes at that place, else any highlight of the text at that place.
    const quoted =
      mine.find((a) => linked.includes(a.id) && same(a.locator)) ?? (part.suffix ? mine.find((a) => same(a.locator)) : undefined);
    if (quoted) return nav.go(itemHref(item.id, { annotation: quoted.id }));
    const page = /\d+/.exec(part.suffix)?.[0];
    nav.go(page && /^(p|pp|pág|págs)?\.?\s*\d/i.test(part.suffix) ? itemHref(item.id, { page: page }) : itemHref(item.id));
  };

  /** "Check citations": the text it reads, while the dialog is open. */
  const [checking, setChecking] = useState<string | null>(null);

  // ── The [[link]] / @citation / #tag picker ──
  const [trigger, setTrigger] = useState<{ trigger: Trigger; at: { left: number; top: number; bottom: number } } | null>(null);
  const [active, setActive] = useState(0);
  /** Escape closes the picker until a new [[, @ or # is typed. */
  const [dismissed, setDismissed] = useState<number | null>(null);
  const tagPaths = useMemo(() => lib.tags.map((tg) => tg.path), [lib.tags]);
  const citekeys = useMemo(() => new Set(lib.items.map((i) => i.citekey).filter((k): k is string => !!k)), [lib.items]);
  const cited = useMemo(
    () => (trigger?.trigger.kind === 'cite' ? citeMatches(trigger.trigger.query, lib.items, lib.annotations, id) : null),
    [trigger, lib.items, lib.annotations, id],
  );
  const options = useMemo(
    () =>
      !trigger ? [] : cited ? citeOptions(cited) : pickerOptions(trigger.trigger.kind as 'link' | 'tag', trigger.trigger.query, lib.items, tagPaths, id),
    [trigger, cited, lib.items, tagPaths, id],
  );
  const pickerOpen =
    !!trigger && dismissed !== trigger.trigger.from && (!cited || citeOpen(trigger.trigger.query, cited, citekeys));
  const paletteColors = palette.map((p) => p.color);

  const choose = async (o: PickerOption, citationOnly = false) => {
    if (!trigger) return;
    const { from, to } = trigger.trigger;
    if (o.kind === 'ref' || o.kind === 'highlight') {
      const body = latest.current.body;
      const lineStart = body.lastIndexOf('\n', from - 1) + 1;
      const at = { from, to, line: body.slice(lineStart, from), lineStart };
      const key = o.item.citekey!;
      // A reference: Enter cites it, Shift+Enter writes its full reference.
      const edit =
        o.kind === 'ref'
          ? citationOnly
            ? fullCitationEdit(at, key)
            : citationEdit(at, key, null)
          : citationOnly
            ? citationEdit(at, key, o.annotation.locator)
            : quoteEdit(at, o.annotation.text ?? '', key, o.annotation.locator);
      editor.current?.replace(edit.from, edit.to, edit.insert, edit.cursor);
      markDone('cite');
      // The note keeps the highlight it cites, so the citation can open the text right there.
      if (o.kind === 'highlight') void getData().attachNoteToAnnotations(id, [o.annotation.id]).catch(() => undefined);
      return;
    }
    if (o.kind === 'item') return editor.current?.replace(from, to, `[[${linkableTitle(o.item.title)}]]`);
    if (o.kind === 'newNote') {
      try {
        const created = await getData().createItem({ kind: 'note', type: 'note', title: linkableTitle(o.title), body: '' });
        lib.upsertItem(created);
        editor.current?.replace(from, to, `[[${created.title}]]`);
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
      }
      return;
    }
    const next = latest.current.body.slice(to, to + 1);
    editor.current?.replace(from, to, `#${o.path}${next && /\s/.test(next) ? '' : ' '}`);
  };

  const pickerKeys: PickerKeys = (key) => {
    if (!pickerOpen || !trigger) return false;
    if (key === 'escape') {
      setDismissed(trigger.trigger.from);
      return true;
    }
    if (!options.length) return false;
    if (key === 'up') setActive((i) => (i - 1 + options.length) % options.length);
    else if (key === 'down') setActive((i) => (i + 1) % options.length);
    else void choose(options[Math.min(active, options.length - 1)], key === 'shiftEnter');
    return true;
  };

  const status = !note
    ? null
    : saveState === 'saving'
      ? t('saving')
      : saveState === 'unsaved' || saveState === 'conflict'
        ? t('unsaved')
        : saveState === 'error'
          ? t('saveError')
          : t('saved', { ago: timeAgo(note.updatedAt, locale, now) });
  usePhoneSubtitle(status);

  if (missing) {
    return <p className="mx-auto mt-16 max-w-md px-6 text-center text-[14px] text-sage">{t('missing')}</p>;
  }
  if (!note) {
    return (
      <p className="flex items-center gap-2 p-6 text-[13px] text-sage">
        <Loader2 size={15} className="animate-spin" /> {tCommon('loading')}
      </p>
    );
  }

  // ── Search inside the note ──
  const hits = tab === 'search' && query.trim().length >= 2 ? findMatches(body, query) : [];
  const current = hits.length ? Math.min(hitIndex, hits.length - 1) : -1;
  const goToHit = (i: number) => setHitIndex(hits.length ? (i + hits.length) % hits.length : 0);

  // ── The formatting bar ──
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  const keys = (combo: string) =>
    mac ? combo.replace('Mod-', '⌘').replace('Alt-', '⌥').replace('Shift-', '⇧') : combo.replace('Mod-', 'Ctrl+').replace('Alt-', 'Alt+').replace('Shift-', 'Shift+');
  const buttons: { label: string; keys: string; icon: typeof Bold; run: (v: EditorView) => boolean }[][] = [
    [
      { label: t('h1'), keys: 'Mod-Alt-1', icon: Heading1, run: (v) => setHeading(v, 1) },
      { label: t('h2'), keys: 'Mod-Alt-2', icon: Heading2, run: (v) => setHeading(v, 2) },
      { label: t('h3'), keys: 'Mod-Alt-3', icon: Heading3, run: (v) => setHeading(v, 3) },
    ],
    [
      { label: t('bold'), keys: 'Mod-B', icon: Bold, run: (v) => toggleWrap(v, '**') },
      { label: t('italic'), keys: 'Mod-I', icon: Italic, run: (v) => toggleWrap(v, '*') },
    ],
    [
      { label: t('bulletList'), keys: 'Mod-Shift-8', icon: List, run: (v) => toggleLines(v, 'bullet') },
      { label: t('numberedList'), keys: 'Mod-Shift-7', icon: ListOrdered, run: (v) => toggleLines(v, 'ordered') },
      { label: t('quote'), keys: 'Mod-Shift-.', icon: TextQuote, run: (v) => toggleLines(v, 'quote') },
    ],
    [
      { label: t('tag'), keys: 'Mod-Shift-E', icon: Hash, run: startTag },
      { label: t('link'), keys: 'Mod-K', icon: Link2, run: startLink },
      { label: t('cite'), keys: '@', icon: AtSign, run: startCite },
    ],
  ];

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
        {tabButton('info', t('tabInfo'))}
        {tabButton('search', t('tabSearch'))}
      </div>

      {tab === 'info' && (
        <ItemDetails
          item={lib.itemById(id) ?? note}
          inTrash={false}
          showOpen={false}
          noteText={{ title, body }}
          connections={<NoteConnections note={note} body={body} onOpenPassage={(annotationId) => void open({ kind: 'passage', annotationId })} />}
        />
      )}

      {tab === 'search' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2 focus-within:border-accent2">
            <Search size={14} className="shrink-0 text-stone" />
            <input
              ref={searchInput}
              value={query}
              autoFocus
              onChange={(e) => {
                setQuery(e.target.value);
                setHitIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  goToHit(e.shiftKey ? current - 1 : current + 1);
                } else if (e.key === 'Escape') editor.current?.focus(); // back to the text, at the match
              }}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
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
              <span aria-live="polite">{hits.length ? t('matches', { count: hits.length }) : t('notFound')}</span>
              <span className="ml-auto flex gap-1">
                {(['previous', 'next'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    disabled={!hits.length}
                    onClick={() => goToHit(dir === 'previous' ? current - 1 : current + 1)}
                    aria-label={t(dir)}
                    className="rounded border border-dust p-0.5 hover:bg-sand disabled:opacity-40"
                  >
                    {dir === 'previous' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                ))}
              </span>
            </div>
          )}
          {hits.length > 0 ? (
            <ol className="flex flex-col">
              {hits.map((h, i) => (
                <li key={h.from}>
                  {h.heading && (i === 0 || hits[i - 1].heading !== h.heading) && (
                    <p className="mb-1 mt-2 truncate font-mono text-[10.5px] uppercase tracking-wider text-stone">{h.heading}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      goToHit(i);
                      if (narrow) setPanel(false);
                    }}
                    aria-current={i === current || undefined}
                    className="font-body mb-1 w-full rounded-md border-l-2 border-dust px-2 py-1.5 text-left text-[12.5px] leading-snug text-sage hover:bg-softer aria-[current]:border-accent2 aria-[current]:bg-soft aria-[current]:text-ink"
                  >
                    …{h.before}
                    <mark className={`rounded-sm px-0.5 ${i === current ? 'bg-accent2 text-paper' : 'bg-soft text-ink'}`}>{h.match}</mark>
                    {h.after}…
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            query.trim().length < 2 && <p className="text-[12px] text-stone">{t('searchHint')}</p>
          )}
        </div>
      )}
    </div>
  );

  const picker = pickerOpen && trigger && (
    <NotePicker
      kind={trigger.trigger.kind}
      query={trigger.trigger.query}
      options={options}
      highlightColor={(a) => annotationColor(a, paletteColors)}
      active={Math.min(active, Math.max(0, options.length - 1))}
      at={trigger.at}
      docked={narrow}
      tagColor={tagColor}
      onHover={setActive}
      onChoose={(o) => void choose(o)}
    />
  );

  return (
    <ViewWithPanel panelLabel={t('details')} panel={panel}>
      <div role="toolbar" aria-label={t('formatting')} className="flex flex-wrap items-center gap-2 border-b border-dust px-4 py-1.5 text-[12.5px] max-md:hidden">
        {buttons.map((group, g) => (
          <span key={g} className="flex items-center gap-0.5 rounded-md bg-sand p-0.5">
            {group.map((b) => (
              <button
                key={b.keys}
                type="button"
                // Keep the cursor (and the selection) in the text.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.current?.run(b.run)}
                title={`${b.label} (${keys(b.keys)})`}
                aria-label={b.label}
                className="rounded p-1 text-sage hover:bg-surface hover:text-ink"
              >
                <b.icon size={14} />
              </button>
            ))}
          </span>
        ))}
        <button
          type="button"
          onClick={() => setChecking(latest.current.body)}
          disabled={saveState === 'conflict'}
          title={t('checkCitationsHint')}
          className="flex items-center gap-1 rounded-md bg-sand px-2 py-1 text-sage hover:text-ink disabled:opacity-40"
        >
          <CheckCitationsIcon size={14} /> {t('checkCitations')}
        </button>
        <p aria-live="polite" className={`ml-auto text-[12px] ${saveState === 'error' ? 'text-danger' : 'text-stone'}`}>
          {status}
        </p>
      </div>

      <div data-save-problem={saveState === 'error' || saveState === 'conflict' || undefined} className="qipu-note-page min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[720px] flex-col gap-2 px-5 pt-8 md:px-8">
          {saveState === 'conflict' && (
            <div role="alert" className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-dust bg-cream px-4 py-3 text-[13.5px]">
              <span className="flex-1">{t('conflict')}</span>
              <button type="button" onClick={() => void load()} className="rounded-md border border-dust bg-surface px-3 py-1 text-[13px] hover:border-stone">
                {t('reload')}
              </button>
            </div>
          )}
          <OtherVersionNotice item={note} className="mb-2" />
          {/* The title wraps onto as many lines as it needs: the textarea sits on top of an
              invisible copy of its text, which gives it its height. */}
          <div className="grid font-display text-[30px] font-medium leading-[1.45] tracking-tight">
            <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words">
              {(title || t('untitled')) + ' '}
            </span>
            <textarea
              ref={titleInput}
              value={title}
              rows={1}
              onChange={(e) => typeTitle(e.target.value)}
              onBlur={leaveTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  editor.current?.focus();
                }
              }}
              aria-label={t('titleLabel')}
              aria-invalid={titleTaken || undefined}
              aria-describedby={titleTaken ? 'note-title-taken' : undefined}
              placeholder={t('untitled')}
              maxLength={1000}
              className="col-start-1 row-start-1 w-full resize-none overflow-hidden break-words bg-transparent outline-none placeholder:text-stone"
            />
          </div>
          {titleTaken && (
            <p id="note-title-taken" role="alert" className="text-[12.5px] text-danger">
              {t('titleTaken', { title: freeTitle(title, otherTitles) })}
            </p>
          )}
          <NoteProperties note={note} />
          <div className="mt-2">
            <MarkdownEditor
              key={loaded.count}
              ref={editor}
              initial={loaded.body}
              onChange={(text) => {
                setBody(text);
                changed({ body: text });
              }}
              preview={preview}
              onOpen={(target) => void open(target)}
              onTrigger={(next, at) => {
                setTrigger(next && at ? { trigger: next, at } : null);
                if (!next || next.from !== trigger?.trigger.from) {
                  setActive(0);
                  if (dismissed !== null && next?.from !== dismissed) setDismissed(null);
                }
              }}
              pickerKeys={pickerKeys}
              placeholder={t('placeholder')}
              label={t('bodyLabel')}
              noteId={id}
              foldLabels={{ fold: t('fold'), unfold: t('unfold'), folded: t('folded') }}
              // A file dropped into the note goes to the library first (its details form); once
              // saved, its citation goes where it was dropped.
              onFiles={(files, insert) =>
                void uploads.upload(files, undefined, (item) => {
                  // An image is shown in the note (a Markdown image, on its own line); anything else is cited.
                  const picture = item.contentSource === 'drive_image' ? imageMarkdown(item) : null;
                  if (picture) insert(`\n${picture}\n`);
                  else if (item.citekey) insert(`[@${item.citekey}]`);
                })
              }
            />
          </div>
        </div>
      </div>

      {checking !== null && (
        <NoteCitationsDialog
          body={checking}
          onApply={(changes) => editor.current?.changeMany(changes)}
          onClose={() => setChecking(null)}
        />
      )}

      {card && (
        <CitationCard
          key={`${card.cluster.from}:${card.cluster.to}`}
          cluster={card.cluster}
          items={cardItems}
          anchor={card.anchor}
          onReplace={(markdown) => {
            const { from, to } = card.cluster;
            editor.current?.change(from, to, markdown);
            const next = parseCitations(latest.current.body).find((c) => c.from === from);
            setCard(next ? { ...card, cluster: next } : null);
          }}
          onOpen={(item, part) => void openCited(item, part)}
          onDetails={(item) => {
            ui.select(item.id);
            nav.go('/library');
          }}
          onClose={() => setCard(null)}
        />
      )}

      {narrow && (
        <>
          {picker}
          <PhoneNoteBar
            run={(command) => editor.current?.run(command)}
            onPhoto={(file) =>
              void uploads.upload([file], undefined, (item) => {
                const picture = imageMarkdown(item);
                if (picture) editor.current?.run((v) => (v.dispatch(v.state.replaceSelection(`\n${picture}\n`)), true));
              })
            }
          />
        </>
      )}

      <FirstTip tip="note" hidden={!!trigger || !!card || checking !== null} />

      {!narrow && picker}
    </ViewWithPanel>
  );
}

/**
 * Right panel: what the note cites (the works, then the highlights it quotes or was made from) and
 * the other items and notes it mentions.
 */
function NoteConnections({ note, body, onOpenPassage }: { note: Item; body: string; onOpenPassage: (annotationId: string) => void }) {
  const t = useTranslations('note');
  const tDetails = useTranslations('details');
  const lib = useLibrary();
  const { palette } = usePalette();
  const [fromIds, setFromIds] = useState<string[]>([]);
  // The works the note cites ([@key]), then what else it links to.
  const keys = citedKeys(body);
  // Read again when the cited works change (citing a highlight links it to the note).
  const keysSeen = keys.join(' ');
  useEffect(() => {
    let alive = true;
    getData()
      .listNoteAnnotations(note.id)
      .then((ids) => alive && setFromIds(ids))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [note.id, keysSeen]);

  const cited = keys
    .map((key) => lib.items.find((i) => !i.deletedAt && i.citekey === key))
    .filter((i): i is Item => !!i);
  const citedIds = new Set(cited.map((i) => i.id));
  const mentions = [...new Set(lib.links.filter((l) => l.fromItemId === note.id).map((l) => l.toItemId))]
    .filter((itemId) => !citedIds.has(itemId))
    .map((itemId) => lib.itemById(itemId))
    .filter((i): i is Item => !!i && !i.deletedAt);
  const sources = fromIds.map((aid) => lib.annotations.find((a) => a.id === aid)).filter((a) => !!a);

  if (!cited.length && !mentions.length && !sources.length) return null;
  return (
    <>
      {(cited.length > 0 || sources.length > 0) && (
        <InfoSection label={t('cited')} count={cited.length + sources.length}>
          <ShortList
            key={note.id}
            entries={cited}
            shown={6}
            more={(count) => tDetails('refShowMore', { count })}
            render={(i) => (
              <ItemCard key={i.id} item={i}>
                <span className="shrink-0 font-mono text-[10.5px] text-stone">@{i.citekey}</span>
              </ItemCard>
            )}
          />
          <ShortList
            key={`${note.id}|quotes`}
            entries={sources}
            shown={6}
            more={(count) => tDetails('refShowMore', { count })}
            render={(a) => {
              const item = lib.itemById(a.itemId);
              return (
                <ButtonCard key={a.id} onClick={() => onOpenPassage(a.id)}>
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: annotationColor(a, palette.map((p) => p.color)) }} />
                  <span className="flex min-w-0 flex-col">
                    <span className="line-clamp-2">{a.text || t('drawing')}</span>
                    <span className="font-mono text-[10.5px] text-stone">{item ? citationFor(item, a.locator) : a.locator}</span>
                  </span>
                </ButtonCard>
              );
            }}
          />
        </InfoSection>
      )}
      {mentions.length > 0 && (
        <InfoSection label={t('mentions')} count={mentions.length}>
          <ShortList key={note.id} entries={mentions} shown={6} more={(count) => tDetails('refShowMore', { count })} render={(i) => <ItemCard key={i.id} item={i} />} />
        </InfoSection>
      )}
    </>
  );
}
