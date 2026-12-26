'use client';

// "+ Add → Bibliography → Add by hand": a reference without a PDF. The usual details form, empty, with
// a box on top (ReferenceSearch) for a DOI, ISBN or link: Search looks the details up (CrossRef,
// OpenLibrary, Google Books: only the DOI or ISBN is sent) and fills the form with what is found.
// Nothing found, offline, or a plain web page: the form keeps what was typed, with a short message.
// From a citation that is not in the library (`initial`), the form starts with what is known instead.
// Saving creates a reference without a PDF and opens it.
// "+ Add → Source → A web page or post" (`web`): the same form as a *Web page* source (or a *Post*),
// with today as the date accessed and no lookup; its PDF print is attached later (Attach PDF).

import { useEffect, useRef, useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { getData, type Item } from '@/data';
import { lookupDetails, lookupIdentifier, type Candidate } from '@/lib/lookup';
import { keysOf, type Identified } from '@/lib/lookup/identify';
import { useLibrary } from '@/components/library/LibraryProvider';
import { DetailsScreen } from './DetailsScreen';
import { ReferenceSearch } from './ReferenceSearch';
import { DetailsForm, type LookupState } from './DetailsForm';
import { applyKeepingTyped, cluesFromDraft, draftForIdentifier, draftForLink, draftToInput, type DetailsDraft } from './detailsDraft';
import { useSourceTypes } from './useDetails';
import { itemHref } from '@/lib/itemHref';

type Notice = 'found' | 'notFound' | 'plainLink' | null;

const NOTHING: Identified = { kind: 'empty' };

export function NewReferenceDialog({
  identified = NOTHING,
  web = false,
  initial,
  onSaved,
  onClose,
}: {
  /** The DOI, ISBN or link of a note's citation, looked up at once. */
  identified?: Identified;
  web?: boolean;
  /** What is already known of the work (a note's citation): the form starts with it. */
  initial?: DetailsDraft;
  /** Instead of opening the new item: the person stays where they were. */
  onSaved?: (item: Item) => void;
  onClose: () => void;
}) {
  const t = useTranslations('newReference');
  const tForm = useTranslations('form');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const nav = useNavigation();
  const [draft, setDraft] = useState<DetailsDraft>(() =>
    initial ?? (web ? draftForLink(identified.kind === 'url' ? identified.url : '') : draftForIdentifier(identified)),
  );
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const keys = web ? {} : keysOf(identified);
  const canLookUp = !!(keys.doi || keys.isbn);
  // Without a DOI or ISBN, a known title is looked up (the title is all that is sent).
  const byTitle = !canLookUp && !!initial?.title;
  const [lookup, setLookup] = useState<LookupState>(canLookUp || byTitle ? 'searching' : 'idle');
  const [notice, setNotice] = useState<Notice>(!web && identified.kind === 'url' && !canLookUp ? 'plainLink' : null);
  /** With the search box: what its last search says under it. */
  const [result, setResult] = useState<{ found: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceTypes, addSourceType] = useSourceTypes();
  // Once the person types in the form, a late answer from the lookup no longer overwrites it.
  const dirty = useRef(false);
  const withSearch = !web && !initial;

  useEffect(() => {
    if (web) return;
    const keys = keysOf(identified);
    if (!keys.doi && !keys.isbn) return;
    let alive = true;
    void lookupIdentifier(keys).then((found) => {
      if (!alive) return;
      setCandidates(found);
      setLookup('done');
      setNotice(found.length ? 'found' : 'notFound');
      if (found.length && !dirty.current) setDraft((d) => applyKeepingTyped(d, found[0]));
    });
    return () => {
      alive = false;
    };
  }, [identified, web]);

  useEffect(() => {
    if (!byTitle || !initial) return;
    let alive = true;
    void lookupDetails(cluesFromDraft(initial)).then((all) => {
      if (!alive) return;
      const found = all.filter((c) => c.source !== 'pdf');
      setCandidates(found);
      setLookup('done');
      // Only a close match fills the form by itself; the others are there to choose.
      if (found[0]?.confidence !== 'low' && found[0] && !dirty.current) setDraft((d) => applyKeepingTyped(d, found[0]));
    });
    return () => {
      alive = false;
    };
  }, [byTitle, initial]);

  const searchAgain = async () => {
    setLookup('searching');
    const found = (await lookupDetails(cluesFromDraft(draft))).filter((c) => c.source !== 'pdf');
    setCandidates(found);
    setLookup('done');
  };

  /** Fill the form with what a search found, unless the person wrote in it meanwhile (then it is there to choose). */
  const fillWith = (found: Candidate[], { fill, wrote }: { fill: boolean; wrote: boolean }) => {
    const applied = fill && !dirty.current ? found[0] : undefined;
    if (applied) setDraft((d) => applyKeepingTyped(d, applied));
    // What was written by hand before the search is still there: the next search must keep it too.
    else if (wrote) dirty.current = true;
    // One result, already in the form: nothing to choose from.
    setCandidates(applied && found.length === 1 ? null : found);
    setLookup('done');
  };

  /** The search box: a DOI, ISBN or link. */
  const search = async (id: Identified) => {
    const keys = keysOf(id);
    const typed = keys.doi ?? keys.isbn ?? keys.url ?? '';
    const start = draftForIdentifier(id);
    // Written by hand: keep it and add the identifier. Otherwise (empty, or from an earlier search) start again.
    const wrote = dirty.current;
    if (wrote) setDraft((d) => ({ ...d, fields: { ...d.fields, ...start.fields } }));
    else setDraft(start);
    setCandidates(null);
    if (!keys.doi && !keys.isbn) {
      setLookup('idle');
      return setResult({ found: false, text: t('plainLink') });
    }
    setLookup('searching');
    dirty.current = false;
    const found = await lookupIdentifier(keys);
    setResult(found.length ? { found: true, text: t('foundIn', { source: tForm(`from_${found[0].source}`) }) } : { found: false, text: t('notFound', { id: typed }) });
    fillWith(found, { fill: true, wrote });
  };

  /** Without an identifier: by the title written in the form. */
  const searchTitle = async () => {
    const wrote = dirty.current;
    setLookup('searching');
    setCandidates(null);
    dirty.current = false;
    const found = (await lookupDetails({ ...cluesFromDraft(draft), dois: [], isbns: [] })).filter((c) => c.source !== 'pdf');
    setResult({ found: found.length > 0, text: t(found.length ? 'foundByTitle' : 'notFoundByTitle') });
    // By title it may be another work: always for the person to choose.
    fillWith(found, { fill: false, wrote });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const input = draftToInput(draft, { csl: {} });
      const metadata = Object.fromEntries(Object.entries(input.metadata).filter(([, v]) => v !== undefined));
      const item = await getData().createItem({
        kind: input.kind,
        type: input.type,
        title: input.title,
        csl: input.csl,
        ...(input.kind === 'source' ? { metadata } : {}),
      });
      lib.upsertItem(item);
      onClose();
      if (onSaved) onSaved(item);
      else nav.go(itemHref(item.id), item.title);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const typed =
    identified.kind === 'doi'
      ? identified.doi
      : identified.kind === 'isbn'
        ? identified.isbn
        : identified.kind === 'url'
          ? (identified.doi ?? identified.isbn ?? identified.url)
          : '';

  return (
    <DetailsScreen
      title={t(web ? 'titleWeb' : 'title')}
      onClose={onClose}
      busy={busy}
      notice={notice ? t(notice, { id: typed }) : undefined}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || !draft.title.trim()}
            title={draft.title.trim() ? undefined : t('needed')}
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {busy && <Loader2 size={14} className="animate-spin" />} {t(web ? 'saveSource' : 'save')}
          </button>
        </>
      }
    >
      <DetailsForm
        draft={draft}
        onChange={(d) => {
          dirty.current = true;
          setDraft(d);
        }}
        sourceTypes={sourceTypes}
        onAddSourceType={addSourceType}
        candidates={web ? undefined : candidates}
        lookup={web ? undefined : lookup}
        onLookup={web ? undefined : () => void searchAgain()}
        search={
          withSearch ? (
            <ReferenceSearch
              onSearch={(id) => void search(id)}
              searching={lookup === 'searching'}
              result={result}
              onSearchTitle={draft.title.trim() && !result?.found ? () => void searchTitle() : undefined}
              onClose={onClose}
            />
          ) : undefined
        }
        fixedKind
        noFile={web}
      />
      <p className="text-[12px] text-stone">{t(web ? 'noPdfWeb' : 'noPdf')}</p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </DetailsScreen>
  );
}
