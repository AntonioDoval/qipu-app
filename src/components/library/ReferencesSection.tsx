'use client';

// "Cites" and "Cited by" in an item's Info panel (spec §11, Citations between items): the other items
// of the library this one cites and the ones that cite it, with the page. A probable match waits for
// the person to confirm or reject it. Hidden until the database has the citation tables.

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Check, Copy, X } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toaster';
import { KindIcon } from '@/components/shell/KindIcon';
import type { Item, ItemReference } from '@/data';
import { toBibtex } from '@/lib/export/bibtex';
import { shortLabel } from '@/lib/format';
import { useLibrary } from './LibraryProvider';

/** Citations the person has not rejected, sure and confirmed ones first, then by page. */
function ordered(refs: ItemReference[]): ItemReference[] {
  const sureFirst = (r: ItemReference) => (r.status === 'confirmed' || r.confidence === 'sure' ? 0 : 1);
  return refs.filter((r) => r.status !== 'rejected').sort((a, b) => sureFirst(a) - sureFirst(b) || a.page - b.page);
}

export function ReferencesSection({ item, inTrash }: { item: Item; inTrash: boolean }) {
  const t = useTranslations('details');
  const { references, referencesAvailable, referenceScan, scanReferences, setReferenceStatus, itemById } = useLibrary();
  const { toast } = useToast();
  if (!referencesAvailable || item.kind === 'note') return null;

  const live = (id: string | null) => (id ? itemById(id) : undefined);
  const cites = ordered(references.filter((r) => r.citingItemId === item.id && live(r.citedItemId) && !live(r.citedItemId)?.deletedAt));
  const citedBy = ordered(references.filter((r) => r.citedItemId === item.id && live(r.citingItemId) && !live(r.citingItemId)?.deletedAt));
  const busy = referenceScan != null;

  const decide = async (r: ItemReference, status: ItemReference['status']) => {
    try {
      await setReferenceStatus(r.id, status);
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
    <ul className="flex flex-col gap-1">
      {rows.map((r) => {
        const other = live(side === 'cited' ? r.citedItemId : r.citingItemId);
        if (!other) return null;
        const probable = r.status === 'auto' && r.confidence === 'probable';
        return (
          <li key={r.id} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2 text-[12.5px]">
              <Link href={`/item/${other.id}`} title={r.snippet} className="flex min-w-0 flex-1 items-center gap-2 hover:text-accent">
                <KindIcon kind={other.kind} type={other.type} size={13} />
                <span className="truncate">{other.title}</span>
              </Link>
              <span className="shrink-0 text-[11.5px] text-stone" title={shortLabel(other)}>{t('refPage', { page: r.page })}</span>
              {!inTrash && (
                <button type="button" onClick={() => void decide(r, 'rejected')} aria-label={t('refReject')} title={t('refReject')} className="shrink-0 text-stone hover:text-ink">
                  <X size={12} />
                </button>
              )}
            </div>
            {probable && !inTrash && (
              <div className="ml-5 flex items-center gap-2 text-[11.5px] text-stone">
                <span>{t('refProbable')}</span>
                <button type="button" onClick={() => void decide(r, 'confirmed')} className="flex items-center gap-0.5 text-accent hover:underline">
                  <Check size={11} /> {t('refConfirm')}
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-mono text-[10px] font-normal uppercase tracking-wider text-sage">{t('cites')}</h3>
        {cites.length ? list(cites, 'cited') : <p className="text-[12.5px] italic text-stone">{t('refNone')}</p>}
        <div className="flex flex-wrap gap-3 text-[12px]">
          {!inTrash && (
            <button type="button" disabled={busy} onClick={() => void scanReferences({ itemId: item.id })} className="text-accent hover:underline disabled:text-stone disabled:no-underline">
              {referenceScan ? t('refFinding', { done: referenceScan.done, total: referenceScan.total }) : t('refFind')}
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
      </section>
    </>
  );
}
