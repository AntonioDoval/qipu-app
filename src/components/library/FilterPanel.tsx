'use client';

// The library's Filter panel, in two sections (spec §7):
//   Sources · where to look (the items; a matrix's rows): the three kinds as equal buttons (on/off),
//     each with a list of its types; project; with / without tags; years; "Has" PDF and annotations,
//     each any / with / without (e.g. "without PDF" to find references still to complete).
//   Passages · what to show under them (a matrix's cells): only in annotations; annotation tags
//     (any or all of them), without tags, colors and types. Any of these shows annotations only.

import { useId, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, Plus, ProjectIcon, TagIcon, X } from '@/components/ui/icons';
import { SearchPick } from '@/components/ui/SearchPick';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { usePalette } from '@/components/reader/usePalette';
import { KindIcon } from '@/components/shell/KindIcon';
import type { ColorSlot, ItemKind } from '@/data';
import { foldText } from '@/lib/format';
import { ANNOTATION_GROUPS, typeKey, type HasFilter, type HasState, type LibraryQuery } from '@/lib/libraryQuery';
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

/** The source filters (a matrix keeps the same ones for its rows). */
export type SourceValue = Pick<LibraryQuery, 'hiddenKinds' | 'hiddenTypes' | 'projectId' | 'tag' | 'excludedTags' | 'yearFrom' | 'yearTo' | 'has'>;
/** The passage filters (a matrix column has the same ones, without "only in annotations"). */
export type PassageValue = Pick<LibraryQuery, 'annotationTags' | 'annotationTagMode' | 'excludedAnnotationTags' | 'colors' | 'hiddenAnnotationGroups'> & { onlyAnnotations?: boolean };

/** The library's Filter panel: Sources and Passages, bound to the library's search. */
export function FilterPanel() {
  const ui = useLibraryUI();
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <SourceFilters value={ui.query} onChange={ui.patch} kinds={FILTER_KINDS} />
      <div className="flex flex-col gap-2 border-t border-dust pt-3">
        <PassageFilters value={ui.query} onChange={ui.patch} />
      </div>
    </div>
  );
}

/** Sources: kinds and their types, project, with / without tags, years, "Has". */
export function SourceFilters({ value, onChange, kinds }: { value: SourceValue; onChange: (patch: Partial<SourceValue>) => void; kinds: ItemKind[] }) {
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
      <TagFilter title={tF('withTag')} paths={value.tag ? [value.tag] : []} onChange={(paths) => onChange({ tag: paths[paths.length - 1] ?? null })} />
      <TagFilter title={tF('withoutTags')} paths={value.excludedTags} onChange={(excludedTags) => onChange({ excludedTags })} several />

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

/**
 * Passages: what to show under each source (a matrix column's own filters). "Only in annotations"
 * shows when the value has it (the library); a matrix decides that once for all its columns.
 */
export function PassageFilters({ value, onChange, heading = true }: { value: PassageValue; onChange: (patch: Partial<PassageValue>) => void; heading?: boolean }) {
  const t = useTranslations('library');
  const tA = useTranslations('annotationsMode');
  const tF = useTranslations('filters');
  const { palette } = usePalette();
  const radioName = useId();
  return (
    <div className="flex flex-col gap-2">
      {heading && (
        <>
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('passagesSection')}</span>
          <p className="text-[11.5px] leading-snug text-stone">{tF('passagesHint')}</p>
        </>
      )}
      {value.onlyAnnotations !== undefined && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={value.onlyAnnotations} onChange={(e) => onChange({ onlyAnnotations: e.target.checked })} className="accent-accent" />
          {tF('onlyAnnotations')}
        </label>
      )}
      <TagFilter title={tA('annotationTags')} paths={value.annotationTags} onChange={(annotationTags) => onChange({ annotationTags })} several />
      {value.annotationTags.length > 1 && (
        <div role="radiogroup" aria-label={tF('tagMode')} className="flex items-center gap-2 pl-1 text-[12.5px]">
          {(['any', 'all'] as const).map((m) => (
            <label key={m} className="flex items-center gap-1.5">
              <input type="radio" name={radioName} checked={value.annotationTagMode === m} onChange={() => onChange({ annotationTagMode: m })} className="accent-accent" />
              {tF(m === 'any' ? 'tagModeAny' : 'tagModeAll')}
            </label>
          ))}
        </div>
      )}
      <TagFilter title={tF('withoutTags')} paths={value.excludedAnnotationTags} onChange={(excludedAnnotationTags) => onChange({ excludedAnnotationTags })} several />
      <div className="flex items-center justify-between gap-2">
        <span>{tA('colors')}</span>
        <div className="flex gap-1">
          {palette.map((p, i) => {
            const slot = (i + 1) as ColorSlot;
            const on = value.colors.includes(slot);
            return (
              <button
                key={slot}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ colors: on ? value.colors.filter((c) => c !== slot) : [...value.colors, slot].sort() })}
                title={p.name ?? String(slot)}
                aria-label={p.name ?? tA('color', { n: slot })}
                className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-transparent aria-pressed:border-ink"
              >
                <span className="h-4 w-4 rounded-full" style={{ background: p.color }} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>{tA('types')}</span>
        <div className="flex gap-1">
          {ANNOTATION_GROUPS.map((g) => {
            const hidden = value.hiddenAnnotationGroups.includes(g);
            return (
              <button
                key={g}
                type="button"
                aria-pressed={!hidden}
                onClick={() => onChange({ hiddenAnnotationGroups: hidden ? value.hiddenAnnotationGroups.filter((x) => x !== g) : [...value.hiddenAnnotationGroups, g] })}
                className="rounded-md border border-dust px-2 py-0.5 text-[12px] text-stone aria-pressed:border-accent2 aria-pressed:bg-softer aria-pressed:text-ink"
              >
                {tA(`group_${g}`)}
              </button>
            );
          })}
        </div>
      </div>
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
