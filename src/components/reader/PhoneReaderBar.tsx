'use client';

// The bar at the foot of the reader on a phone. It changes with what one is doing: reading (Page or
// Text, search, comment, annotations, ⓘ details), with text selected (the colors, copy, comment), placing a
// comment, continuing a highlight, or going through the results of a search. Its buttons are icons
// only (2026-12-25); their names are kept for screen readers.

import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp, Copy, Highlighter, Link2, MessageSquare, PageIcon, Search, Type, X } from '@/components/ui/icons';
import { DetailsButton } from '@/components/phone/DetailsButton';
import type { ColorSlot, PaletteSlot } from '@/data';

const square = 'grid size-11 shrink-0 place-items-center rounded-lg';

export function PhoneReaderBar(props: {
  mode: 'read' | 'selected' | 'continue' | 'place' | 'found';
  /** Reading. */
  view: 'page' | 'text';
  /** An image, or a scan without text: only the page. */
  onView: ((view: 'page' | 'text') => void) | null;
  onSearch: (() => void) | null;
  onComment: () => void;
  onAnnotations: () => void;
  onDetails: () => void;
  annotationCount: number;
  /** Text selected. */
  palette: PaletteSlot[];
  onColor: (slot: ColorSlot) => void;
  onCopy: () => void;
  onCommentHere: () => void;
  /** The selected text goes on a highlight. */
  onContinue: () => void;
  /** Results of a search. */
  found: { at: number; total: number } | null;
  onFound: (step: 1 | -1) => void;
  onFoundList: () => void;
  onCancel: () => void;
  /** A finger went down on the bar, or its tap is over (iPhones may drop the selection in between). */
  onHeld: (held: boolean) => void;
}) {
  const t = useTranslations('reader');
  const tPhone = useTranslations('phone');
  const cancel = (
    <button type="button" onClick={props.onCancel} aria-label={t('continueCancel')} className={`${square} text-sage`}>
      <X size={21} />
    </button>
  );
  // Keeps the text selected while the bar is tapped.
  const letGo = () => setTimeout(() => props.onHeld(false), 400);
  const keep = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      props.onHeld(true);
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
  };
  const frame = 'qipu-bar-bottom shrink-0 border-t border-dust bg-surface';
  /** One of the buttons with text selected: they share the width, all in one row. */
  const each = 'grid h-12 min-w-0 flex-1 place-items-center rounded-lg active:bg-sand';

  if (props.mode === 'selected')
    return (
      <div role="toolbar" aria-label={t('highlightWith')} {...keep} className={`${frame} shadow-[0_-4px_14px_rgb(0_0_0/0.08)]`}>
        <div className="flex h-[64px] items-center px-2">
          {props.palette.map((p, i) => (
            <button key={i} type="button" onClick={() => props.onColor((i + 1) as ColorSlot)} aria-label={p.name || t('highlightColor', { n: i + 1 })} className={each}>
              <span className="size-8 rounded-full border border-ink/25" style={{ background: p.color }} />
            </button>
          ))}
          <span aria-hidden className="mx-1 h-7 w-px shrink-0 bg-dust" />
          <button type="button" onClick={props.onCopy} aria-label={t('copy')} className={each}>
            <Copy size={22} />
          </button>
          <button type="button" onClick={props.onCommentHere} aria-label={t('kind_comment')} className={each}>
            <MessageSquare size={22} />
          </button>
          <button type="button" onClick={props.onCancel} aria-label={t('continueCancel')} className={`${each} text-sage`}>
            <X size={21} />
          </button>
        </div>
      </div>
    );

  if (props.mode === 'continue')
    return (
      <div {...keep} className={frame}>
        <div className="flex items-center gap-2 px-3.5 py-2">
          <button type="button" onClick={props.onContinue} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] text-paper">
            <Link2 size={18} /> {t('continueAdd')}
          </button>
          {cancel}
        </div>
      </div>
    );

  if (props.mode === 'place')
    return (
      <div role="status" className={frame}>
        <div className="flex h-16 items-center gap-3 pl-5 pr-3.5">
          <MessageSquare size={20} className="shrink-0 text-accent" />
          <p className="flex-1 text-[15px]">{tPhone('placeComment')}</p>
          {cancel}
        </div>
      </div>
    );

  if (props.mode === 'found' && props.found)
    return (
      <div className={frame}>
        <div className="flex h-16 items-center px-3.5">
          <button type="button" onClick={props.onFoundList} className="flex h-11 min-w-0 flex-1 items-center gap-2.5 text-left text-[15px]">
            <Search size={20} className="shrink-0 text-accent" />
            {tPhone('foundOf', { at: props.found.at, total: props.found.total })}
          </button>
          <button type="button" onClick={() => props.onFound(-1)} aria-label={t('previous')} className={square}>
            <ChevronUp size={22} />
          </button>
          <button type="button" onClick={() => props.onFound(1)} aria-label={t('next')} className={square}>
            <ChevronDown size={22} />
          </button>
          {cancel}
        </div>
      </div>
    );

  const tool = 'grid h-[52px] min-w-0 flex-1 place-items-center rounded-lg active:bg-sand';
  return (
    <nav aria-label={t('tools')} data-tour="reader-bar" className={frame}>
      <div className="flex h-[64px] items-center gap-1 px-3">
        {props.onView && (
          <div role="radiogroup" aria-label={tPhone('view')} className="flex rounded-[10px] bg-sand p-[3px]">
            {(['page', 'text'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={props.view === v}
                onClick={() => props.onView?.(v)}
                aria-label={tPhone(v === 'page' ? 'viewPage' : 'viewText')}
                className="grid h-11 w-[54px] place-items-center rounded-lg text-sage aria-checked:bg-surface aria-checked:text-accent aria-checked:shadow-sm"
              >
                {v === 'page' ? <PageIcon size={22} /> : <Type size={22} />}
              </button>
            ))}
          </div>
        )}
        {props.onSearch && (
          <button type="button" onClick={props.onSearch} aria-label={t('tabSearch')} className={tool}>
            <Search size={24} />
          </button>
        )}
        <button type="button" onClick={props.onComment} aria-label={t('kind_comment')} className={tool}>
          <MessageSquare size={24} />
        </button>
        <button type="button" onClick={props.onAnnotations} aria-label={props.annotationCount ? `${t('tabAnnotations')} (${props.annotationCount})` : t('tabAnnotations')} className={tool}>
          <span className="relative">
            <Highlighter size={24} />
            {props.annotationCount > 0 && <span className="absolute -right-3.5 -top-1 font-mono text-[10.5px] text-accent">{props.annotationCount}</span>}
          </span>
        </button>
        <DetailsButton onOpen={props.onDetails} className={tool} />
      </div>
    </nav>
  );
}
