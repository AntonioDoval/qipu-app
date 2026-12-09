'use client';

// A text note from annotations chosen in the library's Annotations mode (they can come from several
// sources): for each source, its [[link]] and its annotations, each with a link back to its passage.
// Title: the citation when they all come from one source ("Mauss 1925 p 17"), else "Annotations".

import { useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getData, type Annotation } from '@/data';
import { useToast } from '@/components/ui/Toaster';
import { citationFor, freeTitle, noteBodyFromSources, notePartOf, noteTitles, plainTitle } from '@/lib/noteFrom';
import { useLibrary } from '../LibraryProvider';

export function useNoteFromAnnotations() {
  const t = useTranslations('annotationsMode');
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { items, itemById, upsertItem, reloadLinks, track } = lib;
  const creating = useRef(false);

  return useCallback(
    async (chosen: Annotation[]) => {
      // Sources in the order the annotations come (the list's order).
      const groups = new Map<string, Annotation[]>();
      for (const a of chosen) groups.set(a.itemId, [...(groups.get(a.itemId) ?? []), a]);
      const sources = [...groups.keys()].map((id) => itemById(id)).filter((i) => !!i);
      if (!sources.length || creating.current) return;
      creating.current = true;
      const body = noteBodyFromSources(sources.map((item) => ({ itemTitle: item.title, parts: groups.get(item.id)!.map((a) => notePartOf(a, item)) })));
      const single = sources.length === 1 ? sources[0] : null;
      const base = single ? plainTitle(citationFor(single, chosen.length === 1 ? chosen[0].locator : null)) : t('noteTitle');
      try {
        const note = await track(
          (async () => {
            const made = await getData().createItem({ kind: 'note', type: 'note', title: freeTitle(base, noteTitles(items)), body });
            await getData().attachNoteToAnnotations(made.id, chosen.map((a) => a.id));
            return made;
          })(),
        );
        upsertItem(note);
        void reloadLinks().catch(() => undefined);
        router.push(`/item/${note.id}`);
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
      } finally {
        creating.current = false;
      }
    },
    [items, itemById, upsertItem, reloadLinks, track, router, toast, t],
  );
}
