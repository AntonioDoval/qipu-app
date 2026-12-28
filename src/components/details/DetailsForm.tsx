'use client';

// The details form, shared by the upload dialog and "Edit details".
// Bibliography: type, title, authors, date and the fields of that type, with suggestions found
// online. Source: type (built-in or the user's own), title, creator, source date, type fields.
// A web page or post (spec §11, New kinds of sources) has its site or platform, link and date
// accessed, a line on how to keep the page as a PDF, and the one link check: a link already on
// another item says so, with Open it.

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { sameLink } from '@/lib/links';
import { ChevronDown, ChevronRight, Loader2, Plus, Search, X } from '@/components/ui/icons';
import { BIBLIOGRAPHY_TYPES, BUILTIN_SOURCE_TYPES } from '@/data';
import type { Candidate } from '@/lib/lookup';
import { applyCandidate, fieldLabel, fieldsFor, isWebSource, metaFor, moreFieldsFor, withPostText, withType, type DetailsDraft, type FormField, type PersonDraft } from './detailsDraft';
import { itemHref } from '@/lib/itemHref';

export type LookupState = 'idle' | 'searching' | 'done';

const input = 'w-full min-w-0 rounded-md border border-dust bg-surface px-2.5 py-1.5 text-[13.5px] outline-none placeholder:text-stone focus:border-accent2';
const label = 'font-mono text-[10.5px] uppercase tracking-wider text-sage';

