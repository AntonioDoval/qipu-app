'use client';

// Settings → Sync → Google Drive: the Qipu folder (name, Open in Drive, Change folder), the last
// sync, how many files Qipu keeps there, and "Sync now". One way for now: Qipu → Drive.

import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink, Folder, Loader2 } from 'lucide-react';
import { storedFolderUrl } from '@/data';
import { Modal } from '@/components/ui/Modal';
import { useUploads } from '@/components/upload/UploadProvider';
import { connectDrive } from '@/lib/google/driveAuth';
import { fullDate, timeAgo } from '@/lib/format';
import { useDriveSync } from './DriveSyncProvider';

export function DriveSyncDialog({ onClose, driveMissing }: { onClose: () => void; driveMissing: boolean }) {
  const t = useTranslations('sync');
  const locale = useLocale();
  const pathname = usePathname();
  const uploads = useUploads();
  const { status: s, runNow } = useDriveSync();

  const folder = uploads.storage ?? null;
  const noDrive = driveMissing || s.phase === 'noDrive';
  const noFolder = !folder || s.phase === 'noFolder';

  const chooseFolder = () => {
    onClose();
    uploads.openStorageSetup();
  };

  const button = 'flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90 disabled:opacity-60';

  return (
    <Modal
      title={t('title')}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] hover:border-stone">
            {t('close')}
          </button>
          {noDrive ? (
            <button type="button" onClick={() => void connectDrive(pathname)} className={button}>
              {t('connect')}
            </button>
          ) : noFolder ? (
            <button type="button" onClick={chooseFolder} className={button}>
              {t('chooseFolder')}
            </button>
          ) : (
            <button type="button" onClick={runNow} disabled={s.phase === 'running'} className={button}>
              {s.phase === 'running' && <Loader2 size={14} className="animate-spin" />}
              {t('syncNow')}
            </button>
          )}
        </>
      }
    >
      {folder ? (
        <div className="flex flex-col gap-1.5">
          <p className="flex items-center gap-2 text-[15px] font-medium">
            <Folder size={16} strokeWidth={1.7} className="text-sage" /> {folder.folderName}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-6">
            <a
              href={storedFolderUrl(folder.folderId)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-[13px] text-accent hover:underline"
            >
              <ExternalLink size={13} strokeWidth={1.8} /> {t('openFolder')}
            </a>
            <button type="button" onClick={chooseFolder} className="text-[13px] text-sage hover:text-ink hover:underline">
              {t('changeFolder')}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-sage">{noDrive ? t('noDrive') : t('noFolder')}</p>
      )}

      {folder && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-sand pt-3 text-[13px]">
          <dt className="text-sage">{t('lastSync')}</dt>
          <dd title={s.lastRun ? fullDate(s.lastRun, locale) : undefined}>
            {s.phase === 'running' ? t('running') : s.lastRun ? timeAgo(s.lastRun, locale) : t('never')}
          </dd>
          <dt className="text-sage">{t('files')}</dt>
          <dd title={t('filesHint')}>{s.lastRun || s.files ? s.files : '—'}</dd>
        </dl>
      )}
      {noDrive && folder && <p className="text-[12.5px] text-danger">{t('noDrive')}</p>}
      {s.phase === 'error' && (
        <p role="alert" className="text-[12.5px] text-danger">
          {t('failed', { message: s.error ?? '' })}
        </p>
      )}
    </Modal>
  );
}
