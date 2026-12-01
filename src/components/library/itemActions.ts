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
  const { reload } = useLibrary();
  const ui = useLibraryUI();
  const { toast } = useToast();

  const trash = useCallback(
    async (item: Item) => {
      await getData().trashItems([item.id]);
      if (ui.selectedId === item.id) ui.select(null);
      await reload();
      toast(tLib('movedToTrash', { title: item.title }), {
        label: tCommon('undo'),
        onClick: () => void getData().restoreItems([item.id]).then(reload),
      });
    },
    [ui, reload, toast, tLib, tCommon],
  );

  const restore = useCallback(
    async (item: Item) => {
      await getData().restoreItems([item.id]);
      await Promise.all([reload(), ui.showTrash()]);
      toast(tLib('restored'));
    },
    [ui, reload, toast, tLib],
  );

  return { trash, restore };
}
