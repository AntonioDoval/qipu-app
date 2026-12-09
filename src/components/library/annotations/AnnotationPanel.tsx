'use client';

// Right panel in Annotations mode: the selected annotation (its words in full, color, page, its own
// tags, which can be changed here), Open at this passage, Create note, and below it, its source's details.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { NoteIcon, Plus, TagIcon } from '@/components/ui/icons';
import { SearchPick } from '@/components/ui/SearchPick';
import { useToast } from '@/components/ui/Toaster';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { annotationColor } from '@/lib/pdfColors';
import { usePalette } from '@/components/reader/usePalette';
import { getData, type Annotation } from '@/data';
import { tagLabel, toTagPath } from '@/lib/tags';
import { ItemDetails } from '../ItemDetails';
import { useLibrary } from '../LibraryProvider';
import { useLibraryUI } from '../LibraryUIProvider';
import { AnnotationText } from './AnnotationList';
import { useNoteFromAnnotations } from './useNoteFromAnnotations';

export function AnnotationPanel({ annotation: a }: { annotation: Annotation }) {
  const t = useTranslations('annotationsMode');
  const tReader = useTranslations('reader');
  const tBatch = useTranslations('batch');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const router = useRouter();
  const { toast } = useToast();
  const { palette } = usePalette();
  const tagColor = useTagColor();
  const makeNote = useNoteFromAnnotations();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const source = lib.itemById(a.itemId);
  const tags = lib.tagPathsByAnnotation.get(a.id) ?? [];
  const slot = palette[a.color - 1];

  const saveTags = async (paths: string[]) => {
    setBusy(true);
    try {
      await getData().setAnnotationTags(a.id, paths);
      await lib.reloadTags();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const addTag = (raw: string) => {
    const path = toTagPath(raw) ?? raw;
    setAdding(false);
    if (!tags.some((p) => p.toLowerCase() === path.toLowerCase())) void saveTags([...tags, path]);
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2.5">
        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-sage">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: annotationColor(a, palette.map((p) => p.color)) }} />
          {tReader(`kind_${a.kind}`)}
          {slot?.name && <span className="normal-case tracking-normal">· {slot.name}</span>}
          {a.locator && <span className="ml-auto normal-case tracking-normal">{a.locator}</span>}
        </p>
        <AnnotationText annotation={a} full />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => router.push(`/item/${a.itemId}?a=${a.id}`)}
            className="rounded-md bg-accent px-3 py-1 text-[12.5px] text-paper hover:opacity-90"
          >
            {t('openPassage')}
          </button>
          <button
            type="button"
            onClick={() => void makeNote([a])}
            className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-3 py-1 text-[12.5px] hover:border-stone"
          >
            <NoteIcon size={13} /> {t('createNote')}
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-1.5">
        <h3 className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('annotationTags')}</h3>
        <div className="flex flex-wrap items-center gap-1">
          {tags.map((p) => (
            <TagBadge
              key={p}
              path={p}
              label={tagLabel(p)}
              color={tagColor(p)}
              size="md"
              onClick={() => ui.pickTag(p)}
              onRemove={busy ? undefined : () => void saveTags(tags.filter((x) => x !== p))}
              removeLabel={tReader('removeTag', { tag: tagLabel(p) })}
            />
          ))}
          {!adding && (
            <button type="button" disabled={busy} onClick={() => setAdding(true)} className="flex items-center gap-1 rounded-full px-2 py-px text-[12px] text-accent hover:bg-softer">
              <Plus size={12} /> {t('addTag')}
            </button>
          )}
        </div>
        {adding && (
          <div className="rounded-md border border-dust bg-surface p-2">
            <SearchPick
              options={lib.tags.map((tg) => ({ id: tg.path, label: tg.path }))}
              placeholder={tBatch('tagSearch')}
              createLabel={(x) => tBatch('createTag', { tag: tagLabel(toTagPath(x) ?? x) })}
              emptyLabel={tBatch('noTags')}
              icon={<TagIcon size={13} />}
              busy={busy}
              onPick={(o) => addTag(o.id)}
              onCreate={addTag}
            />
          </div>
        )}
      </section>

      {source && (
        <section className="flex flex-col gap-2 border-t border-dust pt-4">
          <h3 className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('source')}</h3>
          <ItemDetails item={source} inTrash={false} />
        </section>
      )}
    </div>
  );
}
