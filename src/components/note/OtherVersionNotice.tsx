'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { useDeviceSync } from '@/components/backup/DeviceSyncProvider';
import { useLibrary } from '@/components/library/LibraryProvider';
import type { Item } from '@/data';
import { versionsWith } from '@/data/otherVersion';

/** On top of a note with another version, and of the copy that holds it. */
export function OtherVersionNotice({ item, className = '' }: { item: Item; className?: string }) {
  const t = useTranslations('versions');
  const lib = useLibrary();
  const { compare } = useDeviceSync();
  const pending = useMemo(() => versionsWith(item, lib.items), [item, lib.items]);
  const versions = pending[0];
  if (!versions) return null;
  const isCopy = versions.copy.id === item.id;
  return (
    <div role="status" className={`flex flex-wrap items-center gap-3 rounded-lg border border-dust bg-cream px-4 py-3 text-[13.5px] ${className}`}>
      <span className="min-w-[200px] flex-1">{isCopy ? t('isCopy', { title: versions.note.title }) : t('hasCopy', { title: versions.copy.title })}</span>
      <button type="button" onClick={() => compare({ noteId: versions.note.id, copyId: versions.copy.id })} className="rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90">
        {t('compare')}
      </button>
    </div>
  );
}
