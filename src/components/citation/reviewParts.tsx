'use client';

// Pieces shared by the two citation reviews: a note's (spec §8) and an item's PDF text (§11).

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { draftForIdentifier, type DetailsDraft } from '@/components/details/detailsDraft';
import type { Item } from '@/data';
import { foldText } from '@/lib/format';
import type { Identified } from '@/lib/lookup/identify';
import type { CitedWork } from '@/lib/noteCitations';

/** Ready (green), in doubt (yellow), not in the library (red). */
export type ReviewState = 'ready' | 'doubt' | 'missing';
export const TONE: Record<ReviewState, string> = { ready: 'bg-review-ready', doubt: 'bg-review-doubt', missing: 'bg-review-missing' };
export const UNDERLINE: Record<ReviewState, string> = { ready: 'border-review-ready-line', doubt: 'border-review-doubt-line', missing: 'border-review-missing-line' };
export const INPUT = 'w-full min-w-0 rounded-md border border-dust bg-surface px-2 py-1 text-[13px]';

export function identifiedOf(work: CitedWork): Identified {
  if (work.doi) return { kind: 'doi', doi: work.doi };
  if (work.isbn) return { kind: 'isbn', isbn: work.isbn, valid: true };
  return { kind: 'empty' };
}

/** The new reference's form, filled with what the text says of the work. */
export function draftOf(work: CitedWork): DetailsDraft {
  const draft = draftForIdentifier(identifiedOf(work));
  const date = /^\d{4}/.exec(work.year)?.[0] ?? '';
  return { ...draft, title: work.title ?? '', authors: work.surname ? [{ family: work.surname, given: '' }] : [], date };
}

/** A work in a card: title, the authors' full names and where it was published. */
export function WorkDetails({ item }: { item: Item }) {
  const t = useTranslations('note');
  const csl = item.csl;
  const edited = !csl.author?.length && !!csl.editor?.length;
  const people = [csl.author, csl.editor, csl.interviewer].find((l) => l && l.length > 0) ?? [];
  const names = people.map((p) => p.literal ?? [p.given, p.family].filter(Boolean).join(' ')).join(', ');
  const journal = csl['container-title'];
  const volume = [csl.volume, csl.issue ? `(${csl.issue})` : ''].filter(Boolean).join('');
  const rest = [journal ? volume : '', journal ? csl.page : '', [csl.publisher, csl['publisher-place']].filter(Boolean).join(', ')].filter(Boolean).join(', ');
  return (
    <span className="flex min-w-0 flex-col break-words">
      <span className="text-[13px] font-semibold leading-snug">{item.title}</span>
      {names && <span className="mt-0.5 text-[12.5px]">{edited ? t('citationsEditors', { names }) : names}</span>}
      <span className="text-[12px] text-sage">
        {journal && <i>{journal}</i>}
        {journal && rest && ', '}
        {rest}
        {(journal || rest) && item.year ? ' · ' : ''}
        {item.year}
      </span>
    </span>
  );
}

/** "Choose another item…": a search of the library by title, author and year. */
export function ItemSearch({ items, onPick }: { items: Item[]; onPick: (item: Item) => void }) {
  const t = useTranslations('note');
  const [query, setQuery] = useState('');
  const found = useMemo(() => {
    const words = foldText(query).split(/\s+/);
    return items
      .filter((i) => !i.deletedAt && i.kind !== 'note' && i.citekey)
      .filter((i) => {
        const hay = foldText(`${i.title} ${i.citekey} ${(i.csl.author ?? []).map((a) => a.family ?? a.literal ?? '').join(' ')} ${i.year ?? ''}`);
        return words.every((w) => hay.includes(w));
      })
      .slice(0, 6);
  }, [items, query]);
  return (
    <div className="flex flex-col gap-1">
      <input autoFocus className={INPUT} placeholder={t('citationsSearch')} aria-label={t('citationsSearch')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {found.map((m) => (
        <button key={m.id} type="button" onClick={() => onPick(m)} className="font-body truncate rounded-md bg-surface px-2.5 py-1 text-left text-[12.5px] hover:bg-soft">
          {m.title} {m.year ? `(${m.year})` : ''}
        </button>
      ))}
    </div>
  );
}
