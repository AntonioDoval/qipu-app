'use client';

// The box at the top of "New reference" (+ Add → Bibliography → Add by hand): type or paste a DOI,
// ISBN or link (recognised as you type) and Search fills in the form below; or leave it empty and
// write the details by hand. Says when the reference is already in the library or the Trash.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useLibrary } from '@/components/library/LibraryProvider';
import { Check, Loader2 } from '@/components/ui/icons';
import { getData, type Item } from '@/data';
import { findSameReference, identify, keysOf, type Identified } from '@/lib/lookup/identify';
import { itemHref } from '@/lib/itemHref';

/** The small label in the box: what Qipu recognises in what was typed. */
function kindLabel(id: Identified): string | null {
  switch (id.kind) {
    case 'doi':
      return 'kindDoi';
    case 'isbn':
      return 'kindIsbn';
    case 'issn':
      return 'kindIssn';
    case 'url':
      return id.doi ? 'kindUrlDoi' : id.isbn ? 'kindUrlIsbn' : 'kindUrl';
    case 'unknown':
      return 'kindUnknown';
    default:
      return null;
  }
}

export function ReferenceSearch(props: {
  onSearch: (id: Identified) => void;
  searching: boolean;
  /** How the last search went; null before the first one. */
  result: { found: boolean; text: string } | null;
  /** Look up by the title written in the form (only offered when there is one). */
  onSearchTitle?: () => void;
  /** Close the window: another reference is opened instead. */
  onClose: () => void;
}) {
  const t = useTranslations('newReference');
  const nav = useNavigation();
  const lib = useLibrary();
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [same, setSame] = useState<{ item: Item; inTrash: boolean } | null>(null);
  const [checking, setChecking] = useState(false);
  const identified = identify(typed);
  const label = kindLabel(identified);
  const working = checking || props.searching;

  /** Look the identifier up, unless it can't be looked up or is already in the library. */
  const submit = async (anyway = false) => {
    setNote(null);
    setSame(null);
    const id = identified;
    if (id.kind === 'empty' || working) return;
    if (id.kind === 'issn') return setNote(t('issnNote'));
    if (id.kind === 'isbn' && !id.valid) return setNote(t('badIsbn'));
    if (id.kind === 'unknown') return setNote(t('unknown'));
    if (!anyway) {
      const inLibrary = findSameReference(lib.items, id);
      if (inLibrary) return setSame({ item: inLibrary, inTrash: false });
      const keys = keysOf(id);
      if (keys.doi || keys.isbn || keys.url) {
        setChecking(true);
        const trash = await getData()
          .listItems({ trash: true })
          .catch(() => [] as Item[]);
        setChecking(false);
        const inTrash = findSameReference(trash, id);
        if (inTrash) return setSame({ item: inTrash, inTrash: true });
      }
    }
    props.onSearch(id);
  };

  const restore = async (item: Item) => {
    nav.start('restoring', item.title);
    try {
      await getData().restoreItems([item.id]);
      await lib.reload();
      props.onClose();
      nav.go(itemHref(item.id));
    } catch (e) {
      nav.stop();
      setNote(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[14px] font-medium">{t('searchTitle')}</span>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="relative flex min-w-0 flex-1 items-center">
          <input
            autoFocus
            value={typed}
            // While it looks up, what was typed stays: the answer is about it.
            readOnly={working}
            onChange={(e) => {
              setTyped(e.target.value);
              setNote(null);
              setSame(null);
            }}
            placeholder={t('identifierPlaceholder')}
            aria-label={t('identifierLabel')}
            aria-describedby="identifier-kind"
            spellCheck={false}
            autoComplete="off"
            className={`w-full min-w-0 rounded-md border border-dust bg-surface py-1.5 pl-3 text-[13.5px] outline-none placeholder:text-stone focus:border-accent2 ${label ? 'pr-28' : 'pr-3'}`}
          />
          {label && (
            <span
              id="identifier-kind"
              aria-live="polite"
              data-unknown={identified.kind === 'unknown' || undefined}
              className="pointer-events-none absolute right-2 rounded bg-soft px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-accent data-[unknown]:bg-sand data-[unknown]:text-stone"
            >
              {t(label)}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={identified.kind === 'empty' || working}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-40"
        >
          {working && <Loader2 size={14} className="animate-spin" />}
          {t('search')}
        </button>
      </form>
      {same ? (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
          <span className="min-w-0 flex-1 text-accent2">{t(same.inTrash ? 'sameInTrash' : 'sameInLibrary', { title: same.item.title })}</span>
          {same.inTrash ? (
            <button type="button" onClick={() => void restore(same.item)} className="text-accent hover:underline">
              {t('restore')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                props.onClose();
                nav.go(itemHref(same.item.id));
              }}
              className="text-accent hover:underline"
            >
              {t('openIt')}
            </button>
          )}
          <button type="button" onClick={() => void submit(true)} className="text-accent hover:underline">
            {t('addAnyway')}
          </button>
        </div>
      ) : note ? (
        <p role="alert" className="text-[12.5px] text-accent2">
          {note}
        </p>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[12.5px] text-sage">
          <p role="status">
            {props.searching ? (
              t('searching')
            ) : props.result ? (
              <>
                {props.result.found && <Check size={13} className="mr-1 inline text-kind-source" />}
                {props.result.text}
              </>
            ) : (
              t('searchHint')
            )}
          </p>
          {props.onSearchTitle && !working && (
            <button type="button" onClick={props.onSearchTitle} className="shrink-0 text-accent hover:underline">
              {t('searchByTitle')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
