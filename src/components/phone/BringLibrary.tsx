'use client';

// The library is kept in each device's browser, so a phone starts with an empty one. Here is the way
// to bring it from the last copy a computer saved in Drive (Settings → Sync → Restore).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { RestoreDialog } from '@/components/backup/RestoreDialog';
import { DriveIcon } from '@/components/ui/icons';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';

export function BringLibrary() {
  const t = useTranslations('phone');
  const [open, setOpen] = useState(false);
  if (!BROWSER_LIBRARY) return null;
  return (
    <section className="flex w-full flex-col gap-3 rounded-xl bg-soft p-4 text-left">
      <p className="text-[14.5px] leading-snug">{t('bringText')}</p>
      <button type="button" onClick={() => setOpen(true)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[15px] text-paper">
        <DriveIcon size={18} />
        {t('bring')}
      </button>
      {open && <RestoreDialog onBack={() => setOpen(false)} onClose={() => setOpen(false)} />}
    </section>
  );
}
