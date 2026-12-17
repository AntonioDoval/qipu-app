'use client';

// The cards of a canvas (spec §7D):
// - text: Markdown written on the board, in a card or as free text (no card around it);
// - item: a reference, source or note from the library (icon, type, title, author and year, in its kind's color);
// - highlight: a highlight as it is now (its color, whole quote and place);
// - group: a labelled frame; dragging it moves the cards inside it (Board.tsx);
// - link: a web address, opened in a new tab;
// - other: any other kind (from Obsidian), kept and shown as a frame.
// Item and highlight cards are placed from the Add tab, by dragging or with its +.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { KindIcon } from '@/components/shell/KindIcon';
import { MarkdownPage } from '@/components/textReader/MarkdownPage';
import { Link2, OpenExternalIcon, Pencil, X } from '@/components/ui/icons';
import { usePalette } from '@/components/reader/usePalette';
import type { NodeProps } from '@xyflow/react';
import type { Annotation, Item } from '@/data';
import { authorsShort } from '@/lib/format';
import { canvasColor, cardAnnotationId, cardItemId, highlightCard, itemCard, QIPU_EXPANDED, webAddress, type CanvasNode } from '@/lib/canvas';
import { useTypeLabel } from '@/components/library/labels';
import { useBoard } from './boardContext';
import type { CardNode } from './flow';
import { CardFrame, ColorChoice, Sides, tinted, ToolButton } from './tools';
import { highlightColor, useCanvasFiles } from './useCanvasFiles';

/** What is dragged from the Add tab onto the board. */
export const CARD_MIME = 'application/x-qipu-card';
export type CardSource = { kind: 'item'; id: string } | { kind: 'highlight'; id: string };

/** A new card for an item or highlight at this place (its top-left corner); null if it is gone. */
export function useCardMaker() {
  const files = useCanvasFiles();
  return useCallback(
    (id: string, what: CardSource, at: { x: number; y: number }): CanvasNode | null => {
      if (what.kind === 'item') {
        const item = files.item(what.id);
        return item && !item.deletedAt ? itemCard(id, item, at, files.folders, files.untitled) : null;
      }
      const a = files.annotation(what.id);
      const item = a ? files.item(a.itemId) : undefined;
      return a && item ? highlightCard(id, a, item, at, files.color(a)) : null;
    },
    [files],
  );
}

/** "Mayer 2002" (or, for a note, nothing). */
export function itemByline(item: Pick<Item, 'kind' | 'csl' | 'year'>): string {
  if (item.kind === 'note') return '';
  return [authorsShort(item.csl), item.year].filter(Boolean).join(' ');
}

/** "Mayer 2002, p. 12". */
export function highlightPlace(item: Pick<Item, 'kind' | 'csl' | 'year' | 'title'>, a: Pick<Annotation, 'locator'>): string {
  return [itemByline(item) || item.title, a.locator?.trim()].filter(Boolean).join(', ');
}

const cardClass = (selected: boolean) =>
  `h-full w-full overflow-hidden rounded-lg border bg-surface text-ink shadow-sm ${selected ? 'outline outline-2 outline-accent' : ''} border-dust`;

/** The usual toolbar end: the color (when the card takes one) and delete. */
function CardTools(props: { id: string; color?: unknown; colorable?: boolean; children?: React.ReactNode }) {
  const t = useTranslations('canvas');
  const board = useBoard();
  return (
    <>
      {props.children}
      {props.colorable !== false && <ColorChoice value={props.color} onChange={(c) => board.patchCard(props.id, { color: c ?? undefined })} />}
      <ToolButton label={t('deleteCard')} onClick={() => board.remove({ nodes: [props.id] })}>
        <X size={14} />
      </ToolButton>
    </>
  );
}

// ── Text ─────────────────────────────────────────────────────────────────────

