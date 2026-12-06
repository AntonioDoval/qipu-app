'use client';

// "New note" from an item or from annotations: the note is created with its [[link]] to the item
// (and the annotations' text), named after the citation ("Mauss 1925 p 17", "… - 2" if taken),
// and opened in the note editor.

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getData, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { citationFor, noteBody, plainTitle, uniqueTitle, type NotePart } from '@/lib/noteFrom';

export function useNewNote() {
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { items, upsertItem, reloadLinks } = lib;

  return useCallback(
    async (opts: { item: Item; locator?: string | null; parts?: NotePart[]; annotationIds?: string[] }) => {
      const taken = items.filter((i) => i.kind === 'note').map((i) => i.title);
      const title = uniqueTitle(plainTitle(citationFor(opts.item, opts.locator ?? null)), taken);
      try {
        const note = await getData().createItem({ kind: 'note', type: 'note', title, body: noteBody(opts.item.title, opts.parts ?? []) });
        upsertItem(note);
        if (opts.annotationIds?.length) await getData().attachNoteToAnnotations(note.id, opts.annotationIds);
        void reloadLinks().catch(() => undefined);
        router.push(`/item/${note.id}`);
        return note;
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
        return null;
      }
    },
    [items, upsertItem, reloadLinks, router, toast],
  );
}
