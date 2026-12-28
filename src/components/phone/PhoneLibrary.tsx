'use client';

// The library on a phone: search and filters at the top, the kinds as tabs, the text read last, and
// the items one under another. A tap opens the item; its ⋯ brings up its details. LibraryView does
// the finding and sorting; this only shows it.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { DriveStateLine } from '@/components/backup/DriveStateLine';
import { AuthorMaybeBar } from '@/components/library/Authors';
import { FilterPanel } from '@/components/library/FilterPanel';
import { useTypeLabel } from '@/components/library/labels';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { Passages, printedPageOf } from '@/components/library/Passages';
import { KindIcon } from '@/components/shell/KindIcon';
import { useShell } from '@/components/shell/ShellProvider';
import { ArrowDown, ArrowUp, ChevronRight, Highlighter, MoreHorizontal, PersonIcon, ProjectIcon, Search, SlidersHorizontal, TagIcon, X } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/Sheet';
import type { Item, ItemKind } from '@/data';
import { localeTag } from '@/i18n/locales';
import { authorsShort, timeAgo } from '@/lib/format';
import { SEARCH_SCOPES, type SortKey, type Suggestion } from '@/lib/libraryQuery';
import { lastRead } from '@/lib/readingPlace';
import type { ItemResult } from '@/lib/searchResults';
import { itemHref } from '@/lib/itemHref';

const KINDS: ItemKind[] = ['bibliography', 'source', 'note'];
const SORTS: SortKey[] = ['modified', 'created', 'title', 'authors', 'year', 'kind'];

