'use client';

// The text reader: a pasted text or a Google Doc shown read-only, as a printed page on the desk
// (like a PDF, so it is never mistaken for a note). Texts from a Google Doc can be opened in Docs
// and brought up to date from it. The right panel shows the text's details.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Minus, OpenExternalIcon, Plus, RefreshCw } from '@/components/ui/icons';
import { getData } from '@/data';
import type { GoogleDocInfo, Item } from '@/data/types';
import { useLibrary } from '@/components/library/LibraryProvider';
import { ItemDetails } from '@/components/library/ItemDetails';
import { useTypeLabel } from '@/components/library/labels';
import { DetailsButton } from '@/components/phone/DetailsButton';
import { useShell } from '@/components/shell/ShellProvider';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { useToast } from '@/components/ui/Toaster';
import { dateText } from '@/components/details/detailsDraft';
import { authorsFull } from '@/lib/format';
import { localeTag } from '@/i18n/locales';
import { changedSince, cleanDocMarkdown, docsUrl, googleDocLink } from '@/lib/googleDocs';
import { linkPointsSomewhere, loadReadingPlace, saveReadingPlace } from '@/lib/readingPlace';
import { markWord } from './markWord';
import { MarkdownPage } from './MarkdownPage';

const ZOOM_KEY = 'qipu.textZoom';
const ZOOMS = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6];

function savedZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY));
    return ZOOMS.includes(z) ? z : 1;
  } catch {
    return 1;
  }
}

