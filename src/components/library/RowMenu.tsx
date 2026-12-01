'use client';

// The ⋯ button at the end of each library row: edit details, open, process, move to trash
// (restore, in the trash). Later: copy citation, add to project.

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ExternalLink, FileText, MoreHorizontal, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { Item } from '@/data';
import { Popover } from '@/components/ui/Popover';
import { isProcessed } from '@/lib/pdf/process';

export function RowMenu(props: {
  item: Item;
  trash: boolean;
  onEdit: () => void;
  onProcess: () => void;
  onTrash: () => void;
  onRestore: () => void;
}) {
  const t = useTranslations('library');
  const tDetails = useTranslations('details');
  const { item } = props;
  const canProcess = item.contentSource === 'drive_pdf' && !!item.drive && !isProcessed(item);
  const entry = 'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-softer';

  return (
    // Clicks here must not select or open the row.
    <div onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <Popover
        align="right"
        buttonLabel={t('rowMenu', { title: item.title })}
        button={() => <MoreHorizontal size={16} strokeWidth={1.8} />}
        buttonClassName="qipu-row-menu rounded-md p-0.5 text-stone hover:bg-sand hover:text-ink aria-expanded:bg-sand aria-expanded:text-ink"
        panelClassName="w-52 p-1"
      >
        {(close) => (
          <div role="menu" className="flex flex-col">
            {props.trash ? (
              <button type="button" role="menuitem" className={entry} onClick={() => (close(), props.onRestore())}>
                <RotateCcw size={14} strokeWidth={1.7} /> {t('restore')}
              </button>
            ) : (
              <>
                {item.kind !== 'note' && (
                  <button type="button" role="menuitem" className={entry} onClick={() => (close(), props.onEdit())}>
                    <Pencil size={14} strokeWidth={1.7} /> {t('editDetails')}
                  </button>
                )}
                <Link href={`/item/${item.id}`} role="menuitem" className={entry} onClick={close}>
                  <ExternalLink size={14} strokeWidth={1.7} /> {t('open')}
                </Link>
                {canProcess && (
                  <button type="button" role="menuitem" className={entry} onClick={() => (close(), props.onProcess())}>
                    <FileText size={14} strokeWidth={1.7} /> {tDetails('process')}
                  </button>
                )}
                <div className="my-1 border-t border-sand" />
                <button type="button" role="menuitem" className={`${entry} text-danger`} onClick={() => (close(), props.onTrash())}>
                  <Trash2 size={14} strokeWidth={1.7} /> {t('moveToTrash')}
                </button>
              </>
            )}
          </div>
        )}
      </Popover>
    </div>
  );
}