export function PhoneLibrary({
  scrollerRef,
  ...props
}: {
  scrollerRef: React.Ref<HTMLDivElement>;
  items: Item[];
  results: Map<string, ItemResult> | null;
  passageCount: number;
  readerWord: string;
  colors: readonly string[];
  badges: { key: string; node: React.ReactNode }[];
  filterCount: number;
  suggestions: Suggestion[];
  onPickSuggestion: (s: Suggestion) => void;
  onSuggest: (open: boolean) => void;
  onSearchKey: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  /** Loading, a problem, the first run, nothing found. */
  states: React.ReactNode;
  trashTools: React.ReactNode;
}) {
  const t = useTranslations('library');
  const tPhone = useTranslations('phone');
  const tKinds = useTranslations('kinds');
  const tCol = useTranslations('columns');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { query } = ui;
  const [filtering, setFiltering] = useState(false);
  const [searching, setSearching] = useState(false);
  const count = props.items.length;
  const empty = lib.status === 'ready' && lib.items.length === 0;

  // The tabs are the filter "only this kind": it needs no badge and does not count as one.
  const only = query.hiddenKinds.length === 2 ? KINDS.find((k) => !query.hiddenKinds.includes(k)) ?? null : null;
  const tab = only ?? (query.hiddenKinds.length ? null : 'all');
  const badges = only ? props.badges.filter((b) => !b.key.startsWith('kind-')) : props.badges;
  const filterCount = props.filterCount - (only ? 2 : 0);
  const looking = !!query.text || !!query.fullText;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {ui.trash ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-dust bg-cream px-5 pb-3">
          <h2 className="mr-auto font-display text-[19px] font-semibold">{t('trashTitle')}</h2>
          {props.trashTools}
        </div>
      ) : (
        !empty && (
          <div data-tour="search" className="flex shrink-0 flex-col gap-2.5 border-b border-dust bg-cream px-5 pb-3">
            <div className="flex gap-2">
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-dust bg-surface pl-3 focus-within:border-accent2">
                <Search size={19} className="shrink-0 text-sage" />
                <input
                  value={query.text}
                  enterKeyHint="search"
                  autoCapitalize="none"
                  autoCorrect="off"
                  onChange={(e) => {
                    ui.setText(e.target.value);
                    props.onSuggest(true);
                  }}
                  onFocus={() => {
                    setSearching(true);
                    props.onSuggest(true);
                  }}
                  onBlur={() => {
                    setSearching(false);
                    props.onSuggest(false);
                  }}
                  onKeyDown={(e) => {
                    props.onSearchKey(e);
                    if (e.key === 'Enter') e.currentTarget.blur(); // the keyboard goes, the results show
                  }}
                  placeholder={tPhone('search')}
                  aria-label={t('searchPlaceholder', { scope: query.scope })}
                  className="w-full min-w-0 bg-transparent outline-none placeholder:text-sage"
                />
                {query.text && (
                  <button type="button" onClick={ui.clearFullText} aria-label={t('clearSearch')} className="grid size-11 shrink-0 place-items-center text-sage">
                    <X size={18} />
                  </button>
                )}
              </label>
              <button
                type="button"
                onClick={() => setFiltering(true)}
                aria-label={t('filter')}
                className="relative grid h-11 w-[46px] shrink-0 place-items-center rounded-[10px] border border-dust bg-surface"
              >
                <SlidersHorizontal size={21} />
                {filterCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-accent font-mono text-[11px] text-paper">{filterCount}</span>
                )}
              </button>
            </div>
            {(searching || looking || query.scope !== 'details') && (
              <div role="radiogroup" aria-label={t('scopeLabel')} className="flex rounded-[10px] bg-sand p-[3px]">
                {SEARCH_SCOPES.map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    role="radio"
                    aria-checked={query.scope === scope}
                    // Keep the keyboard up while choosing.
                    onPointerDown={(e) => e.preventDefault()}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => ui.setScope(scope)}
                    className="h-[38px] min-w-0 flex-1 truncate rounded-lg px-1 text-[14px] aria-checked:bg-surface aria-checked:shadow-sm"
                  >
                    {t('scope', { scope })}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      )}

      <div ref={scrollerRef} onScroll={(e) => ui.rememberScroll(e.currentTarget.scrollTop)} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <DriveStateLine only="problem" />

        {!ui.trash && !empty && !looking && (
          <div role="tablist" aria-label={t('sourcesSection')} className="flex justify-between gap-3 overflow-x-auto border-b border-dust px-5 pt-1 [scrollbar-width:none]">
            {(['all', ...KINDS] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => ui.patch({ hiddenKinds: k === 'all' ? [] : KINDS.filter((x) => x !== k) })}
                className="flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent text-[14px] aria-selected:border-accent aria-selected:font-semibold aria-selected:text-accent"
              >
                {k !== 'all' && <KindIcon kind={k} size={15} />}
                {k === 'all' ? tPhone('all') : tKinds(k)}
                {tab === k && <span className="font-normal">{count}</span>}
              </button>
            ))}
          </div>
        )}

        {props.suggestions.length > 0 && (
          <ul role="listbox" aria-label={t('suggestions')} className="border-b border-dust px-5 py-1">
            {props.suggestions.map((s) => {
              const Icon = s.kind === 'tag' ? TagIcon : s.kind === 'author' ? PersonIcon : ProjectIcon;
              return (
                <li
                  key={s.kind === 'tag' ? `t-${s.path}` : s.kind === 'author' ? `a-${s.name}` : `p-${s.id}`}
                  role="option"
                  aria-selected={false}
                  // Before the search box loses focus and closes the list.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => props.onPickSuggestion(s)}
                  className="flex min-h-11 items-center gap-3 text-[16px]"
                >
                  <Icon size={17} className="shrink-0 text-sage" />
                  <span className="truncate">{s.label}</span>
                </li>
              );
            })}
          </ul>
        )}

        {!ui.trash && badges.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap px-5 py-2 [scrollbar-width:none] [&_button]:min-h-8 [&_button]:min-w-6 [&_span]:text-[14px]">
            {badges.map((b) => (
              <span key={b.key} className="shrink-0">
                {b.node}
              </span>
            ))}
            {filterCount > 1 && (
              <button type="button" onClick={ui.clearFilters} className="shrink-0 text-[14px] text-accent">
                {t('clearFilters')}
              </button>
            )}
          </div>
        )}
        {!ui.trash && <AuthorMaybeBar />}

        {looking && count > 0 && (
          <p role="status" className="px-5 pt-3 text-[14px] text-sage">
            {t('count', { count })}
            {props.results && props.passageCount > 0 && ` · ${t('passageCount', { count: props.passageCount })}`}
          </p>
        )}
        {!ui.trash && tab === 'all' && !looking && filterCount === 0 && <ContinueReading />}
        {props.states}
        <ul className="px-5 pb-6">
          {props.items.map((item) => (
            <PhoneRow key={item.id} item={item} result={props.results?.get(item.id)} readerWord={props.readerWord} colors={props.colors} />
          ))}
        </ul>
      </div>

      {filtering && (
        <Sheet
          title={t('filter')}
          onClose={() => setFiltering(false)}
          footer={
            <div className="flex gap-2">
              <button type="button" onClick={ui.clearFilters} disabled={!filterCount} className="h-11 flex-1 rounded-xl border border-dust bg-surface text-[15px] disabled:text-stone">
                {t('clearFilters')}
              </button>
              <button type="button" onClick={() => setFiltering(false)} className="h-11 flex-1 rounded-xl bg-accent text-[15px] text-paper">
                {tPhone('show', { count })}
              </button>
            </div>
          }
        >
          <div className="qipu-larger flex flex-col gap-4">
            <fieldset>
              <legend className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{tPhone('sortBy')}</legend>
              <div className="flex flex-wrap gap-2">
                {SORTS.map((key) => {
                  const on = query.sort.key === key;
                  const Arrow = query.sort.dir === 'asc' ? ArrowUp : ArrowDown;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => ui.sortBy(key)}
                      className="flex h-10 items-center gap-1 rounded-lg border border-dust px-3 text-[14.5px] aria-pressed:border-accent2 aria-pressed:bg-softer"
                    >
                      {tCol(key)}
                      {on && <Arrow size={15} className="text-accent" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <FilterPanel />
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** The PDF or text read last on this phone, to go on with a tap. */
function ContinueReading() {
  const t = useTranslations('phone');
  const lib = useLibrary();
  const last = useMemo(() => {
    for (const { id, at } of lastRead()) {
      const item = lib.itemById(id);
      if (!item || item.deletedAt || item.contentSource === 'drive_image') continue;
      const pdf = item.contentSource === 'drive_pdf';
      if (pdf ? at > 1 : at > 0.02) return { item, page: pdf ? printedPageOf(item, at) : null };
    }
    return null;
  }, [lib]);
  if (!last) return null;
  return (
    <Link href={itemHref(last.item.id)} className="mx-5 mb-1 mt-3.5 flex items-center gap-3.5 rounded-xl bg-soft px-3.5 py-3">
      <KindIcon kind={last.item.kind} type={last.item.type} size={24} />
      <span className="min-w-0 flex-1">
        <span className="block font-ui text-[13px] text-accent">{last.page ? t('continuePage', { page: last.page }) : t('continue')}</span>
        <span className="block truncate font-display text-[16px] font-medium">{last.item.title}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-accent" />
    </Link>
  );
}

function PhoneRow({ item, result, readerWord, colors }: { item: Item; result?: ItemResult; readerWord: string; colors: readonly string[] }) {
  const t = useTranslations('library');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { setPanel } = useShell();
  const typeLabel = useTypeLabel();
  const locale = localeTag(useLocale());
  const authors = item.kind === 'note' ? '' : authorsShort(item.csl);
  const second = item.kind === 'note' ? [typeLabel(item), timeAgo(item.updatedAt, locale)] : [authors || typeLabel(item), item.year];
  const marks = lib.facts.annotationCount.get(item.id) ?? 0;
  const details = () => {
    ui.select(item.id);
    setPanel(true);
  };
  const text = (
    <>
      <KindIcon kind={item.kind} type={item.type} size={22} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 font-display text-[16px] font-medium leading-[24px]">{item.title}</span>
        <span className="flex items-center gap-2 text-[13px] leading-[19px] text-sage">
          <span className={`truncate ${authors ? 'font-display' : ''}`}>{second.filter(Boolean).join(', ')}</span>
          {marks > 0 && (
            <span className="flex shrink-0 items-center gap-0.5" aria-label={t('annotationsCount', { count: marks })}>
              <Highlighter size={14} />
              {marks}
            </span>
          )}
        </span>
      </span>
    </>
  );
  const main = 'flex min-w-0 flex-1 items-center gap-3.5 py-[11px] text-left font-body';
  return (
    <li className="border-b border-sand">
      <div className="flex items-center">
        {ui.trash ? (
          <button type="button" onClick={details} className={main}>
            {text}
          </button>
        ) : (
          <Link href={itemHref(item.id)} className={main}>
            {text}
          </Link>
        )}
        <button
          type="button"
          data-tour="more"
          onClick={details}
          aria-label={t('rowMenu', { title: item.title })}
          className="-mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-sage"
        >
          <MoreHorizontal size={20} />
        </button>
      </div>
      {result && (result.passages.length > 0 || result.otherPages > 0 || result.pendingPages > 0) && (
        <div className="pb-3 pl-9 text-[16px] [&_li]:py-1">
          <Passages
            passages={result.passages}
            colors={colors}
            otherPages={result.otherPages}
            pendingPages={result.pendingPages}
            otherPagesHref={readerWord ? itemHref(item.id, { word: readerWord }) : undefined}
          />
        </div>
      )}
    </li>
  );
}