export function DetailsForm(props: {
  draft: DetailsDraft;
  onChange: (draft: DetailsDraft) => void;
  /** The user's own source types. */
  sourceTypes: string[];
  onAddSourceType: (label: string) => void;
  candidates?: Candidate[] | null;
  lookup?: LookupState;
  /** Look up details again from what the form has now (bibliography only). */
  onLookup?: () => void;
  /** A search box of its own (New reference), at the top: it takes the place of the suggestions' heading. */
  search?: React.ReactNode;
  /** e.g. "Mayer_2002.pdf" */
  fileName?: string | null;
  /** The kind cannot change here (e.g. a pasted text is always a source): its switch is hidden. */
  fixedKind?: boolean;
  /** The item being edited (or just uploaded), left out of "already in your library". */
  selfId?: string;
  /** No file goes with this form (a web page or post saved from its link): its hint says so. */
  noFile?: boolean;
}) {
  const t = useTranslations('form');
  const tTypes = useTranslations('types');
  const { draft, onChange } = props;
  const set = (patch: Partial<DetailsDraft>) => onChange({ ...draft, ...patch });
  const [newType, setNewType] = useState<string | null>(null);
  const [applied, setApplied] = useState<Candidate | null>(null);
  const [showMore, setShowMore] = useState<boolean | null>(null);
  const more = moreFieldsFor(draft);
  // "More fields" opens by itself when one of them already has something (e.g. an imported abstract).
  const moreOpen = showMore ?? more.some((f) => hasValue(draft, f));

  const typeLabel = (type: string) => (tTypes.has(type) ? tTypes(type) : type);
  const types: string[] =
    draft.kind === 'bibliography'
      ? [...BIBLIOGRAPHY_TYPES]
      : [...BUILTIN_SOURCE_TYPES, ...props.sourceTypes.filter((s) => !(BUILTIN_SOURCE_TYPES as readonly string[]).includes(s))];
  if (draft.type && !types.includes(draft.type)) types.push(draft.type);

  const switchKind = (kind: DetailsDraft['kind']) => {
    if (kind === draft.kind) return;
    set({
      kind,
      type: kind === 'bibliography' ? 'article-journal' : 'document',
    });
  };

  const authorsLabel =
    draft.kind === 'bibliography'
      ? t('authors')
      : draft.type === 'document' || draft.type === 'archival'
        ? t('issuer')
        : draft.type === 'image'
          ? t('photographer')
        : draft.type === 'webpage'
          ? t('authorOrOrganization')
          : draft.type === 'post'
            ? t('postAuthor')
            : t('creator');
  const dateLabel =
    draft.kind === 'bibliography' ? t('date') : draft.type === 'webpage' ? t('datePublished') : draft.type === 'post' ? t('postDate') : t('sourceDate');
  const web = isWebSource(draft);

  const suggestionsHead = (
    <>
      <div className="flex items-center gap-2">
        <span className={label}>{t('suggestions')}</span>
        {props.lookup === 'searching' && (
          <span className="flex items-center gap-1.5 text-[12.5px] text-sage">
            <Loader2 size={13} className="animate-spin" /> {t('searching')}
          </span>
        )}
        {props.onLookup && props.lookup !== 'searching' && (
          <button type="button" onClick={props.onLookup} className="ml-auto flex items-center gap-1 text-[12.5px] text-accent hover:underline">
            <Search size={13} /> {t('searchAgain')}
          </button>
        )}
      </div>
      {props.lookup === 'done' && !props.candidates?.some((c) => c.source !== 'pdf') && <p className="text-[12.5px] text-sage">{t('noSuggestions')}</p>}
    </>
  );
  const suggestionsList = props.candidates
    // The PDF's own guess is offered only when it says something the form does not have yet.
    ?.filter((c) => c.source !== 'pdf' || (c.title && c.title !== draft.title) || !!c.csl.author?.length)
    .map((c, i) => (
      <button
        key={i}
        type="button"
        onClick={() => {
          onChange(applyCandidate(draft, c));
          setApplied(c);
        }}
        className="font-body flex items-start gap-2 rounded-md border border-transparent bg-surface px-2.5 py-1.5 text-left text-[13px] hover:border-dust"
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-medium">{c.title || '—'}</span>
          <span className="block truncate text-[12px] text-sage">
            {[
              c.csl.author?.map((a) => a.family ?? a.literal).join(', '),
              c.csl.issued?.['date-parts']?.[0]?.[0],
              c.csl['container-title'] ?? c.csl.publisher,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="block font-mono text-[10.5px] text-stone">
            {t(`from_${c.source}`)} · {t(`confidence_${c.confidence}`)}
          </span>
        </span>
        <span className={`shrink-0 text-[12px] ${applied === c ? 'text-kind-source' : 'text-accent'}`}>{applied === c ? t('using') : t('use')}</span>
      </button>
    ));

  return (
    <div className="flex flex-col gap-3.5">
      {props.search && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-dust bg-cream/60 p-3">
          {props.search}
          {suggestionsList}
        </div>
      )}
      {/* Kind and type */}
      <div className="flex flex-wrap items-end gap-3">
        <div className={`flex flex-col gap-1 ${props.fixedKind ? 'hidden' : ''}`}>
          <span className={label}>{t('kind')}</span>
          <div className="flex gap-0.5 rounded-md bg-sand p-0.5" role="radiogroup" aria-label={t('kind')}>
            {(['bibliography', 'source'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={draft.kind === k}
                onClick={() => switchKind(k)}
                className="rounded px-2.5 py-1 text-[13px] text-sage aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
              >
                {t(k)}
              </button>
            ))}
          </div>
        </div>
        <label className="flex min-w-[160px] flex-1 flex-col gap-1">
          <span className={label}>{t('type')}</span>
          <select
            value={newType !== null ? '__new' : draft.type}
            onChange={(e) => {
              if (e.target.value === '__new') setNewType('');
              else {
                setNewType(null);
                onChange(withType(draft, e.target.value));
              }
            }}
            className={input}
          >
            {types.map((type) => (
              <option key={type} value={type}>
                {typeLabel(type)}
              </option>
            ))}
            {draft.kind === 'source' && <option value="__new">{t('newType')}</option>}
          </select>
        </label>
      </div>
      {newType !== null && (
        <form
          className="-mt-1.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = newType.trim();
            if (!name) return;
            props.onAddSourceType(name);
            onChange(withType(draft, name));
            setNewType(null);
          }}
        >
          <input autoFocus value={newType} onChange={(e) => setNewType(e.target.value)} placeholder={t('newTypePlaceholder')} className={input} />
          <button type="submit" className="shrink-0 rounded-md bg-accent px-3 text-[13px] text-paper hover:opacity-90">
            {t('addType')}
          </button>
        </form>
      )}

      {/* Suggestions found online (bibliography only) */}
      {draft.kind === 'bibliography' ? (
        !props.search && (props.lookup === 'searching' || props.candidates?.length || props.onLookup) && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-dust bg-cream/60 p-2.5">
            {suggestionsHead}
            {suggestionsList}
          </div>
        )
      ) : (
        <>
          <p className="rounded-md bg-cream px-3 py-2 text-[12.5px] text-sage">{t('sourcesPrivate')}</p>
          {web && <p className="text-[12.5px] text-sage">{t(props.noFile ? 'webHintNoFile' : 'webHint')}</p>}
        </>
      )}

      <label className="flex flex-col gap-1">
        <span className={label}>{t('title')}</span>
        <textarea value={draft.title} onChange={(e) => set({ title: e.target.value })} rows={2} className={`${input} resize-y`} />
        {draft.kind === 'source' && draft.type === 'post' && <span className="text-[11.5px] text-stone">{t('postTitleHint')}</span>}
      </label>

      {/* Authors */}
      <People
        label={authorsLabel}
        list={draft.authors}
        onChange={(authors) => set({ authors })}
        // A post's author is usually a person (APA: "Gates, B."); other sources have one box.
        given={draft.kind === 'bibliography' || draft.type === 'post'}
        addLabel={t('addAuthor')}
      />

      <label className="flex flex-col gap-1">
        <span className={label}>{dateLabel}</span>
        <input value={draft.date} onChange={(e) => set({ date: e.target.value })} placeholder={t('datePlaceholder')} className={`${input} max-w-[220px]`} />
      </label>

      {/* Fields of this type (standard CSL fields; the less used ones under "More fields") */}
      {(fieldsFor(draft).length > 0 || metaFor(draft).length > 0) && (
        <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2">
          {metaFor(draft).map((f) => (
            <label key={f} className={`flex flex-col gap-1 ${f === 'postText' ? 'sm:col-span-2' : ''}`}>
              <span className={label}>{t(`meta.${f}`)}</span>
              {f === 'postText' ? (
                // The post's own words: the title follows its first 20 words (APA).
                <textarea
                  value={draft.meta.postText ?? ''}
                  onChange={(e) => onChange(withPostText(draft, e.target.value))}
                  rows={4}
                  placeholder={t('postTextPlaceholder')}
                  className={`${input} resize-y`}
                />
              ) : (
                <input
                  value={draft.meta[f] ?? ''}
                  onChange={(e) => set({ meta: { ...draft.meta, [f]: e.target.value } })}
                  placeholder={f === 'handle' ? t('handlePlaceholder') : f === 'postTime' ? t('postTimePlaceholder') : undefined}
                  className={input}
                />
              )}
              {f === 'interviewee' && <span className="text-[11.5px] text-stone">{t('aliasOnly')}</span>}
            </label>
          ))}
          {fieldsFor(draft).map((f) => (
            <Field key={f} field={f} draft={draft} set={set} />
          ))}
        </div>
      )}
      {more.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setShowMore(!moreOpen)}
            aria-expanded={moreOpen}
            className="flex items-center gap-1 self-start text-[12.5px] text-accent hover:underline"
          >
            {moreOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />} {t('moreFields')}
          </button>
          {moreOpen && (
            <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2">
              {more.map((f) => (
                <Field key={f} field={f} draft={draft} set={set} />
              ))}
            </div>
          )}
        </div>
      )}

      <SameLink url={draft.fields.URL} selfId={props.selfId} />

      {props.fileName && <p className="truncate font-mono text-[11.5px] text-stone">{t('fileWillBe', { name: props.fileName })}</p>}
    </div>
  );
}