export function TextReader({ item }: { item: Item }) {
  const t = useTranslations('textReader');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const lib = useLibrary();
  const { narrow } = useShell();
  const { toast } = useToast();
  const typeLabel = useTypeLabel();
  const [zoom, setZoom] = useState(1);
  /** True once the saved zoom is in place, so the remembered place is found at the right size. */
  const [zoomReady, setZoomReady] = useState(false);
  const link = googleDocLink(item);
  /** The Doc as it is now in Google (undefined while checking, null when Qipu cannot open it). */
  const [doc, setDoc] = useState<GoogleDocInfo | null | undefined>(undefined);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    // Reading browser storage after the first render keeps the server and browser pages the same.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setZoom(savedZoom());
    setZoomReady(true);
  }, []);
  const zoomTo = (z: number) => {
    setZoom(z);
    try {
      localStorage.setItem(ZOOM_KEY, String(z));
    } catch {
      // private window: the zoom just isn't remembered
    }
  };
  const step = (dir: 1 | -1) => {
    const i = ZOOMS.indexOf(zoom);
    zoomTo(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? 2 : i) + dir))]);
  };

  const fileId = link?.fileId;
  useEffect(() => {
    if (!fileId) return;
    let alive = true;
    getData()
      .googleDocInfo(fileId)
      .then((info) => alive && setDoc(info))
      .catch(() => alive && setDoc(null));
    return () => {
      alive = false;
    };
  }, [fileId]);

  const update = async () => {
    if (!link) return;
    setUpdating(true);
    const before = { body: item.body ?? '', metadata: item.metadata };
    try {
      const fresh = await getData().readGoogleDoc(link.fileId);
      const updated = await getData().replacePastedText(item.id, cleanDocMarkdown(fresh.markdown), {
        ...item.metadata,
        googleDoc: { ...link, modifiedTime: fresh.modifiedTime },
      });
      lib.upsertItem(updated);
      setDoc({ fileId: fresh.fileId, name: fresh.name, modifiedTime: fresh.modifiedTime });
      toast(t('updated'), {
        label: tCommon('undo'),
        onClick: () => void getData().replacePastedText(item.id, before.body, before.metadata).then(lib.upsertItem),
      });
    } catch (e) {
      toast(t('updateFailed', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setUpdating(false);
    }
  };

  const text = item.body ?? '';
  // Opened from a passage in a library search (?q=<word>): mark the word and go to its first place.
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    const word = new URLSearchParams(window.location.search).get('q');
    if (!word || !page.current) return;
    return markWord(page.current, word);
  }, [text]);
  // Reopening the text returns to where the person was on this device (how far down, 0–1), unless
  // the link points somewhere. The place is remembered as they scroll, once it has been restored.
  const desk = useRef<HTMLDivElement>(null);
  const placeRestored = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!zoomReady || placeRestored.current) return;
    const el = desk.current;
    const last = linkPointsSomewhere(window.location.search) ? null : loadReadingPlace(item.id);
    if (el && last && last > 0 && last <= 1) el.scrollTop = last * (el.scrollHeight - el.clientHeight);
    placeRestored.current = true;
  }, [zoomReady, item.id]);
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );
  const onScroll = () => {
    const el = desk.current;
    if (!el || !placeRestored.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const room = el.scrollHeight - el.clientHeight;
      saveReadingPlace(item.id, room > 0 ? Math.round((el.scrollTop / room) * 1000) / 1000 : 0);
    }, 300);
  };
  const words = useMemo(() => (text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length, [text]);
  const authors = authorsFull(item.csl);
  const date = dateText(item.csl);
  const dayFormat = new Intl.DateTimeFormat(localeTag(locale), { day: 'numeric', month: 'short', year: 'numeric' });
  const changed = link && doc ? changedSince(link, doc) : false;

  return (
    <ViewWithPanel panelLabel={t('panel')} panel={<ItemDetails item={item} inTrash={false} showOpen={false} />}>
      {/* Toolbar (on a phone, at the foot) */}
      <div className="qipu-bar-bottom flex flex-wrap items-center gap-2 border-dust px-4 py-1.5 text-[12.5px] max-md:order-last max-md:border-t max-md:bg-surface max-md:text-[14px] md:border-b max-md:[&_a]:min-h-11 max-md:[&_button]:min-h-11 max-md:[&_button]:min-w-11 max-md:[&_button]:justify-center">
        <span className="font-mono text-sage">{t('words', { count: words })}</span>
        <span className="ml-2 flex items-center gap-0.5">
          <button type="button" onClick={() => step(-1)} disabled={zoom === ZOOMS[0]} aria-label={t('zoomOut')} className="rounded p-1 text-sage hover:bg-sand hover:text-ink disabled:opacity-40 max-md:grid max-md:place-items-center">
            <Minus size={14} />
          </button>
          <button type="button" onClick={() => zoomTo(1)} title={t('zoomReset')} className="min-w-[46px] rounded px-1 py-0.5 font-mono text-sage hover:bg-sand hover:text-ink">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" onClick={() => step(1)} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label={t('zoomIn')} className="rounded p-1 text-sage hover:bg-sand hover:text-ink disabled:opacity-40 max-md:grid max-md:place-items-center">
            <Plus size={14} />
          </button>
        </span>
        {link && (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-stone" title={t('fromDocsHint')}>
              {doc === null ? <span className="text-danger">{t('docGone')}</span> : changed ? <span className="text-accent">{t('changedInDocs')}</span> : t('fromDocs', { date: dayFormat.format(new Date(link.modifiedTime)) })}
            </span>
            <a href={docsUrl(link.fileId)} target="_blank" rel="noreferrer" aria-label={t('openInDocs')} className="font-ui flex items-center gap-1 max-md:justify-center max-md:min-w-11 rounded px-1.5 py-0.5 text-sage hover:bg-sand hover:text-ink">
              <OpenExternalIcon size={narrow ? 21 : 13} /> {!narrow && t('openInDocs')}
            </a>
            <button
              type="button"
              onClick={() => void update()}
              disabled={updating || doc === null}
              title={t('updateHint')}
              aria-label={t('updateFromDocs')}
              className={`flex items-center gap-1 rounded px-1.5 py-0.5 disabled:opacity-40 ${changed ? 'bg-accent text-paper hover:opacity-90' : 'text-sage hover:bg-sand hover:text-ink'}`}
            >
              {updating ? <Loader2 size={narrow ? 21 : 13} className="animate-spin" /> : <RefreshCw size={narrow ? 21 : 13} />} {!narrow && t('updateFromDocs')}
            </button>
          </span>
        )}
        {narrow && <DetailsButton size={22} className={`grid place-items-center rounded-lg active:bg-sand ${link ? '' : 'ml-auto'}`} />}
      </div>

      {/* The page: white in the dark theme too, like a PDF page (decided 2026-12-16) */}
      <div ref={desk} onScroll={onScroll} className="flex-1 md:min-h-[60vh] overflow-y-auto bg-sand max-md:min-h-0 max-md:bg-surface md:px-6 md:py-8">
        <article
          ref={page}
          data-theme="light"
          className="mx-auto w-full max-w-[44em] bg-surface px-[clamp(1.25rem,6vw,4.5em)] py-[clamp(1.5rem,6vw,4em)] font-text leading-[1.7] text-ink max-md:min-h-full md:shadow-md"
          style={{ fontSize: `${(narrow ? 17.5 : 16) * zoom}px` }}
        >
          <header className="mb-[2em] border-b border-sand pb-[1.2em]">
            <p className="mb-[0.6em] font-mono text-[0.7em] uppercase tracking-wider text-kind-source">{typeLabel(item)}</p>
            <h1 className="font-display text-[1.7em] font-medium leading-tight">{item.title}</h1>
            {(authors || date) && <p className="mt-[0.5em] text-[0.95em] text-sage">{[authors, date].filter(Boolean).join(' · ')}</p>}
          </header>
          {text.trim() ? <MarkdownPage text={text} /> : <p className="italic text-stone">{t('empty')}</p>}
        </article>
      </div>
    </ViewWithPanel>
  );
}
