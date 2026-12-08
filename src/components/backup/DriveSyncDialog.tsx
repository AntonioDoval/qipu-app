'use client';

// Settings → Sync: where Qipu keeps your files in Drive (folder name and path, with a link), the
// notes and pasted texts copied there as Markdown, the last sync, and "Sync now". One way for now:
// Qipu → Drive.

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink, Folder, Loader2 } from 'lucide-react';
import { getData, storedFolderUrl, type StorageDetails } from '@/data';
import { Modal } from '@/components/ui/Modal';
import { useUploads } from '@/components/upload/UploadProvider';
import { connectDrive, DriveNotConnectedError } from '@/lib/google/driveAuth';
import { fullDate, timeAgo } from '@/lib/format';
import { useDriveSync } from './DriveSyncProvider';

export function DriveSyncDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('sync');
  const tBackup = useTranslations('backup');
  const locale = useLocale();
  const pathname = usePathname();
  const uploads = useUploads();
  const { status: s, runNow } = useDriveSync();
  const [place, setPlace] = useState<StorageDetails | null | 'loading' | 'noDrive' | 'error'>('loading');

  const folderKey = uploads.storage?.folderId ?? null;
  useEffect(() => {
    let alive = true;
    getData()
      .describeStorage()
      .then((d) => alive && setPlace(d))
      .catch((e: unknown) => alive && setPlace(e instanceof DriveNotConnectedError ? 'noDrive' : 'error'));
    return () => {
      alive = false;
    };
  }, [folderKey, s.phase]);

  const details = place && typeof place === 'object' ? place : null;
  const noDrive = s.phase === 'noDrive' || place === 'noDrive';
  const noFolder = s.phase === 'noFolder' || place === null;
  const path = details ? [details.top === 'myDrive' ? t('myDrive') : '…', ...details.above, details.folderName].join(' / ') : '';
  const notesPath = details ? `${details.folderName}/${tBackup('notesFolder')}` : tBackup('notesFolder');
  const textsPath = details?.folderName ?? 'Qipu';

  const chooseFolder = () => {
    onClose();
    uploads.openStorageSetup();
  };

  const link = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 self-start text-[13px] text-accent hover:underline">
      <ExternalLink size={13} strokeWidth={1.8} /> {label}
    </a>
  );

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
            <button type="button" onClick={() => void connectDrive(pathname)} className="rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90">
              {t('connect')}
            </button>
          ) : noFolder ? (
            <button type="button" onClick={chooseFolder} className="rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90">
              {t('chooseFolder')}
            </button>
          ) : (
            <button
              type="button"
              onClick={runNow}
              disabled={s.phase === 'running'}
              className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90 disabled:opacity-60"
            >
              {s.phase === 'running' && <Loader2 size={14} className="animate-spin" />}
              {t('syncNow')}
            </button>
          )}
        </>
      }
    >
      <Section label={t('folder')}>
        {place === 'loading' ? (
          <p className="flex items-center gap-2 text-[13px] text-sage">
            <Loader2 size={14} className="animate-spin" /> {t('loading')}
          </p>
        ) : details ? (
          <>
            <p className="flex items-center gap-2 text-[14px] font-medium">
              <Folder size={15} strokeWidth={1.7} className="text-sage" /> {details.folderName}
            </p>
            <p className="break-words font-mono text-[11.5px] text-sage">{path}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {link(storedFolderUrl(details.folderId), t('openFolder'))}
              <button type="button" onClick={chooseFolder} className="text-[13px] text-sage hover:text-ink hover:underline">
                {t('changeFolder')}
              </button>
            </div>
          </>
        ) : (
          <p className="text-[13px] text-sage">{noDrive ? t('noDrive') : noFolder ? t('noFolder') : t('folderError')}</p>
        )}
      </Section>

      <Section label={t('notes')}>
        <p className="text-[13px]">
          {s.phase === 'running' && s.byKind.note.copied < s.byKind.note.total
            ? t('running', { copied: s.byKind.note.copied, total: s.byKind.note.total })
            : s.byKind.note.total || s.phase === 'done'
              ? t('notesCopied', { copied: s.byKind.note.copied, total: s.byKind.note.total, folder: notesPath })
              : t('notesWaiting', { folder: notesPath })}
        </p>
        {details?.notesFolderId && link(storedFolderUrl(details.notesFolderId), t('openNotesFolder'))}
      </Section>

      <Section label={t('texts')}>
        <p className="text-[13px]">
          {s.phase === 'running' && s.byKind.text.copied < s.byKind.text.total
            ? t('runningTexts', { copied: s.byKind.text.copied, total: s.byKind.text.total })
            : s.byKind.text.total || s.phase === 'done'
              ? t('textsCopied', { copied: s.byKind.text.copied, total: s.byKind.text.total, folder: textsPath })
              : t('textsWaiting', { folder: textsPath })}
        </p>
      </Section>

      <Section label={t('lastSync')}>
        <p className="text-[13px]" title={s.lastRun ? fullDate(s.lastRun, locale) : undefined}>
          {s.lastRun ? timeAgo(s.lastRun, locale) : t('never')}
        </p>
        {s.phase === 'error' && (
          <p role="alert" className="text-[12.5px] text-danger">
            {t('failed', { message: s.error ?? '' })}
          </p>
        )}
      </Section>

      <p className="border-t border-sand pt-3 text-[12.5px] leading-relaxed text-sage">{t('oneWay')}</p>
    </Modal>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="font-mono text-[10.5px] font-normal uppercase tracking-wider text-sage">{label}</h3>
      {children}
    </section>
  );
}
