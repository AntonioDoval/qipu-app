'use client';

// The library's Filter panel (spec §4): Items · where to look (a matrix's rows too): the three kinds
// as equal buttons (on/off), each with a list of its types; project; with the tags (several: any or
// all of them) and without the tags; years; "Has" PDF and annotations, each any / with / without
// (e.g. "without PDF" to find references still to complete). What the words are looked for in is
// the search's scope, next to the search bar; with Annotations or All the tags choose annotations too.

import { useId, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, PersonIcon, Plus, ProjectIcon, TagIcon, X } from '@/components/ui/icons';
import { SearchPick } from '@/components/ui/SearchPick';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { KindIcon } from '@/components/shell/KindIcon';
import type { ItemKind } from '@/data';
import { possibleNames } from '@/lib/authors';
import { foldText } from '@/lib/format';
import { typeKey, type HasFilter, type HasState, type LibraryQuery, type TagMode } from '@/lib/libraryQuery';
import { tagLabel } from '@/lib/tags';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';
import { useTypeLabel } from './labels';

export const FILTER_KINDS: ItemKind[] = ['note', 'source', 'bibliography'];
const HAS: HasFilter[] = ['pdf', 'annotations'];
/** A note's type until notes get their own types. */
const NOTE_TYPE = 'note';

/** Each kind's types in the library (with how many items have each), by name. */
export function useKindTypes(): Map<ItemKind, { type: string; label: string; count: number }[]> {
  const lib = useLibrary();
  const typeLabel = useTypeLabel();
  return useMemo(() => {
    const counts = new Map<ItemKind, Map<string, number>>(FILTER_KINDS.map((k) => [k, new Map()]));
    for (const i of lib.items) {
      if (i.deletedAt) continue;
      const m = counts.get(i.kind);
      if (m) m.set(i.type, (m.get(i.type) ?? 0) + 1);
    }
    if (!counts.get('note')!.size) counts.get('note')!.set(NOTE_TYPE, 0);
    return new Map(
      [...counts].map(([kind, m]) => [
        kind,
        [...m]
          .map(([type, count]) => ({ type, label: typeLabel({ type }), count }))
          .sort((a, b) => foldText(a.label).localeCompare(foldText(b.label))),
      ]),
    );
  }, [lib.items, typeLabel]);
}

/** The filters (a matrix keeps the same ones for its rows). */
export type SourceValue = Pick<LibraryQuery, 'hiddenKinds' | 'hiddenTypes' | 'projectId' | 'tags' | 'tagMode' | 'excludedTags' | 'author' | 'yearFrom' | 'yearTo' | 'has'>;

/** The library's Filter panel, bound to the library's search. */
export function FilterPanel() {
  const ui = useLibraryUI();
  const tF = useTranslations('filters');
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <SourceFilters value={ui.query} onChange={ui.patch} kinds={FILTER_KINDS} tagsHint={tF('tagsHint', { scope: ui.query.scope })} />
    </div>
  );
}

