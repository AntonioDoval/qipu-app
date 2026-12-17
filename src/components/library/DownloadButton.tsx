'use client';

// Download button in the Info panel (icon only, named on hover). When a PDF among the items has annotations or a
// comment, it asks: the original files, or with the annotations written in.

import { useTranslations } from 'next-intl';
import { Download, Loader2 } from '@/components/ui/icons';
import { Popover } from '@/components/ui/Popover';
import type { Item } from '@/data';
import { canDownload, useDownload } from './useDownload';

export function DownloadButton({ items, className, align = 'left' }: { items: Item[]; className: string; align?: 'left' | 'right' }) {
  const t = useTranslations('download');
  const { busy, run, annotatable } = useDownload();
  const count = items.filter(canDownload).length;
  const icon = busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />;

  if (!annotatable(items).length) {
    return (
      <button
        type="button"
        disabled={busy || count === 0}
        onClick={() => void run(items, false)}
        aria-label={t('download')}
        title={count ? t('download') : t('nothing')}
        className={className}
      >
        {icon}
      </button>
    );
  }
  const option = 'flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left hover:bg-sand';
  return (
    <Popover button={() => icon} buttonLabel={t('download')} title={t('download')} buttonClassName={className} panelClassName="w-72 p-1" align={align}>
      {(close) => (
        <div className="flex flex-col">
          <button
            type="button"
            disabled={busy}
            className={option}
            onClick={() => {
              close();
              void run(items, false);
            }}
          >
            <span className="text-[13px]">{t('original')}</span>
            <span className="text-[12px] text-sage">{t('originalHint')}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            className={option}
            onClick={() => {
              close();
              void run(items, true);
            }}
          >
            <span className="text-[13px]">{t('annotated')}</span>
            <span className="text-[12px] text-sage">{t('annotatedHint')}</span>
          </button>
        </div>
      )}
    </Popover>
  );
}
