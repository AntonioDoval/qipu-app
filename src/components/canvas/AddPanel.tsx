'use client';

// The canvas's Add tab (spec §7D, step 2): find references, sources, notes and highlights in the
// library and put them on the board, by dragging them there or with their +. The same list, in the
// new-card dialog (double-click on the board), puts what is clicked where the double-click was. Words match the
// items' details and the highlights' text, with the library search's rules (whole words, accents
// and capitals ignored, "a phrase", deud*, -word, ; for alternatives).

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { annotationTop } from '@/components/reader/geometry';
import { usePalette } from '@/components/reader/usePalette';
import { KindIcon } from '@/components/shell/KindIcon';
import { Check, ChevronDown, ChevronRight, Plus, Search, X } from '@/components/ui/icons';
import type { Annotation, Item } from '@/data';
import { detailsMatch } from '@/lib/searchResults';
import { isEmptySearch, matchesSearch, parseSearch } from '@/lib/searchWords';
import { CARD_MIME, highlightPlace, itemByline, type CardSource } from './cards';
import { highlightColor } from './useCanvasFiles';

/** How many items the list shows (the search narrows it). */
const SHOWN = 40;

type ListProps = {
  canvasId: string;
  /** What is on the board already: item ids and highlight ids. */
  placed: { items: ReadonlySet<string>; highlights: ReadonlySet<string> };
  onAdd: (what: CardSource) => void;
};

export function AddPanel(props: ListProps) {
  const t = useTranslations('canvas');
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12.5px] text-sage">{t('addIntro')}</p>
      <LibraryList {...props} />
    </div>
  );
}

/**
 * The library's references, sources and notes (newest change first) and their highlights, with a
 * search box. `pick`: clicking a row chooses it (in the new-card dialog); otherwise rows are
 * dragged, or put on the board with their +.
 */
