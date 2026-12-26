'use client';

// Browser library: the text of PDFs doesn't travel between devices, each one has that of the PDFs
// opened on it (docs/browser-data-plan.md). A search inside PDFs says so, and offers the rest.

import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { useUploads } from '@/components/upload/UploadProvider';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { textElsewhere } from '@/lib/pdf/bringText';
import { useLibrary } from './LibraryProvider';

export function TextHereNotice({ className = '' }: { className?: string }) {
  const t = useTranslations('library');
  const lib = useLibrary();
  const uploads = useUploads();
  if (!BROWSER_LIBRARY) return null;
  const missing = lib.items.filter(textElsewhere);
  if (!missing.length) return null;
  const here = lib.items.filter((i) => i.contentSource === 'drive_pdf' && i.hasTextLayer && i.pageCount !== null).length;
  const reading = missing.some((i) => uploads.processing.has(i.id));
  return (
    <p role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-sage max-md:text-[14px] ${className}`}>
      <span>{t('textHere', { here, total: here + missing.length })}</span>
      <button
        type="button"
        disabled={reading}
        onClick={() => uploads.readInBackground(missing.map((item) => ({ item })))}
        className="flex items-center gap-1.5 text-accent hover:underline disabled:opacity-60 max-md:min-h-11"
      >
        {reading && <Loader2 size={13} className="animate-spin" />}
        {reading ? t('textBringing') : t('textBring', { count: missing.length })}
      </button>
    </p>
  );
}
