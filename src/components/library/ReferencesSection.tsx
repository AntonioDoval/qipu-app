'use client';

// "Citations" in an item's Info panel, "Cites" and then "Cited by" (spec §11, Citations between items): the other items
// of the library this one cites and the ones that cite it, with the page. Only sure and confirmed
// ones are listed; possible ones are counted and decided in the citation review (which reads the
// item's text). Hidden until the database has the citation tables.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Copy, X } from '@/components/ui/icons';
import { ReferenceScanDialog } from '@/components/graph/ReferenceScanDialog';
import { useToast } from '@/components/ui/Toaster';
import type { Item, ItemReference } from '@/data';
import { toBibtex } from '@/lib/export/bibtex';
import { shortLabel } from '@/lib/format';
import { useLibrary } from './LibraryProvider';
import { InfoGroup, InfoSection, ItemCard, ShortList } from './infoParts';
import { ReferenceReviewDialog } from './ReferenceReviewDialog';

/** Cards shown before "show more". */
const SHOWN = 4;

const isSure = (r: ItemReference) => r.status === 'confirmed' || (r.status === 'auto' && r.confidence === 'sure');
const isPossible = (r: ItemReference) => r.status === 'auto' && r.confidence === 'probable';

export function ReferencesSection({ item, inTrash }: { item: Item; inTrash: boolean }) {
  const t = useTranslations('details');
  const { references, referencesAvailable, setReferenceStatus, itemById } = useLibrary();
  const { toast } = useToast();
  const [reviewing, setReviewing] = useState(false);
  const [searching, setSearching] = useState(false);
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
    <ShortList
      entries={rows}
      shown={SHOWN}
      more={(count) => t('refShowMore', { count })}
      render={(r) => {
        const other = live(side === 'cited' ? r.citedItemId : r.citingItemId);
        if (!other) return null;
        return (
          <ItemCard key={r.id} item={other} title={r.snippet}>
            {!inTrash && (
              <button type="button" onClick={() => void reject(r)} aria-label={t('refReject')} title={t('refReject')} className="qipu-card-action shrink-0 text-stone hover:text-ink">
                <X size={12} />
              </button>
            )}
            <span className="shrink-0 text-[11.5px] text-stone" title={shortLabel(other)}>
              {t('refPage', { page: r.page })}
            </span>
          </ItemCard>
        );
      }}
    />
  );

  const possible = (rows: ItemReference[], key: 'refPossible' | 'refPossibleThere') => {
    const count = rows.filter(isPossible).length;
    return count > 0 ? <p className="rounded-md bg-review-doubt px-2.5 py-1 text-[12px]">{t(key, { count })}</p> : null;
  };

  // A side with nothing found and nothing to decide has no label of its own.
  const hasCites = cites.length > 0 || mine.some(isPossible);
  const hasCitedBy = citedBy.length > 0 || theirs.some(isPossible);

  return (
    <>
      <InfoSection label={t('citations')}>
        <div className="flex flex-col gap-3">
          {!hasCites && !hasCitedBy && <p className="text-[12.5px] italic text-stone">{t('refNone')}</p>}
          {hasCites && (
            <InfoGroup label={t('cites')} count={cites.length}>
              {list(cites, 'cited')}
              {possible(mine, 'refPossible')}
            </InfoGroup>
          )}
          {hasCitedBy && (
            <InfoGroup label={t('citedBy')} count={citedBy.length}>
              {list(citedBy, 'citing')}
              {possible(theirs, 'refPossibleThere')}
            </InfoGroup>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] empty:hidden">
            {!inTrash && item.hasTextLayer && (
              <button type="button" onClick={() => setReviewing(true)} title={t('refOpenReview')} className="text-accent hover:underline">
                {t('refReview')}
              </button>
            )}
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
        </div>
      </InfoSection>
      {reviewing && <ReferenceReviewDialog item={item} onClose={() => setReviewing(false)} />}
      {searching && <ReferenceScanDialog all onClose={() => setSearching(false)} />}
    </>
  );
}