function hasValue(draft: DetailsDraft, f: FormField): boolean {
  if (f === 'editor') return !!draft.editors?.some((p) => p.family.trim() || p.given.trim());
  if (f === 'accessed') return !!draft.accessed?.trim();
  return !!draft.fields[f]?.trim();
}

/** One standard field: a text box, a list of editors, a date, or the abstract (a larger box). */
function Field({ field: f, draft, set }: { field: FormField; draft: DetailsDraft; set: (patch: Partial<DetailsDraft>) => void }) {
  const t = useTranslations('form');
  const name = t(`fields.${fieldLabel(draft.type, f)}`);
  if (f === 'editor') {
    return (
      <div className="sm:col-span-2">
        <People label={name} list={draft.editors ?? []} onChange={(editors) => set({ editors })} given addLabel={t('addEditor')} />
      </div>
    );
  }
  if (f === 'accessed') {
    return (
      <label className="flex flex-col gap-1">
        <span className={label}>{name}</span>
        <input value={draft.accessed ?? ''} onChange={(e) => set({ accessed: e.target.value })} placeholder={t('accessedPlaceholder')} className={input} />
      </label>
    );
  }
  const wide = f === 'container-title' || f === 'abstract' || f === 'collection-title';
  const postKind = draft.type === 'post' && f === 'genre';
  const suggestions = draft.type === 'post' && f === 'container-title' ? PLATFORMS : postKind ? t('postKinds').split(',') : null;
  const placeholder = draft.type === 'image' && f === 'medium' ? t('mediumPlaceholder') : postKind ? t('postKindPlaceholder') : f === 'genre' ? t('genrePlaceholder') : f === 'URL' && isWebSource(draft) ? 'https://…' : undefined;
  return (
    <label className={`flex flex-col gap-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className={label}>{name}</span>
      {f === 'abstract' ? (
        <textarea
          value={draft.fields[f] ?? ''}
          onChange={(e) => set({ fields: { ...draft.fields, [f]: e.target.value } })}
          rows={4}
          className={`${input} resize-y`}
        />
      ) : (
        <input
          value={draft.fields[f] ?? ''}
          onChange={(e) => set({ fields: { ...draft.fields, [f]: e.target.value } })}
          placeholder={placeholder}
          list={suggestions ? `form-${f}-${draft.type}` : undefined}
          className={input}
        />
      )}
      {suggestions && (
        <datalist id={`form-${f}-${draft.type}`}>
          {suggestions.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </label>
  );
}

/** Platforms offered for a post (any other can be typed). Names of products, the same in every language. */
const PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'X (Twitter)', 'YouTube', 'WhatsApp', 'Telegram', 'Threads', 'Bluesky', 'Mastodon', 'Reddit', 'LinkedIn'];

/**
 * "Already in your library": another reference or source with the same link (the one link check).
 * Saving anyway is allowed (a second copy of a page, taken another day).
 */
function SameLink({ url, selfId }: { url?: string; selfId?: string }) {
  const t = useTranslations('form');
  const lib = useLibrary();
  const typed = url?.trim();
  if (!typed) return null;
  const same = lib.items.find((i) => i.id !== selfId && !i.deletedAt && i.kind !== 'note' && sameLink(i.csl.URL, typed));
  if (!same) return null;
  return (
    <p role="status" className="rounded-md bg-cream px-3 py-2 text-[12.5px] text-accent2">
      {t('sameLink', { title: same.title || typed })}{' '}
      <Link href={itemHref(same.id)} target="_blank" className="text-accent hover:underline">
        {t('openIt')}
      </Link>
    </p>
  );
}

/** Authors or editors: surname and given names, one person per line. */
function People(props: { label: string; list: PersonDraft[]; onChange: (list: PersonDraft[]) => void; given: boolean; addLabel: string }) {
  const t = useTranslations('form');
  const { list, onChange } = props;
  return (
    <div className="flex flex-col gap-1">
      <span className={label}>{props.label}</span>
      {list.map((a, i) => (
        <div key={i} className="flex gap-1.5">
          <input
            value={a.family}
            onChange={(e) => onChange(list.map((x, k) => (k === i ? { ...x, family: e.target.value } : x)))}
            placeholder={t('family')}
            aria-label={t('family')}
            className={input}
          />
          {props.given && (
            <input
              value={a.given}
              onChange={(e) => onChange(list.map((x, k) => (k === i ? { ...x, given: e.target.value } : x)))}
              placeholder={t('given')}
              aria-label={t('given')}
              className={input}
            />
          )}
          <button
            type="button"
            onClick={() => onChange(list.filter((_, k) => k !== i))}
            aria-label={t('removeAuthor')}
            className="shrink-0 rounded-md px-1.5 text-stone hover:bg-sand hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...list, { family: '', given: '' }])}
        className="flex items-center gap-1 self-start text-[12.5px] text-accent hover:underline"
      >
        <Plus size={13} /> {props.addLabel}
      </button>
    </div>
  );
}
