'use client';

// "Check citations" (spec §8): the citations of a note that are not Qipu citations yet, one row
// each. The person ticks which to write as [@key], picks the item when several fit, and adds the
// works that are not in the library. Nothing in the note changes until "Apply".

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Modal } from '@/components/ui/Modal';
import { useLibrary } from '@/components/library/LibraryProvider';
import { NewReferenceDialog } from '@/components/details/NewReferenceDialog';
import { draftForIdentifier, type DetailsDraft } from '@/components/details/detailsDraft';
import type { Item } from '@/data';
import { authorsShort } from '@/lib/format';
import type { Identified } from '@/lib/lookup/identify';
import { citationMarkdown, findNoteCitations, type CitedWork, type NoteCitation } from '@/lib/noteCitations';

function identifiedOf(work: CitedWork): Identified {
  if (work.doi) return { kind: 'doi', doi: work.doi };
  if (work.isbn) return { kind: 'isbn', isbn: work.isbn, valid: true };
  return { kind: 'empty' };
}

/** The new reference's form, filled with what the note says of the work. */
function draftOf(work: CitedWork): DetailsDraft {
  const draft = draftForIdentifier(identifiedOf(work));
  return { ...draft, title: work.title ?? '', authors: work.surname ? [{ family: work.surname, given: '' }] : [], date: work.year };
}

export function NoteCitationsDialog({
  body,
  onApply,
  onClose,
}: {
  /** The note's text when the check was asked for (it can't change while the dialog is open). */
  body: string;
  onApply: (changes: { from: number; to: number; insert: string }[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations('note');
  const tCommon = useTranslations('common');
  const { items } = useLibrary();
  // Read again when the library changes: an added work is then matched.
  const found = useMemo(() => findNoteCitations(body, items), [body, items]);
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  /** The person's choice where several items fit: "citation:part" → item id. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<CitedWork | null>(null);

  const chosenFor = (c: NoteCitation): Item[] | null => {
    const chosen = c.parts.map((p, i) => (p.matches.length === 1 ? p.matches[0] : p.matches.find((m) => m.id === picked[`${c.from}:${i}`])));
    return chosen.every(Boolean) ? (chosen as Item[]) : null;
  };
  const ready = found.flatMap((c) => {
    const chosen = skipped.has(c.from) ? null : chosenFor(c);
    return chosen ? [{ from: c.from, to: c.to, insert: citationMarkdown(c, chosen) }] : [];
  });

  // The new reference's form takes the dialog's place; the choices made are kept.
  if (adding) {
    return <NewReferenceDialog identified={identifiedOf(adding)} initial={draftOf(adding)} onSaved={() => undefined} onClose={() => setAdding(null)} />;
  }

  const toggle = (from: number) =>
    setSkipped((s) => {
      const next = new Set(s);
      if (!next.delete(from)) next.add(from);
      return next;
    });

  return (
    <Modal
      title={t('checkCitations')}
      onClose={onClose}
      width="max-w-[640px]"
      footer={
        <>
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {found.length ? tCommon('cancel') : tCommon('close')}
          </button>
          {found.length > 0 && (
            <button
              type="button"
              disabled={!ready.length}
              onClick={() => {
                onApply(ready);
                onClose();
              }}
              className="rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
            >
              {t('citationsApply', { count: ready.length })}
            </button>
          )}
        </>
      }
    >
      <p className="text-[13px] text-sage">{found.length ? t('citationsFound', { count: found.length }) : t('citationsNone')}</p>
      <ul className="flex flex-col divide-y divide-sand">
        {found.map((c) => {
          const chosen = chosenFor(c);
          return (
            <li key={c.from} className="flex items-start gap-2.5 py-2.5">
              <input
                type="checkbox"
                className="mt-1 accent-accent"
                checked={!!chosen && !skipped.has(c.from)}
                disabled={!chosen}
                onChange={() => toggle(c.from)}
                aria-label={c.text}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="break-words text-[13.5px]">{c.text}</p>
                {c.parts.map((p, i) =>
                  p.matches.length === 1 ? (
                    <p key={i} className="truncate text-[12.5px] text-sage">
                      → {authorsShort(p.matches[0].csl)} {p.matches[0].year}: {p.matches[0].title}
                    </p>
                  ) : p.matches.length > 1 ? (
                    <select
                      key={i}
                      value={picked[`${c.from}:${i}`] ?? ''}
                      onChange={(e) => setPicked({ ...picked, [`${c.from}:${i}`]: e.target.value })}
                      aria-label={t('citationsPick')}
                      className="max-w-full rounded-md border border-dust bg-surface px-2 py-1 text-[12.5px]"
                    >
                      <option value="">{t('citationsPick')}</option>
                      {p.matches.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p key={i} className="flex flex-wrap items-center gap-2 text-[12.5px] text-stone">
                      {t('citationsMissing', { work: [p.work.surname, p.work.year].filter(Boolean).join(' ') })}
                      <button type="button" onClick={() => setAdding(p.work)} className="text-accent hover:underline">
                        {t('citationsAdd')}
                      </button>
                    </p>
                  ),
                )}
                {chosen && <p className="break-all font-mono text-[11.5px] text-stone">{citationMarkdown(c, chosen)}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
