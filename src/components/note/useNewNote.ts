'use client';

// "New note" from an item or from annotations: the note is created with its [[link]] to the item
// (and the annotations' text), named after the citation ("Mauss 1925 p 17", "… - 2" if taken),
// and opened in the note editor.

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getData, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { citationFor, freeTitle, noteBody, noteTitles, plainTitle, uniqueTitle, type NotePart } from '@/lib/noteFrom';

export function useNewNote() {
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { items, upsertItem, reloadLinks } = lib;

  return useCallback(
    async (opts: { item: Item; locator?: string | null; parts?: NotePart[]; annotationIds?: string[] }) => {
      const taken = noteTitles(items);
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

/** ⌘⌥N (Ctrl+Alt+N): a new, empty note from anywhere in the app. */
export function useNewNoteShortcut(title: string) {
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { upsertItem, items } = lib;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // e.code: on a Mac, Option changes the letter itself (⌥N types "˜").
      if (!(e.metaKey || e.ctrlKey) || !e.altKey || e.shiftKey || e.code !== 'KeyN') return;
      e.preventDefault();
      getData()
        .createItem({ kind: 'note', type: 'note', title: freeTitle(title, noteTitles(items)), body: '' })
        .then((note) => {
          upsertItem(note);
          router.push(`/item/${note.id}`);
        })
        .catch((err: unknown) => toast(err instanceof Error ? err.message : String(err)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [title, items, upsertItem, router, toast]);
}
