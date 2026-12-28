'use client';

// The pieces of the Info panel (spec §6, Info): sections with a line above and a title that stands
// out, small cards for the items listed, and long lists cut short with "N more".

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { KindIcon } from '@/components/shell/KindIcon';
import type { Item } from '@/data';
import { itemHref } from '@/lib/itemHref';

/** A thin line, a title (with how many there are, and an action at its right) and the content. */
export function InfoSection(props: { label: string; count?: number; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-dust pt-3">
      <div className="flex min-h-6 items-center gap-2">
        <h3 className="font-mono text-[11.5px] font-semibold uppercase tracking-wider text-sage">{props.label}</h3>
        {!!props.count && <span className="font-mono text-[11px] text-stone">{props.count}</span>}
        {props.action && <div className="ml-auto shrink-0">{props.action}</div>}
      </div>
      {props.children}
    </section>
  );
}

/** A list inside a section, under a small label of its own (Cites, Cited by). */
export function InfoGroup({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="font-mono text-[10px] font-normal text-sage">
        {label} {count > 0 && <span className="text-stone">{count}</span>}
      </h4>
      {children}
    </div>
  );
}

const card = 'rounded-md border border-dust bg-surface text-[12.5px] leading-snug hover:border-stone';

/** An item listed in the panel, as a small card that opens it. `children` go at its right end. */
export function ItemCard({ item, title, children }: { item: Item; title?: string; children?: React.ReactNode }) {
  return (
    <div className={`qipu-card flex items-center gap-2 pr-2 ${card}`}>
      <Link href={itemHref(item.id)} title={title} className="flex min-w-0 flex-1 items-center gap-2 py-[2px] pl-2 hover:text-accent">
        <KindIcon kind={item.kind} type={item.type} size={13} />
        <span className="truncate">{item.title}</span>
      </Link>
      {children}
    </div>
  );
}

/** The same card for something that is not an item (a highlight a note quotes). */
export function ButtonCard({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`font-body flex items-start gap-2 px-2 py-1 text-left ${card}`}>
      {children}
    </button>
  );
}

/**
 * The first entries of a list and a link that shows the rest. One entry alone is never hidden: the
 * link would take its place. Give it a `key` with the item's id, so another item starts cut short.
 */
export function ShortList<T>(props: {
  entries: T[];
  shown: number;
  render: (entry: T) => React.ReactNode;
  /** The link's text, given how many are hidden. */
  more: (count: number) => string;
  /** Badges side by side instead of cards one under the other. */
  inline?: boolean;
}) {
  const t = useTranslations('details');
  const [all, setAll] = useState(false);
  const { entries, shown } = props;
  if (!entries.length) return null;
  const long = entries.length > shown + 1;
  return (
    <div className={props.inline ? 'flex flex-wrap items-center gap-1.5' : 'flex flex-col gap-1'}>
      {(long && !all ? entries.slice(0, shown) : entries).map(props.render)}
      {long && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="self-start text-[12px] text-accent hover:underline">
          {all ? t('refShowLess') : props.more(entries.length - shown)}
        </button>
      )}
    </div>
  );
}
