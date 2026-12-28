'use client';

// The small panel that opens while typing [[, @ or # (or with ⌘K / ⌘⇧E or the bar's buttons):
// it searches notes to link, references and highlights to cite, or tags, as you type; arrows
// choose, Enter inserts (for a highlight: the quote with its citation; Shift+Enter: the citation only;
// for a reference: Shift+Enter writes its full reference).

import { useTranslations } from 'next-intl';
import { Plus } from '@/components/ui/icons';
import type { Annotation, Item } from '@/data';
import { KindIcon } from '@/components/shell/KindIcon';
import { TagBadge } from '@/components/tags/TagBadge';
import { authorsShort, foldText } from '@/lib/format';
import { citationFor } from '@/lib/noteFrom';
import { tagLabel, toTagPath } from '@/lib/tags';
import { snippet, type CiteMatches } from './cite';

export type PickerOption =
  | { kind: 'item'; item: Item }
  | { kind: 'newNote'; title: string }
  | { kind: 'tag'; path: string }
  | { kind: 'newTag'; path: string }
  | { kind: 'ref'; item: Item }
  | { kind: 'highlight'; annotation: Annotation; item: Item };

export type PickerKind = 'link' | 'cite' | 'tag';

const LIMIT = 8;

/** What the picker offers for what is being typed. */
export function pickerOptions(kind: 'link' | 'tag', query: string, items: Item[], tagPaths: string[], selfId: string): PickerOption[] {
  const q = foldText(query.trim());
  if (kind === 'link') {
    // [[links]] are between notes; references and sources are cited with @.
    const notes = items.filter((i) => i.kind === 'note' && !i.deletedAt);
    const scored = notes
      .filter((i) => i.id !== selfId)
      .map((item) => {
        const title = foldText(item.title);
        const score = !q ? 1 : title.startsWith(q) ? 2 : title.includes(q) ? 1 : 0;
        return { item, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (b.item.updatedAt ?? '').localeCompare(a.item.updatedAt ?? ''))
      .slice(0, LIMIT)
      .map(({ item }): PickerOption => ({ kind: 'item', item }));
    const exact = notes.some((i) => foldText(i.title) === q);
    return query.trim() && !exact ? [...scored, { kind: 'newNote', title: query.trim() }] : scored;
  }
  const found = tagPaths
    .filter((p) => !q || foldText(tagLabel(p)).includes(q) || foldText(p).includes(q))
    .sort((a, b) => Number(foldText(b).startsWith(q)) - Number(foldText(a).startsWith(q)) || a.localeCompare(b))
    .slice(0, LIMIT)
    .map((path): PickerOption => ({ kind: 'tag', path }));
  const typed = toTagPath(query);
  const exact = typed && tagPaths.some((p) => p.toLowerCase() === typed.toLowerCase());
  return typed && !exact ? [...found, { kind: 'newTag', path: typed }] : found;
}

/** The "@" picker's list: references first, then highlights. */
export function citeOptions(found: CiteMatches): PickerOption[] {
  return [
    ...found.refs.map((item): PickerOption => ({ kind: 'ref', item })),
    ...found.highlights.map(({ annotation, item }): PickerOption => ({ kind: 'highlight', annotation, item })),
  ];
}

const optionKey = (o: PickerOption) =>
  o.kind === 'item' || o.kind === 'ref'
    ? `${o.kind}:${o.item.id}`
    : o.kind === 'highlight'
      ? `h:${o.annotation.id}`
      : `${o.kind}:${'path' in o ? o.path : o.title}`;

const LABEL = { link: 'pickLink', cite: 'pickCite', tag: 'pickTag' } as const;
const HINT = { link: 'pickLinkHint', cite: 'pickCiteHint', tag: 'pickTagHint' } as const;

export function NotePicker(props: {
  kind: PickerKind;
  /** What is typed (to show the part of a highlight that matches). */
  query?: string;
  options: PickerOption[];
  active: number;
  at: { left: number; top: number; bottom: number };
  tagColor: (path: string) => string | null;
  /** A highlight's color (its palette slot, or its original color). */
  highlightColor?: (annotation: Annotation) => string;
  /** On a phone: in its place above the formatting bar, not beside the cursor. */
  docked?: boolean;
  onHover: (i: number) => void;
  onChoose: (option: PickerOption) => void;
}) {
  const t = useTranslations('note');
  const wide = props.kind === 'cite';
  const width = wide ? 400 : 330;
  // Below the cursor, or above it near the bottom of the window.
  const below = props.at.bottom + (wide ? 420 : 260) < window.innerHeight;
  const style = {
    width,
    left: Math.max(8, Math.min(props.at.left, window.innerWidth - width - 10)),
    ...(below ? { top: props.at.bottom + 4 } : { bottom: window.innerHeight - props.at.top + 4 }),
  };
  return (
    <div
      role="listbox"
      aria-label={t(LABEL[props.kind])}
      style={props.docked ? undefined : style}
      className={
        props.docked
          ? 'qipu-larger flex max-h-[min(40%,300px)] shrink-0 flex-col overflow-y-auto overscroll-contain border-t border-dust bg-surface px-2 py-1 shadow-lg [&_[role=option]]:min-h-11'
          : 'fixed z-50 flex max-h-[420px] flex-col gap-0.5 overflow-y-auto rounded-lg border border-dust bg-surface p-1 shadow-lg'
      }
      // Keep the cursor in the text while clicking an option.
      onMouseDown={(e) => e.preventDefault()}
    >
      {props.options.length === 0 && <p className="px-2 py-1.5 text-[12.5px] italic text-stone">{t(HINT[props.kind])}</p>}
      {props.options.map((o, i) => (
        <div key={optionKey(o)} className="contents">
          {(o.kind === 'ref' || o.kind === 'highlight') && props.options[i - 1]?.kind !== o.kind && (
            <p role="presentation" className="px-2 pb-0.5 pt-1.5 font-mono text-[10px] uppercase tracking-wider text-stone">
              {t(o.kind === 'ref' ? 'citeReferences' : 'citeHighlights')}
            </p>
          )}
          <button
            type="button"
            role="option"
            aria-selected={i === props.active}
            // Only a real mouse move chooses (the panel may open under a still pointer).
            onMouseMove={() => i !== props.active && props.onHover(i)}
            onClick={() => props.onChoose(o)}
            className="font-body flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] aria-selected:bg-soft"
          >
            {o.kind === 'item' && (
              <>
                <KindIcon kind={o.item.kind} type={o.item.type} size={14} />
                <span className="min-w-0 flex-1 truncate">{o.item.title}</span>
                {o.item.kind !== 'note' && (
                  <span className="shrink-0 font-mono text-[10.5px] text-stone">
                    {[authorsShort(o.item.csl), o.item.year].filter(Boolean).join(' ')}
                  </span>
                )}
              </>
            )}
            {o.kind === 'ref' && (
              <>
                <KindIcon kind={o.item.kind} type={o.item.type} size={14} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{o.item.title}</span>
                  <span className="truncate font-mono text-[10.5px] text-stone">
                    {[authorsShort(o.item.csl), o.item.year].filter(Boolean).join(' ')} · @{o.item.citekey}
                  </span>
                </span>
              </>
            )}
            {o.kind === 'highlight' && (
              <>
                <span className="mt-1 h-2.5 w-2.5 shrink-0 self-start rounded-full" style={{ background: props.highlightColor?.(o.annotation) }} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 text-[12.5px] leading-snug">{snippet(o.annotation.text ?? '', props.query ?? '')}</span>
                  <span className="truncate font-mono text-[10.5px] text-stone">{citationFor(o.item, o.annotation.locator)}</span>
                </span>
              </>
            )}
            {o.kind === 'newNote' && (
              <>
                <Plus size={14} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1 truncate text-accent">{t('createNote', { title: o.title })}</span>
              </>
            )}
            {o.kind === 'tag' && <TagBadge path={o.path} color={props.tagColor(o.path)} />}
            {o.kind === 'newTag' && (
              <>
                <Plus size={14} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1 truncate text-accent">{t('createTag', { tag: tagLabel(o.path) })}</span>
              </>
            )}
          </button>
        </div>
      ))}
      {props.kind === 'cite' && props.options.length > 0 && !props.docked && (
        <p role="presentation" className="mt-0.5 border-t border-dust px-2 pb-0.5 pt-1.5 text-[11px] text-stone">
          {t(props.options[props.active]?.kind === 'highlight' ? 'citeKeysQuote' : 'citeKeysRef')}
        </p>
      )}
    </div>
  );
}