/** Kinds and their types, project, with / without tags, years, "Has". */
export function SourceFilters({ value, onChange, kinds, tagsHint }: { value: SourceValue; onChange: (patch: Partial<SourceValue>) => void; kinds: ItemKind[]; tagsHint?: string }) {
  const t = useTranslations('library');
  const tKinds = useTranslations('kinds');
  const tF = useTranslations('filters');
  const kindTypes = useKindTypes();
  const lib = useLibrary();
  const [openKind, setOpenKind] = useState<ItemKind | null>(null);
  const project = lib.projects.find((p) => p.id === value.projectId);

  const shownOf = (kind: ItemKind) => (kindTypes.get(kind) ?? []).filter((x) => !value.hiddenTypes.includes(typeKey(kind, x.type)));
  const toggleKind = (kind: ItemKind) =>
    onChange({ hiddenKinds: value.hiddenKinds.includes(kind) ? value.hiddenKinds.filter((k) => k !== kind) : [...value.hiddenKinds, kind] });
  const setShownTypes = (kind: ItemKind, shown: string[]) =>
    onChange({
      hiddenTypes: [
        ...value.hiddenTypes.filter((k) => !k.startsWith(`${kind}:`)),
        ...(kindTypes.get(kind) ?? []).filter((x) => !shown.includes(x.type)).map((x) => typeKey(kind, x.type)),
      ],
    });
  const setHas = (h: HasFilter, state: HasState | null) => {
    const has = { ...value.has };
    if (state) has[h] = state;
    else delete has[h];
    onChange({ has });
  };
  const label = 'font-mono text-[10.5px] uppercase tracking-wider text-sage';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className={label}>{t('sourcesSection')}</span>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }}>
          {kinds.map((k) => {
            const on = !value.hiddenKinds.includes(k);
            const all = kindTypes.get(k) ?? [];
            const shown = shownOf(k).length;
            return (
              <div key={k} className={`flex min-w-0 flex-col overflow-hidden rounded-md border ${on ? 'border-accent2 bg-softer' : 'border-dust'}`}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    toggleKind(k);
                    if (on && openKind === k) setOpenKind(null);
                  }}
                  className="flex min-w-0 flex-col items-center gap-1 px-1 pb-1 pt-2 text-[12.5px] text-stone aria-pressed:text-ink"
                >
                  <KindIcon kind={k} size={16} className={on ? '' : 'opacity-40'} />
                  <span className="max-w-full truncate">{tKinds(k)}</span>
                </button>
                <button
                  type="button"
                  disabled={!on}
                  aria-expanded={openKind === k}
                  aria-label={t('typesOf', { kind: tKinds(k) })}
                  onClick={() => setOpenKind(openKind === k ? null : k)}
                  className="flex items-center justify-center gap-0.5 border-t border-dust px-1 py-0.5 text-[11.5px] text-sage hover:bg-sand hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent aria-expanded:bg-sand aria-expanded:text-ink"
                >
                  <span className="truncate">{shown === all.length ? t('allTypes') : t('someTypes', { shown, total: all.length })}</span>
                  <ChevronDown size={12} className={`shrink-0 transition-transform ${openKind === k ? 'rotate-180' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>

        {openKind && (
          <TypeList
            title={t('typesOf', { kind: tKinds(openKind) })}
            types={kindTypes.get(openKind) ?? []}
            shown={shownOf(openKind).map((x) => x.type)}
            onChange={(shown) => setShownTypes(openKind, shown)}
          />
        )}
      </div>

      <ProjectFilter name={project?.name ?? null} onChange={(projectId) => onChange({ projectId })} />
      <AuthorFilter author={value.author} onChange={(author) => onChange({ author })} />
      <TagsChoice
        title={tF('withTag')}
        paths={value.tags}
        mode={value.tagMode}
        onChange={(patch) => onChange({ ...(patch.paths ? { tags: patch.paths } : {}), ...(patch.mode ? { tagMode: patch.mode } : {}) })}
      />
      <TagFilter title={tF('withoutTags')} paths={value.excludedTags} onChange={(excludedTags) => onChange({ excludedTags })} several />
      {tagsHint && <p className="-mt-1.5 text-[11.5px] leading-snug text-stone">{tagsHint}</p>}

      <div className="flex items-center justify-between gap-2">
        <span>{tF('years')}</span>
        <span className="flex items-center gap-1.5">
          <YearInput value={value.yearFrom} onChange={(yearFrom) => onChange({ yearFrom })} label={tF('yearFrom')} />
          <span className="text-stone">–</span>
          <YearInput value={value.yearTo} onChange={(yearTo) => onChange({ yearTo })} label={tF('yearTo')} />
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={label}>{t('has')}</span>
        {HAS.map((h) => (
          <div key={h} className="flex items-center justify-between gap-2">
            <span>{t(h === 'pdf' ? 'hasPdf' : 'hasAnnotations')}</span>
            <HasChoice value={value.has[h] ?? null} onChange={(v) => setHas(h, v)} name={t(h === 'pdf' ? 'hasPdf' : 'hasAnnotations')} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A year, applied when you leave the box or press Enter (so typing "19…" doesn't empty the list). */
function YearInput({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setText(value == null ? '' : String(value));
  }
  const commit = () => {
    const n = Number.parseInt(text, 10);
    const next = text.trim() && Number.isFinite(n) ? n : null;
    if (next !== value) onChange(next);
    else setText(value == null ? '' : String(value));
  };
  return (
    <input
      inputMode="numeric"
      value={text}
      onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      aria-label={label}
      placeholder={label}
      className="w-[4.2rem] rounded-md border border-dust bg-surface px-1.5 py-0.5 font-mono text-[12px] outline-none placeholder:font-sans placeholder:text-stone focus:border-accent2"
    />
  );
}

/** The project to look in (with its subprojects), or "+ project" to choose one. */
function ProjectFilter({ name, onChange }: { name: string | null; onChange: (id: string | null) => void }) {
  const tF = useTranslations('filters');
  const lib = useLibrary();
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1">{tF('project')}</span>
        {name && (
          <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2 py-px text-[12px] text-accent">
            <ProjectIcon size={12} /> {name}
            <button type="button" onClick={() => onChange(null)} aria-label={tF('removeProject')} className="text-accent2 hover:text-ink">
              <X size={12} />
            </button>
          </span>
        )}
        {!name && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 rounded-full px-2 py-px text-[12px] text-accent hover:bg-softer">
            <Plus size={12} /> {tF('addProject')}
          </button>
        )}
        {adding && (
          <button type="button" onClick={() => setAdding(false)} aria-label={tF('closePicker')} className="ml-auto rounded p-0.5 text-sage hover:text-ink">
            <X size={13} />
          </button>
        )}
      </div>
      {adding && (
        <div className="rounded-md border border-dust bg-surface p-2">
          <SearchPick
            options={lib.projects.filter((p) => !p.archived).map((p) => ({ id: p.id, label: p.name }))}
            placeholder={tF('projectSearch')}
            emptyLabel={tF('noProjects')}
            icon={<ProjectIcon size={13} />}
            onPick={(o) => {
              setAdding(false);
              onChange(o.id);
            }}
          />
        </div>
      )}
    </div>
  );
}

/** The author to show (under any of their names), or "+ author" to choose one. */
function AuthorFilter({ author, onChange }: { author: string | null; onChange: (author: string | null) => void }) {
  const t = useTranslations('authors');
  const tF = useTranslations('filters');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const [adding, setAdding] = useState(false);
  // With an author chosen, only the names that may be theirs.
  const left = author ? possibleNames(lib.authors, author).length : lib.authors.suggestions.length;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1">{t('author')}</span>
        {author && (
          <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2 py-px text-[12px] text-accent">
            <PersonIcon size={12} /> {lib.authors.byForm.get(author)?.label ?? author}
            <button type="button" onClick={() => onChange(null)} aria-label={t('remove')} className="text-accent2 hover:text-ink">
              <X size={12} />
            </button>
          </span>
        )}
        {!author && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 rounded-full px-2 py-px text-[12px] text-accent hover:bg-softer">
            <Plus size={12} /> {t('add')}
          </button>
        )}
        {adding && (
          <button type="button" onClick={() => setAdding(false)} aria-label={tF('closePicker')} className="ml-auto rounded p-0.5 text-sage hover:text-ink">
            <X size={13} />
          </button>
        )}
        {!adding && lib.authorMatchesAvailable && (
          <button type="button" onClick={() => ui.checkNames(author)} className="ml-auto text-[12px] text-accent hover:underline">
            {left ? t('checkNamesCount', { count: left }) : t('checkNames')}
          </button>
        )}
      </div>
      {adding && (
        <div className="rounded-md border border-dust bg-surface p-2">
          <SearchPick
            options={lib.authors.authors.map((a) => ({ id: a.name, label: a.name, count: a.itemIds.size }))}
            placeholder={t('search')}
            emptyLabel={t('none')}
            icon={<PersonIcon size={13} />}
            onPick={(o) => {
              setAdding(false);
              onChange(o.id);
            }}
          />
        </div>
      )}
    </div>
  );
}

function TypeList(props: { title: string; types: { type: string; label: string; count: number }[]; shown: string[]; onChange: (shown: string[]) => void }) {
  const t = useTranslations('library');
  const { types, shown, onChange } = props;
  return (
    <fieldset className="flex flex-col gap-0.5 rounded-md border border-sand bg-surface p-2">
      <legend className="sr-only">{props.title}</legend>
      <div className="mb-1 flex items-center gap-2 text-[12px]">
        <button type="button" onClick={() => onChange(types.map((x) => x.type))} className="text-accent hover:underline disabled:text-stone disabled:no-underline" disabled={shown.length === types.length}>
          {t('typesAll')}
        </button>
        <span className="text-stone">·</span>
        <button type="button" onClick={() => onChange([])} className="text-accent hover:underline disabled:text-stone disabled:no-underline" disabled={shown.length === 0}>
          {t('typesNone')}
        </button>
      </div>
      <div className="flex max-h-52 flex-col gap-0.5 overflow-y-auto">
        {types.map((x) => (
          <label key={x.type} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-softer">
            <input
              type="checkbox"
              checked={shown.includes(x.type)}
              onChange={() => onChange(shown.includes(x.type) ? shown.filter((s) => s !== x.type) : [...shown, x.type])}
              className="accent-accent"
            />
            <span className="min-w-0 flex-1 truncate">{x.label}</span>
            <span className="font-mono text-[11px] text-stone">{x.count}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Any · With · Without. */
function HasChoice({ value, onChange, name }: { value: HasState | null; onChange: (v: HasState | null) => void; name: string }) {
  const t = useTranslations('library');
  const options: [HasState | null, string][] = [
    [null, t('hasAny')],
    ['yes', t('hasYes')],
    ['no', t('hasNo')],
  ];
  return (
    <div role="radiogroup" aria-label={name} className="flex shrink-0 gap-0.5 rounded-md bg-sand p-0.5">
      {options.map(([v, text]) => (
        <button
          key={text}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className="rounded px-2 py-0.5 text-[12px] text-sage aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Several tags to look for, and with more than one, whether any of them or all at once (where codes overlap). */
export function TagsChoice(props: { title: string; paths: string[]; mode: TagMode; onChange: (patch: { paths?: string[]; mode?: TagMode }) => void }) {
  const tF = useTranslations('filters');
  const radioName = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <TagFilter title={props.title} paths={props.paths} onChange={(paths) => props.onChange({ paths })} several />
      {props.paths.length > 1 && (
        <div role="radiogroup" aria-label={tF('tagMode')} className="flex items-center gap-2 pl-1 text-[12.5px]">
          {(['any', 'all'] as const).map((m) => (
            <label key={m} className="flex items-center gap-1.5">
              <input type="radio" name={radioName} checked={props.mode === m} onChange={() => props.onChange({ mode: m })} className="accent-accent" />
              {tF(m === 'any' ? 'tagModeAny' : 'tagModeAll')}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Tags chosen for a filter, removable, with "+ tag" opening a search over the existing tags. */
export function TagFilter(props: { title: string; paths: string[]; onChange: (paths: string[]) => void; several?: boolean }) {
  const tA = useTranslations('annotationsMode');
  const tBatch = useTranslations('batch');
  const lib = useLibrary();
  const tagColor = useTagColor();
  const [adding, setAdding] = useState(false);
  const { paths, onChange } = props;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1">{props.title}</span>
        {paths.map((p) => (
          <TagBadge key={p} path={p} label={tagLabel(p)} color={tagColor(p)} size="md" onRemove={() => onChange(paths.filter((x) => x !== p))} removeLabel={tA('removeFilterTag', { tag: tagLabel(p) })} />
        ))}
        {(props.several || paths.length === 0) && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 rounded-full px-2 py-px text-[12px] text-accent hover:bg-softer">
            <Plus size={12} /> {tA('addTag')}
          </button>
        )}
        {adding && (
          <button type="button" onClick={() => setAdding(false)} aria-label={tA('closePicker')} className="ml-auto rounded p-0.5 text-sage hover:text-ink">
            <X size={13} />
          </button>
        )}
      </div>
      {adding && (
        <div className="rounded-md border border-dust bg-surface p-2">
          <SearchPick
            options={lib.tags.filter((tg) => !paths.includes(tg.path)).map((tg) => ({ id: tg.path, label: tg.path }))}
            placeholder={tBatch('tagSearch')}
            emptyLabel={tBatch('noTags')}
            icon={<TagIcon size={13} />}
            onPick={(o) => {
              setAdding(false);
              onChange(props.several ? [...paths, o.id] : [o.id]);
            }}
          />
        </div>
      )}
    </div>
  );
}
