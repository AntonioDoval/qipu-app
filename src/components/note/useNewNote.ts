'use client';

// "New note" from an item or from annotations: the note is created citing the item
// (and with the annotations' text and citations), named after the citation ("Mauss 1925 p 17", "… (1)" if taken),
// and opened in the note editor.

import { useCallback, useEffect, useRef } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { getData, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { citationFor, freeTitle, noteBody, noteTitles, plainTitle, type NotePart } from '@/lib/noteFrom';
import { itemHref } from '@/lib/itemHref';

export function useNewNote() {
  const lib = useLibrary();
  const nav = useNavigation();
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
      nav.start('creatingNote', title);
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
        nav.go(itemHref(note.id));
        return note;
      } catch (e) {
        nav.stop();
        toast(e instanceof Error ? e.message : String(e));
        return null;
      } finally {
        creating.current = false;
      }
    },
    [items, upsertItem, reloadLinks, track, nav, toast],
  );
}

/** A new, empty note, opened in the editor (⌘⌥N, and "New note" in the Jump to box). */
export function useNewEmptyNote(title: string) {
  const lib = useLibrary();
  const nav = useNavigation();
  const { toast } = useToast();
  const { upsertItem, items, track } = lib;
  return useCallback(() => {
    const name = freeTitle(title, noteTitles(items));
    nav.start('creatingNote', name);
    track(getData().createItem({ kind: 'note', type: 'note', title: name, body: '' }))
      .then((note) => {
        upsertItem(note);
        nav.go(itemHref(note.id));
      })
      .catch((err: unknown) => {
        nav.stop();
        toast(err instanceof Error ? err.message : String(err));
      });
  }, [title, items, upsertItem, track, nav, toast]);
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