export function TextCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const editing = board.editing === id;
  const text = data.card.text ?? '';
  return (
    <>
      <CardFrame
        selected={!!selected}
        showToolbar={!editing}
        toolbar={
          <CardTools id={id} color={data.card.color}>
            <ToolButton label={t('edit')} onClick={() => board.startEditing(id)}>
              <Pencil size={14} />
            </ToolButton>
          </CardTools>
        }
      />
      <div className={`${cardClass(!!selected)} flex text-[13.5px] leading-snug`} style={tinted(data.card.color)}>
        {editing ? (
          <CardEditor text={text} placeholder={t('cardPlaceholder')} onText={(v) => board.setCardText(id, v)} onDone={() => board.stopEditing(id)} />
        ) : text.trim() ? (
          <div className="qipu-canvas-card min-w-0 flex-1 overflow-hidden px-3 py-2">
            <MarkdownPage text={text} />
          </div>
        ) : (
          <p className="px-3 py-2 text-stone">{t('emptyCard')}</p>
        )}
      </div>
    </>
  );
}

function CardEditor(props: { text: string; placeholder: string; onText: (text: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      value={props.text}
      placeholder={props.placeholder}
      onChange={(e) => props.onText(e.target.value)}
      onBlur={props.onDone}
      onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
      className="nodrag nowheel nopan h-full w-full resize-none bg-transparent px-3 py-2 font-mono text-[12.5px] leading-relaxed outline-none placeholder:text-stone"
    />
  );
}

// ── Free text ────────────────────────────────────────────────────────────────

/** Words on the board without a card around them (a title, a note to self). Its color colors the words. */
export function FreeTextCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const editing = board.editing === id;
  const text = data.card.text ?? '';
  const color = canvasColor(data.card.color);
  return (
    <>
      <CardFrame
        selected={!!selected}
        showToolbar={!editing}
        minHeight={28}
        toolbar={
          <CardTools id={id} color={data.card.color}>
            <ToolButton label={t('edit')} onClick={() => board.startEditing(id)}>
              <Pencil size={14} />
            </ToolButton>
          </CardTools>
        }
      />
      <div
        className={`flex h-full w-full rounded-md text-[15px] leading-snug text-ink ${selected || editing ? 'outline outline-1 outline-accent' : 'hover:outline-dashed hover:outline-1 hover:outline-stone'} ${editing ? 'bg-surface' : ''}`}
        style={color ? { color } : undefined}
      >
        {editing ? (
          <CardEditor text={text} placeholder={t('freePlaceholder')} onText={(v) => board.setCardText(id, v)} onDone={() => board.stopEditing(id)} />
        ) : text.trim() ? (
          <div className="qipu-canvas-card qipu-canvas-free min-w-0 flex-1 overflow-hidden px-1 py-0.5">
            <MarkdownPage text={text} />
          </div>
        ) : (
          <p className="px-1 py-0.5 text-stone">{t('emptyCard')}</p>
        )}
      </div>
    </>
  );
}

// ── Items and highlights ─────────────────────────────────────────────────────

/** The kind's color, as a light tint and a soft border. */
const KIND_VAR: Record<Item['kind'], string> = { bibliography: 'var(--kind-bibliography)', source: 'var(--kind-source)', note: 'var(--kind-note)' };
const kindTint = (kind: Item['kind']): React.CSSProperties => ({
  borderColor: `color-mix(in srgb, ${KIND_VAR[kind]} 45%, var(--surface))`,
  backgroundColor: `color-mix(in srgb, ${KIND_VAR[kind]} 7%, var(--surface))`,
});

/**
 * A reference, source or note on the board, as short as can be: its icon and type, its title, and
 * its author and year. Tinted in its kind's color; its size follows its title (it is not resized or colored).
 */
export function ItemCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const typeLabel = useTypeLabel();
  const { itemById } = useLibrary();
  const itemId = cardItemId(data.card);
  const item = itemId ? itemById(itemId) : undefined;
  const gone = !item || !!item.deletedAt;
  // "Mayer 2002"; a note: its year, if it has one.
  const byline = item ? itemByline(item) || (item.year ? String(item.year) : '') : '';
  return (
    <>
      <CardFrame selected={!!selected} resizable={false} toolbar={<CardTools id={id} colorable={false} />} />
      <div
        title={gone ? undefined : t('openHint')}
        className={`${cardClass(!!selected)} flex flex-col gap-1 px-3 py-2 ${gone ? 'border-dashed' : ''}`}
        style={gone ? undefined : kindTint(item.kind)}
      >
        {gone ? (
          <p className="text-[12.5px] text-sage">{t('itemGone', { file: String(data.card.file ?? '') })}</p>
        ) : (
          <>
            <p className="flex items-center gap-1.5 text-[11.5px] text-sage">
              <KindIcon kind={item.kind} type={item.type} size={14} />
              <span className="truncate">{typeLabel(item)}</span>
            </p>
            <p className="text-[13.5px] font-medium leading-snug">{item.title}</p>
            {byline && <p className="truncate text-[12px] text-sage">{byline}</p>}
          </>
        )}
      </div>
    </>
  );
}

