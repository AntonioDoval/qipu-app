'use client';

// The canvas's Search tab (spec §7D), as in a note: the words on the board's cards (text, free
// text, group labels, links, the titles and authors of items, the quotes of highlights), every
// match with the words around it, in reading order. A result (or Enter / Shift+Enter) shows its card.

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { ChevronDown, ChevronUp, Search, X } from '@/components/ui/icons';
import { cardAnnotationId, cardItemId, readingOrder, type CanvasData, type CanvasNode } from '@/lib/canvas';
import { findMatches } from '@/lib/textSearch';
import { itemByline } from './cards';

export function CanvasSearch({ inputRef, ...props }: { board: CanvasData; onShow: (cardId: string) => void; inputRef?: React.Ref<HTMLInputElement> }) {
  const t = useTranslations('note');
  const tc = useTranslations('canvas');
  const lib = useLibrary();
  const [query, setQuery] = useState('');
  const [hitIndex, setHitIndex] = useState(0);

  /** What a card says, as the search reads it. */
  const words = useMemo(() => {
    const annotations = new Map(lib.annotations.map((a) => [a.id, a]));
    return (card: CanvasNode): string => {
      const a = cardAnnotationId(card);
      if (a) return annotations.get(a)?.text ?? card.text ?? '';
      const itemId = cardItemId(card);
      if (itemId) {
        const item = lib.itemById(itemId);
        return item ? [item.title, itemByline(item)].filter(Boolean).join(' · ') : '';
      }
      if (card.type === 'text') return card.text ?? '';
      if (card.type === 'group') return typeof card.label === 'string' ? card.label : '';
      if (card.type === 'link') return typeof card.url === 'string' ? card.url : '';
      return '';
    };
  }, [lib]);

  const searching = query.trim().length >= 2;
  const hits = useMemo(
    () => (searching ? readingOrder(props.board.nodes).flatMap((card) => findMatches(words(card), query).map((m) => ({ ...m, card: card.id }))) : []),
    [searching, props.board.nodes, words, query],
  );
  const current = hits.length ? Math.min(hitIndex, hits.length - 1) : -1;
  const goToHit = (i: number) => {
    if (!hits.length) return;
    const next = (i + hits.length) % hits.length;
    setHitIndex(next);
    props.onShow(hits[next].card);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-2 focus-within:border-accent2">
        <Search size={14} className="shrink-0 text-stone" />
        <input
          ref={inputRef}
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
            }
          }}
          placeholder={tc('searchPlaceholder')}
          aria-label={tc('searchPlaceholder')}
          className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] outline-none placeholder:text-stone"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label={t('clearSearch')} className="text-stone hover:text-ink">
            <X size={14} />
          </button>
        )}
      </div>
      {searching && (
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
            <li key={`${h.card}-${h.from}`}>
              <button
                type="button"
                onClick={() => goToHit(i)}
                aria-current={i === current || undefined}
                className="font-body mb-1 w-full rounded-md border-l-2 border-dust px-2 py-1.5 text-left text-[12.5px] leading-snug text-sage hover:bg-softer aria-[current]:border-accent2 aria-[current]:bg-soft aria-[current]:text-ink"
              >
                {h.before && '…'}
                {h.before}
                <mark className={`rounded-sm px-0.5 ${i === current ? 'bg-accent2 text-paper' : 'bg-soft text-ink'}`}>{h.match}</mark>
                {h.after}
                {h.after && '…'}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        !searching && <p className="text-[12px] text-stone">{tc('searchHint')}</p>
      )}
    </div>
  );
}
