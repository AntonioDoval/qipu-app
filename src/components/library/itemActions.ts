'use client';

// Actions on one item, shared by the details panel and the ⋯ menu of a library row.

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { getData, type Item } from '@/data';
import { useToast } from '@/components/ui/Toaster';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';

export function useItemActions() {
  const tLib = useTranslations('library');
  const tCommon = useTranslations('common');
  const { reload, track, dropItems, upsertItem } = useLibrary();
  const ui = useLibraryUI();
  const { toast } = useToast();

  const trash = useCallback(
    async (item: Item) => {
      await track(getData().trashItems([item.id]));
      if (ui.selectedId === item.id) ui.select(null);
      // Gone from the list at once; the full reload (counts, links) follows in the background.
      dropItems([item.id]);
      void reload();
      toast(tLib('movedToTrash', { title: item.title }), {
        label: tCommon('undo'),
        onClick: () => {
          upsertItem({ ...item, deletedAt: null });
          void track(getData().restoreItems([item.id])).then(reload);
        },
      });
    },
    [ui, reload, track, dropItems, upsertItem, toast, tLib, tCommon],
  );

  const restore = useCallback(
    async (item: Item) => {
      await track(getData().restoreItems([item.id]));
      upsertItem({ ...item, deletedAt: null });
      toast(tLib('restored'));
      void reload();
      await ui.showTrash();
    },
    [ui, reload, track, upsertItem, toast, tLib],
  );

  return { trash, restore };
}
