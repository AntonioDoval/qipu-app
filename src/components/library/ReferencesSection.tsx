'use client';

// "Cites" and "Cited by" in an item's Info panel (spec §11, Citations between items): the other items
// of the library this one cites and the ones that cite it, with the page. Only sure and confirmed
// ones are listed; possible ones are counted and decided in the citation review (which reads the
// item's text). Hidden until the database has the citation tables.

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Copy, X } from '@/components/ui/icons';
import { ReferenceScanDialog } from '@/components/graph/ReferenceScanDialog';
import { useToast } from '@/components/ui/Toaster';
import { KindIcon } from '@/components/shell/KindIcon';
import type { Item, ItemReference } from '@/data';
import { toBibtex } from '@/lib/export/bibtex';
import { shortLabel } from '@/lib/format';
import { useLibrary } from './LibraryProvider';
import { ReferenceReviewDialog } from './ReferenceReviewDialog';

/** Rows shown before "show more". */
const SHOWN = 5;

const isSure = (r: ItemReference) => r.status === 'confirmed' || (r.status === 'auto' && r.confidence === 'sure');
const isPossible = (r: ItemReference) => r.status === 'auto' && r.confidence === 'probable';

export function ReferencesSection({ item, inTrash }: { item: Item; inTrash: boolean }) {
  const t = useTranslations('details');
  const { references, referencesAvailable, setReferenceStatus, itemById } = useLibrary();
  const { toast } = useToast();
  const [reviewing, setReviewing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [more, setMore] = useState({ cited: false, citing: false });
  if (!referencesAvailable || item.kind === 'note') return null;

  const live = (id: string | null) => (id ? itemById(id) : undefined);
  const there = (id: string | null) => !!live(id) && !live(id)?.deletedAt;
  const byPage = (refs: ItemReference[]) => [...refs].sort((a, b) => a.page - b.page);
  const mine = references.filter((r) => r.citingItemId === item.id && there(r.citedItemId));
  const theirs = references.filter((r) => r.citedItemId === item.id && there(r.citingItemId));
  const cites = byPage(mine.filter(isSure));
  const citedBy = byPage(theirs.filter(isSure));

  const reject = async (r: ItemReference) => {
    try {
      await setReferenceStatus(r.id, 'rejected');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const copyBibtex = async () => {
    const works = cites.map((r) => live(r.citedItemId)).filter((i): i is Item => !!i);
    try {
      await navigator.clipboard.writeText(toBibtex(works));
      toast(t('refCopied', { count: works.length }));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const list = (rows: ItemReference[], side: 'cited' | 'citing') => (
    <>
      <ul className="flex flex-col gap-1">
        {(more[side] ? rows : rows.slice(0, SHOWN)).map((r) => {
          const other = live(side === 'cited' ? r.citedItemId : r.citingItemId);
          if (!other) return null;
          return (
            <li key={r.id} className="flex items-center gap-2 text-[12.5px]">
              <Link href={`/item/${other.id}`} title={r.snippet} className="flex min-w-0 flex-1 items-center gap-2 hover:text-accent">
                <KindIcon kind={other.kind} type={other.type} size={13} />
                <span className="truncate">{other.title}</span>
              </Link>
              <span className="shrink-0 text-[11.5px] text-stone" title={shortLabel(other)}>{t('refPage', { page: r.page })}</span>
              {!inTrash && (
                <button type="button" onClick={() => void reject(r)} aria-label={t('refReject')} title={t('refReject')} className="shrink-0 text-stone hover:text-ink">
                  <X size={12} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setMore({ ...more, [side]: !more[side] })} className="self-start text-[12px] text-accent hover:underline">
          {more[side] ? t('refShowLess') : t('refShowMore', { count: rows.length - SHOWN })}
        </button>
      )}
    </>
  );

  const possible = (rows: ItemReference[], key: 'refPossible' | 'refPossibleThere') => {
    const count = rows.filter(isPossible).length;
    return count > 0 ? <p className="rounded-md bg-review-doubt px-2.5 py-1 text-[12px]">{t(key, { count })}</p> : null;
  };

  return (
    <>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-mono text-[10px] font-normal uppercase tracking-wider text-sage">{t('cites')}</h3>
        {cites.length ? list(cites, 'cited') : <p className="text-[12.5px] italic text-stone">{t('refNone')}</p>}
        {possible(mine, 'refPossible')}
        {!inTrash && item.hasTextLayer && (
          <button type="button" onClick={() => setReviewing(true)} className="rounded-md border border-dust bg-surface px-2.5 py-1 text-[12.5px] hover:border-stone">
            {t('refOpenReview')}
          </button>
        )}
        <div className="flex flex-wrap gap-3 text-[12px]">
          {!inTrash && (
            <button type="button" onClick={() => setSearching(true)} className="text-accent hover:underline">
              {t('refFind')}
            </button>
          )}
          {cites.length > 0 && (
            <button type="button" onClick={() => void copyBibtex()} className="flex items-center gap-1 text-accent hover:underline">
              <Copy size={11} /> {t('refCopyBibtex')}
            </button>
          )}
        </div>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-mono text-[10px] font-normal uppercase tracking-wider text-sage">{t('citedBy')}</h3>
        {citedBy.length ? list(citedBy, 'citing') : <p className="text-[12.5px] italic text-stone">{t('refNone')}</p>}
        {possible(theirs, 'refPossibleThere')}
      </section>
      {reviewing && <ReferenceReviewDialog item={item} onClose={() => setReviewing(false)} />}
      {searching && <ReferenceScanDialog all onClose={() => setSearching(false)} />}
    </>
  );
}