export function LibraryList(props: ListProps & { pick?: boolean }) {
  const t = useTranslations('canvas');
  const lib = useLibrary();
  const { palette } = usePalette();
  const colors = palette.map((p) => p.color);
  const [text, setText] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const search = useMemo(() => parseSearch(text), [text]);
  const searching = !isEmptySearch(search);

  /** Each item's highlights (not deleted), in reading order. */
  const highlightsByItem = useMemo(() => {
    const out = new Map<string, Annotation[]>();
    for (const a of lib.annotations) if (!a.deletedAt) out.set(a.itemId, [...(out.get(a.itemId) ?? []), a]);
    for (const list of out.values()) list.sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || annotationTop(a) - annotationTop(b));
    return out;
  }, [lib.annotations]);

  /** The items to list, each with the highlights that match (all of them while not searching). */
  const rows = useMemo(() => {
    const items = lib.items
      .filter((i) => !i.deletedAt && i.id !== props.canvasId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const out: { item: Item; highlights: Annotation[]; matched: boolean }[] = [];
    for (const item of items) {
      const all = highlightsByItem.get(item.id) ?? [];
      if (!searching) out.push({ item, highlights: all, matched: false });
      else {
        const found = all.filter((a) => matchesSearch(a.text ?? '', search));
        const itself = detailsMatch(item, text, search);
        if (itself || found.length) out.push({ item, highlights: found.length ? found : all, matched: found.length > 0 });
      }
      if (out.length >= SHOWN) break;
    }
    return out;
  }, [lib.items, props.canvasId, highlightsByItem, searching, search, text]);

  const toggle = (id: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pickable = (what: CardSource) =>
    props.pick
      ? {
          role: 'button',
          tabIndex: 0,
          onClick: (e: React.MouseEvent) => !(e.target as Element).closest('button') && props.onAdd(what),
          onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && e.target === e.currentTarget && props.onAdd(what),
        }
      : {};

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <label className="flex items-center gap-2 rounded-md border border-dust bg-surface px-2.5 py-1.5 focus-within:border-accent">
        <Search size={14} className="shrink-0 text-stone" />
        <input
          autoFocus={props.pick}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setText('')}
          placeholder={t('addSearch')}
          aria-label={t('addSearch')}
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-stone"
        />
        {text && (
          <button type="button" onClick={() => setText('')} aria-label={t('clearSearch')} className="text-stone hover:text-ink">
            <X size={13} />
          </button>
        )}
      </label>

      {!rows.length && <p className="text-[12.5px] text-sage">{t('addNothing')}</p>}
      <ul className="flex flex-col">
        {rows.map(({ item, highlights, matched }) => {
          const expanded = matched || open.has(item.id);
          const byline = itemByline(item);
          return (
            <li key={item.id} className="border-b border-dust/60 py-1.5 last:border-0">
              <Draggable what={{ kind: 'item', id: item.id }} className="flex items-start gap-1" {...pickable({ kind: 'item', id: item.id })}>
                {highlights.length > 0 && !matched ? (
                  <button
                    type="button"
                    onClick={() => toggle(item.id)}
                    aria-expanded={expanded}
                    aria-label={t(expanded ? 'hideHighlights' : 'showHighlights', { count: highlights.length })}
                    title={t(expanded ? 'hideHighlights' : 'showHighlights', { count: highlights.length })}
                    className="mt-0.5 rounded text-stone hover:bg-sand hover:text-ink"
                  >
                    {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                ) : (
                  <span aria-hidden className="w-[14px] shrink-0" />
                )}
                <KindIcon kind={item.kind} type={item.type} size={14} className="mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] leading-snug">{item.title}</span>
                  {byline && <span className="block truncate text-[11.5px] text-sage">{byline}</span>}
                </span>
                <AddButton placed={props.placed.items.has(item.id)} label={t('addItem', { title: item.title })} onClick={() => props.onAdd({ kind: 'item', id: item.id })} />
              </Draggable>
              {expanded && (
                <ul className="ml-[34px] mt-1 flex flex-col gap-1">
                  {highlights.map((a) => {
                    const color = highlightColor(a, colors);
                    const words = a.text?.replace(/\s+/g, ' ').trim();
                    return (
                      <li key={a.id}>
                        <Draggable
                          what={{ kind: 'highlight', id: a.id }}
                          className="flex items-start gap-1.5 rounded py-0.5 pr-0.5"
                          {...pickable({ kind: 'highlight', id: a.id })}
                        >
                          <span aria-hidden className="mt-0.5 w-1 self-stretch rounded-full" style={color ? { backgroundColor: color } : undefined} />
                          <span className="min-w-0 flex-1 text-[12px] leading-snug">
                            {words && <span className="line-clamp-3">{words}</span>}
                            <span className="block truncate text-[11px] text-stone">{highlightPlace(item, a)}</span>
                          </span>
                          <AddButton
                            placed={props.placed.highlights.has(a.id)}
                            label={t('addHighlight', { place: highlightPlace(item, a) })}
                            onClick={() => props.onAdd({ kind: 'highlight', id: a.id })}
                          />
                        </Draggable>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A row that can be dragged onto the board (or, in the dialog, clicked). */
function Draggable({ what, className, children, ...rest }: { what: CardSource; className: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const clicked = !!rest.onClick;
  return (
    <div
      {...rest}
      draggable={!clicked}
      onDragStart={(e) => {
        e.dataTransfer.setData(CARD_MIME, JSON.stringify(what));
        e.dataTransfer.effectAllowed = 'copy';
      }}
      className={`rounded hover:bg-softer ${clicked ? 'cursor-pointer outline-none focus-visible:bg-softer' : 'cursor-grab active:cursor-grabbing'} ${className}`}
    >
      {children}
    </div>
  );
}

/** + puts it in the middle of the board; a check shows it is there already (+ still adds another). */
function AddButton(props: { placed: boolean; label: string; onClick: () => void }) {
  const t = useTranslations('canvas');
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-label={props.label}
      title={props.placed ? t('onBoard') : props.label}
      className="flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-sage hover:bg-sand hover:text-ink"
    >
      {props.placed && <Check size={12} className="text-kind-source" />}
      <Plus size={14} />
    </button>
  );
}
