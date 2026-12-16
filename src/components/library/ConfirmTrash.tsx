'use client';

// Asks twice before items go to the trash (details panel bin, row ⋯ menu, batch bar).

import { useTranslations } from 'next-intl';
import type { Item } from '@/data';
import { ConfirmDelete } from '@/components/ui/ConfirmDelete';

export function ConfirmTrash(props: { items: Item[]; onConfirm: () => Promise<void> | void; onClose: () => void }) {
  const t = useTranslations('library');
  const count = props.items.length;
  return (
    <ConfirmDelete
      title={count === 1 ? t('trashOneTitle', { title: props.items[0]!.title }) : t('trashManyTitle', { count })}
      action={t('moveToTrash')}
      sure={t('trashSure')}
      onConfirm={props.onConfirm}
      onClose={props.onClose}
    >
      <p className="text-[13.5px]">{t('trashWhat', { count })}</p>
    </ConfirmDelete>
  );
}
