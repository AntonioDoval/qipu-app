'use client';

// Authors as links (spec §4, Authors): a name in the list or in Info shows the library filtered by
// that person. Only the name itself is clickable, never the room around it.

import { Fragment } from 'react';
import { useTranslations } from 'next-intl';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { Popover } from '@/components/ui/Popover';
import type { CslName, Item } from '@/data';
import { authorForm, listedPeople, possibleNames } from '@/lib/authors';
import { authorsShort } from '@/lib/format';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';

const surname = (n: CslName) => (n.family ?? n.literal ?? n.given ?? '').trim();

/** A name that filters the library. `alone`: from an open item, where filters left on earlier would hide results. */
function AuthorName({ form, alone, children, className = '' }: { form: string; alone?: boolean; children: React.ReactNode; className?: string }) {
  const t = useTranslations('authors');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const nav = useNavigation();
  const author = lib.authors.byForm.get(form);
  const on = !!ui.query.author && !!author && lib.authors.byForm.get(ui.query.author) === author;
  return (
    <button
      type="button"
      title={t('show', { name: author?.label ?? form })}
      onClick={(e) => {
        e.stopPropagation();
        ui.setAuthor(author?.name ?? form, alone);
        if (alone) nav.go('/library');
      }}
      className={`text-left [font-family:inherit] hover:text-accent hover:underline hover:underline-offset-2 ${on ? 'font-medium text-accent' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

/** The Authors column: "Alberti & Mayer", each name on its own; "et al." lists everyone. */
export function AuthorsCell({ item, plain }: { item: Item; plain?: boolean }) {
  const t = useTranslations('authors');
  const lib = useLibrary();
  const ui = useLibraryUI();
  if (item.kind === 'note') return null;
  const people = listedPeople(item.csl);
  if (plain || !people.length) return <span className="block truncate">{authorsShort(item.csl)}</span>;
  const name = (n: CslName) => (
    <AuthorName form={authorForm(n)} className="min-w-0 truncate">
      {surname(n)}
    </AuthorName>
  );
  return (
    <span className="flex min-w-0 gap-[0.3em]">
      {name(people[0])}
      {people.length === 2 && (
        <>
          <span className="shrink-0">&amp;</span>
          {name(people[1])}
        </>
      )}
      {people.length > 2 && (
        // Clicks here must not select or open the row.
        <span className="shrink-0" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <Popover button={() => 'et al.'} buttonLabel={t('all')} title={t('all')} buttonClassName="[font-family:inherit] hover:text-accent hover:underline hover:underline-offset-2" panelClassName="w-60 p-1">
            {(close) => (
              <ul className="flex max-h-64 flex-col overflow-y-auto">
                {people.map((n, i) => {
                  const author = lib.authors.byForm.get(authorForm(n));
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          ui.setAuthor(author?.name ?? authorForm(n));
                        }}
                        className="font-body flex w-full items-baseline gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-softer"
                      >
                        <span className="min-w-0 flex-1 break-words">{author?.label ?? authorForm(n)}</span>
                        <span className="shrink-0 font-mono text-[11px] text-stone">{author?.itemIds.size}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Popover>
        </span>
      )}
    </span>
  );
}

/** Info: one name per line, with a yellow line when it may be the same person as another. */
export function AuthorLines({ people, alone, plain }: { people: CslName[]; alone: boolean; plain: boolean }) {
  const t = useTranslations('authors');
  const lib = useLibrary();
  const ui = useLibraryUI();
  return (
    <span className="flex flex-col items-start gap-0.5">
      {people.map((n, i) => {
        const form = authorForm(n);
        if (plain) return <span key={i}>{form}</span>;
        const maybe = lib.authorMatchesAvailable ? possibleNames(lib.authors, form) : [];
        return (
          <Fragment key={i}>
            <AuthorName form={form} alone={alone}>
              {form}
            </AuthorName>
            {maybe.length > 0 && (
              <span className="rounded bg-review-doubt px-1.5 py-0.5 text-[12px] leading-snug">
                {t('maybe', { names: maybe.join(' · ') })}{' '}
                <button type="button" onClick={() => ui.checkNames(form)} className="text-accent hover:underline">
                  {t('check')}
                </button>
              </span>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

/** Above the list, while it is filtered by an author who may also appear under another name. */
export function AuthorMaybeBar() {
  const t = useTranslations('authors');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const author = ui.query.author;
  if (!author || !lib.authorMatchesAvailable) return null;
  const maybe = possibleNames(lib.authors, author);
  if (!maybe.length) return null;
  const names = maybe.map((m) => `“${m}” (${lib.authors.byForm.get(m)?.itemIds.size ?? 0})`).join(' · ');
  return (
    <p className="flex flex-wrap gap-x-3 border-b border-review-doubt-line bg-review-doubt px-5 py-1.5 text-[13px] md:px-6">
      <span>{t('maybeBar', { count: maybe.length, names })}</span>
      <button type="button" onClick={() => ui.checkNames(author)} className="text-accent hover:underline">
        {t('checkNames')}
      </button>
    </p>
  );
}
