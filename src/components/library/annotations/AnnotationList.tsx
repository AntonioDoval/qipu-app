'use client';

// The library in Annotations mode (spec §7): the annotations that pass the filters, grouped under
// their source (as a matrix's rows will be). Click selects (details in the right panel), double-click
// opens the reader at that passage. Tick several to make a note or a matrix from them.

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { MatrixIcon, MessageSquare, NoteIcon, X } from '@/components/ui/icons';
import { useNewMatrix } from '@/components/matrix/useNewMatrix';
import { matrixFromAnnotations } from '@/lib/matrix';
import { KindIcon } from '@/components/shell/KindIcon';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import type { Annotation, Item } from '@/data';
import { authorsShort } from '@/lib/format';
import { tagLabel } from '@/lib/tags';
import { useLibrary } from '../LibraryProvider';
import { useLibraryUI } from '../LibraryUIProvider';
import { usePalette } from '@/components/reader/usePalette';
import { useNoteFromAnnotations } from './useNoteFromAnnotations';
import { annotationColor } from '@/lib/pdfColors';

export function AnnotationList({ annotations }: { annotations: Annotation[] }) {
  const t = useTranslations('annotationsMode');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const router = useRouter();
  const { palette } = usePalette();
  const tagColor = useTagColor();
  const makeNote = useNoteFromAnnotations();
  const newMatrix = useNewMatrix();
  const tM = useTranslations('matrix');
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  // Consecutive annotations of one source form a group (the list is sorted by source).
  const groups = useMemo(() => {
    const out: { source: Item; list: Annotation[] }[] = [];
    for (const a of annotations) {
      const last = out[out.length - 1];
      if (last && last.source.id === a.itemId) last.list.push(a);
      else {
        const source = lib.itemById(a.itemId);
        if (source) out.push({ source, list: [a] });
      }
    }
    return out;
  }, [annotations, lib]);

  const chosen = annotations.filter((a) => checked.has(a.id));
  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChecked(next);
  };
  const open = (a: Annotation) => router.push(`/item/${a.itemId}?a=${a.id}`);

  return (
    <>
      {chosen.length > 0 && (
        <div role="toolbar" aria-label={t('toolbar')} className="sticky top-0 z-20 flex items-center gap-1 border-b border-sand bg-soft px-5 py-1.5 md:px-6">
          <span className="mr-2 text-[13px] font-medium text-accent">{t('selected', { count: chosen.length })}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void makeNote(chosen).finally(() => setBusy(false));
            }}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-ink hover:bg-sand disabled:opacity-40"
          >
            <NoteIcon size={14} /> {t('createNote')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void newMatrix(matrixFromAnnotations(chosen, lib.tagPathsByAnnotation)).finally(() => setBusy(false));
            }}
            title={tM('fromSearchHint')}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-ink hover:bg-sand disabled:opacity-40"
          >
            <MatrixIcon size={14} /> {tM('create')}
          </button>
          <button type="button" onClick={() => setChecked(new Set())} aria-label={t('clear')} title={t('clear')} className="ml-auto rounded-md p-1 text-sage hover:bg-sand hover:text-ink">
            <X size={15} />
          </button>
        </div>
      )}

      {groups.map(({ source, list }) => (
        <section key={source.id} aria-label={source.title}>
          <h2 className="flex items-baseline gap-2 border-b border-sand bg-paper px-5 pb-1 pt-3 text-[12.5px] md:px-6">
            <KindIcon kind={source.kind} type={source.type} size={13} className="shrink-0 self-center" />
            <span className="shrink-0 font-medium">{[authorsShort(source.csl), source.year].filter(Boolean).join(', ') || source.title}</span>
            {authorsShort(source.csl) && <span className="min-w-0 truncate text-sage">{source.title}</span>}
            <span className="ml-auto shrink-0 font-mono text-[11px] text-stone">{list.length}</span>
          </h2>
          <ul>
            {list.map((a) => {
              const color = annotationColor(a, palette.map((p) => p.color));
              const tags = lib.tagPathsByAnnotation.get(a.id) ?? [];
              const isSelected = ui.selectedAnnotationId === a.id;
              return (
                <li
                  key={a.id}
                  aria-current={isSelected || undefined}
                  onClick={() => ui.selectAnnotation(a.id)}
                  onDoubleClick={() => open(a)}
                  className="group flex cursor-default gap-3 border-b border-sand px-5 py-2 hover:bg-softer aria-[current=true]:bg-soft md:px-6"
                >
                  <input
                    type="checkbox"
                    checked={checked.has(a.id)}
                    onChange={() => toggle(a.id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={t('tick')}
                    className="mt-1 shrink-0 accent-accent"
                  />
                  <span aria-hidden className="w-[3px] shrink-0 self-stretch rounded-full" style={{ background: color }} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <AnnotationText annotation={a} />
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-sage">
                      {a.locator && <span className="font-mono">{a.locator}</span>}
                      {palette[a.color - 1]?.name && <span>· {palette[a.color - 1].name}</span>}
                      {tags.map((p) => (
                        <TagBadge
                          key={p}
                          path={p}
                          label={tagLabel(p)}
                          color={tagColor(p)}
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            ui.pickTag(p);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

/** An annotation's words: a highlight's quote, a comment's own words, or what a shape is. Cut to three lines. */
export function AnnotationText({ annotation: a, full = false }: { annotation: Annotation; full?: boolean }) {
  const tReader = useTranslations('reader');
  const clamp = full ? '' : 'line-clamp-3';
  if (a.kind === 'comment')
    return (
      <p className={`flex gap-1.5 text-[13.5px] italic leading-snug ${clamp}`}>
        <MessageSquare size={13} className="mt-[3px] shrink-0 text-sage" />
        <span>{a.text}</span>
      </p>
    );
  if (a.kind !== 'highlight' && !a.text) return <p className="text-[13px] text-sage">{tReader(`kind_${a.kind}`)}</p>;
  return <p className={`text-[13.5px] leading-snug ${clamp}`}>{a.text}</p>;
}
