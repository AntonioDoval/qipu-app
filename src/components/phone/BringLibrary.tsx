'use client';

// An empty library in this browser. Drive may hold the person's library, left there by another of
// their devices: it comes by itself (DeviceSyncProvider), and meanwhile this says so. If there is
// none, a phone still offers the last backup a computer saved (Settings → Sync → Restore).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useDeviceSync } from '@/components/backup/DeviceSyncProvider';
import { RestoreDialog } from '@/components/backup/RestoreDialog';
import { useShell } from '@/components/shell/ShellProvider';
import { DriveIcon, Loader2 } from '@/components/ui/icons';
import { useUploads } from '@/components/upload/UploadProvider';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';

export function BringLibrary() {
  const t = useTranslations('phone');
  const { narrow } = useShell();
  const { looked } = useDeviceSync();
  const { storage } = useUploads();
  const [open, setOpen] = useState(false);
  if (!BROWSER_LIBRARY) return null;
  if (!looked && storage !== null)
    return (
      <p role="status" className="flex items-center gap-2 text-[13.5px] text-sage">
        <Loader2 size={15} className="animate-spin" /> {t('looking')}
      </p>
    );
  if (!narrow) return null;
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
