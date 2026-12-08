'use client';

// The small panel that opens while typing [[ or # (or with ⌘K / ⌘⇧E or the bar's buttons):
// it searches items and notes, or tags, as you type; arrows choose, Enter inserts.

import { useTranslations } from 'next-intl';
import { Plus } from '@/components/ui/icons';
import type { Item } from '@/data';
import { KindIcon } from '@/components/shell/KindIcon';
import { TagBadge } from '@/components/tags/TagBadge';
import { authorsShort, foldText } from '@/lib/format';
import { tagLabel, toTagPath } from '@/lib/tags';

export type PickerOption =
  | { kind: 'item'; item: Item }
  | { kind: 'newNote'; title: string }
  | { kind: 'tag'; path: string }
  | { kind: 'newTag'; path: string };

const LIMIT = 8;

/** What the picker offers for what is being typed. */
export function pickerOptions(kind: 'link' | 'tag', query: string, items: Item[], tagPaths: string[], selfId: string): PickerOption[] {
  const q = foldText(query.trim());
  if (kind === 'link') {
    const scored = items
      .filter((i) => i.id !== selfId && !i.deletedAt)
      .map((item) => {
        const title = foldText(item.title);
        const who = foldText(`${item.creatorsText ?? ''} ${item.year ?? ''} ${item.citekey ?? ''}`);
        const score = !q ? 1 : title.startsWith(q) ? 3 : title.includes(q) ? 2 : who.includes(q) ? 1 : 0;
        return { item, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (b.item.updatedAt ?? '').localeCompare(a.item.updatedAt ?? ''))
      .slice(0, LIMIT)
      .map(({ item }): PickerOption => ({ kind: 'item', item }));
    const exact = items.some((i) => foldText(i.title) === q);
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

export function NotePicker(props: {
  kind: 'link' | 'tag';
  options: PickerOption[];
  active: number;
  at: { left: number; top: number; bottom: number };
  tagColor: (path: string) => string | null;
  onHover: (i: number) => void;
  onChoose: (option: PickerOption) => void;
}) {
  const t = useTranslations('note');
  // Below the cursor, or above it near the bottom of the window.
  const below = props.at.bottom + 260 < window.innerHeight;
  const style = {
    left: Math.max(8, Math.min(props.at.left, window.innerWidth - 340)),
    ...(below ? { top: props.at.bottom + 4 } : { bottom: window.innerHeight - props.at.top + 4 }),
  };
  return (
    <div
      role="listbox"
      aria-label={t(props.kind === 'link' ? 'pickLink' : 'pickTag')}
      style={style}
      className="fixed z-50 flex w-[330px] flex-col gap-0.5 rounded-lg border border-dust bg-surface p-1 shadow-lg"
      // Keep the cursor in the text while clicking an option.
      onMouseDown={(e) => e.preventDefault()}
    >
      {props.options.length === 0 && <p className="px-2 py-1.5 text-[12.5px] italic text-stone">{t(props.kind === 'link' ? 'pickLinkHint' : 'pickTagHint')}</p>}
      {props.options.map((o, i) => (
        <button
          key={o.kind === 'item' ? o.item.id : `${o.kind}:${'path' in o ? o.path : o.title}`}
          type="button"
          role="option"
          aria-selected={i === props.active}
          onMouseEnter={() => props.onHover(i)}
          onClick={() => props.onChoose(o)}
          className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] aria-selected:bg-soft"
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
      ))}
    </div>
  );
}
