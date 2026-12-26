'use client';

// Settings → Sync (a section of the Settings window): the Qipu folder in Google Drive (name, Open in
// Drive, Change folder), the last sync, how many files Qipu keeps there, and "Sync now" (Connect or
// Choose folder when something blocks it). The library of the person's other devices goes both ways
// (DeviceSyncProvider); files, one way: Qipu → Drive. Below, library backups:
// the last one, "Back up now" and "Restore…" (RestoreDialog, opened over Settings).

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { DriveIcon, Folder, Loader2, OpenExternalIcon } from '@/components/ui/icons';
import { storedFolderUrl } from '@/data';
import { useUploads } from '@/components/upload/UploadProvider';
import { connectDrive, driveScopeMissing } from '@/lib/google/driveAuth';
import { fullDate, timeAgo } from '@/lib/format';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { useDeviceSync } from './DeviceSyncProvider';
import { useDriveSync } from './DriveSyncProvider';
import { useLibraryBackup } from './LibraryBackupProvider';
import { RestoreDialog } from './RestoreDialog';

/**
 * `onLeave`: close Settings (choosing a folder happens in the uploads dialog). `onRestoring`: tells
 * Settings that a dialog is open over it, so Escape closes that one only.
 */
export function DriveSyncPanel(props: { driveMissing: boolean; onLeave: () => void; onRestoring: (open: boolean) => void }) {
  const { driveMissing, onLeave, onRestoring } = props;
  const t = useTranslations('sync');
  const tState = useTranslations('driveState');
  const locale = useLocale();
  const pathname = usePathname();
  const uploads = useUploads();
  const { status: s, runNow } = useDriveSync();
  const backups = useLibraryBackup();
  const { status: devices, syncDevices } = useDeviceSync();
  const syncing = s.phase === 'running' || devices.phase === 'running';
  /** What the other devices did first; then the files. */
  const syncNow = () => void syncDevices('now').finally(runNow);
  const [restoring, setRestoring] = useState(false);

  const folder = uploads.storage ?? null;
  const noDrive = driveMissing || s.phase === 'noDrive';
  // Signed in, but Google wasn't allowed into Drive: say how to fix it.
  const noDriveText = driveScopeMissing() ? t('noDriveScope') : t('noDrive');
  const noFolder = !folder || s.phase === 'noFolder';

  const chooseFolder = () => {
    onLeave();
    uploads.openStorageSetup();
  };
  const restore = (open: boolean) => {
    setRestoring(open);
    onRestoring(open);
  };

  const button = 'flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90 disabled:opacity-60';
  const link = 'flex items-center gap-1.5 text-[13px] text-accent hover:underline disabled:pointer-events-none disabled:opacity-60';

  return (
    <div className="flex flex-col gap-4">
      {restoring && <RestoreDialog onBack={() => restore(false)} onClose={() => restore(false)} />}

      <section aria-labelledby="qipu-drive" className="flex flex-col gap-3">
        <h3 id="qipu-drive" className="flex items-center gap-2 text-[14px] font-medium">
          <DriveIcon size={16} className="text-sage" /> {t('drive')}
        </h3>
        {folder ? (
          <div className="flex flex-col gap-1.5">
            <p className="flex items-center gap-2 text-[15px] font-medium">
              <Folder size={16} className="text-sage" /> {folder.folderName}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-6">
              <a
                href={storedFolderUrl(folder.folderId)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-[13px] text-accent hover:underline"
              >
                <OpenExternalIcon size={13} /> {t('openFolder')}
              </a>
              <button type="button" onClick={chooseFolder} className="text-[13px] text-sage hover:text-ink hover:underline">
                {t('changeFolder')}
              </button>
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-sage">{noDrive ? noDriveText : t('noFolder')}</p>
        )}

        {folder && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[13px]">
            <dt className="text-sage">{t('lastSync')}</dt>
            <dd title={s.lastRun ? fullDate(s.lastRun, locale) : undefined}>
              {s.phase === 'running' ? t('running') : s.lastRun ? timeAgo(s.lastRun, locale) : t('never')}
            </dd>
            {BROWSER_LIBRARY && (
              <>
                <dt className="text-sage">{t('devices')}</dt>
                <dd title={devices.lastRun ? fullDate(devices.lastRun, locale) : undefined}>{devices.lastRun ? timeAgo(devices.lastRun, locale) : t('never')}</dd>
              </>
            )}
            <dt className="text-sage">{t('files')}</dt>
            <dd title={t('filesHint')}>{s.lastRun || s.files ? s.files : '—'}</dd>
          </dl>
        )}
        {noDrive && folder && <p className="text-[12.5px] text-danger">{noDriveText}</p>}

        <div>
          {noDrive ? (
            <button type="button" onClick={() => void connectDrive(pathname)} className={button}>
              {t('connect')}
            </button>
          ) : noFolder ? (
            <button type="button" onClick={chooseFolder} className={button}>
              {t('chooseFolder')}
            </button>
          ) : (
            <button type="button" onClick={syncNow} disabled={syncing} className={button}>
              {syncing && <Loader2 size={14} className="animate-spin" />}
              {t('syncNow')}
            </button>
          )}
        </div>
        {s.phase === 'error' && (
          <p role="alert" className="text-[12.5px] text-danger">
            {t('failed', { message: s.error ?? '' })}
          </p>
        )}
        {devices.phase === 'error' && (
          <p role="alert" className="text-[12.5px] text-danger">
            {t('devicesFailed', { message: devices.error ?? '' })}
          </p>
        )}
        {devices.tooNew && (
          <p role="alert" className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-danger">
            {t('devicesTooNew')}
            <button type="button" onClick={() => window.location.reload()} className="text-accent hover:underline">
              {t('reloadPage')}
            </button>
          </p>
        )}
        {BROWSER_LIBRARY && folder && <p className="text-[12.5px] leading-snug text-sage">{t('devicesHint')}</p>}
      </section>

      <section aria-labelledby="qipu-backups" className="flex flex-col gap-2 border-t border-sand pt-4">
        <h3 id="qipu-backups" className="text-[14px] font-medium">
          {t('backupTitle')}
        </h3>
        <p className="text-[12.5px] text-sage">{BROWSER_LIBRARY ? tState('backupHint') : t('backupHint')}</p>
        {folder && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 text-[13px]">
            <dt className="text-sage">{t('lastBackup')}</dt>
            <dd title={backups.last ? fullDate(backups.last.createdAt, locale) : undefined}>
              {backups.phase === 'running' ? t('backingUp') : backups.last ? timeAgo(backups.last.createdAt, locale) : t('never')}
            </dd>
          </dl>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {folder && !noDrive && (
            <button type="button" onClick={backups.backupNow} disabled={backups.phase === 'running'} className={link}>
              {backups.phase === 'running' && <Loader2 size={13} className="animate-spin" />}
              {t('backupNow')}
            </button>
          )}
          <button type="button" onClick={() => restore(true)} className={link}>
            {t('restore')}
          </button>
        </div>
        {backups.phase === 'error' && (
          <p role="alert" className="text-[12.5px] text-danger">
            {t('backupFailed', { message: backups.error ?? '' })}
          </p>
        )}
      </section>
    </div>
  );
}
