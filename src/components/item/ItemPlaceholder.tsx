'use client';

// An opened item with nothing to read yet (a reference without a PDF): its title, an Attach PDF
// area to give it its PDF, and its details (comment, tags, projects…) in the right panel.
// Once a PDF is attached, the item opens in the reader instead (ItemView).

import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { PhoneItemBar } from '@/components/phone/DetailsButton';
import { KindIcon } from '@/components/shell/KindIcon';
import { useShell } from '@/components/shell/ShellProvider';
import { ViewWithPanel } from '@/components/shell/ViewWithPanel';
import { ItemDetails } from '@/components/library/ItemDetails';
import { AttachPdfArea } from '@/components/upload/AttachPdf';
import { useUploads } from '@/components/upload/UploadProvider';
import { Loader2 } from '@/components/ui/icons';
import { canAttachImage, canAttachPdf } from '@/data';

export function ItemPlaceholder({ id }: { id: string }) {
  const t = useTranslations('item');
  const tAttach = useTranslations('attach');
  const { status, itemById } = useLibrary();
  const uploads = useUploads();
  const { narrow } = useShell();
  const item = itemById(id);
  const attachable = !!item && canAttachPdf(item);

  return (
    <ViewWithPanel panelLabel={t('details')} panel={item ? <ItemDetails item={item} inTrash={!!item.deletedAt} showOpen={false} /> : null}>
      <div className="mx-auto mt-16 flex max-w-lg flex-col items-center gap-3 px-6 text-center max-md:mt-0 max-md:min-h-0 max-md:w-full max-md:flex-1 max-md:overflow-y-auto max-md:pt-16">
        {item ? (
          <>
            <KindIcon kind={item.kind} type={item.type} size={28} />
            <h1 className="font-display text-[22px] font-medium">{item.title}</h1>
            {attachable ? (
              uploads.attaching.has(item.id) ? (
                <p className="mt-4 flex items-center gap-2 text-[14px] text-sage" role="status">
                  <Loader2 size={16} className="animate-spin" /> {tAttach('checking')}
                </p>
              ) : (
                <>
                  <p className="text-[14px] text-sage">{tAttach(canAttachImage(item) ? 'noFileImage' : 'noPdf')}</p>
                  <div className="mt-2 w-full">
                    <AttachPdfArea onChosen={(file) => void uploads.attachPdf(item, file)} images={canAttachImage(item)} />
                  </div>
                </>
              )
            ) : (
              <p className="text-[14px] text-sage">{t('noContent')}</p>
            )}
          </>
        ) : (
          status === 'ready' && <p className="text-[14px] text-sage">{t('notFound')}</p>
        )}
      </div>
      {narrow && item && <PhoneItemBar />}
    </ViewWithPanel>
  );
}