/**
 * A highlight on the board, as it is now: its color, its whole quote (or comment) and where it is.
 * A long one shows its start, with "Show all" (kept in the file as qipu-expanded).
 */
export function HighlightCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const { itemById, annotations } = useLibrary();
  const { palette } = usePalette();
  const annotationId = cardAnnotationId(data.card);
  const a = annotations.find((x) => x.id === annotationId && !x.deletedAt);
  const item = a ? itemById(a.itemId) : undefined;
  const color = a ? highlightColor(a, palette.map((p) => p.color)) : (data.card.color ?? null);
  const words = a?.text?.replace(/\s+/g, ' ').trim() ?? '';
  const expanded = data.card[QIPU_EXPANDED] === true;
  // Whether the quote is longer than the short view (then the toggle shows).
  const quote = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = quote.current;
    if (el && !expanded) setLong(el.scrollHeight > el.clientHeight + 1);
  }, [words, expanded]);
  return (
    <>
      {/* Its color is the highlight's, so it has no color choice; its size follows its text. */}
      <CardFrame selected={!!selected} resizable={false} toolbar={<CardTools id={id} colorable={false} />} />
      <div title={a && item ? t('openHighlightHint') : undefined} className={`${cardClass(!!selected)} flex`}>
        <span aria-hidden className="w-1.5 shrink-0" style={color && /^#/.test(color) ? { backgroundColor: color } : undefined} />
        {a && item ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-3 py-2">
            {words ? (
              <p ref={quote} className={`text-[13px] leading-snug ${a.kind === 'highlight' ? 'italic' : ''} ${expanded ? '' : 'line-clamp-[8]'}`}>
                {a.kind === 'highlight' ? `“${words}”` : words}
              </p>
            ) : null}
            {(long || expanded) && (
              <button
                type="button"
                onClick={() => board.patchCard(id, { [QIPU_EXPANDED]: expanded ? undefined : true })}
                onDoubleClick={(e) => e.stopPropagation()}
                className="nodrag self-start rounded text-[12px] text-accent hover:underline"
              >
                {t(expanded ? 'showLess' : 'showAll')}
              </button>
            )}
            <p className="flex items-center gap-1.5 text-[12px] text-sage">
              <KindIcon kind={item.kind} type={item.type} size={12} />
              <span className="truncate">{highlightPlace(item, a)}</span>
            </p>
          </div>
        ) : (
          <div className="min-w-0 flex-1 px-3 py-2 text-[12.5px] text-sage">
            <p className="mb-1 text-[11.5px] uppercase tracking-wide text-stone">{t('highlightGone')}</p>
            <div className="qipu-canvas-card">
              <MarkdownPage text={data.card.text ?? ''} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ── Groups ───────────────────────────────────────────────────────────────────

/** A labelled frame. It lies behind the cards; dragging it moves the cards wholly inside it. */
export function GroupCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const editing = board.editing === id;
  const label = typeof data.card.label === 'string' ? data.card.label : '';
  const style = tinted(data.card.color, 7);
  return (
    <>
      <CardFrame
        selected={!!selected}
        showToolbar={!editing}
        toolbarInside
        minWidth={120}
        minHeight={80}
        toolbar={
          <CardTools id={id} color={data.card.color}>
            <ToolButton label={t('rename')} onClick={() => board.startEditing(id)}>
              <Pencil size={14} />
            </ToolButton>
          </CardTools>
        }
      />
      <div
        className={`h-full w-full rounded-xl border-2 ${style ? '' : 'border-dust bg-sand/30'} ${selected ? 'outline outline-2 outline-accent' : ''}`}
        style={style}
        title={t('groupHint')}
      >
        <div className="px-3 pt-1.5">
          {editing ? (
            <InlineInput
              value={label}
              placeholder={t('groupPlaceholder')}
              onValue={(v) => board.patchCard(id, { label: v || undefined })}
              onDone={() => board.stopEditing(id)}
              className="w-full max-w-xs font-display text-[15px] font-medium"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                board.startEditing(id);
              }}
              className={`font-display text-[15px] font-medium ${label ? 'text-ink' : 'text-stone'}`}
            >
              {label || t('groupPlaceholder')}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

// ── Links ────────────────────────────────────────────────────────────────────

/** A web address: its site and address; double-click (or its button) opens it in a new tab. */
export function LinkCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const editing = board.editing === id;
  const url = typeof data.card.url === 'string' ? data.card.url : '';
  const safe = webAddress(url);
  const host = safe ? new URL(safe).hostname.replace(/^www\./, '') : url;
  return (
    <>
      <CardFrame
        selected={!!selected}
        showToolbar={!editing}
        toolbar={
          <CardTools id={id} color={data.card.color}>
            {safe && (
              <ToolButton label={t('openLink')} onClick={() => openLink(safe)}>
                <OpenExternalIcon size={14} />
              </ToolButton>
            )}
            <ToolButton label={t('editLink')} onClick={() => board.startEditing(id)}>
              <Pencil size={14} />
            </ToolButton>
          </CardTools>
        }
      />
      <div className={`${cardClass(!!selected)} flex flex-col justify-center gap-0.5 px-3 py-2`} style={tinted(data.card.color)} title={safe ? t('openLinkHint') : undefined}>
        {editing ? (
          <LinkEditor url={url} placeholder={t('linkPlaceholder')} onUrl={(v) => board.patchCard(id, { url: v })} onDone={() => board.stopEditing(id)} />
        ) : (
          <>
            <p className="flex items-center gap-1.5 text-[13.5px] font-medium">
              <Link2 size={14} className="shrink-0 text-accent" />
              <span className="truncate">{host || t('linkPlaceholder')}</span>
            </p>
            {url && <p className="truncate text-[11.5px] text-sage">{url}</p>}
          </>
        )}
      </div>
    </>
  );
}

/** Only http and https addresses open, in a new tab that cannot reach back to Qipu. */
export function openLink(url: string) {
  const safe = webAddress(url);
  if (safe) window.open(safe, '_blank', 'noopener,noreferrer');
}

/** The address as typed; a full address (https://…) is kept as written, a bare one gets https://. */
function LinkEditor(props: { url: string; placeholder: string; onUrl: (url: string) => void; onDone: () => void }) {
  const [text, setText] = useState(props.url);
  const finish = () => {
    const typed = text.trim();
    const url = webAddress(typed) ?? (typed && !/^[a-z]+:/i.test(typed) ? webAddress(`https://${typed}`) : null);
    props.onUrl(url ?? '');
    props.onDone();
  };
  return (
    <InlineInput value={text} placeholder={props.placeholder} onValue={setText} onDone={finish} className="w-full text-[12.5px]" />
  );
}

/** A one-line field on a card: Enter or Escape (or clicking away) finishes. */
function InlineInput(props: { value: string; placeholder: string; onValue: (v: string) => void; onDone: () => void; className: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      value={props.value}
      placeholder={props.placeholder}
      aria-label={props.placeholder}
      onChange={(e) => props.onValue(e.target.value)}
      onBlur={props.onDone}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()}
      className={`nodrag nopan rounded border border-accent bg-surface px-1.5 py-0.5 text-ink outline-none ${props.className}`}
    />
  );
}

// ── Other kinds ──────────────────────────────────────────────────────────────

/** A card of a kind Qipu does not draw (a file from Obsidian, say): kept, moved, joined. */
export function OtherCard({ data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const card = data.card;
  const name = [card.label, card.file, card.url].find((v): v is string => typeof v === 'string' && !!v) ?? card.type;
  return (
    <>
      <Sides />
      <div
        title={t('later')}
        className={`h-full w-full rounded-lg border border-dashed px-3 py-2 text-[12.5px] text-sage ${selected ? 'border-accent' : 'border-stone'}`}
      >
        <span className="break-words">{name}</span>
      </div>
    </>
  );
}
