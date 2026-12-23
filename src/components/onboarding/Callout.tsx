'use client';

// A small card that points at a part of the screen, for the tour and the first-time tips. It finds
// that part by its data-tour name (or any CSS selector) and follows it when the window, a panel or
// the page moves. With `modal`, the rest of the screen is dimmed and waits until the card is answered.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useMediaQuery } from '@/lib/useStored';
import { around, placeCallout, placeOnPhone, within, type Box, type Side, type Size } from '@/lib/callout';

/** Air between the lit part and its outline. */
const HALO = 4;

const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};

/** Where the target is now: every element that matches, cut to what its scrolling area shows. */
function findTarget(selector: string | null, view: Size): Box | null {
  if (!selector) return null;
  const window = { left: 0, top: 0, ...view };
  const boxes = [...document.querySelectorAll(selector)].flatMap((el) => {
    const frame = el.parentElement?.closest('.overflow-y-auto, .overflow-auto');
    const seen = within(boxOf(el), frame ? (within(boxOf(frame), window) ?? window) : window);
    return seen ? [seen] : [];
  });
  return around(boxes);
}

interface Measured {
  target: Box | null;
  card: Size;
  view: Size;
}

/** Measures on every frame while the card is on screen; draws again only when something moved. */
function useMeasured(selector: string | null, card: React.RefObject<HTMLElement | null>): Measured | null {
  const [measured, setMeasured] = useState<Measured | null>(null);
  useLayoutEffect(() => {
    let last = '';
    let frame = 0;
    const measure = () => {
      if (card.current) {
        const view = { width: window.innerWidth, height: window.innerHeight };
        const next = { target: findTarget(selector, view), card: { width: card.current.offsetWidth, height: card.current.offsetHeight }, view };
        const key = JSON.stringify(next);
        if (key !== last) {
          last = key;
          setMeasured(next);
        }
      }
      frame = requestAnimationFrame(measure);
    };
    frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [selector, card]);
  return measured;
}

export interface CalloutProps {
  /** CSS selector of what it points at; null for a card in the middle of the screen. */
  target: string | null;
  sides: readonly Side[];
  title: string;
  children: React.ReactNode;
  /** The buttons. In a modal card, the one marked data-main gets the focus. */
  footer: React.ReactNode;
  /** Dim the rest of the screen and hold the keyboard inside the card. */
  modal?: boolean;
  /** With `modal`: what is lit can be clicked (and the click answers the card). */
  onTarget?: () => void;
  onEscape?: () => void;
  onArrow?: (step: 1 | -1) => void;
}

export function Callout(props: CalloutProps) {
  const { target, modal, title, onTarget } = props;
  const titleId = useId();
  const textId = useId();
  const card = useRef<HTMLDivElement>(null);
  const narrow = useMediaQuery('(max-width: 767px)');
  const measured = useMeasured(target, card);

  // On a phone, bring what the card talks about into view.
  useEffect(() => {
    if (!modal || !target) return;
    const timer = setTimeout(() => {
      const el = document.querySelector(target);
      const box = el?.getBoundingClientRect();
      if (box && (box.top < 0 || box.top > window.innerHeight * 0.7)) el?.scrollIntoView({ block: 'start' });
    }, 50);
    return () => clearTimeout(timer);
  }, [modal, target]);

  // A new card: the keyboard goes to its main button, and screen readers read the card.
  useEffect(() => {
    if (modal) card.current?.querySelector<HTMLElement>('[data-main]')?.focus({ preventScroll: true });
  }, [modal, title]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && props.onEscape) {
      e.stopPropagation();
      props.onEscape();
    } else if (e.key === 'ArrowRight' && props.onArrow) props.onArrow(1);
    else if (e.key === 'ArrowLeft' && props.onArrow) props.onArrow(-1);
    else if (e.key === 'Tab' && modal) {
      const buttons = [...(card.current?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    }
  };

  const lit = measured?.target ?? null;
  const place = !measured
    ? null
    : !target
      ? { left: (measured.view.width - measured.card.width) / 2, top: Math.max(12, (measured.view.height - measured.card.height) * 0.42), arrow: null }
      : narrow
        ? placeOnPhone(lit, measured.card, measured.view)
        : placeCallout(lit, measured.card, measured.view, props.sides);
  const hole = lit && { left: lit.left - HALO, top: lit.top - HALO, right: lit.left + lit.width + HALO, bottom: lit.top + lit.height + HALO };

  return (
    <div onKeyDown={onKeyDown}>
      {modal && (
        <>
          {/* Catches the clicks: all of them, or all but those on what is lit. */}
          <div
            aria-hidden
            onMouseDown={(e) => e.preventDefault()}
            className={`fixed inset-0 z-[86] ${hole ? '' : 'bg-scrim/40'}`}
            style={
              hole && onTarget
                ? { clipPath: `path(evenodd, "M0 0H${measured!.view.width}V${measured!.view.height}H0Z M${hole.left} ${hole.top}H${hole.right}V${hole.bottom}H${hole.left}Z")` }
                : undefined
            }
          />
          {hole && (
            <div
              aria-hidden
              className="pointer-events-none fixed z-[86] rounded-lg"
              style={{
                left: hole.left,
                top: hole.top,
                width: hole.right - hole.left,
                height: hole.bottom - hole.top,
                boxShadow: '0 0 0 2px var(--surface), 0 0 0 5px var(--accent2), 0 0 0 200vmax color-mix(in srgb, var(--scrim) 42%, transparent)',
              }}
            />
          )}
        </>
      )}
      <div
        ref={card}
        role={modal ? 'dialog' : 'note'}
        aria-modal={modal || undefined}
        aria-labelledby={titleId}
        aria-describedby={textId}
        className={`fixed rounded-xl border border-dust bg-surface px-[18px] pb-3.5 pt-[18px] text-ink shadow-2xl ${modal ? 'z-[87]' : 'z-30'} ${place ? '' : 'opacity-0'}`}
        style={{ left: place?.left ?? 0, top: place?.top ?? 0, width: narrow ? 'calc(100vw - 24px)' : 'min(330px, calc(100vw - 24px))' }}
      >
        {place?.arrow && <Arrow {...place.arrow} />}
        <h2 id={titleId} className="font-display text-[18px] font-semibold leading-tight">
          {title}
        </h2>
        <p id={textId} className="mt-1.5 text-[14px] leading-[1.55] text-ink/80">
          {props.children}
        </p>
        <div className="mt-4 flex items-center justify-end gap-1">{props.footer}</div>
      </div>
    </div>
  );
}

const EDGE: Record<Side, string> = {
  top: '-top-[7.5px] border-l border-t',
  bottom: '-bottom-[7.5px] border-b border-r',
  left: '-left-[7.5px] border-b border-l',
  right: '-right-[7.5px] border-r border-t',
};

function Arrow({ edge, at }: { edge: Side; at: number }) {
  const along = at - 7;
  return (
    <span
      aria-hidden
      className={`absolute size-3.5 rotate-45 border-dust bg-surface ${EDGE[edge]}`}
      style={edge === 'top' || edge === 'bottom' ? { left: along } : { top: along }}
    />
  );
}

export function MainButton(props: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      data-main
      onClick={props.onClick}
      className="rounded-md bg-accent px-3 py-1.5 text-[13.5px] font-medium text-paper hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
    >
      {props.children}
    </button>
  );
}

export function QuietButton(props: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={props.onClick} className="rounded-md px-2 py-1.5 text-[13.5px] text-sage hover:text-ink">
      {props.children}
    </button>
  );
}

/** A key, inside a card's text. */
export function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-b-2 border-dust bg-paper px-1 font-mono text-[12px] text-ink">{children}</kbd>;
}
