'use client';

// The bar at the foot of the reader on a phone. It changes with what one is doing: reading (Page or
// Text, search, comment, annotations), with text selected (the colors, copy, comment), placing a
// comment, continuing a highlight, or going through the results of a search.

import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp, Copy, Highlighter, Link2, MessageSquare, Search, X } from '@/components/ui/icons';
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
  const wide = 'flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] border border-dust text-[14px]';

  if (props.mode === 'selected')
    return (
      <div role="toolbar" aria-label={t('highlightWith')} {...keep} className={`${frame} shadow-[0_-4px_14px_rgb(0_0_0/0.08)]`}>
        <div className="flex flex-col gap-2 px-3.5 pb-3 pt-2.5">
          <div className="flex items-center justify-between">
            {props.palette.map((p, i) => (
              <button key={i} type="button" onClick={() => props.onColor((i + 1) as ColorSlot)} aria-label={p.name || t('highlightColor', { n: i + 1 })} className="grid h-12 w-[52px] place-items-center">
                <span className="size-[34px] rounded-full border border-ink/25" style={{ background: p.color }} />
              </button>
            ))}
            {cancel}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={props.onCopy} className={wide}>
              <Copy size={18} /> {t('copy')}
            </button>
            <button type="button" onClick={props.onCommentHere} className={wide}>
              <MessageSquare size={18} /> {t('kind_comment')}
            </button>
          </div>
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

  const tool = 'relative flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[12px] disabled:opacity-35';
  return (
    <nav aria-label={t('tools')} data-tour="reader-bar" className={frame}>
      <div className="flex items-center gap-1 px-3 py-1.5">
        {props.onView && (
          <div role="radiogroup" aria-label={tPhone('view')} className="flex rounded-[10px] bg-sand p-[3px]">
            {(['page', 'text'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={props.view === v}
                onClick={() => props.onView?.(v)}
                className="h-[38px] min-w-[52px] rounded-lg px-2 text-[14px] aria-checked:bg-surface aria-checked:shadow-sm"
              >
                {tPhone(v === 'page' ? 'viewPage' : 'viewText')}
              </button>
            ))}
          </div>
        )}
        {props.onSearch && (
          <button type="button" onClick={props.onSearch} className={tool}>
            <Search size={22} />
            {t('tabSearch')}
          </button>
        )}
        <button type="button" onClick={props.onComment} className={tool}>
          <MessageSquare size={22} />
          <span className="max-w-full truncate">{t('kind_comment')}</span>
        </button>
        <button type="button" onClick={props.onAnnotations} className={tool}>
          <span className="relative">
            <Highlighter size={22} />
            {props.annotationCount > 0 && <span className="absolute -right-3.5 -top-1 font-mono text-[10.5px] text-accent">{props.annotationCount}</span>}
          </span>
          <span className="max-w-full truncate">{t('tabAnnotations')}</span>
        </button>
      </div>
    </nav>
  );
}
