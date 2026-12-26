'use client';

// A new canvas (spec §7D): an empty board, a note of type canvas named "Pizarra", "Pizarra (1)"…

import { useCallback, useRef } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { getData } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { CANVAS_TYPE, EMPTY_CANVAS } from '@/lib/canvas';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { itemHref } from '@/lib/itemHref';

export function useNewCanvas() {
  const t = useTranslations('canvas');
  const lib = useLibrary();
  const nav = useNavigation();
  const { toast } = useToast();
  const { items, upsertItem, track } = lib;
  const creating = useRef(false);

  return useCallback(async () => {
    if (creating.current) return null;
    creating.current = true;
    try {
      const title = freeTitle(t('untitled'), noteTitles(items));
      nav.start('creatingCanvas', title);
      const note = await track(getData().createItem({ kind: 'note', type: CANVAS_TYPE, title, body: '', metadata: { canvas: EMPTY_CANVAS } }));
      upsertItem(note);
      nav.go(itemHref(note.id));
      return note;
    } catch (e) {
      nav.stop();
      toast(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      creating.current = false;
    }
  }, [t, items, upsertItem, track, nav, toast]);
}
