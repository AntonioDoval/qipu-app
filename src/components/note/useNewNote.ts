'use client';

// "New note" from an item or from annotations: the note is created citing the item
// (and with the annotations' text and citations), named after the citation ("Mauss 1925 p 17", "… (1)" if taken),
// and opened in the note editor.

import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getData, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { citationFor, freeTitle, noteBody, noteTitles, plainTitle, type NotePart } from '@/lib/noteFrom';

export function useNewNote() {
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { items, upsertItem, reloadLinks, track } = lib;
  // One note at a time: a second click while the first is being made does nothing.
  const creating = useRef(false);

  return useCallback(
    async (opts: { item: Item; locator?: string | null; parts?: NotePart[]; annotationIds?: string[] }) => {
      if (creating.current) return null;
      creating.current = true;
      const taken = noteTitles(items);
      const title = freeTitle(plainTitle(citationFor(opts.item, opts.locator ?? null)), taken);
      try {
        const note = await track(
          (async () => {
            const made = await getData().createItem({ kind: 'note', type: 'note', title, body: noteBody(opts.item, opts.parts ?? []) });
            if (opts.annotationIds?.length) await getData().attachNoteToAnnotations(made.id, opts.annotationIds);
            return made;
          })(),
        );
        upsertItem(note);
        void reloadLinks().catch(() => undefined);
        router.push(`/item/${note.id}`);
        return note;
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
        return null;
      } finally {
        creating.current = false;
      }
    },
    [items, upsertItem, reloadLinks, track, router, toast],
  );
}

/** A new, empty note, opened in the editor (⌘⌥N, and "New note" in the Jump to box). */
export function useNewEmptyNote(title: string) {
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { upsertItem, items, track } = lib;
  return useCallback(() => {
    track(getData().createItem({ kind: 'note', type: 'note', title: freeTitle(title, noteTitles(items)), body: '' }))
      .then((note) => {
        upsertItem(note);
        router.push(`/item/${note.id}`);
      })
      .catch((err: unknown) => toast(err instanceof Error ? err.message : String(err)));
  }, [title, items, upsertItem, track, router, toast]);
}

/** ⌘⌥N (Ctrl+Alt+N): a new, empty note from anywhere in the app. */
export function useNewNoteShortcut(title: string) {
  const newNote = useNewEmptyNote(title);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // e.code: on a Mac, Option changes the letter itself (⌥N types "˜").
      if (!(e.metaKey || e.ctrlKey) || !e.altKey || e.shiftKey || e.code !== 'KeyN') return;
      e.preventDefault();
      newNote();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newNote]);
}
