'use client';

// An opened item with nothing to read yet (a reference without a PDF): its title, and its details
// (comment, tags, projects…) in the right panel.

import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { KindIcon } from '@/components/shell/KindIcon';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { ItemDetails } from '@/components/library/ItemDetails';

export function ItemPlaceholder() {
  const t = useTranslations('item');
  const { id } = useParams<{ id: string }>();
  const { status, itemById } = useLibrary();
  const item = itemById(id);

  return (
    <ViewWithPanel panelLabel={t('details')} panel={item ? <ItemDetails item={item} inTrash={!!item.deletedAt} showOpen={false} /> : null}>
      <div className="mx-auto mt-16 flex max-w-lg flex-col items-center gap-3 px-6 text-center">
        {item ? (
          <>
            <KindIcon kind={item.kind} type={item.type} size={28} />
            <h1 className="font-display text-[22px] font-medium">{item.title}</h1>
            <p className="text-[14px] text-sage">{t('noContent')}</p>
          </>
        ) : (
          status === 'ready' && <p className="text-[14px] text-sage">{t('notFound')}</p>
        )}
      </div>
    </ViewWithPanel>
  );
}
